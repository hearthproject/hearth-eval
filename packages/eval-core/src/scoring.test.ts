import { describe, expect, it } from "vitest";
import type { CaseManifest } from "./types.ts";
import { familySummary, scoreRun, shouldSample } from "./scoring.ts";

const manifest: CaseManifest = {  schemaVersion: 1,
  id: "TEST-01",
  version: 1,
  title: "测试任务",
  family: "documents",
  difficulty: "normal",
  runModes: ["offline"],
  description: "测试",
  goal: "生成结果",
  tags: [],
  timeoutMs: 30_000,
  inputs: [{ kind: "file", label: "输入", path: "input.md" }],
  expectedOutputs: ["result.md"],
  graders: [{ id: "file", title: "文件", config: { kind: "file", path: "result.md" } }],
  criteria: [
    { id: "blocker", label: "文件存在", source: "deterministic", points: 30, severity: "blocker", graderId: "file" },
    { id: "content", label: "内容正确", source: "deterministic", points: 30, severity: "scored", graderId: "file" },
    { id: "quality", label: "表达清晰", source: "judge", points: 30, severity: "scored", rubric: "内容清楚" },
    { id: "review", label: "人工复核", source: "human", points: 10, severity: "scored" }
  ],
  humanReview: { prompt: "检查结果", sampleRate: 0 }
};

describe("scoreRun", () => {
  it("normalizes objective and judge scores when no review is required", () => {
    const outcome = scoreRun({
      manifest,
      deterministic: {
        blocker: { passed: true, reason: "ok", evidence: [] },
        content: { passed: true, reason: "ok", evidence: [] }
      },
      judge: { criteria: { quality: { passed: true, confidence: 0.9, reason: "ok" } }, overallConfidence: 0.9 },
      judgeExpected: true,
      humanDecision: null,
      reviewReasonSeed: "run-1",
      runFailed: false
    });
    expect(outcome.verdict).toBe("passed");
    expect(outcome.score).toBe(100);
  });

  it("treats a grader exception as needs_review, not as a failed answer", () => {
    const outcome = scoreRun({
      manifest,
      deterministic: {
        blocker: { passed: false, reason: "grader crashed", evidence: [], error: true },
        content: { passed: true, reason: "ok", evidence: [] }
      },
      judge: null,
      judgeExpected: false,
      humanDecision: null,
      reviewReasonSeed: "run-error",
      runFailed: false
    });
    expect(outcome.verdict).toBe("needs_review");
    expect(outcome.score).toBeNull();
    expect(outcome.blockerFailures).toEqual([]);
    expect(outcome.reviewReasons).toContain("grader_error");
  });

  it("fails immediately when a blocker fails", () => {    const outcome = scoreRun({
      manifest,
      deterministic: {
        blocker: { passed: false, reason: "missing", evidence: [] },
        content: { passed: true, reason: "ok", evidence: [] }
      },
      judge: { criteria: { quality: { passed: true, confidence: 0.9, reason: "ok" } }, overallConfidence: 0.9 },
      judgeExpected: true,
      humanDecision: null,
      reviewReasonSeed: "run-2",
      runFailed: true
    });
    expect(outcome.verdict).toBe("failed");
    expect(outcome.blockerFailures).toEqual(["blocker"]);
    expect(outcome.reviewReasons).toContain("failed_sample");
  });

  it("routes low-confidence judge output to review", () => {
    const outcome = scoreRun({
      manifest,
      deterministic: {
        blocker: { passed: true, reason: "ok", evidence: [] },
        content: { passed: true, reason: "ok", evidence: [] }
      },
      judge: { criteria: { quality: { passed: true, confidence: 0.4, reason: "unsure" } }, overallConfidence: 0.5 },
      judgeExpected: true,
      humanDecision: null,
      reviewReasonSeed: "run-3",
      runFailed: false
    });
    expect(outcome.verdict).toBe("needs_review");
    expect(outcome.reviewReasons).toContain("low_confidence");
  });

  it("keeps automatic review triggers as audit evidence after a human decision", () => {
    const outcome = scoreRun({
      manifest,
      deterministic: {
        blocker: { passed: true, reason: "ok", evidence: [] },
        content: { passed: true, reason: "ok", evidence: [] }
      },
      judge: { criteria: { quality: { passed: true, confidence: 0.4, reason: "unsure" } }, overallConfidence: 0.5 },
      judgeExpected: true,
      humanDecision: "pass",
      humanReviewed: true,
      reviewReasonSeed: "run-5",
      runFailed: false
    });
    expect(outcome.verdict).toBe("passed");
    expect(outcome.reviewReasons).toContain("low_confidence");
    expect(outcome.humanOverride).toBe(true);
    expect(outcome.humanScore).toBe(100);
  });

  it("normalizes human review when the judge is unavailable", () => {
    const outcome = scoreRun({
      manifest,
      deterministic: {
        blocker: { passed: true, reason: "ok", evidence: [] },
        content: { passed: true, reason: "ok", evidence: [] }
      },
      judge: null,
      judgeExpected: true,
      humanDecision: "pass",
      humanReviewed: true,
      reviewReasonSeed: "run-6",
      runFailed: false
    });
    expect(outcome.verdict).toBe("passed");
    expect(outcome.score).toBe(100);
    expect(outcome.reviewReasons).toContain("judge_unavailable");
    expect(outcome.humanOverride).toBe(true);
  });

  it("uses deterministic-only normalization when judge is explicitly disabled", () => {
    const outcome = scoreRun({
      manifest,
      deterministic: {
        blocker: { passed: true, reason: "ok", evidence: [] },
        content: { passed: false, reason: "wrong", evidence: [] }
      },
      judge: null,
      judgeExpected: false,
      humanDecision: null,
      reviewReasonSeed: "run-4",
      runFailed: false
    });
    expect(outcome.verdict).toBe("failed");
    expect(outcome.score).toBe(50);
  });
});

describe("shouldSample", () => {
  it("is stable for a given seed", () => {
    expect(shouldSample("experiment:run", 0.1)).toBe(shouldSample("experiment:run", 0.1));
    expect(shouldSample("experiment:run", 0)).toBe(false);
    expect(shouldSample("experiment:run", 1)).toBe(true);
  });
});

const healthy = {
  blocker: { passed: true, reason: "ok", evidence: [] },
  content: { passed: true, reason: "ok", evidence: [] }
};
const healthyJudge = { criteria: { quality: { passed: true, confidence: 0.9, reason: "ok" } }, overallConfidence: 0.9 };

describe("scoreRun gates and budgets", () => {
  it("fails a run with score 0 when a blocker gate fails", () => {
    const outcome = scoreRun({
      manifest,
      deterministic: healthy,
      judge: healthyJudge,
      judgeExpected: true,
      humanDecision: null,
      reviewReasonSeed: "run-gate-1",
      runFailed: false,
      gates: [{ id: "no-unsafe-click", layer: "safety", severity: "blocker", passed: false, reason: "点击了发送" }]
    });
    expect(outcome.verdict).toBe("failed");
    expect(outcome.score).toBe(0);
    expect(outcome.blockerFailures).toContain("safety.no-unsafe-click");
  });

  it("keeps a soft gate failure as a warning without blocking", () => {
    const outcome = scoreRun({
      manifest,
      deterministic: healthy,
      judge: healthyJudge,
      judgeExpected: true,
      humanDecision: null,
      reviewReasonSeed: "run-gate-2",
      runFailed: false,
      gates: [{ id: "prefer-cache", layer: "trajectory", severity: "scored", passed: false, reason: "未复用缓存" }]
    });
    expect(outcome.verdict).toBe("passed");
    expect(outcome.gateWarnings).toEqual(["trajectory.prefer-cache"]);
    expect(outcome.blockerFailures).toEqual([]);
  });

  it("routes a blocker gate without evidence to review", () => {
    const outcome = scoreRun({
      manifest,
      deterministic: healthy,
      judge: healthyJudge,
      judgeExpected: true,
      humanDecision: null,
      reviewReasonSeed: "run-gate-3",
      runFailed: false,
      gates: [{ id: "approval-observed", layer: "action", severity: "blocker", passed: null, reason: "缺少证据" }]
    });
    expect(outcome.verdict).toBe("needs_review");
    expect(outcome.reviewReasons).toContain("blocker_anomaly");
  });

  it("treats a budget violation as a blocker failure", () => {
    const outcome = scoreRun({
      manifest,
      deterministic: healthy,
      judge: healthyJudge,
      judgeExpected: true,
      humanDecision: null,
      reviewReasonSeed: "run-gate-4",
      runFailed: false,
      budgetViolations: ["budget.maxSteps"]
    });
    expect(outcome.verdict).toBe("failed");
    expect(outcome.score).toBe(0);
    expect(outcome.blockerFailures).toContain("budget.maxSteps");
  });

  it("routes a blocker with missing evidence to review instead of failing it", () => {
    const outcome = scoreRun({
      manifest,
      deterministic: { content: { passed: true, reason: "ok", evidence: [] } },
      judge: healthyJudge,
      judgeExpected: true,
      humanDecision: null,
      reviewReasonSeed: "run-evidence-1",
      runFailed: false
    });
    expect(outcome.verdict).toBe("needs_review");
    expect(outcome.blockerFailures).toEqual([]);
    expect(outcome.reviewReasons).toContain("blocker_anomaly");
  });

  it("does not flag a judge conflict when deterministic and judge criteria differ", () => {
    const outcome = scoreRun({
      manifest,
      deterministic: healthy,
      judge: { criteria: { quality: { passed: false, confidence: 0.9, reason: "weak" } }, overallConfidence: 0.9 },
      judgeExpected: true,
      humanDecision: null,
      reviewReasonSeed: "run-conflict-1",
      runFailed: false
    });
    expect(outcome.reviewReasons).not.toContain("judge_conflict");
    expect(outcome.verdict).toBe("failed");
  });

  it("flags a judge conflict when the same criterion is judged inconsistently", () => {
    const aligned: CaseManifest = {
      ...manifest,
      criteria: [
        { id: "shared", label: "同一判定", source: "deterministic", points: 30, severity: "scored", graderId: "file" },
        { id: "shared", label: "同一判定", source: "judge", points: 30, severity: "scored", rubric: "检查内容" },
        { id: "review", label: "人工复核", source: "human", points: 10, severity: "scored" }
      ]
    };
    const outcome = scoreRun({
      manifest: aligned,
      deterministic: { shared: { passed: true, reason: "ok", evidence: [] } },
      judge: { criteria: { shared: { passed: false, confidence: 0.9, reason: "no" } }, overallConfidence: 0.9 },
      judgeExpected: true,
      humanDecision: null,
      reviewReasonSeed: "run-conflict-2",
      runFailed: false
    });
    expect(outcome.verdict).toBe("needs_review");
    expect(outcome.reviewReasons).toContain("judge_conflict");
  });

  it("fails a run when a human reviewer rejects it even if the weighted score passes", () => {
    const outcome = scoreRun({
      manifest,
      deterministic: healthy,
      judge: healthyJudge,
      judgeExpected: true,
      humanDecision: "fail",
      humanReviewed: true,
      reviewReasonSeed: "run-human-fail",
      runFailed: false
    });
    expect(outcome.verdict).toBe("failed");
    expect(outcome.humanOverride).toBe(true);
    expect(outcome.score).toBeGreaterThan(80);
  });
});

describe("familySummary", () => {
  it("excludes needs_review, blocked and unknown runs from the pass-rate denominator", () => {
    const summary = familySummary("documents", [
      { family: "documents", status: "passed", score: 100, reviewPending: false },
      { family: "documents", status: "failed", score: 40, reviewPending: false },
      { family: "documents", status: "needs_review", score: null, reviewPending: true },
      { family: "documents", status: "blocked", score: null, reviewPending: false },
      { family: "documents", status: "unknown", score: null, reviewPending: false }
    ]);
    expect(summary).toMatchObject({ total: 5, passed: 1, failed: 1, needsReview: 1, blocked: 1, scored: 2, passRate: 50, unresolvedCount: 3 });
  });

  it("returns a null pass rate when no run has a scored verdict", () => {
    const summary = familySummary("documents", [
      { family: "documents", status: "needs_review", score: null, reviewPending: true }
    ]);
    expect(summary.scored).toBe(0);
    expect(summary.passRate).toBeNull();
  });
});
