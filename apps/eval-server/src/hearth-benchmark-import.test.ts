import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EvalStore } from "./store.ts";
import { importHearthReport } from "./hearth-benchmark-import.ts";

function reportPath(payload: Record<string, unknown>): string {
  const dir = mkdtempSync(join(tmpdir(), "hearth-report-"));
  const path = join(dir, "report.json");
  writeFileSync(path, `${JSON.stringify(payload)}\n`, "utf8");
  return path;
}

const SYNTHETIC = {
  schemaVersion: "hearth-bench-suite-report/1",
  provenance: "synthetic_fixture",
  model: "scripted:terminal-mini",
  startedAt: "2026-11-29T00:00:00.000Z",
  finishedAt: "2026-11-29T00:01:00.000Z",
  results: [
    { id: "pass", passed: true, durationMs: 10, attempts: 1, failureCategory: "none" },
    { id: "fail", passed: false, durationMs: 20, attempts: 1, failureCategory: "test_failure" },
    { id: "timeout", passed: false, durationMs: 30, attempts: 1, failureCategory: "timeout" }
  ]
};

describe("importHearthReport", () => {
  it("imports a Hearth report with provenance and failure statuses", () => {
    const store = new EvalStore(":memory:");
    const result = importHearthReport({ store, reportPath: reportPath(SYNTHETIC), now: () => new Date("2026-11-29T12:00:00.000Z") });
    expect(result.trialCount).toBe(3);
    expect(result.taskCount).toBe(3);
    expect(result.summary.passedTrials).toBe(1);
    expect(result.summary.failedTrials).toBeGreaterThanOrEqual(1);
    expect(result.summary.timeoutTrials).toBe(1);
    const run = store.benchmarks.getRun(result.runId);
    expect(run?.provenance).toBe("synthetic_fixture");
    expect(run?.harnessName).toBe("hearth");
    expect(store.benchmarks.listTrials(result.runId)).toHaveLength(3);
    expect(result.warnings.some((warning) => warning.includes("Synthetic fixture"))).toBe(true);
  });

  it("is idempotent for the same report bytes", () => {
    const store = new EvalStore(":memory:");
    const path = reportPath(SYNTHETIC);
    const first = importHearthReport({ store, reportPath: path });
    const second = importHearthReport({ store, reportPath: path });
    expect(second.runId).toBe(first.runId);
    expect(store.benchmarks.listRuns()).toHaveLength(1);
    expect(store.benchmarks.listTrials(first.runId)).toHaveLength(3);
  });

  it("honors dry-run without writing", () => {
    const store = new EvalStore(":memory:");
    const result = importHearthReport({ store, reportPath: reportPath(SYNTHETIC), dryRun: true });
    expect(result.dryRun).toBe(true);
    expect(store.benchmarks.listRuns()).toHaveLength(0);
  });
});
