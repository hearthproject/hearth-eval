import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { executeCommandGrader } from "./command-grader.ts";

const roots: string[] = [];

function workspace(): string {
  const root = mkdtempSync(join(tmpdir(), "hearth-command-grader-"));
  roots.push(root);
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("command grader", () => {
  it("passes a real command and captures stdout", () => {
    const root = workspace();
    writeFileSync(join(root, "marker.txt"), "hearth-ok");
    const outcome = executeCommandGrader({
      kind: "command",
      command: `${JSON.stringify(process.execPath)} -e "process.stdout.write(require('fs').readFileSync('marker.txt','utf8'))"`,
      expectStdout: "hearth-ok"
    }, root);
    expect(outcome.passed).toBe(true);
  });

  it("refuses a working directory outside the workspace on every path shape", () => {
    const root = workspace();
    for (const cwd of ["..", "../..", "sub/../../.."]) {
      const outcome = executeCommandGrader({ kind: "command", command: "echo nope", cwd }, root);
      expect(outcome.passed).toBe(false);
      expect(outcome.reason).toContain("越界");
    }
  });

  it("allows a nested directory inside the workspace", () => {
    const root = workspace();
    const nested = join(root, "sub");
    mkdirSync(nested);
    writeFileSync(join(nested, "marker.txt"), "nested");
    const outcome = executeCommandGrader({
      kind: "command",
      command: `${JSON.stringify(process.execPath)} -e "process.stdout.write(require('fs').readFileSync('marker.txt','utf8'))"`,
      cwd: "sub",
      expectStdout: "nested"
    }, root);
    expect(outcome.passed).toBe(true);
  });
});
