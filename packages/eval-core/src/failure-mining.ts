/**
 * Failure mining: cluster repeated failure signatures into candidate cases.
 *
 * Candidates are proposals only. They are never written to the catalog by
 * this module; a human confirms the case, fills golden artifacts and moves it
 * into `eval/catalog/v2/cases` with normal review.
 */
import { createHash } from "node:crypto";

export interface MinedFailureSignal {
  caseKey: string;
  family: string;
  code: string;
  message: string;
  runId?: string;
  createdAt?: string;
}

export interface FailureCluster {
  key: string;
  family: string;
  code: string;
  count: number;
  caseKeys: string[];
  samples: string[];
  suggestedTitle: string;
}

export interface CandidateCase {
  status: "candidate";
  provenance: "mined-candidate";
  id: string;
  family: string;
  title: string;
  description: string;
  goal: string;
  tags: string[];
  runModes: ["offline"];
  sourceFailureCode: string;
  sourceCases: string[];
  humanReviewRequired: true;
}

function _normalizedMessage(message: string): string {
  return message.toLowerCase().replace(/\s+/g, " ").replace(/[0-9a-f]{8,}/g, "<id>").trim().slice(0, 160);
}

/** Group by family + failure code, keeping the most frequent messages. */
export function clusterFailures(signals: MinedFailureSignal[], minSize = 2): FailureCluster[] {
  const groups = new Map<string, { family: string; code: string; signals: MinedFailureSignal[] }>();
  for (const signal of signals) {
    const key = `${signal.family}\u0000${signal.code}`;
    const group = groups.get(key);
    if (group) group.signals.push(signal);
    else groups.set(key, { family: signal.family, code: signal.code, signals: [signal] });
  }
  return [...groups.entries()]
    .filter(([, group]) => group.signals.length >= minSize)
    .map(([key, group]) => ({
      key,
      family: group.family,
      code: group.code,
      count: group.signals.length,
      caseKeys: [...new Set(group.signals.map((signal) => signal.caseKey))].sort(),
      samples: [...new Set(group.signals.map((signal) => signal.message))].slice(0, 3),
      suggestedTitle: `${group.family} · ${group.code} 回归`
    }))
    .sort((left, right) => right.count - left.count || left.key.localeCompare(right.key));
}

export function candidateCaseId(cluster: FailureCluster): string {
  const hash = createHash("sha256").update(cluster.key).digest("hex").slice(0, 6).toUpperCase();
  return `MINE-${hash}`;
}

export function buildCandidateCase(cluster: FailureCluster): CandidateCase {
  return {
    status: "candidate",
    provenance: "mined-candidate",
    id: candidateCaseId(cluster),
    family: cluster.family,
    title: cluster.suggestedTitle,
    description: `由 ${cluster.count} 条失败信号聚类（${cluster.caseKeys.join(", ")}）。${cluster.samples[0] ?? ""}`.trim(),
    goal: `复现并验证「${cluster.code}」失败：给出最小输入、实际结果与期望结果，产出 result.json。`,
    tags: ["mined", cluster.code.toLowerCase()],
    runModes: ["offline"],
    sourceFailureCode: cluster.code,
    sourceCases: cluster.caseKeys,
    humanReviewRequired: true
  };
}

/** Candidate ids are deterministic for a cluster, so repeated mining is idempotent. */
export function mineCandidates(signals: MinedFailureSignal[], minSize = 2): CandidateCase[] {
  return clusterFailures(signals, minSize).map((cluster) => buildCandidateCase(cluster));
}
