import { EVAL_SCHEMA } from "../store-schema.ts";
import { rowToCase, rowToEvent, rowToExperiment, rowToGraderResult, rowToHumanReview, rowToRun } from "../store-rows.ts";
import type { DbRow, RunMetrics, StoredCase } from "./base.ts";
import type { RecoverySummary } from "../store.ts";

import { mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { LoadedCase } from "@hearth/eval-core/node";
import type {
  CaseManifest,
  CaseVersionSummary,
  EvalEventRecord,
  EvalTrace,
  ExperimentRecord,
  ExperimentRunRecord,
  GraderResultRecord,
  HumanReviewRecord
} from "@hearth/eval-core";
import type { CodexScoreHistory, CodexScoreRecord, ImportedEvaluation } from "@hearth/eval-core";
import type { DiagnosisJob } from "@hearth/eval-core";
import type { AcceptanceJob, SharedMemory } from "@hearth/eval-core";
import { BenchmarkStore } from "../benchmark-store.ts";

import { ImportedStore } from "./imported-store.ts";

export class ExperimentStore extends ImportedStore {
  saveExperimentManifest(experimentId: string, fingerprint: string, payload: Record<string, unknown>): void {
    this.db.prepare(
      `INSERT INTO experiment_manifests (experiment_id, fingerprint, payload_json, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(experiment_id) DO UPDATE SET fingerprint=excluded.fingerprint, payload_json=excluded.payload_json`
    ).run(experimentId, fingerprint, JSON.stringify(payload), new Date().toISOString());
  }

  getExperimentManifest(experimentId: string): Record<string, unknown> | null {
    const row = this.db.prepare("SELECT payload_json FROM experiment_manifests WHERE experiment_id = ?").get(experimentId) as DbRow | undefined;
    return row ? JSON.parse(String(row.payload_json)) as Record<string, unknown> : null;
  }

  createExperiment(experiment: ExperimentRecord): ExperimentRecord {
    this.db.prepare(
      `INSERT INTO experiments (id, name, status, config_json, environment_json, summary_json, created_at, started_at, finished_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      experiment.id,
      experiment.name,
      experiment.status,
      JSON.stringify(experiment.config),
      JSON.stringify(experiment.environment),
      experiment.summary ? JSON.stringify(experiment.summary) : null,
      experiment.createdAt,
      experiment.startedAt,
      experiment.finishedAt
    );
    return experiment;
  }

  updateExperiment(id: string, patch: Partial<ExperimentRecord>): ExperimentRecord | null {
    const columns: Record<string, string> = {
      name: "name",
      status: "status",
      startedAt: "started_at",
      finishedAt: "finished_at"
    };
    for (const [key, column] of Object.entries(columns)) {
      if (!(key in patch)) continue;
      this.db.prepare(`UPDATE experiments SET ${column} = ? WHERE id = ?`)
        .run((patch[key as keyof ExperimentRecord] as SQLInputValue) ?? null, id);
    }
    if ("summary" in patch) {
      this.db.prepare("UPDATE experiments SET summary_json = ? WHERE id = ?")
        .run(patch.summary ? JSON.stringify(patch.summary) : null, id);
    }
    return this.getExperiment(id);
  }

  getExperiment(id: string): ExperimentRecord | null {
    const row = this.db.prepare("SELECT * FROM experiments WHERE id = ?").get(id) as DbRow | undefined;
    return row ? rowToExperiment(row) : null;
  }

  listExperiments(limit = 100): ExperimentRecord[] {
    const bounded = Math.max(1, Math.min(500, Math.floor(limit)));
    return (this.db.prepare("SELECT * FROM experiments ORDER BY created_at DESC LIMIT ?").all(bounded) as DbRow[])
      .map(rowToExperiment);
  }

  createRuns(runs: ExperimentRunRecord[]): void {
    const statement = this.db.prepare(
      `INSERT INTO experiment_runs (id, experiment_id, case_key, case_version, case_content_hash, executor_id, repetition, status, hearth_task_id, output_dir, external_ref, attempt, started_at, finished_at, score, error, primary_cause, review_reasons_json, usage_json, retry_count, approval_count, created_at, updated_at, queued_at, task_started_at, task_finished_at, graded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    this.transaction(() => {
      for (const run of runs) {
        statement.run(
          run.id, run.experimentId, run.caseKey, run.caseVersion, run.caseContentHash,
          run.executorId, run.repetition, run.status, run.hearthTaskId, run.outputDir,
          run.externalRef, run.attempt, run.startedAt, run.finishedAt, run.score, run.error, run.primaryCause ?? null,
          JSON.stringify(run.reviewReasons), null, 0, 0, run.createdAt, run.updatedAt,
          run.queuedAt ?? run.createdAt, run.taskStartedAt ?? null, run.taskFinishedAt ?? null, run.gradedAt ?? null
        );
      }
    });
  }

  updateRun(id: string, patch: Partial<ExperimentRunRecord>): ExperimentRunRecord | null {
    const columns: Record<string, string> = {
      status: "status",
      hearthTaskId: "hearth_task_id",
      attempt: "attempt",
      startedAt: "started_at",
      finishedAt: "finished_at",
      score: "score",
      error: "error",
      primaryCause: "primary_cause",
      updatedAt: "updated_at",
      queuedAt: "queued_at",
      taskStartedAt: "task_started_at",
      taskFinishedAt: "task_finished_at",
      gradedAt: "graded_at"
    };
    for (const [key, column] of Object.entries(columns)) {
      if (!(key in patch)) continue;
      this.db.prepare(`UPDATE experiment_runs SET ${column} = ? WHERE id = ?`)
        .run((patch[key as keyof ExperimentRunRecord] as SQLInputValue) ?? null, id);
    }
    if ("reviewReasons" in patch) {
      this.db.prepare("UPDATE experiment_runs SET review_reasons_json = ? WHERE id = ?")
        .run(JSON.stringify(patch.reviewReasons ?? []), id);
    }
    return this.getRun(id);
  }

  setRunMetrics(id: string, metrics: RunMetrics): void {
    const usage: Record<string, unknown> = {
      inputTokens: metrics.inputTokens,
      outputTokens: metrics.outputTokens
    };
    if (metrics.cachedInputTokens !== undefined) usage.cachedInputTokens = metrics.cachedInputTokens;
    if (metrics.cacheWriteInputTokens !== undefined) usage.cacheWriteInputTokens = metrics.cacheWriteInputTokens;
    if (metrics.reasoningTokens !== undefined) usage.reasoningTokens = metrics.reasoningTokens;
    if (metrics.costUsd !== undefined && metrics.costUsd !== null) usage.costUsd = metrics.costUsd;
    if (metrics.pricingSnapshotId !== undefined && metrics.pricingSnapshotId !== null) usage.pricingSnapshotId = metrics.pricingSnapshotId;
    if (metrics.costBreakdown !== undefined && metrics.costBreakdown !== null) usage.costBreakdown = metrics.costBreakdown;
    this.db.prepare("UPDATE experiment_runs SET usage_json = ?, retry_count = ?, approval_count = ? WHERE id = ?")
      .run(JSON.stringify(usage), metrics.retryCount, metrics.approvalCount, id);
  }

  saveTrace(runId: string, trace: EvalTrace): void {
    this.db.prepare(
      `INSERT INTO run_traces (run_id, task_id, trace_json, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(run_id) DO UPDATE SET
         task_id=excluded.task_id, trace_json=excluded.trace_json, created_at=excluded.created_at`
    ).run(runId, trace.taskId, JSON.stringify(trace), trace.fetchedAt);
  }

  getTrace(runId: string): EvalTrace | null {
    const row = this.db.prepare("SELECT trace_json FROM run_traces WHERE run_id = ?").get(runId) as DbRow | undefined;
    if (!row) return null;
    return JSON.parse(String(row.trace_json)) as EvalTrace;
  }

  getRunMetrics(id: string): RunMetrics | null {
    const row = this.db.prepare("SELECT usage_json, retry_count, approval_count FROM experiment_runs WHERE id = ?").get(id) as DbRow | undefined;
    if (!row) return null;
    const usage = row.usage_json == null ? {} : JSON.parse(String(row.usage_json)) as {
      inputTokens?: number;
      outputTokens?: number;
      cachedInputTokens?: number;
      cacheWriteInputTokens?: number;
      reasoningTokens?: number;
      costUsd?: number | null;
      pricingSnapshotId?: string | null;
      costBreakdown?: Record<string, unknown> | null;
    };
    const result: RunMetrics = {
      inputTokens: Number(usage.inputTokens ?? 0),
      outputTokens: Number(usage.outputTokens ?? 0),
      cachedInputTokens: Number(usage.cachedInputTokens ?? 0),
      cacheWriteInputTokens: Number(usage.cacheWriteInputTokens ?? 0),
      reasoningTokens: Number(usage.reasoningTokens ?? 0),
      retryCount: Number(row.retry_count ?? 0),
      approvalCount: Number(row.approval_count ?? 0)
    };
    if ("costUsd" in usage) result.costUsd = typeof usage.costUsd === "number" ? usage.costUsd : null;
    if ("pricingSnapshotId" in usage) result.pricingSnapshotId = typeof usage.pricingSnapshotId === "string" ? usage.pricingSnapshotId : null;
    if ("costBreakdown" in usage) result.costBreakdown = usage.costBreakdown ?? null;
    return result;
  }

  getRun(id: string): ExperimentRunRecord | null {
    const row = this.db.prepare("SELECT * FROM experiment_runs WHERE id = ?").get(id) as DbRow | undefined;
    return row ? rowToRun(row) : null;
  }

  getRunByExternalRef(externalRef: string): ExperimentRunRecord | null {
    const row = this.db.prepare("SELECT * FROM experiment_runs WHERE external_ref = ?").get(externalRef) as DbRow | undefined;
    return row ? rowToRun(row) : null;
  }

  listRuns(experimentId: string): ExperimentRunRecord[] {
    return (this.db.prepare(
      "SELECT * FROM experiment_runs WHERE experiment_id = ? ORDER BY case_key ASC, executor_id ASC, repetition ASC"
    ).all(experimentId) as DbRow[]).map(rowToRun);
  }

  listQueuedRuns(experimentId: string): ExperimentRunRecord[] {
    return (this.db.prepare(
      "SELECT * FROM experiment_runs WHERE experiment_id = ? AND status = 'queued' ORDER BY rowid ASC"
    ).all(experimentId) as DbRow[]).map(rowToRun);
  }

  listRecoverableRuns(): ExperimentRunRecord[] {
    return (this.db.prepare(
      `SELECT * FROM experiment_runs
       WHERE status IN ('queued', 'created', 'running', 'waiting', 'grading')
       ORDER BY rowid ASC`
    ).all() as DbRow[]).map(rowToRun);
  }

  replaceGraderResults(runId: string, results: GraderResultRecord[]): void {
    this.transaction(() => {
      this.db.prepare("DELETE FROM grader_results WHERE run_id = ?").run(runId);
      const statement = this.db.prepare(
        `INSERT INTO grader_results (id, run_id, criterion_id, source, passed, score, confidence, reason, evidence_json, model, prompt_hash, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const result of results) {
        statement.run(
          result.id, result.runId, result.criterionId, result.source,
          result.passed === null ? null : result.passed ? 1 : 0,
          result.score, result.confidence, result.reason, JSON.stringify(result.evidence),
          result.model, result.promptHash, result.createdAt
        );
      }
    });
  }

  deleteGraderResultsBySource(runId: string, source: GraderResultRecord["source"]): void {
    this.db.prepare("DELETE FROM grader_results WHERE run_id = ? AND source = ?").run(runId, source);
  }

  listGraderResults(runId: string): GraderResultRecord[] {
    return (this.db.prepare("SELECT * FROM grader_results WHERE run_id = ? ORDER BY rowid ASC").all(runId) as DbRow[])
      .map(rowToGraderResult);
  }

  upsertHumanReview(review: HumanReviewRecord): HumanReviewRecord {
    this.db.prepare(
      `INSERT INTO human_reviews (run_id, id, reviewer, decision, score, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(run_id) DO UPDATE SET
         reviewer=excluded.reviewer, decision=excluded.decision, score=excluded.score,
         note=excluded.note, updated_at=excluded.updated_at`
    ).run(
      review.runId, review.id, review.reviewer, review.decision, review.score,
      review.note, review.createdAt, review.updatedAt
    );
    return this.getHumanReview(review.runId) ?? review;
  }

  getHumanReview(runId: string): HumanReviewRecord | null {
    const row = this.db.prepare("SELECT * FROM human_reviews WHERE run_id = ?").get(runId) as DbRow | undefined;
    return row ? rowToHumanReview(row) : null;
  }

  listPendingReviewRuns(limit = 200): ExperimentRunRecord[] {
    const bounded = Math.max(1, Math.min(500, Math.floor(limit)));
    return (this.db.prepare(
      `SELECT r.* FROM experiment_runs r
       LEFT JOIN human_reviews h ON h.run_id = r.id
       WHERE h.run_id IS NULL
         AND (r.status IN ('needs_review', 'failed', 'blocked', 'error') OR r.review_reasons_json <> '[]')
       ORDER BY r.updated_at ASC LIMIT ?`
    ).all(bounded) as DbRow[]).map(rowToRun);
  }

  countPendingReviews(): number {
    const row = this.db.prepare(
      `SELECT COUNT(*) AS count FROM experiment_runs r
       LEFT JOIN human_reviews h ON h.run_id = r.id
       WHERE h.run_id IS NULL
         AND (r.status IN ('needs_review', 'failed', 'blocked', 'error') OR r.review_reasons_json <> '[]')`
    ).get() as DbRow | undefined;
    return Number(row?.count ?? 0);
  }

  countRunningExperiments(): number {
    const row = this.db.prepare("SELECT COUNT(*) AS count FROM experiments WHERE status IN ('queued', 'running', 'grading')").get() as DbRow | undefined;
    return Number(row?.count ?? 0);
  }

  appendEvent(type: string, input: { experimentId?: string | null; runId?: string | null; payload?: Record<string, unknown> } = {}): EvalEventRecord {
    const createdAt = new Date().toISOString();
    const result = this.db.prepare(
      "INSERT INTO eval_events (type, experiment_id, run_id, payload_json, created_at) VALUES (?, ?, ?, ?, ?)"
    ).run(
      type,
      input.experimentId ?? null,
      input.runId ?? null,
      JSON.stringify(input.payload ?? {}),
      createdAt
    );
    return {
      seq: Number(result.lastInsertRowid),
      type,
      experimentId: input.experimentId ?? null,
      runId: input.runId ?? null,
      payload: input.payload ?? {},
      createdAt
    };
  }

  listEvents(input: { afterSeq?: number; experimentId?: string; runId?: string; limit?: number } = {}): EvalEventRecord[] {
    const conditions = ["seq > ?"];
    const params: SQLInputValue[] = [input.afterSeq ?? 0];
    if (input.experimentId) {
      conditions.push("experiment_id = ?");
      params.push(input.experimentId);
    }
    if (input.runId) {
      conditions.push("run_id = ?");
      params.push(input.runId);
    }
    const limit = Math.max(1, Math.min(1_000, Math.floor(input.limit ?? 300)));
    params.push(limit);
    return (this.db.prepare(
      `SELECT * FROM eval_events WHERE ${conditions.join(" AND ")} ORDER BY seq ASC LIMIT ?`
    ).all(...params) as DbRow[]).map(rowToEvent);
  }

  recoverInterrupted(options: { staleAfterMs?: number; now?: Date } = {}): RecoverySummary {
    const staleAfterMs = Math.max(0, options.staleAfterMs ?? 30 * 60_000);
    const nowMs = (options.now ?? new Date()).getTime();
    const now = new Date(nowMs).toISOString();
    const cutoff = new Date(nowMs - staleAfterMs).toISOString();
    const summary: RecoverySummary = { requeued: 0, resumed: 0, needsReview: 0, interrupted: 0 };
    this.transaction(() => {
      const runs = this.listRecoverableRuns();
      summary.interrupted = runs.length;
      for (const run of runs) {
        if (run.status === "queued" || run.status === "created" || !run.hearthTaskId) {
          this.db.prepare(
            "UPDATE experiment_runs SET status = 'queued', error = NULL, finished_at = NULL, updated_at = ? WHERE id = ?"
          ).run(now, run.id);
          summary.requeued += 1;
          continue;
        }
        if (run.updatedAt < cutoff) {
          this.db.prepare(
            "UPDATE experiment_runs SET status = 'needs_review', error = ?, review_reasons_json = ?, finished_at = ?, updated_at = ? WHERE id = ?"
          ).run("评测服务重启且超过恢复窗口，任务需要人工复核", JSON.stringify(["failed_sample"]), now, now, run.id);
          this.appendEvent("run.recovery-timeout", {
            experimentId: run.experimentId,
            runId: run.id,
            payload: { hearthTaskId: run.hearthTaskId, updatedAt: run.updatedAt }
          });
          summary.needsReview += 1;
          continue;
        }
        this.db.prepare(
          "UPDATE experiment_runs SET status = 'running', error = NULL, updated_at = ? WHERE id = ?"
        ).run(now, run.id);
        summary.resumed += 1;
      }
      const active = this.listRecoverableRuns().length;
      this.db.prepare(
        `UPDATE experiments SET status = 'running', finished_at = NULL
         WHERE status <> 'cancelled' AND id IN (
           SELECT DISTINCT experiment_id FROM experiment_runs
           WHERE status IN ('queued', 'created', 'running', 'waiting', 'grading')
         )`
      ).run();
      if (active === 0) {
        this.db.prepare(
          `UPDATE experiments SET status = 'needs_review', finished_at = COALESCE(finished_at, ?)
           WHERE status IN ('queued', 'running', 'grading')`
        ).run(now);
      }
      if (summary.interrupted > 0) this.appendEvent("system.recovered", { payload: { ...summary } });
    });
    return summary;
  }

  transaction<T>(work: () => T): T {
    // SAVEPOINT permits a diagnosis checkpoint and the runner's nested writes to commit together.
    this.db.exec("SAVEPOINT eval_transaction");
    try {
      const result = work();
      this.db.exec("RELEASE SAVEPOINT eval_transaction");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK TO SAVEPOINT eval_transaction");
      this.db.exec("RELEASE SAVEPOINT eval_transaction");
      throw error;
    }
  }
}


