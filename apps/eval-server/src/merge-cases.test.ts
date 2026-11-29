import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadCaseCatalog } from "@hearth/eval-core/node";
import { runVerificationSpec } from "@hearth/eval-core";
import { afterEach, describe, expect, it } from "vitest";
import { compileCaseVerification } from "./verification-adapter.ts";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));
const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function load(caseKey: string) {
  const item = loadCaseCatalog(repoRoot, "eval/catalog/v1/cases").cases.find((entry) => entry.manifest.id === caseKey);
  if (!item) throw new Error(`missing case ${caseKey}`);
  return item;
}

describe("multi-agent merge cases", () => {
  it("compiles all three merge scenarios with final-tree state graders", () => {
    for (const caseKey of ["MERGE01", "MERGE02", "MERGE03"]) {
      const item = load(caseKey);
      const spec = compileCaseVerification(item.manifest);
      const states = spec.units.filter((unit) => unit.type === "state");
      expect(states.length, caseKey).toBeGreaterThanOrEqual(2);
    }
  });

  it.each(["MERGE01", "MERGE02", "MERGE03"])("runs the fixture model for %s and passes its state graders", (caseKey) => {
    const item = load(caseKey);
    const root = mkdtempSync(join(tmpdir(), `hearth-${caseKey}-`));
    roots.push(root);
    cpSync(join(item.directory, "fixture"), join(root, "fixture"), { recursive: true });
    const run = spawnSync(process.execPath, [join(root, "fixture", "merge-model.mjs")], { cwd: root, encoding: "utf8" });
    expect(run.status, run.stderr).toBe(0);

    const spec = compileCaseVerification(item.manifest);
    const stateUnits = spec.units.filter((unit) => unit.type === "state");
    return runVerificationSpec({ ...spec, units: stateUnits }, {
      workspaceRoot: root,
      now: () => new Date()
    }).then((result) => {
      expect(result.verdict).toBe("pass");
    });
  });
});
