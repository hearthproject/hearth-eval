import { EVAL_SCHEMA } from "../store-schema.ts";
import { rowToCase, rowToEvent, rowToExperiment, rowToGraderResult, rowToHumanReview, rowToRun } from "../store-rows.ts";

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

export type DbRow = Record<string, SQLInputValue>;

export interface StoredCase {
  summary: CaseVersionSummary;
  manifest: CaseManifest;
  updatedAt: string;
}

export interface RunMetrics {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
  cacheWriteInputTokens?: number;
  reasoningTokens?: number;
  retryCount: number;
  approvalCount: number;
  /** Side-effect tool calls and repeated (tool, target) calls, from the trace. */
  sideEffectCalls?: number;
  duplicateEffects?: number;
  duplicateEffectRate?: number | null;
  /** Successful context compactions recorded by the runtime. */
  compactions?: number;
  /** Real USD from the OS pricing snapshot; null when unpriced. */
  costUsd?: number | null;
  pricingSnapshotId?: string | null;
  costBreakdown?: Record<string, unknown> | null;
}


export class EvalStoreBase {
  protected readonly db: DatabaseSync;
  readonly benchmarks: BenchmarkStore;

  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.db.exec("PRAGMA busy_timeout = 5000;");
    this.db.exec(EVAL_SCHEMA);
    this.migrate();
    this.benchmarks = new BenchmarkStore(this.db);
  }

  private migrate(): void {
    const importedColumns = this.db.prepare("PRAGMA table_info(imported_evaluations)").all();
    if (!importedColumns.some((column) => column.name === "token_hash")) {
      this.db.exec("ALTER TABLE imported_evaluations ADD COLUMN token_hash TEXT");
    }
    const columns = this.db.prepare("PRAGMA table_info(experiment_runs)").all() as DbRow[];
    if (!columns.some((column) => column.name === "primary_cause")) {
      this.db.exec("ALTER TABLE experiment_runs ADD COLUMN primary_cause TEXT");
    }
    for (const column of ["queued_at", "task_started_at", "task_finished_at", "graded_at"]) {
      if (!columns.some((item) => item.name === column)) {
        this.db.exec(`ALTER TABLE experiment_runs ADD COLUMN ${column} TEXT`);
      }
    }
  }

  transaction<T>(work: () => T): T {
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

  close(): void {
    this.db.close();
  }
}




