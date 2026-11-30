import { describe, expect, it } from "vitest";
import { pairedBootstrap, pairedDirection } from "./stats.ts";

describe("pairedBootstrap", () => {
  it("returns a deterministic interval around the observed delta", () => {
    const left = [1, 1, 1, 0, 0, 1, 0, 0, 1, 0];
    const right = [1, 1, 0, 1, 0, 1, 0, 1, 1, 0];
    const result = pairedBootstrap(left, right, { resamples: 1_000, seed: 7 });
    expect(result.pairs).toBe(10);
    expect(result.leftMean).toBeCloseTo(0.5);
    expect(result.rightMean).toBeCloseTo(0.6);
    expect(result.delta).toBeCloseTo(0.1);
    expect(result.lower).toBeLessThanOrEqual(result.delta);
    expect(result.upper).toBeGreaterThanOrEqual(result.delta);
    const repeat = pairedBootstrap(left, right, { resamples: 1_000, seed: 7 });
    expect(repeat.lower).toBe(result.lower);
    expect(repeat.upper).toBe(result.upper);
  });

  it("rejects unequal pairs and reports direction counts", () => {
    expect(() => pairedBootstrap([1], [])).toThrow();
    expect(pairedDirection([0, 1, 0, 1], [1, 1, 0, 0])).toEqual({ improved: 1, worsened: 1, tied: 2 });
  });

  it("keeps a zero effect centered on zero", () => {
    const values = [1, 1, 0, 0, 1, 0, 1, 0];
    const result = pairedBootstrap(values, values);
    expect(result.delta).toBe(0);
    expect(result.lower).toBe(0);
    expect(result.upper).toBe(0);
  });
});
