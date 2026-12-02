import { EVAL_SCHEMA } from "../store-schema.ts";

import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type {
  CaseManifest,
  CaseVersionSummary,
} from "@hearth/eval-core";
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
    this.migrateHumanReviews();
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

  private migrateHumanReviews(): void {
    const columns = this.db.prepare("PRAGMA table_info(human_reviews)").all() as DbRow[];
    const runId = columns.find((column) => column.name === "run_id");
    const reviewer = columns.find((column) => column.name === "reviewer");
    if (!runId || !reviewer || Number(runId.pk) !== 1 || Number(reviewer.pk) !== 2) {
      this.db.exec("ALTER TABLE human_reviews RENAME TO human_reviews_legacy");
      this.db.exec(`CREATE TABLE human_reviews (
        run_id TEXT NOT NULL,
        reviewer TEXT NOT NULL,
        id TEXT NOT NULL,
        decision TEXT NOT NULL,
        score REAL,
        note TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (run_id, reviewer)
      )`);
      this.db.exec(`INSERT OR REPLACE INTO human_reviews
        (run_id, reviewer, id, decision, score, note, created_at, updated_at)
        SELECT run_id, reviewer, id, decision, score, note, created_at, updated_at
        FROM human_reviews_legacy`);
      this.db.exec("DROP TABLE human_reviews_legacy");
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




