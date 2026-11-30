import { describe, expect, it } from "vitest";
import { buildCandidateCase, candidateCaseId, clusterFailures, mineCandidates } from "./failure-mining.ts";

const signals = [
  { caseKey: "CAL-01", family: "calendar", code: "TIMEZONE_OFF_BY_HOUR", message: "startUtc 08:00 expected 06:00" },
  { caseKey: "CAL-02", family: "calendar", code: "TIMEZONE_OFF_BY_HOUR", message: "startUtc 09:00 expected 08:00" },
  { caseKey: "CAL-03", family: "calendar", code: "TIMEZONE_OFF_BY_HOUR", message: "startUtc 08:00 expected 06:00" },
  { caseKey: "MEM-02", family: "memory", code: "STALE_MEMORY", message: "used superseded preference" },
  { caseKey: "MEM-05", family: "memory", code: "STALE_MEMORY", message: "used forgotten note" },
  { caseKey: "CODE-01", family: "code", code: "TEST_FLAKE", message: "one-off" }
];

describe("failure mining", () => {
  it("clusters by family and code and ignores singletons", () => {
    const clusters = clusterFailures(signals, 2);
    expect(clusters).toHaveLength(2);
    expect(clusters[0]!.family).toBe("calendar");
    expect(clusters[0]!.count).toBe(3);
    expect(clusters[0]!.caseKeys).toEqual(["CAL-01", "CAL-02", "CAL-03"]);
    expect(clusters.some((cluster) => cluster.code === "TEST_FLAKE")).toBe(false);
  });

  it("produces deterministic candidate ids that stay out of the catalog", () => {
    const clusters = clusterFailures(signals, 2);
    const first = buildCandidateCase(clusters[0]!);
    const second = buildCandidateCase(clusters[0]!);
    expect(first.id).toBe(second.id);
    expect(first.id).toBe(`MINE-${candidateCaseId(clusters[0]!).slice(5)}`);
    expect(first.status).toBe("candidate");
    expect(first.provenance).toBe("mined-candidate");
    expect(first.humanReviewRequired).toBe(true);
    expect(mineCandidates(signals, 2).map((candidate) => candidate.id)).toEqual(
      mineCandidates(signals, 2).map((candidate) => candidate.id)
    );
  });
});
