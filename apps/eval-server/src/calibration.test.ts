import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { calibrationReport } from "./calibration.ts";

it("exposes known text false positives and false negatives instead of hiding them", () => {
  const report = calibrationReport(fileURLToPath(new URL("../../../eval/calibration/seed-v1.json", import.meta.url)));
  expect(report.labelStatus).toBe("seed_unreviewed");
  expect(report.summary.total).toBe(18);
  expect(report.groups.find(g => g.id === "legacy-text")).toMatchObject({ falsePass: 1, falseFail: 1, falsePassRate: 50, falseFailRate: 50 });
  expect(report.groups.find(g => g.id === "legacy-text")).toMatchObject({
    cohensKappa: 0,
    confusionMatrix: { truePass: 1, falsePass: 1, falseFail: 1, trueFail: 1, unknown: 0, graderError: 0 }
  });
  expect(report.summary.cohensKappa).toBeGreaterThan(0.4);
  for (const group of report.groups.filter(g => g.id !== "legacy-text")) {
    expect(group).toMatchObject({ falsePass: 0, falseFail: 0, graderError: 0, coverage: 100 });
  }
});
