import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import type {
  BenchmarkDataset,
  BenchmarkImportResult,
  BenchmarkPricing,
  BenchmarkRun,
  BenchmarkRunSummary,
  BenchmarkTrial,
  BenchmarkTrialStatus
} from "@hearth/eval-core";
import { summarizeBenchmarkTrials } from "@hearth/eval-core";
import type { BenchmarkTaskInput } from "./benchmark-store.ts";
import type { EvalStore } from "./store.ts";

export interface ImportHearthReportOptions {
  store: EvalStore;
  reportPath: string;
  datasetName?: string | undefined;
  datasetVersion?: string | undefined;
  pricing?: BenchmarkPricing | undefined;
  passAtK?: number | undefined;
  dryRun?: boolean | undefined;
  now?: (() => Date) | undefined;
}

interface HearthTask {
  id: string;
  passed: boolean;
  durationMs?: number | undefined;
  attempts?: number | undefined;
  failureCategory?: string | undefined;
  usage?: { costUsd?: number | undefined; inputTokens?: number | undefined; outputTokens?: number | undefined } | undefined;
  error?: string | undefined;
}

function hashId(value: string, prefix: string): string {
  return `${prefix}_${createHash("sha256").update(value).digest("hex").slice(0, 20)}`;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function readTasks(report: Record<string, unknown>): HearthTask[] {
  const rows = Array.isArray(report.results) ? report.results : Array.isArray(report.tasks) ? report.tasks : [];
  return rows.map((row) => {
    const task = asRecord(row);
    if (!task || typeof task.id !== "string") throw new Error("Hearth report task is missing id");
    return {
      id: task.id,
      passed: task.passed === true,
      durationMs: typeof task.durationMs === "number" ? task.durationMs : undefined,
      attempts: typeof task.attempts === "number" ? task.attempts : 1,
      failureCategory: typeof task.failureCategory === "string" ? task.failureCategory : task.failureKind as string | undefined,
      usage: (asRecord(task.usage) as HearthTask["usage"] | null) ?? undefined,
      error: typeof task.error === "string" ? task.error : undefined
    };
  });
}

function trialStatus(task: HearthTask): BenchmarkTrialStatus {
  if (task.passed) return "passed";
  switch (task.failureCategory) {
    case "timeout":
      return "timeout";
    case "budget_exceeded":
      return "budget_exceeded";
    case "infra":
      return "error";
    default:
      return "failed";
  }
}

/**
 * Import a Hearth suite/report JSON without pretending it is a Harbor job.
 * Provenance is copied verbatim; synthetic_fixture remains synthetic.
 */
export function importHearthReport(options: ImportHearthReportOptions): BenchmarkImportResult {
  const now = options.now?.() ?? new Date();
  const nowIso = now.toISOString();
  const reportPath = resolve(options.reportPath);
  const raw = readFileSync(reportPath, "utf8");
  const report = asRecord(JSON.parse(raw) as unknown);
  if (!report) throw new Error("Hearth report must be a JSON object");
  const tasks = readTasks(report);
  if (tasks.length === 0) throw new Error("Hearth report has no task rows");
  const provenance = typeof report.provenance === "string" ? report.provenance : "unknown";
  const model = typeof report.model === "string" ? report.model : "unknown";
  const digest = createHash("sha256").update(raw).digest("hex");
  const jobId = `hearth-${digest.slice(0, 20)}`;
  const datasetName = options.datasetName ?? "hearth-bench";
  const datasetVersion = options.datasetVersion ?? "report";
  const datasetId = `${datasetName}@${datasetVersion}`;
  const runId = hashId(`hearth:${datasetId}:${digest}`, "brun");
  const taskIds = new Map(tasks.map((task) => [task.id, hashId(`${datasetId}:${task.id}`, "btask")]));

  const trials: BenchmarkTrial[] = tasks.map((task) => {
    const status = trialStatus(task);
    return {
      id: hashId(`${runId}:${task.id}:1`, "bt"),
      runId,
      taskId: taskIds.get(task.id) as string,
      taskKey: task.id,
      trialKey: `${task.id}#1`,
      attempt: task.attempts ?? 1,
      reward: task.passed ? 1 : 0,
      status,
      durationMs: task.durationMs ?? null,
      inputTokens: task.usage?.inputTokens ?? null,
      outputTokens: task.usage?.outputTokens ?? null,
      cachedTokens: null,
      costUsd: task.usage?.costUsd ?? null,
      rewardPath: null,
      resultPath: null,
      errorCode: status === "passed" ? null : task.failureCategory ?? null,
      errorMessage: task.error ?? null,
      verifierStdout: null,
      verifierStderr: null,
      raw: task,
      createdAt: nowIso
    };
  });

  const summary: BenchmarkRunSummary = summarizeBenchmarkTrials(trials, options.pricing, options.passAtK ?? 5);
  const runStatus = summary.infraErrorRate > 0 ? "partial" : "imported";
  const warnings = options.pricing ? [] : ["No pricing supplied; cost is null unless the report records it."];
  if (provenance === "synthetic_fixture") warnings.push("Synthetic fixture report: not a model score.");

  if (!options.dryRun) {
    const dataset: BenchmarkDataset = {
      id: datasetId,
      name: datasetName,
      version: datasetVersion,
      source: "hearth_report",
      commitSha: null,
      digest,
      taskCount: tasks.length,
      createdAt: nowIso
    };
    const run: BenchmarkRun = {
      id: runId,
      datasetId,
      jobId,
      harnessName: "hearth",
      harnessVersion: typeof report.schemaVersion === "string" ? report.schemaVersion : "unknown",
      model,
      status: runStatus,
      startedAt: typeof report.startedAt === "string" ? report.startedAt : null,
      endedAt: typeof report.finishedAt === "string" ? report.finishedAt : null,
      provenance,
      config: { source: "hearth_report", reportPath: basename(reportPath), schemaVersion: report.schemaVersion ?? null },
      rawDir: resolve(reportPath, ".."),
      summary: null,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    options.store.benchmarks.transaction(() => {
      options.store.benchmarks.saveDataset(dataset);
      for (const task of tasks) {
        const input: BenchmarkTaskInput = {
          id: taskIds.get(task.id) as string,
          datasetId,
          taskKey: task.id,
          instructionPath: null,
          imageRef: null,
          timeoutSec: null,
          metadata: { provenance, failureCategory: task.failureCategory ?? null }
        };
        options.store.benchmarks.upsertTask(input);
      }
      options.store.benchmarks.saveRun({
        id: run.id,
        datasetId: run.datasetId,
        jobId: run.jobId,
        harnessName: run.harnessName,
        harnessVersion: run.harnessVersion,
        model: run.model,
        status: run.status,
        startedAt: run.startedAt,
        endedAt: run.endedAt,
        provenance: run.provenance,
        config: run.config,
        rawDir: run.rawDir,
        createdAt: run.createdAt,
        updatedAt: run.updatedAt
      });
      options.store.benchmarks.replaceTrials(runId, trials);
      options.store.benchmarks.updateRunSummary(runId, runStatus, summary, run.endedAt);
    });
  }

  return {
    runId,
    jobId,
    datasetId,
    dryRun: options.dryRun === true,
    trialCount: trials.length,
    taskCount: tasks.length,
    summary,
    warnings
  };
}
