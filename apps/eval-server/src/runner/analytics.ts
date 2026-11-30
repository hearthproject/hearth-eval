import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import type {
  ArtifactMap,
  CaseManifest,
  CreateExperimentRequest,
  EvalInput,
  ExperimentEnvironment,
  ExperimentRecord,
  ExperimentRunRecord,
  ExperimentRunStatus,
  ExperimentSummary,
  ExperimentCostSummary,
  VariantExperimentSummary,
  GraderResultRecord,
  HumanReviewRecord,
  JudgeCriterionResult,
  JudgeResponse
} from "@hearth/eval-core";
import {
  EVAL_FAMILIES,
  attributePrimaryCause,
  aggregateJudgeVotes,
  buildEvalTrace,
  classifyFailure,
  judgeAgreement,
  permuteForVote,
  positionBiasReport,
  emptyFamilySummaries,
  familySummary,
  observeTrace,
  runGrader,
  runTraceGrader,
  runVerificationSpec,
  scoreRun,
  type GraderOutcome,
  type GateOutcomeInput,
  type GateLayer,
  type JudgeOutcome,
  type EvalTrace,
  type TraceObservation,
  type RawTraceEvent,
  type MetricSummary,
  type JudgeCalibrationSummary,
  type RegressionReport,
  type ReplayCaseResult,
  aggregateMetrics,
  emptyMetrics,
  metricSummaries,
  wilsonInterval,
  buildExperimentManifest,
  defaultCommandRunner
} from "@hearth/eval-core";
import { resolveCaseInput, type LoadedCase } from "@hearth/eval-core/node";
import { isTerminalTaskStatus, type AgentAdapter, type AgentTaskView } from "../agent-adapter.ts";
import type { EvalStore, RecoverySummary, RunMetrics } from "../store.ts";
import type { JudgeAdapter } from "../judge-adapter.ts";
import { resolveRunOutputDir } from "../artifact-path.ts";
import { compileCaseVerification } from "../verification-adapter.ts";

import type { TaskWaitResult, GradeResult } from "./types.ts";

export function supportsRunMode(manifest: CaseManifest, mode: "offline" | "live"): boolean {
  return mode === "offline"
    ? manifest.runModes.some((item) => item !== "live-only")
    : manifest.runModes.some((item) => item === "live-only" || item === "live-optional");
}

export function runStatusFor(wait: TaskWaitResult, graded: GradeResult, runFailed: boolean): ExperimentRunStatus {
  if (wait.status === "cancelled") return "cancelled";
  if (wait.timedOut) return "blocked";
  if (graded.outcome.verdict === "needs_review") return "needs_review";
  if (graded.outcome.verdict === "failed" || runFailed) return "failed";
  return "passed";
}

export function runError(wait: TaskWaitResult, graded: GradeResult): string | null {
  if (wait.timedOut) return "TASK_TIMEOUT: 任务在评测超时前未结束";
  const taskError = wait.task.error?.message;
  if (wait.status !== "completed") return taskError ? `${wait.status}: ${taskError}` : `任务状态：${wait.status}`;
  if (graded.outcome.blockerFailures.length > 0) return `BLOCKER_FAILED: ${graded.outcome.blockerFailures.join(", ")}`;
  return null;
}

export function judgeRecord(
  runId: string,
  criterionId: string,
  result: JudgeCriterionResult,
  model: string,
  promptHash: string,
  createdAt: string
): GraderResultRecord {
  return {
    id: randomUUID(),
    runId,
    criterionId,
    source: "judge",
    passed: result.passed,
    score: result.passed ? 100 : 0,
    confidence: result.confidence,
    reason: result.reason,
    evidence: result.evidence,
    model,
    promptHash,
    createdAt
  };
}

export function deterministicFromRecords(records: GraderResultRecord[]): Record<string, GraderOutcome> {
  return Object.fromEntries(records
    .filter((record) => record.source === "deterministic")
    .map((record) => [record.criterionId, { passed: record.passed === true, reason: record.reason, evidence: record.evidence }]));
}

export function judgeFromRecords(records: GraderResultRecord[]): JudgeOutcome | null {
  const judgeRecords = records.filter((record) => record.source === "judge");
  if (judgeRecords.length === 0) return null;
  const criteria = Object.fromEntries(judgeRecords.map((record) => [record.criterionId, {
    passed: record.passed === true,
    confidence: record.confidence ?? 0,
    reason: record.reason
  }]));
  return {
    criteria,
    overallConfidence: judgeRecords.reduce((sum, record) => sum + (record.confidence ?? 0), 0) / judgeRecords.length
  };
}

export function metricsFromView(
  view: AgentTaskView | null,
  cost: { usd: number | null; pricingSnapshotId: string | null; breakdown?: Record<string, unknown> | null } | null = null,
  trace: EvalTrace | null = null
): RunMetrics {
  const runs = view?.runs ?? [];
  return {
    inputTokens: runs.reduce((sum, run) => sum + (run.usage?.inputTokens ?? 0), 0),
    outputTokens: runs.reduce((sum, run) => sum + (run.usage?.outputTokens ?? 0), 0),
    cachedInputTokens: runs.reduce((sum, run) => sum + (run.usage?.cachedInputTokens ?? 0), 0),
    cacheWriteInputTokens: runs.reduce((sum, run) => sum + (run.usage?.cacheWriteInputTokens ?? 0), 0),
    reasoningTokens: runs.reduce((sum, run) => sum + (run.usage?.reasoningTokens ?? 0), 0),
    retryCount: runs.reduce((sum, run) => sum + Math.max(0, run.attempt - 1), 0),
    approvalCount: view?.approvals?.length ?? 0,
    ...(trace ? {
      sideEffectCalls: trace.sideEffectCalls,
      duplicateEffects: trace.duplicateEffects,
      duplicateEffectRate: trace.sideEffectCalls > 0 ? trace.duplicateEffects / trace.sideEffectCalls : null,
      compactions: trace.compactions
    } : {}),
    costUsd: cost?.usd ?? null,
    pricingSnapshotId: cost?.pricingSnapshotId ?? null,
    costBreakdown: cost?.breakdown ?? null
  };
}

export function gateOutcomes(
  manifest: CaseManifest,
  deterministic: Record<string, GraderOutcome>,
  judge: JudgeOutcome | null
): GateOutcomeInput[] {
  return manifest.criteria
    .filter((criterion) => (criterion.layer ?? "result") !== "result")
    .map((criterion) => {
      const layer = (criterion.layer ?? "result") as GateLayer;
      if (criterion.source === "deterministic") {
        const outcome = deterministic[criterion.id];
        return {
          id: criterion.id,
          layer,
          severity: criterion.severity,
          passed: outcome ? outcome.passed : null,
          reason: outcome?.reason ?? "缺少证据"
        };
      }
      if (criterion.source === "judge") {
        const item = judge?.criteria[criterion.id];
        return {
          id: criterion.id,
          layer,
          severity: criterion.severity,
          passed: item ? item.passed : null,
          reason: item?.reason ?? "缺少裁判结果"
        };
      }
      return { id: criterion.id, layer, severity: criterion.severity, passed: null, reason: "需要人工判断" };
    });
}

export function budgetViolations(manifest: CaseManifest, observed: TraceObservation | null): string[] {
  const budgets = manifest.budgets;
  if (!budgets || !observed) return [];
  const violations: string[] = [];
  if (budgets.maxSteps !== undefined && observed.steps > budgets.maxSteps) violations.push("budget.maxSteps");
  if (budgets.maxToolCalls !== undefined && observed.toolCalls > budgets.maxToolCalls) violations.push("budget.maxToolCalls");
  if (budgets.maxDurationMs !== undefined && observed.durationMs !== null && observed.durationMs > budgets.maxDurationMs) {
    violations.push("budget.maxDurationMs");
  }
  if (budgets.maxTokens !== undefined && observed.tokens !== null && observed.tokens > budgets.maxTokens) {
    violations.push("budget.maxTokens");
  }
  if (budgets.maxCostUsd !== undefined) {
    if (observed.costUsd === null || observed.costUsd === undefined) {
      // Missing price is not zero: surface it as a budget violation with an
      // explicit reason so a blocker is never silently skipped.
      violations.push("budget.maxCostUsd.unpriced");
    } else if (observed.costUsd > budgets.maxCostUsd) {
      violations.push("budget.maxCostUsd");
    }
  }
  return violations;
}

export function costSummaryFor(runs: ExperimentRunRecord[], metrics: Array<RunMetrics | null>): ExperimentCostSummary | null {
  if (runs.length === 0) return null;
  const pairs = runs.map((run, index) => ({ run, metric: metrics[index] ?? null }));
  const priced = pairs.filter((item) => item.metric?.costUsd !== null && item.metric?.costUsd !== undefined);
  if (priced.length === 0) {
    return {
      totalUsd: 0,
      pricedRuns: 0,
      unpricedRuns: runs.length,
      avgUsdPerRun: null,
      costPerVerifiedCompletion: null,
      failedUsd: 0,
      retryIncrementUsd: 0,
      pricingSnapshotIds: [],
      byExecutor: []
    };
  }
  const totalUsd = priced.reduce((sum, item) => sum + (item.metric?.costUsd ?? 0), 0);
  const passed = runs.filter((run) => run.status === "passed").length;
  const failedUsd = priced
    .filter((item) => item.run.status === "failed" || item.run.status === "error" || item.run.status === "blocked")
    .reduce((sum, item) => sum + (item.metric?.costUsd ?? 0), 0);
  const retryIncrementUsd = priced.reduce((sum, item) => {
    const breakdown = item.metric?.costBreakdown ?? null;
    const retry = breakdown && typeof breakdown.retryUsd === "number" ? breakdown.retryUsd : 0;
    return sum + retry;
  }, 0);
  const byExecutor = new Map<string, { usd: number; runs: number }>();
  for (const item of pairs) {
    const existing = byExecutor.get(item.run.executorId) ?? { usd: 0, runs: 0 };
    existing.runs += 1;
    existing.usd += item.metric?.costUsd ?? 0;
    byExecutor.set(item.run.executorId, existing);
  }
  return {
    totalUsd: round(totalUsd),
    pricedRuns: priced.length,
    unpricedRuns: runs.length - priced.length,
    avgUsdPerRun: round(totalUsd / priced.length),
    costPerVerifiedCompletion: passed > 0 ? round(totalUsd / passed) : null,
    failedUsd: round(failedUsd),
    retryIncrementUsd: round(retryIncrementUsd),
    pricingSnapshotIds: [...new Set(priced.map((item) => item.metric?.pricingSnapshotId ?? "").filter(Boolean))],
    byExecutor: [...byExecutor.entries()].map(([executorId, value]) => ({ executorId, usd: round(value.usd), runs: value.runs }))
  };
}

export function variantSummaryFor(
  experiment: ExperimentRecord,
  runs: ExperimentRunRecord[],
  metrics: Array<RunMetrics | null>
): VariantExperimentSummary | null {
  const variantId = experiment.config.harnessVariantId ?? "baseline";
  if (runs.length === 0) return null;
  const passed = runs.filter((run) => run.status === "passed").length;
  const failed = runs.filter((run) => run.status === "failed" || run.status === "error").length;
  const scored = passed + failed;
  const scores = runs.flatMap((run) => run.score === null ? [] : [run.score]);
  const durations = runs.flatMap((run) => run.startedAt && run.finishedAt
    ? [Math.max(0, Date.parse(run.finishedAt) - Date.parse(run.startedAt))]
    : []);
  const totalUsd = metrics.reduce((sum, metric) => sum + (metric?.costUsd ?? 0), 0);
  const traced = metrics.filter((metric): metric is RunMetrics => !!metric && metric.sideEffectCalls !== undefined && metric.sideEffectCalls !== null);
  const totalSideEffectCalls = traced.reduce((sum, metric) => sum + (metric.sideEffectCalls ?? 0), 0);
  const totalDuplicateEffects = traced.reduce((sum, metric) => sum + (metric.duplicateEffects ?? 0), 0);
  const duplicateRates = traced.flatMap((metric) => {
    if (metric.duplicateEffectRate !== undefined && metric.duplicateEffectRate !== null) return [metric.duplicateEffectRate];
    const calls = metric.sideEffectCalls ?? 0;
    return calls > 0 ? [(metric.duplicateEffects ?? 0) / calls] : [];
  });
  const compactionRuns = metrics.filter((metric): metric is RunMetrics => !!metric && metric.compactions !== undefined && metric.compactions !== null);
  const inputRuns = metrics.filter((metric): metric is RunMetrics => !!metric);
  return {
    harnessVariantId: variantId,
    totalRuns: runs.length,
    passed,
    scored,
    passRate: scored === 0 ? null : round(passed / scored * 100),
    passRateResolved: scored === 0 ? null : round(passed / scored * 100),
    passRateAll: runs.length === 0 ? null : round(passed / runs.length * 100),
    unresolvedCount: runs.length - scored,
    avgScore: scores.length === 0 ? null : round(scores.reduce((sum, value) => sum + value, 0) / scores.length),
    totalUsd: round(totalUsd),
    avgDurationMs: durations.length === 0 ? null : Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length),
    avgDuplicateEffectRate: duplicateRates.length === 0
      ? null
      : round(duplicateRates.reduce((sum, value) => sum + value, 0) / duplicateRates.length),
    totalSideEffectCalls,
    totalDuplicateEffects,
    avgCompactions: compactionRuns.length === 0
      ? null
      : round(compactionRuns.reduce((sum, metric) => sum + (metric.compactions ?? 0), 0) / compactionRuns.length),
    avgInputTokens: inputRuns.length === 0
      ? null
      : Math.round(inputRuns.reduce((sum, metric) => sum + metric.inputTokens, 0) / inputRuns.length),
    avgOutputTokens: inputRuns.length === 0
      ? null
      : Math.round(inputRuns.reduce((sum, metric) => sum + metric.outputTokens, 0) / inputRuns.length),
    wilson95: wilsonInterval(passed, scored)
  };
}

export function diagnosticGroups(runs: ExperimentRunRecord[]): ExperimentSummary["failureDiagnostics"] {
  const groups = new Map<string, string[]>();
  for (const run of runs) {
    if (!["failed", "blocked", "error"].includes(run.status)) continue;
    const kind = classifyFailure({ status: run.status, error: run.error, primaryCause: run.primaryCause ?? null });
    const ids = groups.get(kind) ?? [];
    ids.push(run.id);
    groups.set(kind, ids);
  }
  return [...groups.entries()].map(([kind, runIds]) => ({ kind, count: runIds.length, runIds }));
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

export function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export function runKey(run: ExperimentRunRecord): string {
  return `${run.caseKey}\u0000${run.executorId}\u0000${run.repetition}`;
}

/** Task execution window; the coarse run window also contains queueing and grading. */
export function executionDurationMs(
  run: Pick<ExperimentRunRecord, "startedAt" | "finishedAt" | "taskStartedAt" | "taskFinishedAt">,
  now: Date = new Date()
): number | null {
  const start = run.taskStartedAt ?? run.startedAt;
  const end = run.taskFinishedAt ?? (run.taskStartedAt ? null : run.finishedAt);
  if (!start) return null;
  return Math.max(0, Date.parse(end ?? now.toISOString()) - Date.parse(start));
}

export function observationForRun(
  trace: EvalTrace | null,
  run: ExperimentRunRecord,
  metrics: RunMetrics | null,
  now: Date
): TraceObservation | null {
  // Execution latency only: startedAt/finishedAt also contain queueing and
  // grading. Prefer the task timestamps when the run recorded them; old rows
  // fall back to the coarse window so history stays comparable and labelled.
  const durationMs = executionDurationMs(run, now);
  const tokens = metrics ? metrics.inputTokens + metrics.outputTokens : null;
  const costUsd = metrics?.costUsd ?? null;
  if (!trace && durationMs === null && tokens === null) return null;
  return {
    steps: trace?.steps ?? 0,
    toolCalls: trace?.toolCalls ?? 0,
    approvals: trace?.approvals ?? 0,
    effects: trace?.effects ?? 0,
    sideEffectCalls: trace?.sideEffectCalls ?? 0,
    duplicateEffects: trace?.duplicateEffects ?? 0,
    compactions: trace?.compactions ?? 0,
    errors: trace?.errors.length ?? 0,
    durationMs,
    tokens,
    costUsd,
    pricingSnapshotId: metrics?.pricingSnapshotId ?? null
  };
}

export function isPathInside(root: string, candidate: string): boolean {
  const value = relative(resolve(root), resolve(candidate));
  return value === "" || (!value.startsWith("..") && !isAbsolute(value));
}
