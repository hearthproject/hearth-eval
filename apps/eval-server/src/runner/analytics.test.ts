import { describe, expect, it } from "vitest";
import type { ExperimentRunRecord } from "@hearth/eval-core";
import { observationForRun } from "./analytics.ts";

function makeRun(overrides: Partial<ExperimentRunRecord>): ExperimentRunRecord {
  return {
    id: "run-1",
    experimentId: "exp-1",
    caseKey: "TEST01",
    caseVersion: 1,
    caseContentHash: "hash",
    executorId: "native",
    repetition: 0,
    status: "passed",
    hearthTaskId: null,
    outputDir: ".hearth/eval-artifacts/exp-1/TEST01/native/r0",
    externalRef: "exp-1/TEST01/native/r0",
    attempt: 1,
    startedAt: "2026-11-30T10:00:00.000Z",
    finishedAt: "2026-11-30T10:00:20.000Z",
    score: 100,
    error: null,
    reviewReasons: [],
    createdAt: "2026-11-30T09:59:00.000Z",
    updatedAt: "2026-11-30T10:00:20.000Z",
    ...overrides
  };
}

describe("trace observation latency", () => {
  it("uses task timestamps instead of the queue+grading window", () => {
    const run = makeRun({
      taskStartedAt: "2026-11-30T10:00:10.000Z",
      taskFinishedAt: "2026-11-30T10:00:15.000Z",
      gradedAt: "2026-11-30T10:00:19.000Z"
    });
    expect(observationForRun(null, run, null, new Date("2026-11-30T10:01:00.000Z")))
      .toMatchObject({ durationMs: 5_000 });
  });

  it("falls back to the coarse window for legacy rows without task timestamps", () => {
    const run = makeRun({ taskStartedAt: null, taskFinishedAt: null });
    expect(observationForRun(null, run, null, new Date("2026-11-30T10:01:00.000Z")))
      .toMatchObject({ durationMs: 20_000 });
  });

  it("uses now while a task is still running, not the previous run boundary", () => {
    const run = makeRun({
      status: "running",
      finishedAt: null,
      taskStartedAt: "2026-11-30T10:00:50.000Z",
      taskFinishedAt: null
    });
    expect(observationForRun(null, run, null, new Date("2026-11-30T10:01:00.000Z")))
      .toMatchObject({ durationMs: 10_000 });
  });
});
