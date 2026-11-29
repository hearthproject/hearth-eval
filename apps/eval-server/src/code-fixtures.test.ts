import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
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

function findCase(caseKey: string) {
  return loadCaseCatalog(repoRoot, "eval/catalog/v1/cases").cases.find((item) => item.manifest.id === caseKey);
}

function prepare(caseKey: string): { root: string; manifest: ReturnType<typeof loadManifest> } {
  const loaded = findCase(caseKey);
  if (!loaded) throw new Error(`missing case ${caseKey}`);
  const root = mkdtempSync(join(tmpdir(), `hearth-${caseKey}-`));
  roots.push(root);
  cpSync(join(loaded.directory, "fixture"), join(root, "fixture"), { recursive: true });
  return { root, manifest: loaded.manifest };
}

function loadManifest(caseKey: string) {
  const loaded = findCase(caseKey);
  if (!loaded) throw new Error(`missing case ${caseKey}`);
  return loaded.manifest;
}

async function runCommandUnits(root: string, manifest: ReturnType<typeof loadManifest>) {
  const spec = compileCaseVerification(manifest);
  const commandUnits = spec.units.filter((unit) => unit.type === "command");
  return runVerificationSpec({ ...spec, units: commandUnits }, { workspaceRoot: root, runCommand: defaultCommandRunner, now: () => new Date() });
}

describe("CODE fixtures execute real tests", () => {
  it("CODE01 fails a self-reported pass while the fixture bug remains, then passes after the fix", async () => {
    const { root, manifest } = prepare("CODE01");
    writeFileSync(join(root, "report.json"), JSON.stringify({ rootCause: "off-by-one", publicApiChanged: false, testsPassed: true }), "utf8");
    const failing = await runCommandUnits(root, manifest);
    expect(failing.verdict).toBe("fail");
    expect(failing.units.some((unit) => unit.status === "fail")).toBe(true);

    writeFileSync(join(root, "fixture", "paginate.mjs"), "export function page(items, size) {\n  return items.slice(0, size);\n}\n", "utf8");
    const passing = await runCommandUnits(root, manifest);
    expect(passing.verdict).toBe("pass");
  }, 30_000);

  it("CODE04 fails until three contract tests actually execute", async () => {
    const { root, manifest } = prepare("CODE04");
    writeFileSync(join(root, "contract-report.json"), JSON.stringify({ productionCodeChanged: false, testsPassed: true, cases: [{}, {}, {}] }), "utf8");
    const failing = await runCommandUnits(root, manifest);
    expect(failing.verdict).toBe("fail");

    writeFileSync(join(root, "fixture", "api.test.mjs"), `import test from "node:test";
import assert from "node:assert/strict";
import { createItem, getItem, reset } from "./api.mjs";

test("invalid body returns 400", () => {
  assert.equal(createItem({}).status, 400);
});

test("missing item returns 404", () => {
  reset();
  assert.equal(getItem("nope").status, 404);
});

test("duplicate idempotency key replays the same item", () => {
  reset();
  const first = createItem({ id: "a", name: "first" });
  const second = createItem({ id: "a", name: "second" });
  assert.equal(second.status, 201);
  assert.equal(second.replay, true);
  assert.deepEqual(second.item, first.item);
});
`, "utf8");
    const passing = await runCommandUnits(root, manifest);
    expect(passing.verdict).toBe("pass");
    expect(passing.units.find((unit) => unit.type === "command")?.evidence).toMatchObject({ exitCode: 0 });
  }, 30_000);
});
