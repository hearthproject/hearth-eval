import type { CaseManifest, CaseVersionSummary, EvalEventRecord, ExperimentRecord, ExperimentRunRecord, GraderResultRecord, HumanReviewRecord } from "@hearth/eval-core";
import type { StoredCase } from "./store.ts";

type DbRow = Record<string, unknown>;
export function rowToCase(row: DbRow): StoredCase {
  const manifest = JSON.parse(String(row.manifest_json)) as CaseManifest;
  return {
    summary: {
      caseKey: String(row.case_key),
      version: Number(row.version),
      schemaVersion: manifest.schemaVersion ?? 1,
      lifecycle: manifest.lifecycle ?? "active",
      title: String(row.title),
      family: String(row.family) as CaseVersionSummary["family"],
      difficulty: String(row.difficulty) as CaseVersionSummary["difficulty"],
      runModes: JSON.parse(String(row.run_modes_json)) as CaseVersionSummary["runModes"],
      contentHash: String(row.content_hash)
    },
    manifest,
    updatedAt: String(row.updated_at)
  };
}

export function rowToExperiment(row: DbRow): ExperimentRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    status: String(row.status) as ExperimentRecord["status"],
    config: JSON.parse(String(row.config_json)) as ExperimentRecord["config"],
    environment: JSON.parse(String(row.environment_json)) as ExperimentRecord["environment"],
    createdAt: String(row.created_at),
    startedAt: row.started_at == null ? null : String(row.started_at),
    finishedAt: row.finished_at == null ? null : String(row.finished_at),
    summary: row.summary_json == null ? null : JSON.parse(String(row.summary_json)) as ExperimentRecord["summary"]
  };
}

export function rowToRun(row: DbRow): ExperimentRunRecord {
  return {
    id: String(row.id),
    experimentId: String(row.experiment_id),
    caseKey: String(row.case_key),
    caseVersion: Number(row.case_version),
    caseContentHash: String(row.case_content_hash),
    executorId: String(row.executor_id),
    repetition: Number(row.repetition),
    status: String(row.status) as ExperimentRunRecord["status"],
    hearthTaskId: row.hearth_task_id == null ? null : String(row.hearth_task_id),
    outputDir: String(row.output_dir),
    externalRef: String(row.external_ref),
    attempt: Number(row.attempt),
    startedAt: row.started_at == null ? null : String(row.started_at),
    finishedAt: row.finished_at == null ? null : String(row.finished_at),
    score: row.score == null ? null : Number(row.score),
    error: row.error == null ? null : String(row.error),
    primaryCause: row.primary_cause == null ? null : String(row.primary_cause) as NonNullable<ExperimentRunRecord["primaryCause"]>,
    reviewReasons: JSON.parse(String(row.review_reasons_json)) as ExperimentRunRecord["reviewReasons"],
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    queuedAt: row.queued_at == null ? null : String(row.queued_at),
    taskStartedAt: row.task_started_at == null ? null : String(row.task_started_at),
    taskFinishedAt: row.task_finished_at == null ? null : String(row.task_finished_at),
    gradedAt: row.graded_at == null ? null : String(row.graded_at)
  };
}

export function rowToGraderResult(row: DbRow): GraderResultRecord {
  return {
    id: String(row.id),
    runId: String(row.run_id),
    criterionId: String(row.criterion_id),
    source: String(row.source) as GraderResultRecord["source"],
    passed: row.passed == null ? null : Number(row.passed) === 1,
    score: row.score == null ? null : Number(row.score),
    confidence: row.confidence == null ? null : Number(row.confidence),
    reason: String(row.reason),
    evidence: JSON.parse(String(row.evidence_json)) as string[],
    model: row.model == null ? null : String(row.model),
    promptHash: row.prompt_hash == null ? null : String(row.prompt_hash),
    createdAt: String(row.created_at)
  };
}

export function rowToHumanReview(row: DbRow): HumanReviewRecord {
  return {
    id: String(row.id),
    runId: String(row.run_id),
    reviewer: String(row.reviewer),
    decision: String(row.decision) as HumanReviewRecord["decision"],
    score: row.score == null ? null : Number(row.score),
    note: String(row.note),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

export function rowToEvent(row: DbRow): EvalEventRecord {
  return {
    seq: Number(row.seq),
    type: String(row.type),
    experimentId: row.experiment_id == null ? null : String(row.experiment_id),
    runId: row.run_id == null ? null : String(row.run_id),
    payload: JSON.parse(String(row.payload_json)) as Record<string, unknown>,
    createdAt: String(row.created_at)
  };
}
