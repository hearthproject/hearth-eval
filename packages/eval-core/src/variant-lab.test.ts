import { describe, expect, it } from "vitest";
import { compareVariants, type PairedRun } from "./variant-lab.ts";

function run(status: NonNullable<PairedRun["status"]>, pass: boolean, index: number): PairedRun {
  return {
    caseKey: `case-${index}`,
    repetition: 0,
    passed: pass,
    score: pass ? 100 : 0,
    costUsd: 0.1,
    durationMs: 1000,
    status
  };
}

describe("variant lab pass rate", () => {
  it("keeps blocked, needs_review and unknown out of the resolved denominator", () => {
    const runs: PairedRun[] = [
      run("passed", true, 1),
      run("passed", true, 2),
      run("passed", true, 3),
      run("failed", false, 4),
      run("error", false, 5),
      run("blocked", false, 6),
      run("blocked", false, 7),
      run("blocked", false, 8),
      run("needs_review", false, 9),
      run("unknown", false, 10),
      run("waiting", false, 11)
    ];
    const comparison = compareVariants({
      leftVariantId: "ledger-off",
      rightVariantId: "baseline",
      leftRuns: runs,
      rightRuns: runs
    });
    expect(comparison.left.scored).toBe(5);
    expect(comparison.left.passed).toBe(3);
    expect(comparison.left.passRate).toBe(60);
    expect(comparison.left.passRateResolved).toBe(60);
    expect(comparison.left.passRateAll).toBeCloseTo(300 / 11);
    expect(comparison.left.unresolvedCount).toBe(6);
    expect(comparison.left.wilson95).not.toBeNull();
  });

  it("excludes a pair when either side is unresolved instead of scoring it as a failure", () => {
    const left = [run("passed", true, 1), run("passed", true, 2), run("passed", true, 3), run("blocked", false, 4), run("needs_review", false, 5)];
    const right = [run("passed", true, 1), run("passed", true, 2), run("failed", false, 3), run("blocked", false, 4), run("blocked", false, 5)];
    const comparison = compareVariants({
      leftVariantId: "long-horizon",
      rightVariantId: "baseline",
      leftRuns: left,
      rightRuns: right
    });
    expect(comparison.alignedPairs).toBe(3);
    expect(comparison.warnings).toContainEqual(expect.stringContaining("2 对运行因一侧未 resolved"));
  });

  it("treats runs without a status as resolved, preserving legacy callers", () => {
    const runs: PairedRun[] = [
      { caseKey: "a", repetition: 0, passed: true, score: 100, costUsd: null, durationMs: null },
      { caseKey: "b", repetition: 0, passed: false, score: 0, costUsd: null, durationMs: null }
    ];
    const comparison = compareVariants({ leftVariantId: "a", rightVariantId: "b", leftRuns: runs, rightRuns: runs });
    expect(comparison.left.passRate).toBe(50);
    expect(comparison.left.unresolvedCount).toBe(0);
  });

  it("reports a positive duplicate side-effect delta when ledger-off repeats writes", () => {
    const baseline: PairedRun[] = [{
      caseKey: "c1", repetition: 0, passed: true, score: 100, costUsd: 0.1, durationMs: 1000,
      status: "passed", sideEffectCalls: 10, duplicateEffects: 1, duplicateEffectRate: 0.1
    }];
    const ledgerOff: PairedRun[] = [{
      caseKey: "c1", repetition: 0, passed: true, score: 100, costUsd: 0.1, durationMs: 1000,
      status: "passed", sideEffectCalls: 10, duplicateEffects: 4, duplicateEffectRate: 0.4
    }];
    const comparison = compareVariants({
      leftVariantId: "baseline",
      rightVariantId: "ledger-off",
      leftRuns: baseline,
      rightRuns: ledgerOff
    });
    expect(comparison.left.avgDuplicateEffectRate).toBeCloseTo(0.1);
    expect(comparison.right.avgDuplicateEffectRate).toBeCloseTo(0.4);
    expect(comparison.duplicateRateDelta?.lower).toBeCloseTo(0.3);
    expect(comparison.duplicateRateDelta?.upper).toBeCloseTo(0.3);
    expect(comparison.left.totalSideEffectCalls).toBe(10);
    expect(comparison.right.totalDuplicateEffects).toBe(4);
  });
});
