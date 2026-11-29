import { describe, expect, it } from "vitest";
import { aggregateJudgeVotes, judgeAgreement, permuteForVote } from "./judge-voting.ts";
import type { JudgeResponse } from "./types.ts";

function vote(model: string, passed: boolean[], abstained: boolean[] = []): JudgeResponse {
  return {
    model,
    promptHash: `hash-${model}`,
    criteria: passed.map((value, index) => ({
      id: `c${index}`,
      passed: value,
      confidence: 0.8,
      reason: value ? "yes" : "no",
      evidence: [`${model}-${index}`],
      ...(abstained[index] ? { abstained: true } : {})
    })),
    overallConfidence: 0.8,
    usage: { inputTokens: 10, outputTokens: 2 }
  };
}

describe("aggregateJudgeVotes", () => {
  it("passes on a 2/3 majority and records every ballot", () => {
    const result = aggregateJudgeVotes([
      vote("a", [true, false]),
      vote("b", [true, true]),
      vote("c", [false, true])
    ]);
    expect(result?.criteria.map((criterion) => criterion.passed)).toEqual([true, true]);
    expect(result?.votes).toHaveLength(3);
    expect(result?.usage).toEqual({ inputTokens: 30, outputTokens: 6 });
  });

  it("returns null when every judge abstains", () => {
    expect(aggregateJudgeVotes([
      vote("a", [true], [true]),
      vote("b", [false], [true]),
      vote("c", [true], [true])
    ])).toBeNull();
  });

  it("returns null on a tie instead of silently calling it a fail", () => {
    expect(aggregateJudgeVotes([
      vote("a", [true, false]),
      vote("b", [false, false]),
      vote("c", [false, true])
    ])?.criteria[0]?.passed).toBe(false);
    expect(aggregateJudgeVotes([
      vote("a", [true]),
      vote("b", [false])
    ])).toBeNull();
  });
});

describe("judgeAgreement", () => {
  it("counts pairwise criterion agreement and lists disagreements", () => {
    const agreement = judgeAgreement([vote("a", [true, false]), vote("b", [true, true])]);
    expect(agreement).toMatchObject({ pairs: 2, agreement: 0.5 });
    expect(agreement.disagreements).toEqual([{ criterionId: "c1", left: false, right: true }]);
  });
});

describe("permuteForVote", () => {
  it("produces forward, reversed and rotated orders", () => {
    expect(permuteForVote([1, 2, 3], 0)).toEqual([1, 2, 3]);
    expect(permuteForVote([1, 2, 3], 1)).toEqual([3, 2, 1]);
    expect(permuteForVote([1, 2, 3], 2)).toEqual([2, 3, 1]);
  });
});
