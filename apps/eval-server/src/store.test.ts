import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { requireCaseCatalog } from "@hearth/eval-core/node";
import { buildEvalTrace, type ExperimentRecord, type ExperimentRunRecord, type GraderResultRecord } from "@hearth/eval-core";
import { describe, expect, it } from "vitest";
import { EvalStore } from "./store.ts";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));

describe("EvalStore", () => {
  it("stores case versions, experiments, runs, graders, reviews, and events", () => {
    const store = new EvalStore(":memory:");
    try {
      const cases = requireCaseCatalog(repoRoot).slice(0, 3);
      store.syncCases(cases);
      expect(store.listCases()).toHaveLength(3);
      expect(store.getCase(cases[0]?.manifest.id ?? "")?.manifest.criteria.length).toBeGreaterThan(0);

      const experiment = makeExperiment(cases[0]?.manifest.id ?? "E01");
      store.createExperiment(experiment);
      const run = makeRun(experiment.id, cases[0]?.manifest.id ?? "E01");
      store.createRuns([run]);
      expect(store.listRuns(experiment.id)).toHaveLength(1);
      expect(store.getRunByExternalRef(run.externalRef)?.id).toBe(run.id);

      store.updateRun(run.id, { status: "needs_review", score: 86, reviewReasons: ["low_confidence"] });
      store.setRunMetrics(run.id, { inputTokens: 120, outputTokens: 30, retryCount: 1, approvalCount: 2 });
      expect(store.getRunMetrics(run.id)).toEqual({
        inputTokens: 120,
        outputTokens: 30,
        cachedInputTokens: 0,
        cacheWriteInputTokens: 0,
        reasoningTokens: 0,
        retryCount: 1,
        approvalCount: 2
      });
      store.saveTrace(run.id, buildEvalTrace("hearth-task-1", [{ seq: 1, type: "run.started", payload: {} }]));
      expect(store.getTrace(run.id)).toMatchObject({ taskId: "hearth-task-1", steps: 1, primaryCause: "none" });
      expect(store.countPendingReviews()).toBe(1);

      const grader: GraderResultRecord = {
        id: "grader-1",
        runId: run.id,
        criterionId: "criterion",
        source: "deterministic",
        passed: true,
        score: 100,
        confidence: null,
        reason: "ok",
        evidence: ["file"],
        model: null,
        promptHash: null,
        createdAt: new Date().toISOString()
      };
      store.replaceGraderResults(run.id, [grader]);
      expect(store.listGraderResults(run.id)).toHaveLength(1);

      store.upsertHumanReview({
        id: "review-1", runId: run.id, reviewer: "owner", decision: "pass", score: 100,
        note: "checked", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
      });
      expect(store.countPendingReviews()).toBe(0);
      expect(store.getHumanReview(run.id)?.decision).toBe("pass");

      store.upsertHumanReview({
        id: "review-independent", runId: run.id, reviewer: "independent", decision: "fail", score: 0,
        note: "disagrees", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
      });
      expect(store.listHumanReviews(run.id).map((review) => review.reviewer)).toEqual(["independent", "owner"]);
      expect(store.getHumanReview(run.id, "independent")?.decision).toBe("fail");
      store.upsertHumanReview({
        id: "review-owner-updated", runId: run.id, reviewer: "owner", decision: "fail", score: 0,
        note: "changed mind", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
      });
      expect(store.listHumanReviews(run.id)).toHaveLength(2);
      expect(store.getHumanReview(run.id, "owner")?.note).toBe("changed mind");

      const failedRun = { ...makeRun(experiment.id, cases[0]?.manifest.id ?? "E01", "failed"), id: "run-failed", externalRef: "exp:failed" };
      store.createRuns([failedRun]);
      expect(store.listPendingReviewRuns().map((item) => item.id)).toEqual([failedRun.id]);
      store.upsertHumanReview({
        id: "review-2", runId: failedRun.id, reviewer: "owner", decision: "fail", score: 0,
        note: "confirmed", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
      });
      expect(store.countPendingReviews()).toBe(0);

      const event = store.appendEvent("run.updated", { experimentId: experiment.id, runId: run.id, payload: { status: "needs_review" } });
      expect(store.listEvents({ afterSeq: event.seq - 1 })).toEqual([event]);
    } finally {
      store.close();
    }
  });

  it("migrates legacy single-reviewer human reviews without losing records", () => {
    const directory = mkdtempSync(join(tmpdir(), "hearth-eval-store-"));
    const databasePath = join(directory, "legacy.sqlite");
    const legacy = new DatabaseSync(databasePath);
    try {
      legacy.exec(`
        CREATE TABLE human_reviews (
          run_id TEXT PRIMARY KEY,
          id TEXT NOT NULL,
          reviewer TEXT NOT NULL,
          decision TEXT NOT NULL,
          score REAL,
          note TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        INSERT INTO human_reviews
          (run_id, id, reviewer, decision, score, note, created_at, updated_at)
        VALUES
          ('legacy-run', 'legacy-review', 'owner', 'pass', 100, 'migrated',
           '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z');
      `);
    } finally {
      legacy.close();
    }

    let store: EvalStore | null = null;
    try {
      store = new EvalStore(databasePath);
      expect(store.listHumanReviews("legacy-run")).toEqual([
        expect.objectContaining({ id: "legacy-review", reviewer: "owner", decision: "pass", note: "migrated" })
      ]);
      store.upsertHumanReview({
        id: "independent-review", runId: "legacy-run", reviewer: "independent", decision: "fail", score: 0,
        note: "second reviewer", createdAt: "2026-12-01T01:00:00.000Z", updatedAt: "2026-12-01T01:00:00.000Z"
      });
      expect(store.listHumanReviews("legacy-run")).toHaveLength(2);
    } finally {
      store?.close();
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("classifies interrupted work into requeue, resume and review after restart", () => {
    const store = new EvalStore(":memory:");
    try {
      const experiment = makeExperiment("E01");
      store.createExperiment(experiment);
      const created = {
        ...makeRun(experiment.id, "E01", "created"),
        id: "created-run",
        externalRef: "created-run"
      };
      const running = {
        ...makeRun(experiment.id, "E01", "running"),
        id: "running-run",
        externalRef: "running-run",
        hearthTaskId: "task-live"
      };
      const stale = {
        ...makeRun(experiment.id, "E01", "grading"),
        id: "stale-run",
        externalRef: "stale-run",
        hearthTaskId: "task-stale",
        updatedAt: "2020-01-01T00:00:00.000Z"
      };
      store.createRuns([created, running, stale]);
      const summary = store.recoverInterrupted();
      expect(summary).toEqual({ requeued: 1, resumed: 1, needsReview: 1, interrupted: 3 });
      expect(store.getRun(created.id)?.status).toBe("queued");
      expect(store.getRun(running.id)?.status).toBe("running");
      expect(store.getRun(stale.id)).toMatchObject({
        status: "needs_review",
        reviewReasons: ["failed_sample"]
      });
      expect(store.getRun(stale.id)?.error).toContain("恢复窗口");
      expect(store.getExperiment(experiment.id)?.status).toBe("running");
      const recoveredEvent = store.listEvents().find((event) => event.type === "system.recovered");
      expect(recoveredEvent?.payload).toMatchObject({ requeued: 1, resumed: 1, needsReview: 1 });
      expect(store.listEvents().some((event) => event.type === "run.recovery-timeout")).toBe(true);
    } finally {
      store.close();
    }
  });
});

function makeExperiment(caseKey: string): ExperimentRecord {
  const now = new Date().toISOString();
  return {
    id: "experiment-1",
    name: "Baseline",
    status: "queued",
    config: {
      name: "Baseline",
      caseIds: [caseKey],
      executorIds: ["codex"],
      repetitions: 1,
      runMode: "offline",
      autoJudge: true,
      autoRetry: true,
      maxConcurrency: 1,
      baselineExperimentId: null
    },
    environment: {
      hearthUrl: "http://127.0.0.1:4317",
      hearthNow: now,
      schemaVersion: 14,
      instanceId: "instance",
      executorSettings: {},
      judgeModel: "judge-model",
      evalVersion: "0.1.0"
    },
    createdAt: now,
    startedAt: null,
    finishedAt: null,
    summary: null
  };
}

function makeRun(experimentId: string, caseKey: string, status: ExperimentRunRecord["status"] = "queued"): ExperimentRunRecord {
  const now = new Date().toISOString();
  return {
    id: "run-1",
    experimentId,
    caseKey,
    caseVersion: 1,
    caseContentHash: "a".repeat(64),
    executorId: "codex",
    repetition: 1,
    status,
    hearthTaskId: null,
    outputDir: `.hearth/eval-artifacts/${experimentId}/${caseKey}/r1`,
    externalRef: `${experimentId}:${caseKey}:codex:r1`,
    attempt: 1,
    startedAt: null,
    finishedAt: null,
    score: null,
    error: null,
    reviewReasons: [],
    createdAt: now,
    updatedAt: now
  };
}
