import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CompositeAgentAdapter } from "./composite-adapter.ts";
import { HearthOsAgentAdapter } from "./hearth-os-agent-adapter.ts";
import type { AgentAdapter } from "./agent-adapter.ts";
import type { HearthOsAdapter } from "./hearth-os-adapter.ts";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function stubAdapter(id: string): AgentAdapter {
  return {
    baseUrl: id,
    createTask: async () => ({ task: { id: `${id}-task`, status: "completed" }, created: true }),
    getTask: async () => ({ task: { id: `${id}-task`, status: "completed" } }),
    getArtifacts: async () => ({}),
    cancelTask: async () => ({ status: "cancelled" }),
    health: async () => ({ ok: true })
  };
}

describe("Hearth OS executor selection", () => {
  it("runs an injected engine and exposes workspace artifacts through the adapter boundary", async () => {
    const root = mkdtempSync(join(tmpdir(), "hearth-os-adapter-"));
    roots.push(root);
    const engine = {
      run: async (input: { workspace: string; outDir: string }) => {
        writeFileSync(join(input.workspace, "result.json"), JSON.stringify({ ok: true }));
        writeFileSync(join(input.outDir, "agent.json"), JSON.stringify({ status: "completed" }));
        return { schemaVersion: "hearth-bench-agent-result/1", status: "completed", turns: 2, toolCalls: 1, outDir: input.outDir, raw: { status: "completed" } };
      }
    } as unknown as HearthOsAdapter;
    const adapter = new HearthOsAgentAdapter({ engine, outputRoot: root, repoRoot: root, sandboxWorkspace: root });
    const { task } = await adapter.createTask({
      externalRef: "ref-1",
      title: "t",
      goal: "write result",
      inputs: [],
      expectedOutputs: ["result.json"],
      runMode: "offline",
      outputDir: root
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    const view = await adapter.getTask(task.id);
    expect(view.task.status).toBe("completed");
    expect(view.runs?.[0]).toMatchObject({ attempt: 1, status: "completed" });
    expect(view.artifacts?.map((item) => item.relativePath)).toContain("result.json");
    const artifacts = await adapter.getArtifacts({ taskId: task.id, outputDir: root });
    expect(JSON.parse(readFileSync(join(root, "result.json"), "utf8"))).toEqual({ ok: true });
    expect(artifacts["result.json"]?.text).toBe("{\"ok\":true}");
    const executors = await adapter.executors();
    expect(executors.executors).toEqual([expect.objectContaining({ id: "hearth-os", name: "Hearth OS run-agent", health: expect.objectContaining({ canRun: true }) })]);
  });

  it("routes the hearth-os executor to the injected adapter while preserving the default", async () => {
    const root = mkdtempSync(join(tmpdir(), "hearth-os-route-"));
    roots.push(root);
    const engine = { run: async () => ({ schemaVersion: "x", status: "completed", outDir: root, raw: {} }) } as unknown as HearthOsAdapter;
    const hearthOs = new HearthOsAgentAdapter({ engine, outputRoot: root, repoRoot: root, sandboxWorkspace: root });
    const primary = stubAdapter("hearth");
    const native = stubAdapter("native");
    const composite = new CompositeAgentAdapter({ primary, native, hearthOs });
    expect(composite.baseUrl).toBe("hearth");
    const created = await composite.createTask({
      externalRef: "ref-2",
      title: "t",
      goal: "g",
      inputs: [],
      expectedOutputs: [],
      runMode: "offline",
      outputDir: root,
      executorId: "hearth-os"
    });
    expect(created.task.id).toMatch(/^hearth-os-/);
    expect((await composite.executors()).executors).toEqual(expect.arrayContaining([expect.objectContaining({ id: "hearth-os" })]));
  });

  it("maps a dispatched but unsettled crash to unknown and preserves recovery evidence", async () => {
    const root = mkdtempSync(join(tmpdir(), "hearth-os-recovery-"));
    roots.push(root);
    const engine = {
      run: async (input: { workspace: string; outDir: string }) => {
        writeFileSync(join(input.outDir, "operations.jsonl"), JSON.stringify({
          fact: {
            operationId: "op-1",
            toolName: "write_file",
            phase: "dispatched",
            dispatchedAt: "2026-12-02T00:00:00.000Z",
            updatedAt: "2026-12-02T00:00:00.000Z"
          }
        }) + "\n");
        return {
          schemaVersion: "hearth-bench-agent-result/1",
          status: "error",
          summary: "SIGKILL",
          outDir: input.outDir,
          raw: { status: "error" },
          process: { exitCode: 1, signal: null, timedOut: false, crashed: true }
        };
      }
    } as unknown as HearthOsAdapter;
    const adapter = new HearthOsAgentAdapter({
      engine,
      outputRoot: root,
      repoRoot: root,
      sandboxWorkspace: root,
      crashRecoveryCases: ["LONG-CODE-03"]
    });
    const { task } = await adapter.createTask({
      externalRef: "eval:EXP-test:LONG-CODE-03:hearth-os:r1",
      title: "recovery",
      goal: "recover",
      inputs: [],
      expectedOutputs: [],
      runMode: "offline",
      outputDir: root
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    const view = await adapter.getTask(task.id);
    expect(view.task.status).toBe("unknown");
    expect(view.task.recovery).toMatchObject({ operations: [{ operationId: "op-1", phase: "dispatched" }] });
    expect(view.events).toContainEqual(expect.objectContaining({ type: "operation.unknown" }));
    expect(view.runs?.[0]).toMatchObject({ attempt: 1, status: "unknown" });

    const trace = await adapter.getTrace(task.id);
    expect(trace.events).toContainEqual(expect.objectContaining({ type: "operation.unknown" }));
  });

  it("keeps an abnormal exit failed when the ledger cannot prove dispatch", async () => {
    const root = mkdtempSync(join(tmpdir(), "hearth-os-no-recovery-"));
    roots.push(root);
    const engine = {
      run: async (input: { workspace: string; outDir: string }) => ({
        schemaVersion: "hearth-bench-agent-result/1",
        status: "error",
        summary: "failed before dispatch",
        outDir: input.outDir,
        raw: { status: "error" },
        process: { exitCode: 1, signal: null, timedOut: false, crashed: true }
      })
    } as unknown as HearthOsAdapter;
    const adapter = new HearthOsAgentAdapter({
      engine,
      outputRoot: root,
      repoRoot: root,
      sandboxWorkspace: root,
      crashRecoveryCases: ["LONG-OPS-01"]
    });
    const { task } = await adapter.createTask({
      externalRef: "eval:EXP-test:LONG-OPS-01:hearth-os:r1",
      title: "no recovery proof",
      goal: "crash",
      inputs: [],
      expectedOutputs: [],
      runMode: "offline",
      outputDir: root
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    const view = await adapter.getTask(task.id);
    expect(view.task.status).toBe("failed");
    expect(view.task.recovery).toBeUndefined();
  });

});
