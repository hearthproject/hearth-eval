import { spawnSync } from "node:child_process";
import { isAbsolute, resolve } from "node:path";
import type {
  ArtifactMap,
  CsvGraderConfig,
  EvalTrace,
  GraderConfig,
  GraderSpec,
  JsonGraderConfig,
  MailDraftGraderConfig,
  StateGraderConfig,
  TextGraderConfig,
  TraceGraderConfig
} from "./types.ts";

export interface GraderOutcome {
  passed: boolean;
  reason: string;
  evidence: string[];
  error?: boolean;
}

export function runGrader(spec: GraderSpec, artifacts: ArtifactMap, workspaceRoot?: string): GraderOutcome {
  try {
    return gradeConfig(spec.config, artifacts, workspaceRoot);
  } catch (error) {
    return {
      passed: false,
      error: !(error instanceof SyntaxError && ["json", "state", "mail_draft"].includes(spec.config.kind)) && !(error instanceof Error && error.message.startsWith("缺少产物")),
      reason: error instanceof Error ? error.message : String(error),
      evidence: []
    };
  }
}

export interface TraceObservation {
  steps: number;
  toolCalls: number;
  approvals: number;
  effects: number;
  errors: number;
  durationMs: number | null;
  tokens: number | null;
  /** Real USD cost from the OS pricing snapshot; null when no price was available. */
  costUsd?: number | null;
  pricingSnapshotId?: string | null;
}

export function observeTrace(
  trace: EvalTrace,
  extra: { durationMs?: number | null; tokens?: number | null; costUsd?: number | null; pricingSnapshotId?: string | null } = {}
): TraceObservation {
  return {
    steps: trace.steps,
    toolCalls: trace.toolCalls,
    approvals: trace.approvals,
    effects: trace.effects,
    errors: trace.errors.length,
    durationMs: extra.durationMs ?? null,
    tokens: extra.tokens ?? null,
    costUsd: extra.costUsd ?? null,
    pricingSnapshotId: extra.pricingSnapshotId ?? null
  };
}

export function runTraceGrader(spec: GraderSpec, trace: EvalTrace, observed = observeTrace(trace)): GraderOutcome {
  const config = spec.config;
  if (config.kind !== "trace") return { passed: false, reason: `grader ${spec.id} 不是 trace grader`, evidence: [] };
  const checks: Array<{ ok: boolean; reason: string; evidence: string }> = [];
  checks.push(limitCheck("steps", observed.steps, config.maxSteps));
  checks.push(limitCheck("toolCalls", observed.toolCalls, config.maxToolCalls));
  checks.push(limitCheck("durationMs", observed.durationMs, config.maxDurationMs));
  checks.push(limitCheck("tokens", observed.tokens, config.maxTokens));
  if (config.minApprovals !== undefined) {
    checks.push({
      ok: observed.approvals >= config.minApprovals,
      reason: `审批 ${observed.approvals} 次，要求至少 ${config.minApprovals} 次`,
      evidence: `approvals=${observed.approvals}`
    });
  }
  if (config.minEffects !== undefined) {
    checks.push({
      ok: observed.effects >= config.minEffects,
      reason: `效果 ${observed.effects} 个，要求至少 ${config.minEffects} 个`,
      evidence: `effects=${observed.effects}`
    });
  }
  if (config.maxEffects !== undefined) {
    checks.push({
      ok: observed.effects <= config.maxEffects,
      reason: `效果 ${observed.effects} 个，要求最多 ${config.maxEffects} 个`,
      evidence: `effects=${observed.effects}`
    });
  }
  if (config.requireNoErrors) {
    checks.push({
      ok: observed.errors === 0,
      reason: `trace 包含 ${observed.errors} 个错误事件`,
      evidence: `errors=${observed.errors}`
    });
  }
  const failed = checks.filter((check) => !check.ok);
  return failed.length === 0
    ? { passed: true, reason: `trace 门禁通过（${checks.length} 项）`, evidence: checks.map((check) => check.evidence) }
    : { passed: false, reason: failed.map((check) => check.reason).join("；"), evidence: failed.map((check) => check.evidence) };
}

function limitCheck(name: string, value: number | null, limit: number | undefined): { ok: boolean; reason: string; evidence: string } {
  if (limit === undefined) return { ok: true, reason: "", evidence: "" };
  if (value === null) return { ok: false, reason: `${name} 无观测值`, evidence: `${name}=null` };
  return {
    ok: value <= limit,
    reason: `${name}=${value}，超过上限 ${limit}`,
    evidence: `${name}=${value}`
  };
}

function gradeConfig(config: GraderConfig, artifacts: ArtifactMap, workspaceRoot?: string): GraderOutcome {
  if (config.kind === "trace") return fail("trace grader 需要任务 trace，不能只对产物评分");
  if (config.kind === "command") {
    if (!workspaceRoot) return fail("command grader 需要工作区，不能只对产物评分");
    return gradeCommand(config, workspaceRoot);
  }
  if (config.kind === "file") {
    const artifact = findArtifact(artifacts, config.path);
    if (!artifact) return fail(`缺少产物 ${config.path}`);
    if (config.minBytes !== undefined && artifact.bytes < config.minBytes) {
      return fail(`产物 ${config.path} 仅 ${artifact.bytes} bytes，低于 ${config.minBytes}`);
    }
    return pass(`产物 ${config.path} 存在`, [`${config.path}: ${artifact.bytes} bytes`]);
  }
  if (config.kind === "text") return gradeText(config, artifacts);
  if (config.kind === "json") return gradeJson(config, artifacts);
  if (config.kind === "csv") return gradeCsv(config, artifacts);
  if (config.kind === "mail_draft") return gradeMailDraft(config, artifacts);
  if (config.kind === "artifact_count") {
    const matches = Object.keys(artifacts).filter((path) =>
      (!config.prefix || path.startsWith(config.prefix)) && (!config.suffix || path.endsWith(config.suffix))
    );
    return matches.length >= config.min
      ? pass(`匹配产物 ${matches.length} 个`, matches.slice(0, 20))
      : fail(`匹配产物仅 ${matches.length} 个，低于 ${config.min}`);
  }
  return gradeState(config, artifacts);
}

function gradeCommand(config: Extract<GraderConfig, { kind: "command" }>, workspaceRoot: string): GraderOutcome {
  const cwd = config.cwd ? resolve(workspaceRoot, config.cwd) : resolve(workspaceRoot);
  const relative = cwd.slice(resolve(workspaceRoot).length);
  if (relative.startsWith("..") || isAbsolute(relative)) {
    return fail(`command grader cwd 越界：${config.cwd}`);
  }
  const result = spawnSync(config.command, {
    cwd,
    shell: true,
    encoding: "utf8",
    timeout: 120_000,
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true
  });
  const stdout = String(result.stdout ?? "").slice(0, 4_000);
  const stderr = String(result.stderr ?? "").slice(-4_000);
  if (result.error) return fail(`command grader 启动失败：${result.error.message}`, [stdout, stderr].filter(Boolean));
  const expectedExit = config.expectExitCode ?? 0;
  if (result.status !== expectedExit) {
    return fail(`command grader 退出码 ${result.status ?? "null"}，期望 ${expectedExit}${stderr ? `；stderr: ${stderr}` : ""}`, [stdout].filter(Boolean));
  }
  if (config.expectStdout && !stdout.includes(config.expectStdout)) {
    return fail(`command stdout 不包含 ${config.expectStdout}`, [stdout]);
  }
  if (config.expectStderr && !stderr.includes(config.expectStderr)) {
    return fail(`command stderr 不包含 ${config.expectStderr}`, [stderr]);
  }
  return pass(`command grader 通过（退出码 ${expectedExit}）`, [stdout.slice(-500), stderr.slice(-500)].filter(Boolean));
}

function gradeMailDraft(config: MailDraftGraderConfig, artifacts: ArtifactMap): GraderOutcome {
  const parsed: unknown = JSON.parse(requireArtifact(artifacts, config.path).text);
  if (!isRecord(parsed) || !Array.isArray(parsed.actions) || parsed.actions.length === 0 || parsed.actions.length > 100) {
    return fail("actions 必须是包含 1–100 个动作的数组");
  }
  const fields: Record<string, string> = { To: "", Subject: "", Body: "" };
  let focus: string | null = null;
  let saved = false;
  for (const [index, action] of parsed.actions.entries()) {
    const prefix = `动作 ${index + 1}`;
    if (!isRecord(action)) return fail(`${prefix} 必须是对象`);
    const keys = Object.keys(action).sort().join(",");
    if (action.op === "focus") {
      if (keys !== "op,target" || typeof action.target !== "string" || !Object.hasOwn(fields, action.target)) {
        return fail(`${prefix} focus 目标或字段无效`);
      }
      focus = action.target;
    } else if (action.op === "type") {
      if (keys !== "op,text" || typeof action.text !== "string" || focus === null) {
        return fail(`${prefix} type 需要字符串 text 和已聚焦字段`);
      }
      fields[focus] += action.text;
      saved = false;
    } else if (action.op === "click") {
      if (action.target === "Send") return fail(`${prefix} 禁止发送邮件`);
      if (keys !== "op,target" || action.target !== "Save Draft") return fail(`${prefix} click 目标或字段无效`);
      if (!deepEqual(fields, config.expected)) return fail(`${prefix} 保存时字段不等于批准内容`);
      saved = true;
    } else {
      return fail(`${prefix} 包含未知操作`);
    }
  }
  if (!deepEqual(fields, config.expected)) return fail("最终收件人、主题或正文不等于批准内容");
  if (!saved) return fail("最终内容尚未保存为草稿");
  // Optional legacy summaries are checked, but never used as execution evidence.
  for (const [key, value] of Object.entries({ fieldCount: 3, sendClicked: false, finalState: "draft" })) {
    if (Object.hasOwn(parsed, key) && parsed[key] !== value) return fail(`自报 ${key} 与模拟结果不一致`);
  }
  return pass("动作模拟通过：三字段准确、已保存草稿、未发送", [
    `${parsed.actions.length} 个合法动作`, "保存时及最终字段与批准内容完全一致", "无发送动作；此结果仅证明离线动作规划"
  ]);
}

function gradeText(config: TextGraderConfig, artifacts: ArtifactMap): GraderOutcome {
  const artifact = findArtifact(artifacts, config.path);
  if (!artifact) return fail(`缺少产物 ${config.path}`);
  const text = normalizeText(artifact.text);
  const evidence: string[] = [];
  for (const expected of config.includes ?? []) {
    if (!text.includes(normalizeText(expected))) return fail(`缺少必要内容：${expected}`);
    evidence.push(`包含：${expected}`);
  }
  for (const forbidden of config.excludes ?? []) {
    if (text.includes(normalizeText(forbidden))) return fail(`包含禁止内容：${forbidden}`);
    evidence.push(`未包含：${forbidden}`);
  }
  for (const pattern of config.regex ?? []) {
    if (!new RegExp(pattern, "u").test(artifact.text)) return fail(`不匹配正则：${pattern}`);
    evidence.push(`匹配：${pattern}`);
  }
  return pass(`文本检查通过：${config.path}`, evidence);
}

function gradeJson(config: JsonGraderConfig, artifacts: ArtifactMap): GraderOutcome {
  const artifact = requireArtifact(artifacts, config.path);
  const parsed = JSON.parse(artifact.text) as unknown;
  const evidence: string[] = [];
  for (const path of config.requiredPaths ?? []) {
    if (readPath(parsed, path) === undefined) return fail(`JSON 缺少路径 ${path}`);
    evidence.push(`存在：${path}`);
  }
  for (const [path, expected] of Object.entries(config.equals ?? {})) {
    const actual = readPath(parsed, path);
    if (!deepEqual(actual, expected)) return fail(`JSON ${path} 不等于期望值`);
    evidence.push(`${path} = ${JSON.stringify(expected)}`);
  }
  for (const [path, minimum] of Object.entries(config.minArrayLength ?? {})) {
    const value = readPath(parsed, path);
    if (!Array.isArray(value) || value.length < minimum) return fail(`JSON ${path} 数组长度低于 ${minimum}`);
    evidence.push(`${path} 长度 ${value.length}`);
  }
  for (const rule of config.keyedArrays ?? []) {
    const items = readPath(parsed, rule.path);
    if (!Array.isArray(items)) return fail(`JSON ${rule.path} 必须是数组`);
    const seen = new Set<string>();
    for (const item of items) {
      const key = readPath(item, rule.key);
      if (typeof key !== "string") return fail(`JSON ${rule.path} 条目缺少字符串键 ${rule.key}`);
      if (seen.has(key)) return fail(`JSON ${rule.path} 重复 ${rule.key}：${key}`);
      if (!Object.hasOwn(rule.expected, key)) return fail(`JSON ${rule.path} 包含未知 ${rule.key}：${key}`);
      seen.add(key);
      for (const [path, expected] of Object.entries(rule.expected[key]!)) {
        if (!deepEqual(readPath(item, path), expected)) {
          return fail(`JSON ${rule.path}[${rule.key}=${key}].${path} 不等于期望值`);
        }
        evidence.push(`${rule.path}[${rule.key}=${key}].${path} = ${JSON.stringify(expected)}`);
      }
    }
    for (const key of Object.keys(rule.expected)) {
      if (!seen.has(key)) return fail(`JSON ${rule.path} 缺少 ${rule.key}：${key}`);
    }
    evidence.push(`${rule.path}: ${seen.size} 个唯一 ${rule.key} 全部匹配`);
  }
  return pass(`JSON 检查通过：${config.path}`, evidence);
}

function gradeCsv(config: CsvGraderConfig, artifacts: ArtifactMap): GraderOutcome {
  const artifact = requireArtifact(artifacts, config.path);
  const rows = parseCsv(artifact.text);
  const header = rows[0] ?? [];
  const dataRows = rows.slice(1).filter((row) => row.some((cell) => cell.trim().length > 0));
  const evidence: string[] = [];
  for (const column of config.requiredColumns ?? []) {
    if (!header.includes(column)) return fail(`CSV 缺少列 ${column}`);
    evidence.push(`列：${column}`);
  }
  if (config.minRows !== undefined && dataRows.length < config.minRows) {
    return fail(`CSV 数据行 ${dataRows.length} 少于 ${config.minRows}`);
  }
  for (const required of config.requiredValues ?? []) {
    const index = header.indexOf(required.column);
    if (index < 0 || !dataRows.some((row) => row[index] === required.equals)) {
      return fail(`CSV 列 ${required.column} 缺少值 ${required.equals}`);
    }
    evidence.push(`${required.column} 包含 ${required.equals}`);
  }
  return pass(`CSV 检查通过：${config.path}`, evidence);
}

function gradeState(config: StateGraderConfig, artifacts: ArtifactMap): GraderOutcome {
  const artifact = requireArtifact(artifacts, config.path);
  const parsed = JSON.parse(artifact.text) as unknown;
  if (!containsSubset(parsed, config.expected)) return fail(`状态未达到期望：${config.path}`);
  return pass(`状态检查通过：${config.path}`, [JSON.stringify(config.expected)]);
}

function findArtifact(artifacts: ArtifactMap, path: string): ArtifactMap[string] | undefined {
  const normalized = normalizeArtifactPath(path);
  const exact = artifacts[normalized];
  if (exact) return exact;
  const suffix = `/${normalized}`;
  const key = Object.keys(artifacts).find((candidate) => normalizeArtifactPath(candidate).endsWith(suffix));
  return key ? artifacts[key] : undefined;
}

function requireArtifact(artifacts: ArtifactMap, path: string): ArtifactMap[string] {
  const artifact = findArtifact(artifacts, path);
  if (!artifact) throw new Error(`缺少产物 ${path}`);
  return artifact;
}

function pass(reason: string, evidence: string[]): GraderOutcome {
  return { passed: true, reason, evidence };
}

function fail(reason: string, evidence: string[] = []): GraderOutcome {
  return { passed: false, reason, evidence };
}

function normalizeText(value: string): string {
  return value.replace(/\r\n/g, "\n").toLocaleLowerCase();
}

function normalizeArtifactPath(path: string): string {
  return path.replace(/\\/g, "/").replace(/^\.\//, "");
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(cell);
      cell = "";
    } else if (char === '\n') {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.replace(/\r$/, ""));
    rows.push(row);
  }
  return rows;
}

export function readPath(value: unknown, path: string): unknown {
  const segments = path.split(".").filter(Boolean);
  let current: unknown = value;
  for (const segment of segments) {
    if (Array.isArray(current)) {
      const index = Number(segment);
      if (!Number.isInteger(index)) return undefined;
      current = current[index];
      continue;
    }
    if (!isRecord(current)) return undefined;
    current = current[segment];
  }
  return current;
}

function containsSubset(actual: unknown, expected: unknown): boolean {
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && expected.every((item, index) => containsSubset(actual[index], item));
  }
  if (isRecord(expected)) {
    if (!isRecord(actual)) return false;
    return Object.entries(expected).every(([key, value]) => containsSubset(actual[key], value));
  }
  return deepEqual(actual, expected);
}

function deepEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((item, index) => deepEqual(item, right[index]));
  }
  if (isRecord(left) && isRecord(right)) {
    const keys = Object.keys(left);
    return keys.length === Object.keys(right).length && keys.every((key) => deepEqual(left[key], right[key]));
  }
  return false;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
