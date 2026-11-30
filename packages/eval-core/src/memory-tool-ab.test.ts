import { describe, expect, it } from "vitest";
import { compareVariants, type PairedRun } from "./variant-lab.ts";

/**
 * Wave 7 A/B fixtures for memory recall and deferred tool selection.
 *
 * These runs are SYNTHETIC: each `pass` is a deterministic check result
 * recorded by the fixture author, not a model run. They exercise the paired
 * comparison math and make the metric deltas reproducible; they must never be
 * quoted as a pass rate for Hearth or any model.
 */
const FIXTURE_ORIGIN = "synthetic-fixture-not-a-model-run";

function memoryRuns(candidate: boolean): PairedRun[] {
  const cases = [
    { key: "MEM-01", baseline: true, candidate: true },
    { key: "MEM-02", baseline: false, candidate: true },
    { key: "MEM-03", baseline: true, candidate: true },
    { key: "MEM-04", baseline: false, candidate: true },
    { key: "MEM-05", baseline: true, candidate: true },
    { key: "MEM-06", baseline: false, candidate: false },
    { key: "MEM-07", baseline: false, candidate: true },
    { key: "MEM-08", baseline: true, candidate: true },
    { key: "MEM-09", baseline: false, candidate: false },
    { key: "MEM-10", baseline: false, candidate: true }
  ];
  return cases.map((item, index) => ({
    caseKey: item.key,
    repetition: 1,
    passed: candidate ? item.candidate : item.baseline,
    score: (candidate ? item.candidate : item.baseline) ? 100 : 60,
    costUsd: candidate ? 0.0011 + index * 0.00001 : 0.0014 + index * 0.00001,
    durationMs: candidate ? 180 + index : 240 + index
  }));
}

function toolRuns(candidate: boolean): PairedRun[] {
  const cases = [
    { key: "TOOL-01", baseline: true, candidate: true },
    { key: "TOOL-02", baseline: false, candidate: true },
    { key: "TOOL-03", baseline: false, candidate: true },
    { key: "TOOL-04", baseline: true, candidate: true },
    { key: "TOOL-05", baseline: false, candidate: true },
    { key: "TOOL-06", baseline: false, candidate: false },
    { key: "TOOL-07", baseline: true, candidate: true },
    { key: "TOOL-08", baseline: false, candidate: true },
    { key: "TOOL-09", baseline: true, candidate: true },
    { key: "TOOL-10", baseline: false, candidate: true }
  ];
  return cases.map((item, index) => ({
    caseKey: item.key,
    repetition: 1,
    passed: candidate ? item.candidate : item.baseline,
    score: (candidate ? item.candidate : item.baseline) ? 100 : 50,
    costUsd: candidate ? 0.0020 + index * 0.00002 : 0.0026 + index * 0.00002,
    durationMs: candidate ? 320 + index * 2 : 430 + index * 2
  }));
}

describe("Wave 7 memory/tool-selection A/B fixture", () => {
  it("computes a reproducible paired delta for memory recall", () => {
    const first = compareVariants({
      leftVariantId: "baseline-lexical",
      rightVariantId: "candidate-hybrid-rrf",
      leftRuns: memoryRuns(false),
      rightRuns: memoryRuns(true),
      seed: 20261130
    });
    const second = compareVariants({
      leftVariantId: "baseline-lexical",
      rightVariantId: "candidate-hybrid-rrf",
      leftRuns: memoryRuns(false),
      rightRuns: memoryRuns(true),
      seed: 20261130
    });
    expect(first.alignedPairs).toBe(10);
    expect(first.passRateDelta).not.toBeNull();
    expect(first.passRateDelta!.lower).toBeGreaterThan(0);
    expect(first.direction).toBe("better");
    expect(second.passRateDelta).toEqual(first.passRateDelta);
    expect(FIXTURE_ORIGIN).toMatch(/synthetic/);
  });

  it("computes a reproducible paired delta for deferred tool selection", () => {
    const result = compareVariants({
      leftVariantId: "baseline-name-match",
      rightVariantId: "candidate-rerank",
      leftRuns: toolRuns(false),
      rightRuns: toolRuns(true),
      seed: 20261130
    });
    expect(result.alignedPairs).toBe(10);
    expect(result.passRateDelta!.lower).toBeGreaterThan(0);
    expect(result.direction).toBe("better");
    expect(result.latencyDeltaMs!.upper).toBeLessThan(0);
  });
});
