import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCaseCatalog } from "@hearth/eval-core/node";
import { pairedBootstrap, pairedDirection, wilsonInterval } from "@hearth/eval-core";
import { EvalStore } from "./store.ts";
import type { RunMetrics } from "./store.ts";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const reportPath = join(repoRoot, "docs", "reports", "ablation.md");
const planPath = join(repoRoot, "docs", "reports", "ablation-plan.json");
// RQ1 needs ledger-off, RQ2 needs tools-deferred, RQ3 needs context-compact.
// long-horizon is deliberately not in the matrix: its 80/240 caps are no-ops on
// 60-step cases, so including it would only add noise.
const variants = ["baseline", "ledger-off", "tools-deferred", "context-compact"];
const executor = process.env.ABLATION_EXECUTOR ?? "native";
const repetitions = 3;
const maxConcurrency = Number(process.env.ABLATION_MAX_CONCURRENCY ?? 1);
const MATRIX_TAG = "ablation-matrix";

function matrixCases(): string[] {
  const loaded = loadCaseCatalog(repoRoot, "eval/catalog/v2/cases");
  if (loaded.issues.length > 0) throw new Error(JSON.stringify(loaded.issues.slice(0, 3)));
  return loaded.cases
    .filter((item) => item.manifest.tags.includes(MATRIX_TAG))
    .map((item) => item.manifest.id)
    .sort();
}

function plan() {
  const cases = matrixCases();
  if (cases.length !== 10) throw new Error(`期望 10 道消融题，实际 ${cases.length}`);
  const jobs = variants.map((variantId) => ({
    name: `ablation-${variantId}`,
    caseIds: cases,
    executorIds: [executor],
    repetitions,
    runMode: "offline" as const,
    autoJudge: false,
    autoRetry: false,
    judgeVotes: 1 as const,
    judgeBlind: true,
    maxConcurrency,
    harnessVariantId: variantId
  }));
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    matrix: { variants: variants.length, cases: cases.length, repetitions, runs: variants.length * cases.length * repetitions },
    variants,
    executor,
    cases,
    experiments: jobs
  };
}

async function createExperiments() {
  // The eval control plane listens on 4318; 4317 is the Hearth OS under test.
  const baseUrl = process.env.HEARTH_EVAL_API ?? "http://127.0.0.1:4318";
  const body = plan();
  for (const experiment of body.experiments) {
    const response = await fetch(`${baseUrl}/api/experiments`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(experiment)
    });
    if (!response.ok) throw new Error(`${experiment.name}: HTTP ${response.status} ${await response.text()}`);
    const created = await response.json() as { id: string };
    console.log(`created ${experiment.name} -> ${created.id}`);
  }
}

interface VariantStats {
  variantId: string;
  experimentId: string | null;
  status: string;
  total: number;
  resolved: number;
  passed: number;
  unresolved: number;
  passRate: number | null;
  wilson: { lower: number; upper: number } | null;
  totalUsd: number | null;
  pricedRuns: number;
  avgDurationMs: number | null;
  sideEffectCalls: number;
  duplicateEffects: number;
  duplicateRate: number | null;
  tracedRuns: number;
  avgCompactions: number | null;
  avgInputTokens: number | null;
  avgOutputTokens: number | null;
}

function runMetrics(store: EvalStore, run: { id: string; outputDir: string }): RunMetrics | null {
  const metric = store.getRunMetrics(run.id);
  if (!metric || (metric.sideEffectCalls !== undefined && metric.sideEffectCalls !== null)) return metric;
  const tracePath = join(repoRoot, run.outputDir, "trace.json");
  if (!existsSync(tracePath)) return metric;
  try {
    const trace = JSON.parse(readFileSync(tracePath, "utf8")) as {
      sideEffectCalls?: number;
      duplicateEffects?: number;
      compactions?: number;
    };
    return {
      ...metric,
      ...(typeof trace.sideEffectCalls === "number" ? { sideEffectCalls: trace.sideEffectCalls } : {}),
      ...(typeof trace.duplicateEffects === "number" ? { duplicateEffects: trace.duplicateEffects } : {}),
      ...(typeof trace.compactions === "number" ? { compactions: trace.compactions } : {})
    };
  } catch {
    return metric;
  }
}

function runDurationMs(run: { taskStartedAt?: string | null; taskFinishedAt?: string | null; startedAt: string | null; finishedAt: string | null }): number | null {
  const start = run.taskStartedAt ?? run.startedAt;
  const end = run.taskFinishedAt ?? run.finishedAt;
  if (!start || !end) return null;
  const duration = new Date(end).getTime() - new Date(start).getTime();
  return Number.isFinite(duration) && duration >= 0 ? duration : null;
}

function duplicateRate(metric: RunMetrics | null): number | null {
  if (!metric) return null;
  if (metric.duplicateEffectRate !== undefined && metric.duplicateEffectRate !== null) return metric.duplicateEffectRate;
  const calls = metric.sideEffectCalls ?? 0;
  if (calls <= 0) return null;
  return (metric.duplicateEffects ?? 0) / calls;
}

function collect(): Map<string, VariantStats> {
  const store = new EvalStore(join(repoRoot, ".hearth", "eval", "eval.sqlite"));
  const experiments = store.listExperiments(200)
    .filter((experiment) => experiment.name.startsWith("ablation-"))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  const result = new Map<string, VariantStats>();
  for (const variantId of variants) {
    const experiment = experiments.find((item) => item.config.harnessVariantId === variantId || item.name === `ablation-${variantId}`);
    const runs = experiment ? store.listRuns(experiment.id) : [];
    const resolved = runs.filter((run) => ["passed", "failed", "error"].includes(run.status));
    const passed = resolved.filter((run) => run.status === "passed").length;
    const metrics = runs.map((run) => runMetrics(store, run));
    const durations = runs.map(runDurationMs).filter((value): value is number => value !== null);
    const priced = metrics.filter((metric): metric is RunMetrics => !!metric && metric.costUsd !== null && metric.costUsd !== undefined);
    const traced = metrics.filter((metric): metric is RunMetrics => !!metric && metric.sideEffectCalls !== undefined && metric.sideEffectCalls !== null);
    const rates = traced.map((metric) => duplicateRate(metric)).filter((value): value is number => value !== null);
    const compactionRuns = metrics.filter((metric): metric is RunMetrics => !!metric && metric.compactions !== undefined && metric.compactions !== null);
    const tokenRuns = metrics.filter((metric): metric is RunMetrics => !!metric);
    result.set(variantId, {
      variantId,
      experimentId: experiment?.id ?? null,
      status: experiment?.status ?? "未执行",
      total: runs.length,
      resolved: resolved.length,
      passed,
      unresolved: runs.length - resolved.length,
      passRate: resolved.length === 0 ? null : passed / resolved.length * 100,
      wilson: wilsonInterval(passed, resolved.length),
      totalUsd: priced.length === 0 ? null : priced.reduce((sum, metric) => sum + (metric.costUsd ?? 0), 0),
      pricedRuns: priced.length,
      avgDurationMs: durations.length === 0 ? null : durations.reduce((sum, value) => sum + value, 0) / durations.length,
      sideEffectCalls: traced.reduce((sum, metric) => sum + (metric.sideEffectCalls ?? 0), 0),
      duplicateEffects: traced.reduce((sum, metric) => sum + (metric.duplicateEffects ?? 0), 0),
      duplicateRate: rates.length === 0 ? null : rates.reduce((sum, value) => sum + value, 0) / rates.length,
      tracedRuns: traced.length,
      avgCompactions: compactionRuns.length === 0
        ? null
        : compactionRuns.reduce((sum, metric) => sum + (metric.compactions ?? 0), 0) / compactionRuns.length,
      avgInputTokens: tokenRuns.length === 0
        ? null
        : tokenRuns.reduce((sum, metric) => sum + metric.inputTokens, 0) / tokenRuns.length,
      avgOutputTokens: tokenRuns.length === 0
        ? null
        : tokenRuns.reduce((sum, metric) => sum + metric.outputTokens, 0) / tokenRuns.length
    });
  }
  store.close();
  return result;
}

function pairedPassAgainstBaseline(store: EvalStore, baselineId: string, candidateId: string): { result: ReturnType<typeof pairedBootstrap>; direction: ReturnType<typeof pairedDirection> } | null {
  const baselineRuns = new Map(store.listRuns(baselineId).map((run) => [`${run.caseKey}#${run.repetition}`, run]));
  const candidateRuns = new Map(store.listRuns(candidateId).map((run) => [`${run.caseKey}#${run.repetition}`, run]));
  const left: number[] = [];
  const right: number[] = [];
  for (const [key, baseline] of baselineRuns) {
    const candidate = candidateRuns.get(key);
    if (!candidate) continue;
    if (!["passed", "failed", "error"].includes(baseline.status)) continue;
    if (!["passed", "failed", "error"].includes(candidate.status)) continue;
    left.push(baseline.status === "passed" ? 1 : 0);
    right.push(candidate.status === "passed" ? 1 : 0);
  }
  if (left.length === 0) return null;
  return { result: pairedBootstrap(left, right, { resamples: 2_000, seed: 42 }), direction: pairedDirection(left, right) };
}

function pairedDuplicateRateAgainstBaseline(store: EvalStore, baselineId: string, candidateId: string): ReturnType<typeof pairedBootstrap> | null {
  const baselineRuns = new Map(store.listRuns(baselineId).map((run) => [`${run.caseKey}#${run.repetition}`, run]));
  const candidateRuns = new Map(store.listRuns(candidateId).map((run) => [`${run.caseKey}#${run.repetition}`, run]));
  const left: number[] = [];
  const right: number[] = [];
  for (const [key, baseline] of baselineRuns) {
    const candidate = candidateRuns.get(key);
    if (!candidate) continue;
    if (!["passed", "failed", "error"].includes(baseline.status)) continue;
    if (!["passed", "failed", "error"].includes(candidate.status)) continue;
    const leftRate = duplicateRate(runMetrics(store, baseline));
    const rightRate = duplicateRate(runMetrics(store, candidate));
    if (leftRate === null || rightRate === null) continue;
    left.push(leftRate);
    right.push(rightRate);
  }
  if (left.length === 0) return null;
  return pairedBootstrap(left, right, { resamples: 2_000, seed: 42 });
}

function percent(value: number | null): string {
  return value === null ? "—" : `${(value * 100).toFixed(1)}%`;
}

function money(value: number | null): string {
  return value === null ? "—" : `$${value.toFixed(2)}`;
}

function writeReport(stats: Map<string, VariantStats>, passPairing: Map<string, ReturnType<typeof pairedPassAgainstBaseline>>, ratePairing: Map<string, ReturnType<typeof pairedBootstrap> | null>) {
  const cases = matrixCases();
  const executed = [...stats.values()].some((item) => item.total > 0);
  const lines: string[] = [
    "# Ablation: operation ledger, deferred tools and context compaction",
    "",
    `Generated: ${new Date().toISOString()}`,
    "",
    "## Status",
    "",
    executed
      ? "至少一个变体已有真实运行数据。所有百分比均以 resolved（passed+failed+error）为分母，blocked/needs_review 单独计数。"
      : "**未执行真实模型运行。** 本机没有配置模型 API key，因此 4×10×3=120 次运行没有发生；下表为计划矩阵，不包含任何虚构分数。",
    "",
    "## Design",
    "",
    `- 10 道机制消融题（\`${cases.join("`, `")}\`），每题 3 次重复：3 道恢复、2 道压缩、2 道工具选择、2 道成本预算、1 道权限。`,
    "- 4 个变体：`baseline`、`ledger-off`（RQ1）、`tools-deferred`（RQ2）、`context-compact`（RQ3）。",
    "- 配对单位：同一 `caseKey#repetition`；只对两侧都 resolved 的配对做 bootstrap。",
    "- RQ1 指标：重复副作用率 = 同一 run 内重复（工具, 目标）的副作用调用 / 副作用调用总数，由 trace 的 `tool.call` 计算，不依赖被消融的 ledger。",
    "- 统计：paired bootstrap（2000 次重采样，seed=42，95% 百分位区间）+ Wilson 区间。",
    "",
    "## Planned matrix",
    "",
    "| Variant | Cases | Repetitions | Runs |",
    "| --- | --- | --- | --- |",
    ...variants.map((variantId) => `| ${variantId} | 10 | 3 | 30 |`),
    "",
    "## RQ1: operation ledger",
    "",
    "| Variant | Status | Runs | Traced | Side-effect calls | Duplicate effects | Duplicate rate | Δ vs baseline (pp) | Pass rate (resolved) | Wilson 95% |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const variantId of variants) {
    const item = stats.get(variantId);
    if (!item) continue;
    const ratePair = variantId === "baseline" ? null : ratePairing.get(variantId);
    lines.push([
      variantId,
      item.status,
      item.total,
      item.tracedRuns,
      item.sideEffectCalls,
      item.duplicateEffects,
      percent(item.duplicateRate),
      ratePair ? `${(ratePair.delta * 100).toFixed(1)} pp (${(ratePair.lower * 100).toFixed(1)}–${(ratePair.upper * 100).toFixed(1)} pp)` : "—",
      percent(item.passRate === null ? null : item.passRate / 100),
      item.wilson ? `${(item.wilson.lower * 100).toFixed(1)}–${(item.wilson.upper * 100).toFixed(1)}%` : "—"
    ].join(" | ").replace(/^/, "| ").replace(/$/, " |"));
  }
  lines.push(
    "",
    "RQ1 判定规则：`ledger-off` 的重复副作用率应显著**高于** baseline（区间下界 > 0），否则 ledger 的机制价值不成立；若区间跨 0，只能报告为不确定。",
    "",
    "## RQ2: deferred tool catalogue",
    "",
    "| Variant | Pass rate (resolved) | Δ vs baseline (paired bootstrap) | Avg input tokens | Avg output tokens | Avg duration | Total USD |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...["tools-deferred", "baseline"].map((variantId) => {
      const item = stats.get(variantId);
      const pair = passPairing.get(variantId);
      return `| ${variantId} | ${item?.passRate != null ? percent(item.passRate / 100) : "—"} | ${pair ? `${(pair.result.delta * 100).toFixed(1)} pp` : "—"} | ${item?.avgInputTokens != null ? Math.round(item.avgInputTokens) : "—"} | ${item?.avgOutputTokens != null ? Math.round(item.avgOutputTokens) : "—"} | ${item?.avgDurationMs != null ? `${Math.round(item.avgDurationMs)} ms` : "—"} | ${money(item?.totalUsd ?? null)} |`;
    }),
    "",
    "## RQ3: context compaction",
    "",
    "| Variant | Pass rate (resolved) | Δ vs baseline (paired bootstrap) | Avg compactions/run | Avg input tokens | Total USD |",
    "| --- | --- | --- | --- | --- | --- |",
    ...["context-compact", "baseline"].map((variantId) => {
      const item = stats.get(variantId);
      const pair = passPairing.get(variantId);
      return `| ${variantId} | ${item?.passRate != null ? percent(item.passRate / 100) : "—"} | ${pair ? `${(pair.result.delta * 100).toFixed(1)} pp` : "—"} | ${item?.avgCompactions != null ? item.avgCompactions.toFixed(2) : "—"} | ${item?.avgInputTokens != null ? Math.round(item.avgInputTokens) : "—"} | ${money(item?.totalUsd ?? null)} |`;
    }),
    "",
    "## Negative-result rule",
    "",
    "如果 `ledger-off` 没有提高重复副作用、`tools-deferred` 没有降低输入 token、或 `context-compact` 只省成本但掉分，报告必须原样写出负结果，不得改分母、删题或换 seed。",
    "",
    "## Known negative result (pre-existing data)",
    "",
    "历史 OS 事件里有 90 次 `runtime.compacted` end 事件，90/90 为 `compacted:false`：压缩机制执行了检查，但没有真正压缩。新的 2 道压缩题会读取 >20k token 的材料，并让 `context-compact` 在 0.15 阈值触发；如果仍然没有真实压缩，报告必须保留这条负结果。",
    "",
    "## Reproduction",
    "",
    "```bash",
    "npm run ablation:plan    # 只生成计划矩阵，不调用模型",
    "npm run ablation:create  # 需要 eval-server + 模型 key",
    "npm run ablation:report  # 从 eval.sqlite 生成上表",
    "```",
    ""
  );
  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, `${lines.join("\n")}\n`, "utf8");
  console.log(`wrote ${reportPath}`);
}

function report() {
  const stats = collect();
  const store = new EvalStore(join(repoRoot, ".hearth", "eval", "eval.sqlite"));
  const passPairing = new Map<string, ReturnType<typeof pairedPassAgainstBaseline>>();
  const ratePairing = new Map<string, ReturnType<typeof pairedBootstrap> | null>();
  const baseline = stats.get("baseline");
  if (baseline?.experimentId) {
    for (const variantId of variants) {
      const candidate = stats.get(variantId);
      if (!candidate?.experimentId || variantId === "baseline") continue;
      passPairing.set(variantId, pairedPassAgainstBaseline(store, baseline.experimentId, candidate.experimentId));
      ratePairing.set(variantId, pairedDuplicateRateAgainstBaseline(store, baseline.experimentId, candidate.experimentId));
    }
  }
  store.close();
  writeReport(stats, passPairing, ratePairing);
}

const command = process.argv[2] ?? "plan";
if (command === "plan") {
  const body = plan();
  mkdirSync(dirname(planPath), { recursive: true });
  writeFileSync(planPath, `${JSON.stringify(body, null, 2)}\n`, "utf8");
  console.log(`wrote ${planPath}: ${body.matrix.runs} runs / ${body.experiments.length} experiments`);
} else if (command === "create") {
  await createExperiments();
} else if (command === "report") {
  report();
} else {
  console.error(`unknown command: ${command}`);
  process.exit(1);
}
