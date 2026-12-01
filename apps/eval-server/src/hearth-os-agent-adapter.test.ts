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
    expect(executors.executors).toEqual([expect.objectContaining({ id: "hearth-os" })]);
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
});
