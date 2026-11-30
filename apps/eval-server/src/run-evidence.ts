import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type {
  ArtifactMap,
  CaseManifest,
  EvalTrace,
  ExperimentRecord,
  ExperimentRunRecord,
  GraderResultRecord,
  ScoringOutcome
} from "@hearth/eval-core";
import type { RunMetrics } from "./store.ts";
import type { AgentTaskView } from "./agent-adapter.ts";
import { resolveRunOutputDir } from "./artifact-path.ts";
import { isPathInside } from "./runner/analytics.ts";
import type { TaskWaitResult } from "./runner/types.ts";

export interface RunEvidenceInput {
  repoRoot: string;
  artifactRoot: string;
  experiment: ExperimentRecord | null;
  run: ExperimentRunRecord;
  manifest: CaseManifest;
  artifacts: ArtifactMap;
  trace: EvalTrace | null;
  wait: TaskWaitResult;
  graderRecords: GraderResultRecord[];
  outcome: ScoringOutcome;
  metrics: RunMetrics;
  cost: { usd: number | null; pricingSnapshotId: string | null; breakdown?: Record<string, unknown> | null } | null;
  generatedAt: string;
}

export interface RunEvidencePaths {
  directory: string;
  files: string[];
}

/**
 * Persist the five evidence files every eval run must leave behind. The
 * directory is the same artifact workspace the case wrote to, so relative paths
 * in manifest.json stay meaningful after the experiment is archived.
 */
export function writeRunEvidence(input: RunEvidenceInput): RunEvidencePaths {
  const directory = resolveRunOutputDir(input.repoRoot, input.artifactRoot, input.run.outputDir);
  if (!isPathInside(input.artifactRoot, directory)) {
    throw new Error(`证据目录越界：${directory}`);
  }
  mkdirSync(directory, { recursive: true });

  const artifacts = Object.entries(input.artifacts).map(([path, item]) => ({
    path,
    bytes: item.bytes,
    mimeType: item.mimeType ?? null,
    sha256: createHash("sha256").update(item.text).digest("hex")
  }));

  const manifest = {
    schemaVersion: 1,
    generatedAt: input.generatedAt,
    experiment: input.experiment
      ? {
        id: input.experiment.id,
        name: input.experiment.name,
        status: input.experiment.status,
        harnessVariantId: input.experiment.config.harnessVariantId ?? "baseline",
        runMode: input.experiment.config.runMode
      }
      : null,
    run: {
      id: input.run.id,
      caseKey: input.run.caseKey,
      caseVersion: input.run.caseVersion,
      caseContentHash: input.run.caseContentHash,
      executorId: input.run.executorId,
      repetition: input.run.repetition,
      attempt: input.run.attempt,
      status: input.run.status,
      outputDir: input.run.outputDir,
      hearthTaskId: input.run.hearthTaskId
    },
    case: {
      id: input.manifest.id,
      title: input.manifest.title,
      family: input.manifest.family,
      difficulty: input.manifest.difficulty,
      tags: input.manifest.tags,
      timeoutMs: input.manifest.timeoutMs,
      expectedOutputs: input.manifest.expectedOutputs
    },
    task: {
      status: input.wait.status,
      timedOut: input.wait.timedOut,
      error: input.wait.task.error ?? null,
      nextAction: input.wait.task.nextAction ?? null
    },
    timings: {
      queuedAt: input.run.queuedAt ?? input.run.createdAt,
      taskStartedAt: input.run.taskStartedAt ?? null,
      taskFinishedAt: input.run.taskFinishedAt ?? null,
      gradedAt: input.run.gradedAt ?? input.generatedAt,
      stageStartedAt: input.run.startedAt,
      stageFinishedAt: input.run.finishedAt
    },
    usage: {
      inputTokens: input.metrics.inputTokens,
      outputTokens: input.metrics.outputTokens,
      cachedInputTokens: input.metrics.cachedInputTokens ?? 0,
      cacheWriteInputTokens: input.metrics.cacheWriteInputTokens ?? 0,
      reasoningTokens: input.metrics.reasoningTokens ?? 0,
      retryCount: input.metrics.retryCount,
      approvalCount: input.metrics.approvalCount
    },
    cost: {
      usd: input.cost?.usd ?? input.metrics.costUsd ?? null,
      pricingSnapshotId: input.cost?.pricingSnapshotId ?? input.metrics.pricingSnapshotId ?? null,
      breakdown: input.cost?.breakdown ?? input.metrics.costBreakdown ?? null
    },
    outcome: {
      verdict: input.outcome.verdict,
      score: input.outcome.score,
      objectiveScore: input.outcome.objectiveScore,
      judgeScore: input.outcome.judgeScore,
      humanScore: input.outcome.humanScore,
      blockerFailures: input.outcome.blockerFailures,
      gateWarnings: input.outcome.gateWarnings,
      reviewReasons: input.outcome.reviewReasons
    },
    artifacts
  };
  writeFileSync(join(directory, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  writeFileSync(join(directory, "trace.json"), `${JSON.stringify(input.trace, null, 2)}\n`, "utf8");
  writeFileSync(join(directory, "graders.json"), `${JSON.stringify({
    runId: input.run.id,
    generatedAt: input.generatedAt,
    deterministic: input.graderRecords.filter((record) => record.source === "deterministic"),
    judge: input.graderRecords.filter((record) => record.source === "judge"),
    human: input.graderRecords.filter((record) => record.source === "human"),
    outcome: input.outcome
  }, null, 2)}\n`, "utf8");

  writeFileSync(join(directory, "stdout.log"), renderStdout(input.trace, input.wait.view), "utf8");
  writeFileSync(join(directory, "stderr.log"), renderStderr(input.trace, input.wait), "utf8");
  return { directory, files: ["manifest.json", "trace.json", "graders.json", "stdout.log", "stderr.log"] };
}

function renderStdout(trace: EvalTrace | null, view: AgentTaskView | null): string {
  const lines: string[] = [`# run transcript (stdout stream), events=${trace?.events.length ?? view?.events?.length ?? 0}`];
  const events = trace?.events ?? (view?.events as Array<{ seq?: number; type?: string; createdAt?: string; payload?: unknown }> | undefined) ?? [];
  for (const event of events) {
    const record = event as { seq?: number; type?: string; createdAt?: string; payload?: unknown };
    const payload = record.payload && typeof record.payload === "object" ? record.payload as Record<string, unknown> : {};
    if (typeof payload.stream === "string" && payload.stream === "stderr") continue;
    if (!["tool.output", "tool.result", "runtime.log", "run.output", "tool.stdout"].includes(String(record.type ?? ""))) continue;
    const text = typeof payload.text === "string"
      ? payload.text
      : typeof payload.output === "string"
        ? payload.output
        : JSON.stringify(payload);
    lines.push(`[${record.createdAt ?? ""}] #${record.seq ?? ""} ${record.type}: ${text}`);
  }
  if (lines.length === 1) lines.push("(no tool stdout captured; see trace.json for the event timeline)");
  return `${lines.join("\n")}\n`;
}

function renderStderr(trace: EvalTrace | null, wait: TaskWaitResult): string {
  const lines: string[] = ["# run transcript (stderr stream)"];
  for (const error of trace?.errors ?? []) {
    lines.push(`[#${error.seq}] ${error.message}`);
  }
  if (wait.task.error?.message) lines.push(`[task:${wait.status}] ${wait.task.error.message}`);
  if (wait.timedOut) lines.push("[task] TASK_TIMEOUT: 任务在评测超时前未结束");
  if (lines.length === 1) lines.push("(no stderr captured)");
  return `${lines.join("\n")}\n`;
}
