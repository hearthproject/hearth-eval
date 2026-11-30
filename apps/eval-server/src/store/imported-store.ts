import { EVAL_SCHEMA } from "../store-schema.ts";
import { rowToCase, rowToEvent, rowToExperiment, rowToGraderResult, rowToHumanReview, rowToRun } from "../store-rows.ts";
import type { DbRow, RunMetrics, StoredCase } from "./base.ts";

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

import { AcceptanceStore } from "./acceptance-store.ts";

export class ImportedStore extends AcceptanceStore {
  saveImportedEvaluation(evaluation: ImportedEvaluation, tokenHash: string | null = null): void {
    this.db.prepare("INSERT INTO imported_evaluations (id, created_at, payload_json, token_hash) VALUES (?, ?, ?, ?)")
      .run(evaluation.id, evaluation.createdAt, JSON.stringify(evaluation), tokenHash);
  }

  saveCodexScore(record: Omit<CodexScoreRecord, "id">): void {
    this.db.prepare("INSERT INTO codex_scores (created_at, score, checks_json) VALUES (?, ?, ?)")
      .run(record.createdAt, record.score, JSON.stringify(record.checks));
  }

  listCodexScores(before: number): CodexScoreHistory {
    const rows = this.db.prepare(
      "SELECT id, created_at, score, checks_json FROM codex_scores WHERE id < ? ORDER BY id DESC LIMIT 21"
    ).all(before);
    const records = rows.slice(0, 20).map((row) => ({
      id: Number(row.id),
      createdAt: String(row.created_at),
      score: Number(row.score),
      checks: JSON.parse(String(row.checks_json)) as CodexScoreRecord["checks"]
    }));
    return { records, nextBefore: rows.length > 20 ? records.at(-1)?.id ?? null : null };
  }

  getImportedBatch(id: string): { payload: string; tokenHash: string } | undefined {
    const row = this.db.prepare("SELECT payload_json AS payload, token_hash AS tokenHash FROM imported_evaluations WHERE id = ? AND token_hash IS NOT NULL").get(id);
    return row as { payload: string; tokenHash: string } | undefined;
  }

  updateImportedBatch(evaluation: ImportedEvaluation, previousPayload: string): boolean {
    return this.db.prepare("UPDATE imported_evaluations SET payload_json = ? WHERE id = ? AND payload_json = ?")
      .run(JSON.stringify(evaluation), evaluation.id, previousPayload).changes === 1;
  }

  listImportedEvaluations(): Array<Pick<ImportedEvaluation, "id" | "title" | "createdAt">> {
    return this.db.prepare(`
      SELECT id, json_extract(payload_json, '$.title') AS title, created_at AS createdAt
      FROM imported_evaluations ORDER BY created_at DESC, rowid DESC LIMIT 100
    `).all() as Array<Pick<ImportedEvaluation, "id" | "title" | "createdAt">>;
  }

  getImportedEvaluation(id: string): ImportedEvaluation | undefined {
    const row = this.db.prepare("SELECT payload_json FROM imported_evaluations WHERE id = ?").get(id);
    return row ? JSON.parse(String(row.payload_json)) as ImportedEvaluation : undefined;
  }

  syncCases(cases: LoadedCase[]): void {
    const now = new Date().toISOString();
    const statement = this.db.prepare(
      `INSERT INTO case_versions (case_key, version, title, family, difficulty, run_modes_json, content_hash, manifest_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(case_key) DO UPDATE SET
         version=excluded.version, title=excluded.title, family=excluded.family,
         difficulty=excluded.difficulty, run_modes_json=excluded.run_modes_json,
         content_hash=excluded.content_hash, manifest_json=excluded.manifest_json,
         updated_at=excluded.updated_at`
    );
    this.transaction(() => {
      for (const loaded of cases) {
        const manifest = loaded.manifest;
        statement.run(
          manifest.id,
          manifest.version,
          manifest.title,
          manifest.family,
          manifest.difficulty,
          JSON.stringify(manifest.runModes),
          loaded.contentHash,
          JSON.stringify(manifest),
          now
        );
      }
    });
  }

  listCases(): StoredCase[] {
    return (this.db.prepare("SELECT * FROM case_versions ORDER BY family ASC, case_key ASC").all() as DbRow[])
      .map(rowToCase);
  }

  getCase(caseKey: string): StoredCase | null {
    const row = this.db.prepare("SELECT * FROM case_versions WHERE case_key = ?").get(caseKey) as DbRow | undefined;
    return row ? rowToCase(row) : null;
  }

  saveRegressionCase(input: {
    id: string;
    sourceRunId: string;
    sourceTaskId: string;
    state: string;
    payload: Record<string, unknown>;
  }): void {
    const at = new Date().toISOString();
    this.db.prepare(
      `INSERT INTO regression_cases (id, source_run_id, source_task_id, state, payload_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET state=excluded.state, payload_json=excluded.payload_json, updated_at=excluded.updated_at`
    ).run(input.id, input.sourceRunId, input.sourceTaskId, input.state, JSON.stringify(input.payload), at, at);
  }

  getRegressionCase(id: string): { id: string; state: string; payload: Record<string, unknown>; createdAt: string; updatedAt: string } | null {
    const row = this.db.prepare("SELECT * FROM regression_cases WHERE id = ?").get(id) as DbRow | undefined;
    return row ? {
      id: String(row.id),
      state: String(row.state),
      payload: JSON.parse(String(row.payload_json)) as Record<string, unknown>,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at)
    } : null;
  }

  listRegressionCases(): Array<{ id: string; state: string; payload: Record<string, unknown>; createdAt: string; updatedAt: string }> {
    return (this.db.prepare("SELECT * FROM regression_cases ORDER BY updated_at DESC").all() as DbRow[]).map((row) => ({
      id: String(row.id),
      state: String(row.state),
      payload: JSON.parse(String(row.payload_json)) as Record<string, unknown>,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at)
    }));
  }
}

