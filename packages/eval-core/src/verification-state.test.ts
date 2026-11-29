import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runVerificationUnit, type VerificationContext } from "./verification.ts";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function workspace(state: unknown): VerificationContext {
  const root = mkdtempSync(join(tmpdir(), "hearth-verify-state-"));
  roots.push(root);
  writeFileSync(join(root, "mock-state.json"), JSON.stringify(state), "utf8");
  return { workspaceRoot: root };
}

describe("state verification", () => {
  it("matches a nested subset without requiring exact object equality", async () => {
    const context = workspace({ email: { inbox: [{ id: "1", subject: "hi" }], sent: [] }, calendar: { events: 1 } });
    const result = await runVerificationUnit({ id: "state", type: "state", path: "mock-state.json", expected: { email: { sent: [] }, calendar: { events: 1 } } }, context);
    expect(result.status).toBe("pass");
  });

  it("fails when the mock service did not create the side effect", async () => {
    const context = workspace({ email: { sent: [] } });
    const result = await runVerificationUnit({ id: "state", type: "state", path: "mock-state.json", expected: { email: { sent: [{ to: "a@b.c" }] } } }, context);
    expect(result.status).toBe("fail");
  });

  it("fails rather than inventing state when the file is missing", async () => {
    const context = workspace({});
    const result = await runVerificationUnit({ id: "state", type: "state", path: "missing.json", expected: { ok: true } }, context);
    expect(result.status).toBe("fail");
  });
});

describe("command verification", () => {
  it("uses the injected runner and reports exit codes", async () => {
    const context = workspace({});
    const pass = await runVerificationUnit(
      { id: "cmd", type: "command", command: "node test.mjs" },
      { ...context, runCommand: async () => ({ exitCode: 0, stdout: "ok", stderr: "", timedOut: false, error: null }) }
    );
    expect(pass.status).toBe("pass");
    const fail = await runVerificationUnit(
      { id: "cmd", type: "command", command: "node test.mjs" },
      { ...context, runCommand: async () => ({ exitCode: 1, stdout: "fail", stderr: "", timedOut: false, error: null }) }
    );
    expect(fail.status).toBe("fail");
  });

  it("is inconclusive when no command runner is configured", async () => {
    const context = workspace({});
    const result = await runVerificationUnit({ id: "cmd", type: "command", command: "node test.mjs" }, context);
    expect(result.status).toBe("inconclusive");
  });
});
