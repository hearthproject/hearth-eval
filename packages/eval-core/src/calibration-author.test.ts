import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { runCalibration } from "./calibration.ts";

const suitePath = fileURLToPath(new URL("../../../eval/calibration/author-v1-200.json", import.meta.url));

describe("author-audited calibration corpus", () => {
  it("contains 200 reviewed samples with full provenance", () => {
    const report = runCalibration(JSON.parse(readFileSync(suitePath, "utf8")));
    expect(report.labelStatus).toBe("author_audited");
    expect(report.reviewedBy).toBeTruthy();
    expect(report.summary.total).toBe(200);
    expect(report.summary.positive).toBeGreaterThan(50);
    expect(report.summary.negative).toBeGreaterThan(30);
  });

  it("reports kappa, confusion matrix and a pass/fail threshold", () => {
    const report = runCalibration(JSON.parse(readFileSync(suitePath, "utf8")));
    expect(report.summary.cohensKappa).not.toBeNull();
    expect(report.summary.confusionMatrix).toMatchObject({
      truePass: expect.any(Number),
      falsePass: expect.any(Number),
      falseFail: expect.any(Number),
      trueFail: expect.any(Number)
    });
    expect((report.summary.cohensKappa ?? 0) >= 0.8).toBe(true);
    expect((report.summary.falsePassRate ?? 100) <= 5).toBe(true);
  });
});
