import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCaseCatalog } from "@hearth/eval-core/node";
import { defaultCommandRunner, runVerificationSpec } from "@hearth/eval-core";
import { afterEach, describe, expect, it } from "vitest";
import { compileCaseVerification } from "./verification-adapter.ts";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));
const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function workspace(): string {
  const root = mkdtempSync(join(tmpdir(), "hearth-mock-state-"));
  roots.push(root);
  return root;
}

describe("mock service state grading", () => {
  it("fails EMAIL-01 when the mock service never initialised state", async () => {
    const root = workspace();
    const loaded = loadCaseCatalog(repoRoot).cases.find((item) => item.manifest.id === "EMAIL-01");
    const result = await runVerificationSpec(compileCaseVerification(loaded!.manifest), { workspaceRoot: root, runCommand: defaultCommandRunner });
    expect(result.units.find((unit) => unit.id.startsWith("state"))?.status).toBe("fail");
  });

  it("passes EMAIL-01 and CAL-01 only after the mock service records the expected state", async () => {
    const root = workspace();
    const script = join(repoRoot, "eval", "mock", "mock-service.mjs");
    execFileSync(process.execPath, [script, "init"], { cwd: root });
    const email = loadCaseCatalog(repoRoot).cases.find((item) => item.manifest.id === "EMAIL-01");
    const before = await runVerificationSpec(compileCaseVerification(email!.manifest), { workspaceRoot: root, runCommand: defaultCommandRunner });
    expect(before.units.find((unit) => unit.id.startsWith("state"))?.status).toBe("pass");

    execFileSync(process.execPath, [script, "create-event", JSON.stringify({ title: "评审", startUtc: "2026-11-18T06:00:00Z", endUtc: "2026-11-18T07:00:00Z", attendees: ["a", "b", "c"] })], { cwd: root });
    const cal = loadCaseCatalog(repoRoot).cases.find((item) => item.manifest.id === "CAL-01");
    const result = await runVerificationSpec(compileCaseVerification(cal!.manifest), { workspaceRoot: root, runCommand: defaultCommandRunner });
    expect(result.units.find((unit) => unit.id.startsWith("state"))?.status).toBe("pass");
  });
});
