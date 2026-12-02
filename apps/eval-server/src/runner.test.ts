import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Fastify from "fastify";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AgentAdapter } from "./agent-adapter.ts";
import { loadCaseCatalog } from "@hearth/eval-core/node";
import { HearthClient } from "./hearth-client.ts";
import { HearthJudgeAdapter, type JudgeAdapter } from "./judge-adapter.ts";
import { EvalRunner } from "./runner.ts";
import { EvalStore } from "./store.ts";
import { resolveRunOutputDir } from "./artifact-path.ts";

const cleanup: Array<() => Promise<void> | void> = [];

afterEach(async () => {
  for (const fn of cleanup.splice(0).reverse()) await fn();
});

describe("EvalRunner", () => {
  it.each(["hearth", "custom"] as const)("runs one offline case through creation, grading, judging, and summary with %s", async (adapter) => {
    const root = mkdtempSync(join(tmpdir(), "hearth-eval-runner-"));
    const client = adapter === "hearth"
      ? new HearthClient({
        baseUrl: (await fixture(root)).url,
        artifactStorage: { repoRoot: root, artifactRoot: join(root, ".hearth", "eval-artifacts") }
      })
      : fakeAgent(root);
    const judge = client instanceof HearthClient ? new HearthJudgeAdapter(client) : fakeJudge();
    const store = new EvalStore(":memory:");
    cleanup.push(() => store.close());
    const loaded = loadCaseCatalog(root, "eval/cases");
    expect(loaded.issues).toEqual([]);
    const catalog = new Map(loaded.cases.map((item) => [item.manifest.id, item]));
    store.syncCases(loaded.cases);
    const runner = new EvalRunner({
      store,
      client,
      judge,
      repoRoot: root,
      catalog,
      evalVersion: "test",
      pollIntervalMs: 5
    });
    const environment = await runner.collectEnvironment("judge-model");
    const experiment = runner.createExperiment({
      name: "runner-test",
      caseIds: ["TEST01"],
      executorIds: ["codex"],
      repetitions: 1,
      runMode: "offline",
      autoJudge: true,
      autoRetry: true,
      maxConcurrency: 1
    }, environment);
    runner.start(experiment.id);
    const finished = await waitFor(() => store.getExperiment(experiment.id)?.status === "completed" || store.getExperiment(experiment.id)?.status === "needs_review");
    expect(finished).toBe(true);
    const run = store.listRuns(experiment.id)[0];
    expect(run?.status).toBe("passed");
    expect(run?.score).toBe(100);
    expect(run?.queuedAt).toBeTruthy();
    expect(run?.taskStartedAt).toBeTruthy();
    expect(run?.taskFinishedAt).toBeTruthy();
    expect(run?.gradedAt).toBeTruthy();
    if (adapter === "custom") {
      expect(existsSync(join(root, ".hearth", "eval-artifacts"))).toBe(true);
      expect(client.getArtifacts).toHaveBeenCalledExactlyOnceWith({ taskId: "custom-task", outputDir: run?.outputDir });
      expect(judge.judge).toHaveBeenCalledExactlyOnceWith({
        taskId: "custom-task",
        artifacts: {
          "result.md": { text: "# Result\n\ncomplete", bytes: 18, mimeType: "text/markdown" },
          "inputs/input.md": { text: "input", bytes: 5, mimeType: "application/octet-stream" }
        },
        criteria: [{ id: "quality", label: "质量", rubric: "完整", points: 30 }],
        deterministic: []
      });
    }
    expect(store.listGraderResults(run?.id ?? "").map((item) => item.source)).toEqual(["deterministic", "deterministic", "judge"]);
    expect(store.getRunMetrics(run?.id ?? "")).toMatchObject({ inputTokens: 42, outputTokens: 7, retryCount: 0, approvalCount: 1 });
    const evidenceDir = resolveRunOutputDir(root, join(root, ".hearth", "eval-artifacts"), run?.outputDir ?? "");
    for (const file of ["manifest.json", "trace.json", "graders.json", "stdout.log", "stderr.log"]) {
      expect(existsSync(join(evidenceDir, file))).toBe(true);
    }
    const manifest = JSON.parse(readFileSync(join(evidenceDir, "manifest.json"), "utf8")) as Record<string, unknown>;
    expect((manifest.timings as Record<string, unknown>).taskStartedAt).toBeTruthy();
    expect((manifest.timings as Record<string, unknown>).gradedAt).toBeTruthy();
    expect(manifest.usage).toMatchObject({ inputTokens: 42, outputTokens: 7, cachedInputTokens: 0, reasoningTokens: 0 });
    expect(store.getExperiment(experiment.id)?.summary).toMatchObject({ totalRuns: 1, passed: 1, passRate: 100, avgScore: 100 });
    store.updateRun(run?.id ?? "", { reviewReasons: ["sampled"] });
    expect(runner.summarize(experiment.id)).toMatchObject({ passed: 1, failed: 0, needsReview: 0 });
    store.updateRun(run?.id ?? "", { status: "needs_review", reviewReasons: ["sampled"] });
    expect(runner.summarize(experiment.id)).toMatchObject({ passed: 0, failed: 0, needsReview: 1 });
    expect(store.getExperiment(experiment.id)?.summary?.metrics.find((metric) => metric.key === "task_success")).toMatchObject({ score: 100, sampleSize: 1 });
    expect(runner.metricsForRun(run?.id ?? "").find((metric) => metric.key === "arguments")?.score).toBe(100);
    expect(store.getExperiment(experiment.id)?.summary?.judgeCalibration).toMatchObject({
      expectedRuns: 1, judgedRuns: 1, coverage: 100, reviewedRuns: 0, agreement: null
    });
    expect(store.listEvents({ experimentId: experiment.id }).map((event) => event.type)).toContain("run.finished");
  });

  it("retains ten consecutive evidence directories with timings and token fields", async () => {
    const root = mkdtempSync(join(tmpdir(), "hearth-eval-evidence10-"));
    const client = fakeAgent(root);
    const judge = fakeJudge();
    const store = new EvalStore(":memory:");
    cleanup.push(() => store.close());
    const loaded = loadCaseCatalog(root, "eval/cases");
    expect(loaded.issues).toEqual([]);
    const catalog = new Map(loaded.cases.map((item) => [item.manifest.id, item]));
    store.syncCases(loaded.cases);
    const runner = new EvalRunner({
      store,
      client,
      judge,
      repoRoot: root,
      catalog,
      evalVersion: "test",
      pollIntervalMs: 5
    });
    const environment = await runner.collectEnvironment("judge-model");
    const experimentIds: string[] = [];
    for (let batch = 0; batch < 2; batch += 1) {
      const experiment = runner.createExperiment({
        name: `evidence-10-${batch + 1}`,
        caseIds: ["TEST01"],
        executorIds: ["codex"],
        repetitions: 5,
        runMode: "offline",
        autoJudge: true,
        autoRetry: true,
        maxConcurrency: 1
      }, environment);
      runner.start(experiment.id);
      const finished = await waitFor(() => store.getExperiment(experiment.id)?.status === "completed", 60_000);
      expect(finished).toBe(true);
      experimentIds.push(experiment.id);
    }
    const runs = experimentIds.flatMap((id) => store.listRuns(id));
    expect(runs).toHaveLength(10);
    const artifactRoot = join(root, ".hearth", "eval-artifacts");
    for (const run of runs) {
      expect(run.outputDir).toBeTruthy();
      expect(run.queuedAt).toBeTruthy();
      expect(run.taskStartedAt).toBeTruthy();
      expect(run.taskFinishedAt).toBeTruthy();
      expect(run.gradedAt).toBeTruthy();
      const evidenceDir = resolveRunOutputDir(root, artifactRoot, run.outputDir ?? "");
      for (const file of ["manifest.json", "trace.json", "graders.json", "stdout.log", "stderr.log"]) {
        expect(existsSync(join(evidenceDir, file)), `${run.id}/${file}`).toBe(true);
      }
      const manifest = JSON.parse(readFileSync(join(evidenceDir, "manifest.json"), "utf8")) as {
        usage: Record<string, number>;
        timings: Record<string, unknown>;
        cost: { usd: number | null };
      };
      expect(manifest.usage).toMatchObject({ inputTokens: 42, outputTokens: 7, cachedInputTokens: 0, reasoningTokens: 0 });
      expect(manifest.timings.taskStartedAt).toBeTruthy();
      expect(manifest.timings.taskFinishedAt).toBeTruthy();
      expect(manifest.timings.gradedAt).toBeTruthy();
      expect(manifest.cost).toHaveProperty("usd");
    }
  }, 90_000);

  it("keeps sampled runs in the human review queue", async () => {
    const root = mkdtempSync(join(tmpdir(), "hearth-eval-review-"));
    const workspace = await fixture(root, { sampleRate: 1 });
    const store = new EvalStore(":memory:");
    cleanup.push(() => store.close());
    const loaded = loadCaseCatalog(root, "eval/cases");
    const catalog = new Map(loaded.cases.map((item) => [item.manifest.id, item]));
    store.syncCases(loaded.cases);
    const runner = new EvalRunner({
      store,
      client: new HearthClient({
        baseUrl: workspace.url,
        artifactStorage: { repoRoot: root, artifactRoot: join(root, ".hearth", "eval-artifacts") }
      }),
      judge: new HearthJudgeAdapter(new HearthClient({ baseUrl: workspace.url })),
      repoRoot: root,
      catalog,
      evalVersion: "test",
      pollIntervalMs: 5
    });
    const experiment = runner.createExperiment({
      caseIds: ["TEST01"], executorIds: ["codex"], repetitions: 1, runMode: "offline",
      autoJudge: true, autoRetry: true, maxConcurrency: 1
    }, await runner.collectEnvironment("judge-model"));
    runner.start(experiment.id);
    await waitFor(() => store.getExperiment(experiment.id)?.status === "needs_review");
    const run = store.listRuns(experiment.id)[0];
    expect(run?.status).toBe("needs_review");
    expect(run?.reviewReasons).toContain("sampled");
    runner.review(run?.id ?? "", "pass", "owner", "人工确认");
    expect(store.getRun(run?.id ?? "")?.status).toBe("passed");
    expect(store.getRun(run?.id ?? "")?.reviewReasons).toContain("sampled");
    expect(store.getHumanReview(run?.id ?? "")?.decision).toBe("pass");
    expect(store.getExperiment(experiment.id)?.summary?.judgeCalibration).toMatchObject({
      reviewedRuns: 1, agreement: 100, falsePass: 0, falseFail: 0
    });
  });

  it("resumes an in-flight run by polling its existing task", async () => {
    const root = mkdtempSync(join(tmpdir(), "hearth-eval-resume-"));
    const client = fakeAgent(root);
    const judge = fakeJudge();
    const store = new EvalStore(":memory:");
    cleanup.push(() => store.close());
    const loaded = loadCaseCatalog(root, "eval/cases");
    store.syncCases(loaded.cases);
    const runner = new EvalRunner({
      store, client, judge, repoRoot: root,
      catalog: new Map(loaded.cases.map((item) => [item.manifest.id, item])),
      evalVersion: "test", pollIntervalMs: 5
    });
    const experiment = runner.createExperiment({
      caseIds: ["TEST01"], executorIds: ["custom"], repetitions: 1, runMode: "offline",
      autoJudge: true, autoRetry: false, maxConcurrency: 1
    }, await runner.collectEnvironment("judge-model"));
    const run = store.listRuns(experiment.id)[0];
    const now = new Date().toISOString();
    store.updateRun(run?.id ?? "", { status: "running", hearthTaskId: "existing-task", startedAt: now, updatedAt: now });

    const summary = await runner.resumeInterruptedRuns();

    expect(summary).toMatchObject({ resumed: 1, requeued: 0, needsReview: 0 });
    expect(client.createTask).not.toHaveBeenCalled();
    expect(client.getTask).toHaveBeenCalledWith("existing-task");
    expect(store.getRun(run?.id ?? "")?.status).toBe("passed");
    const events = store.listEvents({ experimentId: experiment.id }).map((event) => event.type);
    expect(events).toContain("run.recovered");
    expect(events).toContain("experiment.resumed");
  });

  it("does not resume a stale in-flight run", async () => {
    const root = mkdtempSync(join(tmpdir(), "hearth-eval-stale-"));
    const client = fakeAgent(root);
    const store = new EvalStore(":memory:");
    cleanup.push(() => store.close());
    const loaded = loadCaseCatalog(root, "eval/cases");
    store.syncCases(loaded.cases);
    const runner = new EvalRunner({
      store, client, judge: fakeJudge(), repoRoot: root,
      catalog: new Map(loaded.cases.map((item) => [item.manifest.id, item])),
      evalVersion: "test", pollIntervalMs: 5
    });
    const experiment = runner.createExperiment({
      caseIds: ["TEST01"], executorIds: ["custom"], repetitions: 1, runMode: "offline",
      autoJudge: false, autoRetry: false, maxConcurrency: 1
    }, await runner.collectEnvironment(null));
    const run = store.listRuns(experiment.id)[0];
    store.updateRun(run?.id ?? "", {
      status: "grading", hearthTaskId: "stale-task", updatedAt: "2020-01-01T00:00:00.000Z"
    });

    const summary = await runner.resumeInterruptedRuns();

    expect(summary).toMatchObject({ needsReview: 1, resumed: 0 });
    expect(client.getTask).not.toHaveBeenCalled();
    expect(store.getRun(run?.id ?? "")?.status).toBe("needs_review");
  });

  it("replays fixed evidence and blocks regressions against a baseline", async () => {
    const root = mkdtempSync(join(tmpdir(), "hearth-eval-replay-"));
    const client = fakeAgent(root);
    const store = new EvalStore(":memory:");
    cleanup.push(() => store.close());
    const loaded = loadCaseCatalog(root, "eval/cases");
    store.syncCases(loaded.cases);
    const runner = new EvalRunner({
      store, client, judge: fakeJudge(), repoRoot: root,
      catalog: new Map(loaded.cases.map((item) => [item.manifest.id, item])),
      evalVersion: "test", pollIntervalMs: 5
    });
    const baseline = runner.createExperiment({
      caseIds: ["TEST01"], executorIds: ["custom"], repetitions: 1, runMode: "offline",
      autoJudge: true, autoRetry: false, maxConcurrency: 1
    }, await runner.collectEnvironment("judge-model"));
    runner.start(baseline.id);
    await waitFor(() => store.getExperiment(baseline.id)?.status === "completed");
    const baselineRun = store.listRuns(baseline.id)[0];
    expect(baselineRun?.status).toBe("passed");

    const target = runner.createExperiment({
      caseIds: ["TEST01"], executorIds: ["custom"], repetitions: 1, runMode: "offline",
      autoJudge: true, autoRetry: false, maxConcurrency: 1, baselineExperimentId: baseline.id
    }, await runner.collectEnvironment("judge-model"));
    const targetRun = store.listRuns(target.id)[0];
    if (!targetRun || !baselineRun) throw new Error("missing run");
    store.replaceGraderResults(targetRun.id, store.listGraderResults(baselineRun.id).map((record) => ({
      ...record, id: `copy-${record.id}`, runId: targetRun.id
    })));
    const trace = store.getTrace(baselineRun.id);
    if (trace) store.saveTrace(targetRun.id, trace);
    const artifactDir = join(root, targetRun.outputDir);
    mkdirSync(artifactDir, { recursive: true });
    writeFileSync(join(artifactDir, "result.md"), "wrong", "utf8");

    const report = runner.regressionReport(target.id, baseline.id);

    expect(report.regressionBlocked).toBe(true);
    expect(report.regressions).toBe(1);
    expect(report.cases[0]).toMatchObject({
      caseKey: "TEST01", baselineStatus: "passed", verdict: "failed", regression: true
    });
    expect(report.cases[0]?.deterministicChanged).toBe(true);
  });

  it("treats missing replay evidence as a blocking gap for a passed baseline", async () => {
    const root = mkdtempSync(join(tmpdir(), "hearth-eval-replay-missing-"));
    const client = fakeAgent(root);
    const store = new EvalStore(":memory:");
    cleanup.push(() => store.close());
    const loaded = loadCaseCatalog(root, "eval/cases");
    store.syncCases(loaded.cases);
    const runner = new EvalRunner({
      store, client, judge: fakeJudge(), repoRoot: root,
      catalog: new Map(loaded.cases.map((item) => [item.manifest.id, item])),
      evalVersion: "test", pollIntervalMs: 5
    });
    const baseline = runner.createExperiment({
      caseIds: ["TEST01"], executorIds: ["custom"], repetitions: 1, runMode: "offline",
      autoJudge: false, autoRetry: false, maxConcurrency: 1
    }, await runner.collectEnvironment(null));
    runner.start(baseline.id);
    await waitFor(() => store.getExperiment(baseline.id)?.status === "completed");
    const target = runner.createExperiment({
      caseIds: ["TEST01"], executorIds: ["custom"], repetitions: 1, runMode: "offline",
      autoJudge: false, autoRetry: false, maxConcurrency: 1, baselineExperimentId: baseline.id
    }, await runner.collectEnvironment(null));

    const report = runner.regressionReport(target.id, baseline.id);

    expect(report.regressionBlocked).toBe(true);
    expect(report.missingEvidence).toBe(1);
    expect(report.blockingMissingEvidence).toBe(1);
  });

  it.each(["missing", "unavailable"] as const)("records %s adapter artifacts without passing the run", async (failure) => {
    const root = mkdtempSync(join(tmpdir(), "hearth-eval-artifact-failure-"));
    const client = fakeAgent(root);
    const judge = fakeJudge();
    if (failure === "missing") client.getArtifacts.mockResolvedValue({});
    else client.getArtifacts.mockRejectedValue(new Error("Artifact service unavailable"));
    const store = new EvalStore(":memory:");
    cleanup.push(() => store.close());
    const loaded = loadCaseCatalog(root, "eval/cases");
    store.syncCases(loaded.cases);
    const runner = new EvalRunner({
      store, client, judge, repoRoot: root,
      catalog: new Map(loaded.cases.map((item) => [item.manifest.id, item])),
      evalVersion: "test", pollIntervalMs: 5
    });
    const experiment = runner.createExperiment({
      caseIds: ["TEST01"], executorIds: ["custom"], repetitions: 1, runMode: "offline",
      autoJudge: false, autoRetry: false, maxConcurrency: 1
    }, await runner.collectEnvironment(null));
    runner.start(experiment.id);
    const expectedStatus = failure === "missing" ? "failed" : "error";
    expect(await waitFor(() => store.listRuns(experiment.id)[0]?.status === expectedStatus)).toBe(true);
    const run = store.listRuns(experiment.id)[0];
    expect(run?.error).toContain(failure === "missing" ? "BLOCKER_FAILED" : "Artifact service unavailable");
    expect(client.getArtifacts).toHaveBeenCalledExactlyOnceWith({ taskId: "custom-task", outputDir: run?.outputDir });
    expect(judge.judge).not.toHaveBeenCalled();
  });

  it.each(["missing", "unavailable", "retry"] as const)("handles a %s independent judge", async (mode) => {
    const root = mkdtempSync(join(tmpdir(), "hearth-eval-judge-"));
    const client = fakeAgent(root);
    const judge = fakeJudge();
    if (mode === "unavailable") judge.judge.mockRejectedValue(Object.assign(new Error("Judge unavailable"), {
      diagnostics: { finishReason: "length", maxTokens: 8000 }
    }));
    if (mode === "retry") judge.judge.mockRejectedValueOnce(new Error("Temporary judge failure"));
    const store = new EvalStore(":memory:");
    cleanup.push(() => store.close());
    const loaded = loadCaseCatalog(root, "eval/cases");
    store.syncCases(loaded.cases);
    const runner = new EvalRunner({
      store, client, repoRoot: root,
      ...(mode === "missing" ? {} : { judge }),
      catalog: new Map(loaded.cases.map((item) => [item.manifest.id, item])),
      evalVersion: "test", pollIntervalMs: 5
    });
    const experiment = runner.createExperiment({
      caseIds: ["TEST01"], executorIds: ["custom"], repetitions: 1, runMode: "offline",
      autoJudge: true, autoRetry: true, maxConcurrency: 1
    }, await runner.collectEnvironment("custom-judge"));
    runner.start(experiment.id);
    expect(await waitFor(() => store.listEvents({ experimentId: experiment.id })
      .some((event) => event.type === "run.finished"))).toBe(true);
    const run = store.listRuns(experiment.id)[0];
    const events = store.listEvents({ experimentId: experiment.id }).map((event) => event.type);
    expect(judge.judge).toHaveBeenCalledTimes(mode === "missing" ? 0 : 2);
    if (mode === "retry") {
      expect(run?.status).toBe("passed");
      expect(events).toContain("run.judge-retry");
      expect(judge.judge.mock.calls[0]).toEqual(judge.judge.mock.calls[1]);
      expect(store.listGraderResults(run?.id ?? "")).toContainEqual(expect.objectContaining({
        source: "judge", model: "custom-judge", promptHash: "c".repeat(64), evidence: ["complete"]
      }));
    } else {
      expect(run?.status).toBe("needs_review");
      expect(run?.reviewReasons).toContain("judge_unavailable");
      expect(events).toContain("run.judge-unavailable");
      if (mode === "unavailable") {
        expect(store.listEvents({ experimentId: experiment.id }).find((event) => event.type === "run.judge-unavailable")?.payload)
          .toMatchObject({ error: "Judge unavailable", diagnostics: { finishReason: "length", maxTokens: 8000 } });
      }
      expect(store.listGraderResults(run?.id ?? "").every((item) => item.source === "deterministic")).toBe(true);
    }
  });

  it("syncs intermediate progress and clears waiting when the task resumes", async () => {
    const root = mkdtempSync(join(tmpdir(), "hearth-eval-progress-"));
    const client = fakeAgent(root);
    let status = "waiting_input";
    let nextAction = "需要输入";
    client.getTask.mockImplementation(async (id) => ({ task: { id, status, nextAction } }));
    const store = new EvalStore(":memory:");
    cleanup.push(() => store.close());
    const loaded = loadCaseCatalog(root, "eval/cases");
    store.syncCases(loaded.cases);
    const runner = new EvalRunner({ store, client, judge: fakeJudge(), repoRoot: root,
      catalog: new Map(loaded.cases.map((item) => [item.manifest.id, item])), evalVersion: "test", pollIntervalMs: 5 });
    const experiment = runner.createExperiment({ caseIds: ["TEST01"], executorIds: ["custom"], repetitions: 1,
      runMode: "offline", autoJudge: false, autoRetry: false, maxConcurrency: 1 }, await runner.collectEnvironment(null));
    runner.start(experiment.id);
    try {
      await vi.waitFor(() => expect(store.listRuns(experiment.id)[0]?.status).toBe("waiting"));
      status = "running";
      nextAction = "正在保存产物";
      await vi.waitFor(() => expect(store.listRuns(experiment.id)[0]).toMatchObject({ status: "running", error: null }));
      await vi.waitFor(() => expect(client.getTask.mock.calls.length).toBeGreaterThan(5));
      const events = store.listEvents({ experimentId: experiment.id });
      expect(events.filter((event) => event.type === "run.progress")).toHaveLength(1);
      expect(events.find((event) => event.type === "run.progress")?.payload).toEqual({ status, nextAction });
    } finally {
      status = "completed";
      await vi.waitFor(() => expect(store.listEvents({ experimentId: experiment.id }).some((event) => event.type === "run.finished")).toBe(true));
    }
  });

  it("submits, polls, and cancels a task through a custom adapter", async () => {
    const root = mkdtempSync(join(tmpdir(), "hearth-eval-adapter-"));
    const client = fakeAgent(root);
    const judge = fakeJudge();
    let status = "running";
    client.getTask.mockImplementation(async (id) => ({ task: { id, status } }));
    client.cancelTask.mockImplementation(async () => {
      status = "cancelled";
      return { ok: true };
    });
    const store = new EvalStore(":memory:");
    cleanup.push(() => store.close());
    const loaded = loadCaseCatalog(root, "eval/cases");
    store.syncCases(loaded.cases);
    const runner = new EvalRunner({
      store, client, judge, repoRoot: root,
      catalog: new Map(loaded.cases.map((item) => [item.manifest.id, item])),
      evalVersion: "test", pollIntervalMs: 5
    });
    const experiment = runner.createExperiment({
      caseIds: ["TEST01"], executorIds: ["custom"], repetitions: 1, runMode: "offline",
      autoJudge: false, autoRetry: false, maxConcurrency: 1
    }, await runner.collectEnvironment(null));
    runner.start(experiment.id);
    await vi.waitFor(() => expect(client.getTask).toHaveBeenCalledWith("custom-task"));
    runner.cancel(experiment.id);
    // Wait for the worker to finish before closing its database.
    expect(await waitFor(() => store.listEvents({ experimentId: experiment.id })
      .some((event) => event.type === "run.finished"))).toBe(true);
    expect(client.createTask).toHaveBeenCalledTimes(1);
    expect(client.createTask).toHaveBeenCalledWith(expect.objectContaining({ executorId: "custom", runMode: "offline" }));
    expect(client.cancelTask).toHaveBeenCalledExactlyOnceWith("custom-task");
    expect(judge.judge).not.toHaveBeenCalled();
    expect(store.listRuns(experiment.id)[0]).toMatchObject({ hearthTaskId: "custom-task", status: "cancelled" });
    expect(store.getExperiment(experiment.id)?.status).toBe("cancelled");
  });
});

async function waitFor(predicate: () => boolean, timeoutMs = 5_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return predicate();
}

function createCaseFixture(root: string, options: { sampleRate?: number } = {}) {
  const caseDir = join(root, "eval", "cases", "TEST01");
  mkdirSync(join(caseDir, "golden"), { recursive: true });
  writeFileSync(join(caseDir, "input.md"), "input", "utf8");
  writeFileSync(join(caseDir, "golden", "result.md"), "# Result\n\ncomplete", "utf8");
  const manifest = {
    schemaVersion: 1,
    id: "TEST01",
    version: 1,
    title: "测试评测",
    family: "documents",
    difficulty: "normal",
    runModes: ["offline"],
    description: "test",
    goal: "生成结果",
    tags: ["test"],
    timeoutMs: 30_000,
    inputs: [{ kind: "file", label: "输入", path: "input.md" }],
    expectedOutputs: ["result.md"],
    graders: [
      { id: "file", title: "文件", config: { kind: "file", path: "result.md", minBytes: 5 } },
      { id: "text", title: "内容", config: { kind: "text", path: "result.md", includes: ["complete"] } }
    ],
    criteria: [
      { id: "exists", label: "存在", source: "deterministic", points: 30, severity: "blocker", graderId: "file" },
      { id: "content", label: "内容", source: "deterministic", points: 30, severity: "scored", graderId: "text" },
      { id: "quality", label: "质量", source: "judge", points: 30, severity: "scored", rubric: "完整" },
      { id: "human", label: "复核", source: "human", points: 10, severity: "scored" }
    ],
    humanReview: { prompt: "检查", sampleRate: options.sampleRate ?? 0 }
  };
  writeFileSync(join(caseDir, "case.json"), JSON.stringify(manifest, null, 2), "utf8");
  return caseDir;
}

async function fixture(root: string, options: { sampleRate?: number } = {}) {
  const caseDir = createCaseFixture(root, options);
  const app = Fastify();
  app.post("/api/eval/tasks", async (request) => {
    const body = request.body as { outputDir: string };
    const target = join(root, body.outputDir, "result.md");
    mkdirSync(join(target, ".."), { recursive: true });
    copyFileSync(join(caseDir, "golden", "result.md"), target);
    return { task: { id: "task-1", status: "completed", outputDir: body.outputDir }, created: true };
  });
  app.get("/api/tasks/:id", async () => ({
    task: { id: "task-1", status: "completed", error: null },
    runs: [{ attempt: 1, status: "completed", usage: { inputTokens: 42, outputTokens: 7 } }],
    approvals: [{ id: "approval-1" }]
  }));
  app.post("/api/eval/judge", async () => ({
    model: "judge-model",
    promptHash: "b".repeat(64),
    criteria: [{ id: "quality", passed: true, confidence: 0.92, reason: "完整", evidence: ["complete"] }],
    overallConfidence: 0.92,
    usage: { inputTokens: 10, outputTokens: 5 }
  }));
  app.get("/api/health", async () => ({ now: new Date().toISOString(), schemaVersion: 1, instanceId: "fake" }));
  app.post("/api/tasks/:id/cancel", async () => ({ ok: true }));
  await app.listen({ host: "127.0.0.1", port: 0 });
  cleanup.push(() => app.close());
  const address = app.server.address();
  if (!address || typeof address === "string") throw new Error("fake server has no port");
  return { url: `http://127.0.0.1:${address.port}` };
}

function fakeAgent(root: string) {
  createCaseFixture(root);
  return {
    baseUrl: "memory://custom-agent",
    health: vi.fn<AgentAdapter["health"]>(async () => ({ instanceId: "custom" })),
    createTask: vi.fn<AgentAdapter["createTask"]>(async () => ({
      task: { id: "custom-task", status: "running" }, created: true
    })),
    getArtifacts: vi.fn<AgentAdapter["getArtifacts"]>(async () => ({
      "result.md": { text: "# Result\n\ncomplete", bytes: 18, mimeType: "text/markdown" }
    })),
    getTask: vi.fn<AgentAdapter["getTask"]>(async (id) => ({
      task: { id, status: "completed" },
      runs: [{ attempt: 1, status: "completed", usage: { inputTokens: 42, outputTokens: 7 } }],
      approvals: [{ id: "approval-1" }]
    })),
    cancelTask: vi.fn<AgentAdapter["cancelTask"]>(async () => ({ ok: true }))
  } satisfies AgentAdapter;
}

function fakeJudge() {
  return {
    judge: vi.fn<JudgeAdapter["judge"]>(async () => ({
      model: "custom-judge", promptHash: "c".repeat(64),
      criteria: [{ id: "quality", passed: true, confidence: 0.92, reason: "complete", evidence: ["complete"] }],
      overallConfidence: 0.92, usage: { inputTokens: 10, outputTokens: 5 }
    }))
  } satisfies JudgeAdapter;
}
