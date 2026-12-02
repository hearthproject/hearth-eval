import { describe, expect, it } from "vitest";
import { runStatusFor } from "./analytics.ts";
import type { GradeResult, TaskWaitResult } from "./types.ts";

function wait(status: string, timedOut = false): TaskWaitResult {
  return { status, task: { id: "task", status }, view: null, timedOut };
}

const graded = {} as GradeResult;

describe("runStatusFor", () => {
  it("keeps an unknown task unresolved instead of coercing it to failure", () => {
    expect(runStatusFor(wait("unknown"), graded, true)).toBe("unknown");
  });

  it("preserves the established priority for cancellation and timeout", () => {
    expect(runStatusFor(wait("cancelled"), graded, true)).toBe("cancelled");
    expect(runStatusFor(wait("timeout", true), graded, false)).toBe("blocked");
  });
});
