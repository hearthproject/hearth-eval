import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { requireCaseCatalog } from "@hearth/eval-core/node";
import type { LoadedCase } from "@hearth/eval-core/node";
import type {
  CreateExperimentRequest,
  ExperimentEnvironment,
  ExperimentRecord,
  ExperimentRunRecord,
  ExperimentSummary,
  GraderResultRecord,
  HumanReviewRecord
} from "@hearth/eval-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildEvalApp } from "./app.ts";
import type { HearthClient } from "./hearth-client.ts";
import type { EvalRunner } from "./runner.ts";
import { EvalStore } from "./store.ts";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));
const cleanup: Array<() => Promise<void> | void> = [];

afterEach(async () => {
  for (const fn of cleanup.splice(0).reverse()) await fn();
});

describe("eval control plane", () => {
  it("provides copyable Codex hook and scoring rules for the local checkout", async () => {
    const { app, root } = await createHarness();
    const relative = "integrations/codex";
    mkdirSync(join(root, relative), { recursive: true });
    for (const file of ["hooks.json", "codex-eval.example.json"]) {
      writeFileSync(join(root, relative, file), readFileSync(join(repoRoot, relative, file)));
    }
    const response = await app.inject("/api/codex/setup");
    expect(response.statusCode).toBe(200);
    const { hook, rules } = response.json<{ hook: string; rules: string }>();
    const command = JSON.parse(hook).hooks.Stop[0].hooks[0].command;
    expect(command).toContain(join(root, relative, "stop.mjs").replace(/\\/g, "/"));
    expect(JSON.parse(rules)).toEqual({ requiredText: ["测试", "通过"] });
  });

  it("returns local run progress without waiting for Hearth and exposes task details separately", async () => {
    const { app, client, passedRun } = await createHarness();
    const getTask = vi.spyOn(client, "getTask").mockRejectedValue(new Error("Hearth unavailable"));
    const response = await app.inject({ method: "GET", url: `/api/runs/${passedRun.id}?includeTask=false` });
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.json()).toMatchObject({ run: { id: passedRun.id }, hearthTask: null });
    expect(getTask).not.toHaveBeenCalled();
    expect((await app.inject({ method: "GET", url: `/api/runs/${passedRun.id}/task` })).statusCode).toBe(502);
    getTask.mockResolvedValue({ task: { id: "task-1", status: "completed" } });
    expect((await app.inject({ method: "GET", url: `/api/runs/${passedRun.id}/task` })).json())
      .toMatchObject({ task: { id: "task-1", status: "completed" } });
  });
  it("publishes an in-memory self-check as the latest batch with its evidence", async () => {
    const { app, root } = await createHarness();
    const osRoot = join(root, "hearth-os");
    process.env.HEARTH_OS_REPO = osRoot;
    cleanup.push(() => { delete process.env.HEARTH_OS_REPO; });
    mkdirSync(join(osRoot, "scenarios"), { recursive: true });
    writeFileSync(join(osRoot, "scenarios/manifest.json"), JSON.stringify({
      version: 1,
      scenarios: [{
        id: "action-binding-tamper", title: "动作绑定", mechanism: "action_resolver", priority: "P0",
        fault: "tamper", expectedInvariant: "动作绑定被篡改时必须拒绝", evidence: ["events"], repeat: 3, tags: ["action"]
      }]
    }));
    writeFileSync(join(osRoot, "scenarios/tsconfig.json"), "{}");
    const report = {
      version: 1, startedAt: new Date().toISOString(), completedAt: new Date().toISOString(),
      runs: [{ scenarioId: "action-binding-tamper", title: "动作绑定", mechanism: "action_resolver", priority: "P0", fault: "tamper",
        repetition: 1, status: "passed", durationMs: 1, evidencePath: "temporary", error: null,
        assertions: [{ name: "native-waiter-released", passed: true, detail: "已收到拒绝结果" }] }]
    };
    const payload = { markdown: "# log", report, evidence: { "action-binding-tamper/1": { checked: true } } };
    writeFileSync(join(osRoot, "scenarios/run-scenarios.ts"), `console.log(${JSON.stringify("HEARTH_SELF_CHECK_RESULT " + JSON.stringify(payload))});`);
    const started = await app.inject({ method: "POST", url: "/api/scenarios/self-check", payload: { scenarioId: "action-binding-tamper" } });
    expect(started.statusCode).toBe(202);
    await expect.poll(async () => (await app.inject({ method: "GET", url: "/api/scenarios/self-check" })).json().status, { timeout: 15_000 }).toBe("passed");
    const batches = (await app.inject({ method: "GET", url: "/api/scenarios" })).json();
    expect(batches).toHaveLength(1);
    expect(batches[0]).toMatchObject({ total: 1, passed: 1 });
    const base = `/api/scenarios/${batches[0].id}`;
    expect((await app.inject({ method: "GET", url: base })).json().runs[0].assertions).toEqual(report.runs[0]!.assertions);
    expect((await app.inject({ method: "GET", url: `${base}/action-binding-tamper/1/evidence` })).json()).toEqual({ checked: true });
  }, 20_000);
  it("exposes an idle self-check and rejects invalid scenario parameters", async () => {
    const { app } = await createHarness();
    const status = await app.inject({ method: "GET", url: "/api/scenarios/self-check" });
    expect(status.statusCode).toBe(200);
    expect(status.json()).toMatchObject({ status: "idle", markdown: null });
    const invalid = await app.inject({ method: "POST", url: "/api/scenarios/self-check", payload: { scenarioId: "../outside" } });
    expect(invalid.statusCode).toBe(400);
  });
  it("lists completed scenario batches and serves evidence for a recorded repetition", async () => {
    const { app, root } = await createHarness();
    const list = () => app.inject({ method: "GET", url: "/api/scenarios" });
    expect((await list()).json()).toEqual([]);

    const startedAt = "2026-11-12T10:07:12.128Z";
    const id = startedAt.replace(/[:.]/g, "-");
    const batchDir = join(root, "eval", "scenario-runs", id);
    const evidenceDir = join(batchDir, "approval-rejected-stops", "run-1");
    mkdirSync(evidenceDir, { recursive: true });
    expect((await list()).json()).toEqual([]);

    const assertions = [{ name: "task-stopped", passed: false, detail: "Task continued" }];
    writeFileSync(join(batchDir, "report.json"), JSON.stringify({
      version: 1,
      startedAt,
      completedAt: "2026-11-12T10:07:13.000Z",
      runs: [{
        scenarioId: "approval-rejected-stops", title: "Reject approval", mechanism: "action_resolver",
        priority: "P0", fault: "none", repetition: 1, status: "failed", durationMs: 15,
        evidencePath: "eval/scenario-runs/evidence.json", error: null, assertions
      }]
    }));
    writeFileSync(join(evidenceDir, "evidence.json"), JSON.stringify({ assertions }));

    expect((await list()).json()).toEqual([expect.objectContaining({ id, total: 1, passed: 0 })]);
    const url = `/api/scenarios/${id}`;
    const detail = await app.inject({ method: "GET", url });
    expect(detail.json().runs).toEqual([expect.objectContaining({ status: "failed", assertions, hasEvidence: true })]);
    expect((await app.inject({ method: "GET", url: `${url}/approval-rejected-stops/1/evidence` })).json()).toEqual({ assertions });
    expect((await app.inject({ method: "GET", url: `${url}/approval-rejected-stops/2/evidence` })).statusCode).toBe(404);
  });

  it("serves the catalog, experiment lifecycle, reviews, comparison, and events", async () => {
    const harness = await createHarness();
    const catalog = harness.catalog;
    const first = catalog[0]!;
    const second = catalog[1]!;

    const health = await harness.app.inject({ method: "GET", url: "/api/health" });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toMatchObject({ ok: true, service: "hearth-eval", cases: 3 });

    const dashboard = await harness.app.inject({ method: "GET", url: "/api/dashboard" });
    expect(dashboard.statusCode).toBe(200);
    expect(dashboard.json()).toMatchObject({
      pendingReviews: 1,
      runningExperiments: 0,
      catalog: { cases: expect.arrayContaining([expect.objectContaining({ caseKey: first.manifest.id })]) },
      system: { hearthReachable: true, judgeConfigured: false, executors: [expect.objectContaining({ id: "codex", canRun: true })] }
    });

    const filtered = await harness.app.inject({ method: "GET", url: `/api/cases?family=${first.manifest.family}` });
    expect(filtered.statusCode).toBe(200);
    expect(filtered.json().cases.every((item: { family: string }) => item.family === first.manifest.family)).toBe(true);

    const detail = await harness.app.inject({ method: "GET", url: `/api/cases/${first.manifest.id}` });
    expect(detail.statusCode).toBe(200);
    expect(detail.json()).toMatchObject({
      case: { caseKey: first.manifest.id },
      manifest: { id: first.manifest.id, criteria: expect.any(Array) },
      hasGolden: expect.any(Boolean)
    });
    expect((await harness.app.inject({ method: "GET", url: "/api/cases/DOES-NOT-EXIST" })).statusCode).toBe(404);

    const image = await harness.app.inject({ method: "GET", url: "/api/cases/GUI-01/input?path=fixture%2Fscreen.png" });
    expect(image.statusCode).toBe(200);
    expect(image.headers["content-type"]).toContain("image/png");
    expect(image.body.length).toBeGreaterThan(0);

    const deniedInput = await harness.app.inject({ method: "GET", url: "/api/cases/GUI-01/input?path=../../../../../../secret.txt" });
    expect(deniedInput.statusCode).toBe(403);
    expect(deniedInput.json()).toMatchObject({ error: "INPUT_PATH_DENIED" });

    const missingInput = await harness.app.inject({ method: "GET", url: "/api/cases/GUI-01/input?path=fixture%2Fmissing.png" });
    expect(missingInput.statusCode).toBe(404);

    const experiments = await harness.app.inject({ method: "GET", url: "/api/experiments" });
    expect(experiments.statusCode).toBe(200);
    expect(experiments.json().experiments).toHaveLength(2);

    const experiment = await harness.app.inject({ method: "GET", url: `/api/experiments/${harness.experiment.id}` });
    expect(experiment.statusCode).toBe(200);
    expect(experiment.json()).toMatchObject({ experiment: { id: harness.experiment.id }, summary: harness.summary });
    expect(experiment.json().runs).toHaveLength(2);
    expect(experiment.json().events.length).toBeGreaterThan(0);

    harness.store.updateExperiment(harness.experiment.id, {
      summary: { ...harness.summary, needsReview: 99, generatedAt: "2000-01-01T00:00:00.000Z" }
    });
    const listedAfterStaleSummary = await harness.app.inject({ method: "GET", url: "/api/experiments" });
    expect(listedAfterStaleSummary.json().experiments.find((item: { id: string }) => item.id === harness.experiment.id).summary)
      .toMatchObject({ needsReview: harness.summary.needsReview, generatedAt: harness.summary.generatedAt });
    const dashboardAfterStaleSummary = await harness.app.inject({ method: "GET", url: "/api/dashboard" });
    expect(dashboardAfterStaleSummary.json().recentExperiments.find((item: { id: string }) => item.id === harness.experiment.id).summary)
      .toMatchObject({ needsReview: harness.summary.needsReview, generatedAt: harness.summary.generatedAt });
    const refreshedExperiment = await harness.app.inject({ method: "GET", url: `/api/experiments/${harness.experiment.id}` });
    expect(refreshedExperiment.json().summary).toMatchObject({
      needsReview: harness.summary.needsReview,
      generatedAt: harness.summary.generatedAt
    });

    const run = await harness.app.inject({ method: "GET", url: `/api/runs/${harness.passedRun.id}` });
    expect(run.statusCode).toBe(200);
    expect(run.json()).toMatchObject({
      run: { id: harness.passedRun.id, status: "passed" },
      case: { caseKey: first.manifest.id },
      graders: [expect.objectContaining({ criterionId: "quality", source: "deterministic" })],
      artifacts: [expect.objectContaining({ path: "result.md", preview: "# Result\n\ncomplete" })],
      hearthTask: { task: { id: "task-1" } }
    });
    expect((await harness.app.inject({ method: "GET", url: "/api/runs/missing" })).statusCode).toBe(404);

    const reviews = await harness.app.inject({ method: "GET", url: "/api/reviews" });
    expect(reviews.statusCode).toBe(200);
    expect(reviews.json().reviews).toEqual([
      expect.objectContaining({ run: expect.objectContaining({ id: harness.reviewRun.id }), reasons: ["low_confidence"] })
    ]);

    const review = await harness.app.inject({
      method: "POST",
      url: `/api/runs/${harness.reviewRun.id}/review`,
      payload: { decision: "pass", reviewer: "owner", note: "人工确认" }
    });
    expect(review.statusCode).toBe(200);
    expect(review.json()).toMatchObject({
      review: { runId: harness.reviewRun.id, decision: "pass", reviewer: "owner" },
      run: { status: "passed" }
    });
    expect((await harness.app.inject({ method: "GET", url: "/api/reviews" })).json().reviews).toEqual([]);

    const compare = await harness.app.inject({
      method: "GET",
      url: `/api/compare?left=${harness.experiment.id}&right=${harness.otherExperiment.id}`
    });
    expect(compare.statusCode).toBe(200);
    expect(compare.json()).toMatchObject({
      leftExperimentId: harness.experiment.id,
      rightExperimentId: harness.otherExperiment.id,
      aligned: true,
      caseVersionMismatches: [],
      environmentDifferences: [],
      familyDeltas: expect.any(Array)
    });
    expect(compare.json().familyDeltas).toHaveLength(10);
    expect(compare.json().caseDeltas).toHaveLength(2);
    expect(compare.json().caseDeltas[0]).toMatchObject({ leftRuns: expect.any(Number), rightRuns: 0, versionMismatch: false });
    expect((await harness.app.inject({ method: "GET", url: "/api/compare?left=" })).statusCode).toBe(400);

    const events = await harness.app.inject({ method: "GET", url: `/api/events?experimentId=${harness.experiment.id}&limit=10` });
    expect(events.statusCode).toBe(200);
    expect(events.json().events[0]).toMatchObject({ experimentId: harness.experiment.id, type: "experiment.created" });
    expect((await harness.app.inject({ method: "GET", url: "/api/events?limit=0" })).statusCode).toBe(400);

    expect(second.manifest.id).not.toBe(first.manifest.id);
  });

  it("previews run artifacts and confines them to the configured artifact root", async () => {
    const harness = await createHarness();
    const artifactUrl = `/api/runs/${harness.passedRun.id}/artifacts/result.md`;

    const preview = await harness.app.inject({ method: "GET", url: artifactUrl });
    expect(preview.statusCode).toBe(200);
    expect(preview.json()).toMatchObject({ path: "result.md", mimeType: "text/markdown", preview: "# Result\n\ncomplete" });

    const outside = await harness.app.inject({
      method: "GET",
      url: `/api/runs/${harness.passedRun.id}/artifacts/${encodeURIComponent("../../../../secret.txt")}`
    });
    expect(outside.statusCode).toBe(403);
    expect(outside.json()).toMatchObject({ error: "ARTIFACT_PATH_DENIED" });

    expect((await harness.app.inject({ method: "GET", url: `/api/runs/${harness.passedRun.id}/artifacts/missing.md` })).statusCode).toBe(404);
    expect((await harness.app.inject({ method: "GET", url: "/api/unknown" })).statusCode).toBe(404);
  });

  it("serves raw artifact bytes for image evidence with the same path confinement", async () => {
    const harness = await createHarness();
    const raw = await harness.app.inject({
      method: "GET",
      url: `/api/runs/${harness.passedRun.id}/artifacts-raw/result.md`
    });
    expect(raw.statusCode).toBe(200);
    expect(raw.headers["content-type"]).toContain("text/markdown");
    expect(raw.body).toContain("# Result");

    const outside = await harness.app.inject({
      method: "GET",
      url: `/api/runs/${harness.passedRun.id}/artifacts-raw/${encodeURIComponent("../../../../secret.txt")}`
    });
    expect(outside.statusCode).toBe(403);
    expect(outside.json()).toMatchObject({ error: "ARTIFACT_PATH_DENIED" });
  });

  it("serves the SPA fallback without swallowing API missing routes", async () => {
    const harness = await createHarness();
    const page = await harness.app.inject({ method: "GET", url: "/experiments/example" });
    expect(page.statusCode).toBe(200);
    expect(page.headers["content-type"]).toContain("text/html");
    expect(page.body).toContain("Hearth Evaluation Console");

    const missing = await harness.app.inject({ method: "GET", url: "/api/does-not-exist" });
    expect(missing.statusCode).toBe(404);
    expect(missing.headers["content-type"]).toContain("application/json");
  });
});

async function createHarness() {
  const root = mkdtempSync(join(tmpdir(), "hearth-eval-app-"));
  cleanup.push(() => rmSync(root, { recursive: true, force: true }));
  const store = new EvalStore(":memory:");
  cleanup.push(() => store.close());
  const catalog = requireCaseCatalog(repoRoot).slice(0, 2);
  const imageSource = requireCaseCatalog(repoRoot).find((item) => item.manifest.id === "GUI-01") ?? null;
  const imageCase = imageSource ? copyCaseIntoRoot(root, imageSource) : null;
  store.syncCases(catalog);
  const first = catalog[0]!;
  const second = catalog[1]!;
  const summary = makeSummary(first.manifest.family, first.manifest.id);
  const otherSummary = makeSummary(first.manifest.family, first.manifest.id, 100, 100);
  const experiment = makeExperiment("EXP-LEFT", [first.manifest.id, second.manifest.id], summary);
  const otherExperiment = makeExperiment("EXP-RIGHT", [first.manifest.id, second.manifest.id], otherSummary);
  store.createExperiment(experiment);
  store.createExperiment(otherExperiment);

  const passedRun = makeRun(experiment, first, "passed");
  const reviewRun = makeRun(experiment, second, "needs_review", ["low_confidence"]);
  reviewRun.score = 71;
  store.createRuns([passedRun, reviewRun]);
  store.updateRun(passedRun.id, { hearthTaskId: "task-1", score: 92 });

  const grader: GraderResultRecord = {
    id: "grader-1",
    runId: passedRun.id,
    criterionId: "quality",
    source: "deterministic",
    passed: true,
    score: 100,
    confidence: null,
    reason: "内容完整",
    evidence: ["result.md"],
    model: null,
    promptHash: null,
    createdAt: new Date().toISOString()
  };
  store.replaceGraderResults(passedRun.id, [grader]);
  store.appendEvent("experiment.created", { experimentId: experiment.id, payload: { runs: 2 } });
  store.appendEvent("run.finished", { experimentId: experiment.id, runId: passedRun.id, payload: { status: "passed" } });

  const artifactRoot = join(root, ".hearth", "eval-artifacts");
  mkdirSync(join(root, passedRun.outputDir), { recursive: true });
  writeFileSync(join(root, passedRun.outputDir, "result.md"), "# Result\n\ncomplete", "utf8");
  writeFileSync(join(root, "secret.txt"), "do not expose", "utf8");
  const webDist = join(root, "web-dist");
  mkdirSync(webDist, { recursive: true });
  writeFileSync(join(webDist, "index.html"), "<!doctype html><title>Hearth Evaluation Console</title>", "utf8");

  const runner = {
    collectEnvironment: async () => experiment.environment,
    createExperiment: (request: CreateExperimentRequest, environment: ExperimentEnvironment) => {
      const created = makeExperiment("EXP-NEW", request.caseIds, null, environment);
      store.createExperiment(created);
      return created;
    },
    start: () => undefined,
    cancel: (id: string) => store.getExperiment(id),
    summarize: (id: string) => id === experiment.id ? summary : store.getExperiment(id)?.summary ?? null,
    metricsForRun: () => [],
    review: (runId: string, decision: "pass" | "fail" | "unknown", reviewer = "local", note = "") => {
      const now = new Date().toISOString();
      const record: HumanReviewRecord = {
        id: `review-${runId}`,
        runId,
        reviewer,
        decision,
        score: decision === "pass" ? 92 : decision === "fail" ? 0 : null,
        note,
        createdAt: now,
        updatedAt: now
      };
      store.upsertHumanReview(record);
      store.updateRun(runId, { status: decision === "pass" ? "passed" : decision === "fail" ? "failed" : "needs_review", finishedAt: now, updatedAt: now });
      return record;
    }
  } as unknown as EvalRunner;

  const client = {
    baseUrl: "http://127.0.0.1:4317",
    health: async () => ({
      status: "ok",
      now: new Date().toISOString(),
      schemaVersion: 14,
      instanceId: "test-instance",
      chatModel: { configured: true, settings: { model: "judge-model" } }
    }),
    executors: async () => ({
      executors: [{ id: "codex", name: "Codex", description: "local executor", capabilities: ["files"], health: { canRun: true, version: "1.0.0" } }]
    }),
    getTask: async (id: string) => ({ task: { id, status: "completed" } })
  } as unknown as HearthClient;

  const app = await buildEvalApp({
    store,
    runner,
    client,
    catalog: new Map([...catalog, ...(imageCase ? [imageCase] : [])].map((item) => [item.manifest.id, item])),
    catalogIssues: 0,
    repoRoot: root,
    artifactRoot,
    dataDir: join(root, "data"),
    evalVersion: "test",
    webDist
  });
  cleanup.push(() => app.close());

  return { app, root, store, client, catalog, summary, experiment, otherExperiment, passedRun, reviewRun };
}

function copyCaseIntoRoot(root: string, source: LoadedCase): LoadedCase {
  const target = join(root, "eval", "catalog", "v2", "cases", source.manifest.id);
  mkdirSync(join(root, "eval", "catalog", "v2", "cases"), { recursive: true });
  cpSync(source.directory, target, { recursive: true });
  return { ...source, directory: target };
}

function makeExperiment(
  id: string,
  caseIds: string[],
  summary: ExperimentSummary | null,
  environment = makeEnvironment()
): ExperimentRecord {
  const now = new Date().toISOString();
  return {
    id,
    name: id,
    status: "completed",
    config: {
      name: id,
      caseIds,
      executorIds: ["codex"],
      repetitions: 1,
      runMode: "offline",
      autoJudge: true,
      autoRetry: true,
      maxConcurrency: 1,
      baselineExperimentId: null
    },
    environment,
    createdAt: now,
    startedAt: now,
    finishedAt: now,
    summary
  };
}

function makeEnvironment(): ExperimentEnvironment {
  return {
    hearthUrl: "http://127.0.0.1:4317",
    hearthNow: new Date().toISOString(),
    schemaVersion: 14,
    instanceId: "test-instance",
    executorSettings: {},
    judgeModel: "judge-model",
    evalVersion: "test"
  };
}

function makeRun(
  experiment: ExperimentRecord,
  loaded: { manifest: { id: string; version: number }; contentHash: string },
  status: ExperimentRunRecord["status"],
  reviewReasons: ExperimentRunRecord["reviewReasons"] = []
): ExperimentRunRecord {
  const now = new Date().toISOString();
  const caseKey = loaded.manifest.id;
  return {
    id: `run-${experiment.id}-${caseKey}`,
    experimentId: experiment.id,
    caseKey,
    caseVersion: loaded.manifest.version,
    caseContentHash: loaded.contentHash,
    executorId: "codex",
    repetition: 1,
    status,
    hearthTaskId: null,
    outputDir: `.hearth/eval-artifacts/${experiment.id}/${caseKey}/codex/r1`,
    externalRef: `eval:${experiment.id}:${caseKey}:codex:r1`,
    attempt: 1,
    startedAt: now,
    finishedAt: now,
    score: status === "passed" ? 92 : null,
    error: null,
    reviewReasons,
    createdAt: now,
    updatedAt: now
  };
}

function makeSummary(family: ExperimentSummary["families"][number]["family"], caseKey: string, passRate = 100, avgScore = 92): ExperimentSummary {
  return {
    experimentId: "EXP-LEFT",
    totalRuns: 2,
    passed: 1,
    failed: 0,
    blocked: 0,
    needsReview: 1,
    scored: 1,
    passRate,
    passRateResolved: passRate,
    passRateAll: passRate / 2,
    unresolvedCount: 1,
    wilson95: { lower: 0.2, upper: 1 },
    avgScore,
    avgDurationMs: 1200,
    inputTokens: 100,
    outputTokens: 50,
    retries: 0,
    approvals: 1,
    families: [{
      family,
      total: 1,
      passed: 1,
      failed: 0,
      blocked: 0,
      needsReview: 0,
      scored: 1,
      passRate,
      passRateResolved: passRate,
      passRateAll: passRate,
      unresolvedCount: 0,
      avgScore
    }],
    metrics: [],
    judgeCalibration: {
      expectedRuns: 0,
      judgedRuns: 0,
      coverage: null,
      reviewedRuns: 0,
      agreement: null,
      falsePass: 0,
      falseFail: 0,
      lowConfidenceRuns: 0,
      lowConfidenceRate: null
    },
    failureDiagnostics: [],
    generatedAt: new Date().toISOString()
  };
}
