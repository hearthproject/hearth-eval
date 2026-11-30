import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCaseCatalog } from "@hearth/eval-core/node";
import { pairedBootstrap, pairedDirection, wilsonInterval } from "@hearth/eval-core";
import { EvalStore } from "./store.ts";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const reportPath = join(repoRoot, "docs", "reports", "ablation.md");
const planPath = join(repoRoot, "docs", "reports", "ablation-plan.json");
const variants = ["baseline", "ledger-off", "long-horizon", "context-compact"];
const executor = process.env.ABLATION_EXECUTOR ?? "native";
const repetitions = 3;
const maxConcurrency = 2;

function longCases(): string[] {
  const loaded = loadCaseCatalog(repoRoot, "eval/catalog/v2/cases");
  if (loaded.issues.length > 0) throw new Error(JSON.stringify(loaded.issues.slice(0, 3)));
  return loaded.cases
    .filter((item) => item.manifest.tags.includes("long-horizon"))
    .map((item) => item.manifest.id)
    .sort();
}

function plan() {
  const cases = longCases();
  if (cases.length !== 10) throw new Error(`期望 10 道长程题，实际 ${cases.length}`);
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
}

function runDurationMs(run: { taskStartedAt?: string | null; taskFinishedAt?: string | null; startedAt: string | null; finishedAt: string | null }): number | null {
  const start = run.taskStartedAt ?? run.startedAt;
  const end = run.taskFinishedAt ?? run.finishedAt;
  if (!start || !end) return null;
  const duration = new Date(end).getTime() - new Date(start).getTime();
  return Number.isFinite(duration) && duration >= 0 ? duration : null;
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
    const metrics = runs.map((run) => store.getRunMetrics(run.id)).filter((metric) => metric !== null);
    const durations = runs.map(runDurationMs).filter((value): value is number => value !== null);
    const priced = metrics.filter((metric) => metric.costUsd !== null);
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
      avgDurationMs: durations.length === 0 ? null : durations.reduce((sum, value) => sum + value, 0) / durations.length
    });
  }
  store.close();
  return result;
}

function pairedAgainstBaseline(store: EvalStore, baselineId: string, candidateId: string): { result: ReturnType<typeof pairedBootstrap>; direction: ReturnType<typeof pairedDirection> } | null {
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

function percent(value: number | null): string {
  return value === null ? "—" : `${value.toFixed(1)}%`;
}

function writeReport(stats: Map<string, VariantStats>, pairing: Map<string, ReturnType<typeof pairedAgainstBaseline>>) {
  const cases = longCases();
  const executed = [...stats.values()].some((item) => item.total > 0);
  const lines: string[] = [
    "# Ablation: operation ledger, long-horizon profile and context compaction",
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
    `- 10 道长程题（\`${cases.join("`, `")}\`），每题 3 次重复。`,
    "- 4 个变体：`baseline`、`ledger-off`、`long-horizon`、`context-compact`。",
    "- 配对单位：同一 `caseKey#repetition`；只对两侧都 resolved 的配对做 bootstrap。",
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
    "| Variant | Status | Runs | Resolved | Passed | Pass rate (resolved) | Unresolved | Wilson 95% | Δ vs baseline | Improved/Worsened |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const variantId of variants) {
    const item = stats.get(variantId);
    if (!item) continue;
    const pair = variantId === "baseline" ? null : pairing.get(variantId);
    lines.push([
      variantId,
      item.status,
      item.total,
      item.resolved,
      item.passed,
      percent(item.passRate),
      item.unresolved,
      item.wilson ? `${(item.wilson.lower * 100).toFixed(1)}–${(item.wilson.upper * 100).toFixed(1)}%` : "—",
      pair ? `${(pair.result.delta * 100).toFixed(1)} pp (${(pair.result.lower * 100).toFixed(1)}–${(pair.result.upper * 100).toFixed(1)} pp)` : "—",
      pair ? `${pair.direction.improved}/${pair.direction.worsened}` : "—"
    ].join(" | ").replace(/^/, "| ").replace(/$/, " |"));
  }
  lines.push(
    "",
    "RQ1 判定规则：`ledger-off` 相对 baseline 的重复副作用率必须显著更低，否则机制不成立；若区间跨 0，只能报告为不确定。",
    "",
    "## RQ2 / RQ3: long-horizon profile and context compaction",
    "",
    "| Variant | Pass rate (resolved) | Δ vs baseline (paired bootstrap) | Avg duration | Total USD |",
    "| --- | --- | --- | --- | --- |",
    ...variants.filter((variantId) => variantId !== "baseline").map((variantId) => {
      const item = stats.get(variantId);
      const pair = pairing.get(variantId);
      return `| ${variantId} | ${percent(item?.passRate ?? null)} | ${pair ? `${(pair.result.delta * 100).toFixed(1)} pp` : "—"} | ${item?.avgDurationMs != null ? `${Math.round(item.avgDurationMs)} ms` : "—"} | ${item?.totalUsd != null ? `$${item.totalUsd.toFixed(2)} (${item.pricedRuns} priced)` : "—"} |`;
    }),
    "",
    "## Negative-result rule",
    "",
    "如果 `ledger-off` 没有降低重复副作用、`long-horizon` 没有提升长程完成率、或 `context-compact` 只省成本但掉分，报告必须原样写出负结果，不得改分母、删题或换 seed。",
    "",
    "## Known negative result (pre-existing data)",
    "",
    "历史 OS 事件里有 90 次 `runtime.compacted` end 事件，90/90 为 `compacted:false`：压缩机制执行了检查，但没有真正压缩。这是已存在的负结果，不能用“压缩省了 X%”对外表述；需要先用 >20k token 的 LONG 题触发真实压缩，再评估收益。",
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
  const pairing = new Map<string, ReturnType<typeof pairedAgainstBaseline>>();
  const baseline = stats.get("baseline");
  if (baseline?.experimentId) {
    for (const variantId of variants) {
      const candidate = stats.get(variantId);
      if (!candidate?.experimentId || variantId === "baseline") continue;
      pairing.set(variantId, pairedAgainstBaseline(store, baseline.experimentId, candidate.experimentId));
    }
  }
  store.close();
  writeReport(stats, pairing);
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
