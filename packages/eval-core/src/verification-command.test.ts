import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { defaultCommandRunner, type VerificationContext } from "./verification.ts";

let root = "";
const context = (): VerificationContext => ({ workspaceRoot: root });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "hearth-verify-"));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("defaultCommandRunner", () => {
  it("runs a simple command inside the workspace", async () => {
    const result = await defaultCommandRunner(
      { type: "command", command: process.platform === "win32" ? "Write-Output ok" : "printf ok" },
      context()
    );
    expect(result.blocked).toBeUndefined();
    expect(result.exitCode).toBe(0);
    expect(result.stdout.trim()).toBe("ok");
  });

  it("refuses a cwd outside the workspace instead of escaping it", async () => {
    const result = await defaultCommandRunner(
      { type: "command", command: "echo nope", cwd: ".." },
      context()
    );
    expect(result.blocked).toBe(true);
    expect(result.exitCode).toBeNull();
    expect(result.error).toContain("越界");
  });

  it("does not inherit host credentials", async () => {
    process.env.HEARTH_TEST_SECRET = "should-not-leak";
    try {
      const command = process.platform === "win32"
        ? "Write-Output ([Environment]::GetEnvironmentVariable('HEARTH_TEST_SECRET'))"
        : "printf '%s' \"$HEARTH_TEST_SECRET\"";
      const result = await defaultCommandRunner({ type: "command", command }, context());
      expect(result.exitCode).toBe(0);
      expect(result.stdout.trim()).toBe("");
    } finally {
      delete process.env.HEARTH_TEST_SECRET;
    }
  });
});
