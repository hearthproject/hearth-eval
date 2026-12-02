import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { HearthOsAdapter, HearthOsAdapterError, parseHearthOsResult } from "./hearth-os-adapter.ts";

const RESULT = {
  schemaVersion: "hearth-bench-agent-result/1",
  status: "completed",
  summary: "fixed",
  turns: 4,
  toolCalls: 3,
  usage: { inputTokens: 10, outputTokens: 5 },
  outputs: [{ path: "patch.diff" }]
};

function fakeRoot(result: unknown = RESULT): string {
  const root = mkdtempSync(join(tmpdir(), "hearth-os-adapter-"));
  const script = join(root, "scripts", "bench", "run-agent.ts");
  const tsx = join(root, "node_modules", "tsx", "dist", "cli.mjs");
  mkdirSync(join(root, "scripts", "bench"), { recursive: true });
  mkdirSync(join(root, "node_modules", "tsx", "dist"), { recursive: true });
  writeFileSync(script, "// stub\n", "utf8");
  writeFileSync(tsx, `process.stdout.write(${JSON.stringify(JSON.stringify(result))});\n`, "utf8");
  return root;
}

describe("hearth-os adapter", () => {
  it("builds the stable benchmark command and writes the instruction", () => {
    const root = fakeRoot();
    const adapter = new HearthOsAdapter({ hearthRoot: root, model: "m", baseUrl: "http://x/v1/", apiKey: "k", node: process.execPath });
    const out = mkdtempSync(join(tmpdir(), "hearth-os-out-"));
    const command = adapter.buildCommand({ instruction: "fix", workspace: root, outDir: out });
    expect(command).toContain("--benchmark");
    expect(command).toContain("--sandbox");
    expect(command).not.toContain("--crash-after-dispatch");
    const crashCommand = adapter.buildCommand({ instruction: "fix", workspace: root, outDir: out, crashAfterDispatch: true });
    expect(crashCommand.slice(crashCommand.indexOf("--crash-after-dispatch"))).toEqual(["--crash-after-dispatch", "true"]);
    expect(command[command.indexOf("--model") + 1]).toBe("m");
    expect(readFileSync(join(out, "instruction.txt"), "utf8")).toBe("fix");
  });

  it("passes explicit context controls for a reproducible compaction probe", () => {
    const root = fakeRoot();
    const adapter = new HearthOsAdapter({
      hearthRoot: root, model: "m", baseUrl: "http://x", apiKey: "k", node: process.execPath,
      contextWindowTokens: 16_000, maxOutputTokens: 2_000, contextReserveTokens: 4_000
    });
    const out = mkdtempSync(join(tmpdir(), "hearth-os-compact-"));
    const command = adapter.buildCommand({ instruction: "compact", workspace: root, outDir: out });
    expect(command.slice(command.indexOf("--context-window"), command.indexOf("--context-window") + 2)).toEqual(["--context-window", "16000"]);
    expect(command.slice(command.indexOf("--max-output"), command.indexOf("--max-output") + 2)).toEqual(["--max-output", "2000"]);
    expect(command.slice(command.indexOf("--context-reserve"), command.indexOf("--context-reserve") + 2)).toEqual(["--context-reserve", "4000"]);
  });

  it("runs a fake agent and parses the stable result", async () => {
    const root = fakeRoot();
    const adapter = new HearthOsAdapter({ hearthRoot: root, model: "m", baseUrl: "http://x", apiKey: "k", node: process.execPath });
    const out = mkdtempSync(join(tmpdir(), "hearth-os-run-"));
    const result = await adapter.run({ instruction: "fix", workspace: root, outDir: out });
    expect(result.status).toBe("completed");
    expect(result.turns).toBe(4);
    expect(result.outDir).toBe(out);
  });

  it("preserves process crash metadata when no final result was written", async () => {
    const root = fakeRoot();
    const tsx = join(root, "node_modules", "tsx", "dist", "cli.mjs");
    writeFileSync(tsx, 'process.stderr.write("simulated crash"); process.exit(1);\n', "utf8");
    const adapter = new HearthOsAdapter({ hearthRoot: root, model: "m", baseUrl: "http://x", apiKey: "k", node: process.execPath });
    const out = mkdtempSync(join(tmpdir(), "hearth-os-crash-"));
    const result = await adapter.run({ instruction: "fix", workspace: root, outDir: out });
    expect(result.status).toBe("error");
    expect(result.process).toEqual(expect.objectContaining({ exitCode: 1, timedOut: false, crashed: true }));
  });

  it("falls back to agent.json when a crashed process saved a structured result", async () => {
    const root = fakeRoot();
    const tsx = join(root, "node_modules", "tsx", "dist", "cli.mjs");
    const script = [
      'import fs from "node:fs";',
      'import path from "node:path";',
      'const index = process.argv.indexOf("--json-out");',
      'fs.mkdirSync(path.dirname(process.argv[index + 1]), { recursive: true });',
      `fs.writeFileSync(process.argv[index + 1], ${JSON.stringify(JSON.stringify(RESULT))});`,
      'process.exit(1);'
    ].join("\n");
    writeFileSync(tsx, `${script}\n`, "utf8");
    const adapter = new HearthOsAdapter({ hearthRoot: root, model: "m", baseUrl: "http://x", apiKey: "k", node: process.execPath });
    const out = mkdtempSync(join(tmpdir(), "hearth-os-saved-result-"));
    const result = await adapter.run({ instruction: "fix", workspace: root, outDir: out });
    expect(result.status).toBe("completed");
    expect(result.turns).toBe(4);
    expect(result.process).toEqual(expect.objectContaining({ exitCode: 1, crashed: true }));
  });

  it("rejects an unknown schema instead of scoring it", () => {
    expect(() => parseHearthOsResult('{"schemaVersion":"other","status":"completed"}', ".")).toThrow(HearthOsAdapterError);
  });
});
