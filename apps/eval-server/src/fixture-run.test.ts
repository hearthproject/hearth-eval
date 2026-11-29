import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FixtureRunService, readFixtureReport } from "./fixture-run.ts";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

async function waitFor(service: FixtureRunService, id: string) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const run = service.get(id);
    if (run && run.status !== "queued" && run.status !== "running") return run;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("fixture run did not finish");
}

describe("fixture run service", () => {
  it("runs the fixture, streams logs and exposes the report artifact", async () => {
    const root = mkdtempSync(join(tmpdir(), "hearth-fixture-run-"));
    roots.push(root);
    const service = new FixtureRunService({
      hearthRoot: root,
      outputRoot: join(root, "runs"),
      spawnFixture: async ({ reportPath, onLog }) => {
        onLog("[bench] pass");
        writeFileSync(reportPath, JSON.stringify({ provenance: "synthetic_fixture", summary: { passed: 2 } }), "utf8");
        return { exitCode: 0, stderr: "" };
      }
    });
    const started = service.start();
    const finished = await waitFor(service, started.id);
    expect(finished.status).toBe("completed");
    expect(finished.log).toContain("[bench] pass");
    expect(readFixtureReport(finished)).toMatchObject({ provenance: "synthetic_fixture", summary: { passed: 2 } });
  });

  it("fails closed when the fixture does not produce a report", async () => {
    const root = mkdtempSync(join(tmpdir(), "hearth-fixture-fail-"));
    roots.push(root);
    const service = new FixtureRunService({
      hearthRoot: root,
      outputRoot: join(root, "runs"),
      spawnFixture: async () => ({ exitCode: 0, stderr: "" })
    });
    const started = service.start();
    const finished = await waitFor(service, started.id);
    expect(finished.status).toBe("failed");
    expect(finished.error).toContain("report missing");
    expect(finished.reportPath).toBeNull();
  });
});
