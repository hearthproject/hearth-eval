import { randomUUID } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { basename, extname, isAbsolute, join, relative, resolve } from "node:path";
import type { ArtifactMap, EvalTaskRequest, EvalTrace } from "@hearth/eval-core";
import { buildEvalTrace, type RawTraceEvent } from "@hearth/eval-core";
import type { AgentAdapter, AgentArtifactRequest, AgentTask, AgentTaskView } from "./agent-adapter.ts";
import { HearthOsAdapter, type HearthOsRunResult } from "./hearth-os-adapter.ts";
import { decodeTextBuffer } from "./text-decoding.ts";

interface RecoveryEvidence {
  ledger: string;
  operations: Array<{
    operationId: string;
    toolName: string;
    phase: "dispatched" | "unknown";
    dispatchedAt: string | null;
    updatedAt: string;
  }>;
}

type InternalTask = AgentTask & {
  outputDir: string;
  workspace: string;
  inputNames: Set<string>;
  result: HearthOsRunResult | null;
  recovery?: RecoveryEvidence;
  startedAt: string;
  finishedAt: string | null;
};

const TEXT_EXTENSIONS = new Set([
  ".txt", ".md", ".json", ".jsonl", ".csv", ".yaml", ".yml", ".html", ".xml", ".log",
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py", ".sh", ".bash", ".zsh",
  ".css", ".scss", ".sql", ".toml", ".ini", ".cfg", ".conf", ".env",
  ".go", ".rs", ".java", ".kt", ".c", ".h", ".cpp", ".hpp", ".cs", ".rb", ".php", ".diff", ".patch"
]);

/**
 * Turn the one-shot `run-agent` bridge into an AgentAdapter so the executor
 * selector can choose Hearth OS exactly like Hearth or a native provider.
 */
export class HearthOsAgentAdapter implements AgentAdapter {
  readonly baseUrl = "hearth-os://local";
  private readonly engine: HearthOsAdapter;
  private readonly repoRoot: string;
  private readonly agentRunRoot: string;
  private readonly hearthRoot: string;
  private readonly modelName: string;
  private readonly sandboxWorkspace: string | null;
  private readonly crashRecoveryCases: Set<string>;
  private readonly tasks = new Map<string, InternalTask>();

  constructor(options: { engine: HearthOsAdapter; repoRoot?: string; outputRoot?: string; sandboxWorkspace?: string; crashRecoveryCases?: string[] });
  constructor(options: { hearthRoot: string; model: string; baseUrl: string; apiKey: string; protocol?: string; variant?: string; repoRoot?: string; outputRoot?: string; sandbox?: string; sandboxWorkspace?: string; timeoutMs?: number; contextWindowTokens?: number; maxOutputTokens?: number; contextReserveTokens?: number; crashRecoveryCases?: string[] });
  constructor(options: {
    engine?: HearthOsAdapter;
    hearthRoot?: string;
    model?: string;
    baseUrl?: string;
    apiKey?: string;
    protocol?: string;
    variant?: string;
    repoRoot?: string;
    outputRoot?: string;
    sandbox?: string;
    sandboxWorkspace?: string;
    timeoutMs?: number;
    contextWindowTokens?: number;
    maxOutputTokens?: number;
    contextReserveTokens?: number;
    crashRecoveryCases?: string[];
  }) {
    this.engine = options.engine ?? new HearthOsAdapter({
      hearthRoot: options.hearthRoot ?? "",
      model: options.model ?? "",
      baseUrl: options.baseUrl ?? "",
      apiKey: options.apiKey ?? "",
      ...(options.protocol ? { protocol: options.protocol } : {}),
      ...(options.variant ? { variant: options.variant } : {}),
      ...(options.sandbox ? { sandbox: options.sandbox } : {}),
      ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {}),
      ...(options.contextWindowTokens ? { contextWindowTokens: options.contextWindowTokens } : {}),
      ...(options.maxOutputTokens ? { maxOutputTokens: options.maxOutputTokens } : {}),
      ...(options.contextReserveTokens ? { contextReserveTokens: options.contextReserveTokens } : {})
    });
    this.repoRoot = resolve(options.repoRoot ?? process.cwd());
    this.agentRunRoot = join(this.repoRoot, ".hearth", "agent-runs");
    this.hearthRoot = resolve(options.hearthRoot ?? "");
    this.modelName = options.model ?? "";
    const configuredCrashCases = options.crashRecoveryCases
      ?? (process.env.HEARTH_OS_RECOVERY_CRASH_CASES ?? "").split(",");
    this.crashRecoveryCases = new Set(configuredCrashCases.map((value) => value.trim()).filter(Boolean));
    const configuredWorkspace = options.sandboxWorkspace ?? null;
    this.sandboxWorkspace = configuredWorkspace ? resolve(configuredWorkspace) : null;
    if (this.sandboxWorkspace && /^[A-Za-z]:\\?$/.test(this.sandboxWorkspace)) {
      throw new Error(`sandboxWorkspace must not be a drive root: ${this.sandboxWorkspace}`);
    }
    mkdirSync(this.agentRunRoot, { recursive: true });
  }

  async createTask(body: EvalTaskRequest): Promise<{ task: AgentTask; created: boolean }> {
    const id = `hearth-os-${randomUUID()}`;
    const outputDir = isAbsolute(body.outputDir) ? resolve(body.outputDir) : resolve(this.repoRoot, body.outputDir);
    if (resolve(outputDir) !== resolve(this.repoRoot)) {
      rmSync(outputDir, { recursive: true, force: true });
    }
    const workspace = this.sandboxWorkspace ?? outputDir;
    if (this.sandboxWorkspace) {
      // A flat path directly under the drive root keeps every ancestor
      // traversable for the AppContainer token; nested D:\ workspaces are not.
      rmSync(workspace, { recursive: true, force: true });
    }
    mkdirSync(workspace, { recursive: true });
    const inputNames = new Set<string>();
    for (const name of this.stageCaseAssets(body.externalRef, workspace)) inputNames.add(name);
    for (const input of body.inputs) {
      if (input.kind !== "file" || !existsSync(input.value)) continue;
      const target = join(workspace, basename(input.value));
      cpSync(input.value, target, { recursive: true });
      inputNames.add(basename(input.value));
    }
    const task: InternalTask = {
      id,
      status: "queued",
      externalRef: body.externalRef,
      outputDir,
      workspace,
      inputNames,
      result: null,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      artifacts: [],
      runs: [{ attempt: 1, status: "queued" }],
      approvals: []
    };
    this.tasks.set(id, task);
    const instruction = buildInstruction(body, workspace);
    const agentOutDir = join(this.agentRunRoot, id);
    const budget = readCaseBudget(this.repoRoot, body.externalRef);
    const caseId = caseIdFromExternalRef(body.externalRef);
    mkdirSync(agentOutDir, { recursive: true });
    void this.engine.run({
      instruction,
      workspace,
      outDir: agentOutDir,
      ...(budget.maxTokens ? { maxTokens: budget.maxTokens } : {}),
      ...(body.harnessVariantId ? { variant: body.harnessVariantId } : {}),
      ...(body.timeoutMs ? { maxDurationSeconds: Math.max(1, Math.floor(body.timeoutMs / 1000)) } : {}),
      ...(caseId && this.crashRecoveryCases.has(caseId) ? { crashAfterDispatch: true } : {})
    }).then((result) => {
      task.result = result;
      const recovery = result.process?.crashed ? readRecoveryEvidence(agentOutDir) : null;
      if (recovery) {
        task.recovery = recovery;
        task.status = "unknown";
        task.error = {
          message: `run-agent 在操作已 dispatch 后异常退出；${recovery.operations.length} 个操作未结算`
        };
      } else {
        task.status = result.status === "completed" ? "completed" : "failed";
        if (result.status !== "completed") {
          task.error = { message: `run-agent status: ${result.status}${result.summary ? ` · ${result.summary}` : ""}` };
        }
      }
      task.finishedAt = new Date().toISOString();
      const usage = toRunUsage(result.usage);
      task.runs = [{ attempt: 1, status: task.status, ...(usage ? { usage } : {}) }];
      publishWorkspace(workspace, outputDir);
      task.artifacts = listArtifacts(outputDir, inputNames);
    }).catch((error) => {
      const recovery = readRecoveryEvidence(agentOutDir);
      if (recovery) {
        task.recovery = recovery;
        task.status = "unknown";
        task.error = {
          message: `run-agent 在操作已 dispatch 后异常退出；${recovery.operations.length} 个操作未结算`
        };
      } else {
        task.status = "failed";
        task.error = { message: error instanceof Error ? error.message : String(error) };
      }
      task.finishedAt = new Date().toISOString();
      task.runs = [{ attempt: 1, status: task.status }];
      publishWorkspace(workspace, outputDir);
      task.artifacts = listArtifacts(outputDir, inputNames);
    });
    return { task: publicTask(task), created: true };
  }

  async getTask(taskId: string): Promise<AgentTaskView> {
    const task = this.requireTask(taskId);
    return {
      task: publicTask(task),
      ...(task.artifacts ? { artifacts: task.artifacts.map((artifact) => ({ ...artifact, absolutePath: join(task.outputDir, artifact.relativePath) })) } : {}),
      runs: task.runs ?? [],
      approvals: task.approvals ?? [],
      events: [
        ...(task.recovery ? [{ type: "operation.unknown", at: task.finishedAt, payload: task.recovery }] : []),
        ...(task.result ? [{ type: "hearth-os.result", at: task.finishedAt, payload: task.result.raw }] : [])
      ]
    };
  }

  async getArtifacts(request: AgentArtifactRequest): Promise<ArtifactMap> {
    const task = this.requireTask(request.taskId);
    return readArtifacts(task.outputDir, task.inputNames);
  }

  async getTrace(taskId: string): Promise<EvalTrace> {
    const task = this.requireTask(taskId);
    const result = task.result;
    const raw = result?.raw ?? {};
    const events: RawTraceEvent[] = [];
    const toolEvents = Array.isArray(raw.toolEvents) ? raw.toolEvents : [];
    for (const item of toolEvents) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      events.push({
        seq: events.length + 1,
        type: "tool.call",
        runId: taskId,
        payload: {
          callId: typeof record.callId === "string" ? record.callId : undefined,
          name: typeof record.name === "string" ? record.name : "unknown",
          effect: typeof record.effect === "string" ? record.effect : "unknown",
          args: record.args && typeof record.args === "object" ? record.args : {}
        },
        createdAt: typeof record.at === "string" ? record.at : task.startedAt
      });
    }
    const metrics = raw.metrics && typeof raw.metrics === "object" ? raw.metrics as Record<string, unknown> : {};
    const compactions = typeof metrics.compactions === "number" && Number.isFinite(metrics.compactions)
      ? Math.max(0, Math.floor(metrics.compactions))
      : 0;
    for (let index = 0; index < compactions; index += 1) {
      events.push({
        seq: events.length + 1,
        type: "runtime.compacted",
        runId: taskId,
        payload: { compacted: true },
        createdAt: task.finishedAt ?? task.startedAt
      });
    }
    if (task.recovery) {
      events.push({
        seq: events.length + 1,
        type: "operation.unknown",
        runId: taskId,
        payload: task.recovery,
        createdAt: task.finishedAt ?? task.startedAt
      });
    }
    events.push({
      seq: events.length + 1,
      type: "hearth-os.result",
      runId: taskId,
      payload: { status: task.status, summary: result?.summary ?? null, toolCalls: result?.toolCalls ?? 0 },
      createdAt: task.finishedAt ?? task.startedAt
    });
    const trace = buildEvalTrace(taskId, events, {
      taskStatus: task.status,
      ...(task.error?.message ? { error: task.error.message } : {}),
      fetchedAt: new Date().toISOString()
    });
    trace.steps = result?.turns ?? trace.steps;
    trace.toolCalls = result?.toolCalls ?? trace.toolCalls;
    trace.artifacts = task.artifacts?.length ?? trace.artifacts;
    return trace;
  }

  async getCost(taskId: string): Promise<{ usd: number | null; pricingSnapshotId: string | null; breakdown?: Record<string, unknown> | null }> {
    const task = this.requireTask(taskId);
    const usage = toRunUsage(task.result?.usage);
    const price = priceFor(this.hearthRoot, this.modelName);
    if (!usage || !price) return { usd: null, pricingSnapshotId: null };
    const input = usage.inputTokens ?? 0;
    const cached = usage.cachedInputTokens ?? 0;
    const output = usage.outputTokens ?? 0;
    const usd = (Math.max(0, input - cached) * price.input
      + cached * price.cachedInput
      + output * price.output) / 1_000_000;
    return {
      usd: Number(usd.toFixed(6)),
      pricingSnapshotId: `pricing:${this.modelName}`,
      breakdown: { input, cachedInput: cached, output, usdPerMillion: price }
    };
  }

  async cancelTask(taskId: string): Promise<Record<string, unknown>> {
    const task = this.requireTask(taskId);
    if (["completed", "failed", "cancelled", "unknown"].includes(task.status)) return { status: task.status };
    task.status = "cancelled";
    task.finishedAt = new Date().toISOString();
    return { status: "cancelled" };
  }

  async health(): Promise<Record<string, unknown>> {
    return { ok: true, engine: "hearth-os", baseUrl: this.baseUrl };
  }

  async executors(): Promise<Record<string, unknown>> {
    return {
      executors: [{
        id: "hearth-os",
        name: "Hearth OS run-agent",
        description: "Hearth OS benchmark runtime with durable operation ledger",
        capabilities: ["files", "shell", "docker"],
        health: { canRun: true, version: "0.9.0", issues: [] }
      }]
    };
  }

  private stageCaseAssets(externalRef: string, workspace: string): string[] {
    const caseId = caseIdFromExternalRef(externalRef);
    if (!caseId) return [];
    const caseDir = join(this.repoRoot, "eval", "catalog", "v2", "cases", caseId);
    if (!existsSync(caseDir)) return [];
    const names: string[] = [];
    for (const entry of readdirSync(caseDir, { withFileTypes: true })) {
      if (entry.name === "case.json" || entry.name === "golden" || entry.name.startsWith(".")) continue;
      cpSync(join(caseDir, entry.name), join(workspace, entry.name), { recursive: true });
      names.push(entry.name);
    }
    return names;
  }

  private requireTask(taskId: string): InternalTask {
    const task = this.tasks.get(taskId);
    if (!task) throw new Error(`hearth-os task not found: ${taskId}`);
    return task;
  }
}

function publicTask(task: InternalTask): AgentTask {
  return {
    id: task.id,
    status: task.status,
    externalRef: task.externalRef ?? null,
    ...(task.error ? { error: task.error } : {}),
    artifacts: task.artifacts ?? [],
    runs: task.runs ?? [],
    approvals: task.approvals ?? [],
    ...(task.recovery ? { recovery: task.recovery } : {})
  };
}

function buildInstruction(body: EvalTaskRequest, workspace: string): string {
  const inputs = body.inputs.map((input) => `- ${input.label}: ${input.kind === "file" ? join(workspace, basename(input.value)) : input.value}`).join("\n");
  return [
    body.title,
    "",
    body.goal,
    "",
    "输入材料（已复制到工作区，可直接读取）：",
    inputs,
    "",
    `工作区：${workspace}`,
    `必须产出：${body.expectedOutputs.join(", ")}`,
    "所有产物写到工作区根目录；不要修改输入文件。"
  ].join("\n");
}

function listArtifacts(workspace: string, _inputNames: Set<string>): Array<{ relativePath: string; mimeType: string; bytes: number }> {
  const artifacts: Array<{ relativePath: string; mimeType: string; bytes: number }> = [];
  walk(workspace, (absolute) => {
    const relativePath = relative(workspace, absolute).replaceAll("\\", "/");
    if (relativePath.startsWith("inputs/")) return;
    const stats = statSync(absolute);
    artifacts.push({ relativePath, mimeType: mimeForArtifact(absolute), bytes: stats.size });
  });
  return artifacts;
}

function readArtifacts(workspace: string, _inputNames: Set<string>): ArtifactMap {
  const artifacts: ArtifactMap = {};
  walk(workspace, (absolute) => {
    const relativePath = relative(workspace, absolute).replaceAll("\\", "/");
    if (relativePath.startsWith("inputs/")) return;
    const stats = statSync(absolute);
    const text = TEXT_EXTENSIONS.has(extname(absolute).toLowerCase())
      ? decodeTextBuffer(readFileSync(absolute))
      : Buffer.from(`[binary ${mimeForArtifact(absolute)} ${stats.size} bytes]`).toString("utf8");
    artifacts[relativePath] = { text, bytes: stats.size, mimeType: mimeForArtifact(absolute) };
  });
  return artifacts;
}

function toRunUsage(raw: Record<string, unknown> | undefined): { inputTokens?: number; outputTokens?: number; cachedInputTokens?: number; cacheWriteInputTokens?: number; reasoningTokens?: number } | undefined {
  if (!raw) return undefined;
  const number = (value: unknown): number | undefined => typeof value === "number" && Number.isFinite(value) ? value : undefined;
  const inputTokens = number(raw.inputTokens);
  const outputTokens = number(raw.outputTokens);
  const cachedInputTokens = number(raw.cachedInputTokens);
  const cacheWriteInputTokens = number(raw.cacheWriteInputTokens);
  const reasoningTokens = number(raw.reasoningOutputTokens) ?? number(raw.reasoningTokens);
  if ([inputTokens, outputTokens, cachedInputTokens, cacheWriteInputTokens, reasoningTokens].every((value) => value === undefined)) return undefined;
  return {
    ...(inputTokens !== undefined ? { inputTokens } : {}),
    ...(outputTokens !== undefined ? { outputTokens } : {}),
    ...(cachedInputTokens !== undefined ? { cachedInputTokens } : {}),
    ...(cacheWriteInputTokens !== undefined ? { cacheWriteInputTokens } : {}),
    ...(reasoningTokens !== undefined ? { reasoningTokens } : {})
  };
}

function priceFor(hearthRoot: string, model: string): { input: number; cachedInput: number; output: number } | null {
  if (!hearthRoot || !model) return null;
  try {
    const raw = JSON.parse(readFileSync(join(hearthRoot, "config", "pricing.json"), "utf8")) as {
      rows?: Array<{ modelPattern?: string; inputPerMTok?: number; cachedInputPerMTok?: number; outputPerMTok?: number }>;
    };
    const row = (raw.rows ?? []).find((entry) => entry.modelPattern === model || (entry.modelPattern ? new RegExp(entry.modelPattern).test(model) : false));
    if (!row) return null;
    const input = Number(row.inputPerMTok);
    const cachedInput = Number(row.cachedInputPerMTok ?? input);
    const output = Number(row.outputPerMTok);
    if (![input, cachedInput, output].every(Number.isFinite)) return null;
    return { input, cachedInput, output };
  } catch {
    return null;
  }
}

function readRecoveryEvidence(outDir: string): RecoveryEvidence | null {
  const ledger = join(outDir, "operations.jsonl");
  if (!existsSync(ledger)) return null;
  const latest = new Map<string, { fact: Record<string, unknown>; line: string }>();
  for (const line of readFileSync(ledger, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      const parsed = JSON.parse(line) as { fact?: Record<string, unknown> };
      const fact = parsed.fact;
      if (!fact || typeof fact.operationId !== "string") continue;
      latest.set(fact.operationId, { fact, line });
    } catch {
      // A torn tail is not a durable transition and cannot prove dispatch.
    }
  }
  const operations = [...latest.values()].flatMap(({ fact }) => {
    const phase: RecoveryEvidence["operations"][number]["phase"] | null = fact.phase === "dispatched"
      ? "dispatched"
      : fact.phase === "unknown"
        ? "unknown"
        : null;
    if (!phase) return [];
    return [{
      operationId: String(fact.operationId),
      toolName: typeof fact.toolName === "string" ? fact.toolName : "unknown",
      phase,
      dispatchedAt: typeof fact.dispatchedAt === "string" ? fact.dispatchedAt : null,
      updatedAt: typeof fact.updatedAt === "string" ? fact.updatedAt : new Date(0).toISOString()
    }];
  });
  return operations.length > 0 ? { ledger, operations } : null;
}

function caseIdFromExternalRef(externalRef: string): string | null {
  const parts = externalRef.split(":");
  const candidate = parts[2];
  return candidate && /^[A-Za-z0-9_-]+$/.test(candidate) ? candidate : null;
}

function readCaseBudget(repoRoot: string, externalRef: string): { maxTokens?: number } {
  const caseId = caseIdFromExternalRef(externalRef);
  if (!caseId) return {};
  try {
    const raw = JSON.parse(readFileSync(join(repoRoot, "eval", "catalog", "v2", "cases", caseId, "case.json"), "utf8")) as { budgets?: { maxTokens?: number } };
    const maxTokens = Number(raw.budgets?.maxTokens);
    return Number.isFinite(maxTokens) && maxTokens > 0 ? { maxTokens } : {};
  } catch {
    return {};
  }
}

function publishWorkspace(workspace: string, outputDir: string): void {
  if (resolve(workspace) === resolve(outputDir)) return;
  rmSync(outputDir, { recursive: true, force: true });
  mkdirSync(outputDir, { recursive: true });
  for (const entry of readdirSync(workspace, { withFileTypes: true })) {
    if (entry.name === ".hearth" || entry.name.startsWith(".")) continue;
    cpSync(join(workspace, entry.name), join(outputDir, entry.name), { recursive: true });
  }
}

function walk(directory: string, visit: (file: string) => void): void {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) walk(path, visit);
    else if (entry.isFile()) visit(path);
  }
}

function mimeForArtifact(path: string): string {
  const extension = extname(path).toLowerCase();
  if (extension === ".json") return "application/json";
  if (extension === ".csv") return "text/csv";
  if (extension === ".md") return "text/markdown";
  if (extension === ".png") return "image/png";
  if ([".jpg", ".jpeg"].includes(extension)) return "image/jpeg";
  return "text/plain";
}
