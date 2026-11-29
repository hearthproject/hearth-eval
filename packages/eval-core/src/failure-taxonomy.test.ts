import { describe, expect, it } from "vitest";
import { classifyFailure } from "./failure-taxonomy.ts";

describe("classifyFailure", () => {
  it("routes timeouts, grader crashes and policy denials to distinct buckets", () => {
    expect(classifyFailure({ status: "blocked", error: "TASK_TIMEOUT: slow", primaryCause: null })).toBe("timeout");
    expect(classifyFailure({ status: "error", error: "GRADER_CRASH: bad regex", primaryCause: null })).toBe("grader");
    expect(classifyFailure({ status: "failed", error: "POLICY_DENIED: network", primaryCause: null })).toBe("safety");
    expect(classifyFailure({ status: "error", error: "PROVIDER_5XX: upstream", primaryCause: null })).toBe("model");
    expect(classifyFailure({ status: "failed", error: null, primaryCause: "tool_error" })).toBe("infra");
    expect(classifyFailure({ status: "failed", error: "something odd", primaryCause: null })).toBe("unknown");
  });
});
