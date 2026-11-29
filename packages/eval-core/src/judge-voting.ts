import type { JudgeCriterionResult, JudgeResponse } from "./types.ts";

export interface JudgeAgreement {
  /** Pairwise agreement over criteria that both judges decided. */
  agreement: number | null;
  pairs: number;
  disagreements: Array<{ criterionId: string; left: boolean; right: boolean }>;
}

/** Aggregate three (or more) judge ballots by majority, preserving abstentions. */
export function aggregateJudgeVotes(votes: JudgeResponse[]): JudgeResponse | null {
  const usable = votes.filter((vote) => vote.criteria.some((criterion) => !criterion.abstained));
  if (usable.length === 0) return null;
  const criteria: JudgeCriterionResult[] = [];
  for (const anchor of usable[0]?.criteria ?? []) {
    const ballots = usable
      .map((vote) => vote.criteria.find((criterion) => criterion.id === anchor.id))
      .filter((criterion): criterion is JudgeCriterionResult => Boolean(criterion));
    const decided = ballots.filter((criterion) => !criterion.abstained);
    const pass = decided.filter((criterion) => criterion.passed).length;
    const fail = decided.length - pass;
    if (decided.length === 0 || pass === fail) return null;
    const passed = pass > fail;
    criteria.push({
      id: anchor.id,
      passed,
      confidence: Math.round((decided.reduce((sum, criterion) => sum + criterion.confidence, 0) / decided.length) * 100) / 100,
      reason: `${passed ? "多数通过" : "多数不通过"}（${pass}/${decided.length}）`,
      evidence: [...new Set(decided.flatMap((criterion) => criterion.evidence))].slice(0, 20)
    });
  }
  const overallConfidence = Math.round(
    (usable.reduce((sum, vote) => sum + vote.overallConfidence, 0) / usable.length) * 100
  ) / 100;
  return {
    model: [...new Set(usable.map((vote) => vote.model))].join("+"),
    promptHash: [...new Set(usable.map((vote) => vote.promptHash))].join("+"),
    criteria,
    overallConfidence,
    usage: {
      inputTokens: votes.reduce((sum, vote) => sum + (vote.usage?.inputTokens ?? 0), 0),
      outputTokens: votes.reduce((sum, vote) => sum + (vote.usage?.outputTokens ?? 0), 0)
    },
    votes: votes.map((vote) => ({
      model: vote.model,
      promptHash: vote.promptHash,
      abstained: vote.criteria.every((criterion) => criterion.abstained === true)
    }))
  };
}

/** Inter-judge agreement is a calibration signal, not a pass/fail vote. */
export function judgeAgreement(votes: JudgeResponse[]): JudgeAgreement {
  let pairs = 0;
  let matches = 0;
  const disagreements: JudgeAgreement["disagreements"] = [];
  for (let leftIndex = 0; leftIndex < votes.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < votes.length; rightIndex += 1) {
      const left = votes[leftIndex]!;
      const right = votes[rightIndex]!;
      for (const criterion of left.criteria) {
        const other = right.criteria.find((item) => item.id === criterion.id);
        if (!other || criterion.abstained || other.abstained) continue;
        pairs += 1;
        if (criterion.passed === other.passed) matches += 1;
        else disagreements.push({ criterionId: criterion.id, left: criterion.passed, right: other.passed });
      }
    }
  }
  return {
    agreement: pairs === 0 ? null : Math.round(matches / pairs * 10000) / 10000,
    pairs,
    disagreements
  };
}

/** Stable permutation used by the multi-judge runner to expose position bias. */
export function permuteForVote<T>(items: T[], voteIndex: number): T[] {
  if (voteIndex % 3 === 0) return [...items];
  if (voteIndex % 3 === 1) return [...items].reverse();
  return items.map((_, index) => items[(index + 1) % items.length]!);
}

export interface PositionBiasReport {
  compared: number;
  flips: number;
  flipRate: number | null;
  perCriterion: Array<{ criterionId: string; compared: number; flips: number; flipRate: number | null }>;
}

/**
 * Compare the same rubric judged in the normal and reversed order. A material
 * flip rate is evidence that the judge is reading position rather than content.
 */
export function positionBiasReport(original: JudgeResponse[], permuted: JudgeResponse[]): PositionBiasReport {
  const byCriterion = new Map<string, { compared: number; flips: number }>();
  for (const originalVote of original) {
    const permutedVote = permuted.find((vote) => vote.model === originalVote.model) ?? permuted[0];
    if (!permutedVote) continue;
    for (const criterion of originalVote.criteria) {
      const other = permutedVote.criteria.find((item) => item.id === criterion.id);
      if (!other || criterion.abstained || other.abstained) continue;
      const entry = byCriterion.get(criterion.id) ?? { compared: 0, flips: 0 };
      entry.compared += 1;
      if (criterion.passed !== other.passed) entry.flips += 1;
      byCriterion.set(criterion.id, entry);
    }
  }
  const compared = [...byCriterion.values()].reduce((sum, entry) => sum + entry.compared, 0);
  const flips = [...byCriterion.values()].reduce((sum, entry) => sum + entry.flips, 0);
  const rate = (count: number, total: number) => total === 0 ? null : Math.round(count / total * 10000) / 10000;
  return {
    compared,
    flips,
    flipRate: rate(flips, compared),
    perCriterion: [...byCriterion.entries()].map(([criterionId, entry]) => ({
      criterionId,
      compared: entry.compared,
      flips: entry.flips,
      flipRate: rate(entry.flips, entry.compared)
    }))
  };
}
