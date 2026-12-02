import { describe, expect, it } from "vitest";
import { normalizeDecisionOutput } from "./diagnosis-model.ts";

describe("normalizeDecisionOutput", () => {
  it("drops Codex's spurious top-level error field from a decision", () => {
    expect(normalizeDecisionOutput({
      tool: "finish",
      target: "",
      path: "",
      reason: "已完成取证",
      report: null,
      error: "model annotation"
    })).toEqual({ tool: "finish", target: "", path: "", reason: "已完成取证", report: null });
  });

  it("does not rewrite arbitrary or error-only output", () => {
    const errorOnly = { error: "stopped" };
    expect(normalizeDecisionOutput(errorOnly)).toEqual(errorOnly);
  });
});
