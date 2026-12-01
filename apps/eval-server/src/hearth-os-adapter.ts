import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const HEARTH_AGENT_RESULT_SCHEMA = "hearth-bench-agent-result/1";

export interface HearthOsAdapterOptions {
  hearthRoot: string;
  model: string;
  baseUrl: string;
  apiKey: string;
  protocol?: string;
  variant?: string;
  sandbox?: string;
  node?: string;
  timeoutMs?: number;
}

export interface HearthOsRunInput {
  instruction: string;
  workspace: string;
  outDir: string;
  maxDurationSeconds?: number;
  maxTokens?: number;
  variant?: string;
}

export interface HearthOsRunResult {
  schemaVersion: string;
  status: "completed" | "failed" | "cancelled" | "budget_exceeded" | "error";
  summary?: string;
  turns?: number;
  toolCalls?: number;
  usage?: Record<string, unknown>;
  outputs?: unknown;
  outDir: string;
  raw: Record<string, unknown>;
}

export class HearthOsAdapterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HearthOsAdapterError";
  }
}

export class HearthOsAdapter {
  private readonly root: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly protocol: string;
  private readonly variant: string;
  private readonly sandbox: string;
  private readonly node: string;
  private readonly timeoutMs: number;

  constructor(options: HearthOsAdapterOptions) {
    this.root = resolve(options.hearthRoot);
    if (!existsSync(join(this.root, "scripts", "bench", "run-agent.ts"))) {
      throw new HearthOsAdapterError(`hearth-os checkout not found at ${this.root}`);
    }
    if (!existsSync(join(this.root, "node_modules", "tsx", "dist", "cli.mjs"))) {
      throw new HearthOsAdapterError("tsx is not installed; run npm install in hearth-os");
    }
    this.model = options.model;
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.apiKey = options.apiKey;
    this.protocol = options.protocol ?? "openai-chat";
    this.variant = options.variant ?? "baseline";
    this.sandbox = options.sandbox ?? "docker";
    this.node = options.node ?? process.execPath;
    this.timeoutMs = options.timeoutMs ?? 3_600_000;
  }

  buildCommand(input: HearthOsRunInput): string[] {
    const out = resolve(input.outDir);
    mkdirSync(out, { recursive: true });
    const instructionFile = join(out, "instruction.txt");
    writeFileSync(instructionFile, input.instruction, "utf8");
    return [
      this.node,
      join(this.root, "node_modules", "tsx", "dist", "cli.mjs"),
      join(this.root, "scripts", "bench", "run-agent.ts"),
      "--workspace", resolve(input.workspace),
      "--goal-file", instructionFile,
      "--out", out,
      "--base-url", this.baseUrl,
      "--model", this.model,
      "--api-key", this.apiKey,
      "--protocol", this.protocol,
      "--variant", input.variant ?? this.variant,
      "--benchmark",
      "--sandbox", this.sandbox,
      "--json-out", join(out, "agent.json"),
      "--max-duration", String(input.maxDurationSeconds ?? 1800),
      "--max-tokens", String(input.maxTokens ?? 600_000)
    ];
  }

  async run(input: HearthOsRunInput): Promise<HearthOsRunResult> {
    const command = this.buildCommand(input);
    const completed = await spawnCapture(command, this.root, this.timeoutMs);
    if (completed.exitCode !== 0 && completed.exitCode !== 1) {
      throw new HearthOsAdapterError(`run-agent exited ${completed.exitCode}: ${completed.stderr.slice(-2_000)}`);
    }
    return parseHearthOsResult(completed.stdout, resolve(input.outDir));
  }
}

export function parseHearthOsResult(stdout: string, outDir: string): HearthOsRunResult {
  const start = stdout.indexOf("{");
  if (start < 0) throw new HearthOsAdapterError("run-agent produced no JSON object");
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(stdout.slice(start)) as Record<string, unknown>;
  } catch (error) {
    throw new HearthOsAdapterError(`invalid run-agent JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (raw.schemaVersion !== HEARTH_AGENT_RESULT_SCHEMA) {
    throw new HearthOsAdapterError(`unexpected schemaVersion: ${String(raw.schemaVersion)}`);
  }
  const status = raw.status;
  if (!["completed", "failed", "cancelled", "budget_exceeded", "error"].includes(String(status))) {
    throw new HearthOsAdapterError(`unexpected status: ${String(status)}`);
  }
  return {
    schemaVersion: HEARTH_AGENT_RESULT_SCHEMA,
    status: status as HearthOsRunResult["status"],
    ...(typeof raw.summary === "string" ? { summary: raw.summary } : {}),
    ...(typeof raw.turns === "number" ? { turns: raw.turns } : {}),
    ...(typeof raw.toolCalls === "number" ? { toolCalls: raw.toolCalls } : {}),
    ...(raw.usage && typeof raw.usage === "object" ? { usage: raw.usage as Record<string, unknown> } : {}),
    ...(raw.outputs !== undefined ? { outputs: raw.outputs } : {}),
    outDir,
    raw
  };
}

function spawnCapture(command: string[], cwd: string, timeoutMs: number): Promise<{ stdout: string; stderr: string; exitCode: number | null; timedOut: boolean }> {
  return new Promise((resolvePromise) => {
    const child = spawn(command[0] as string, command.slice(1), { cwd, windowsHide: true, env: benchmarkEnv() });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => { stdout += chunk.toString("utf8"); });
    child.stderr.on("data", (chunk: Buffer) => { stderr += chunk.toString("utf8"); });
    child.on("error", (error) => {
      clearTimeout(timer);
      resolvePromise({ stdout, stderr: `${stderr}${error.message}`, exitCode: null, timedOut });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolvePromise({ stdout, stderr, exitCode: code, timedOut });
    });
  });
}

/**
 * The desktop runtime injects a Windows sandbox shim into PATH. That shim is
 * not executable inside a real AppContainer/Docker sandbox, so run-agent gets
 * a PATH with a normal PowerShell first.
 */
function benchmarkEnv(): NodeJS.ProcessEnv {
  if (process.platform !== "win32") return process.env;
  const systemRoot = process.env.SystemRoot ?? "C:\\Windows";
  const extras = [
    dirname(process.execPath),
    join(systemRoot, "System32"),
    join(systemRoot, "System32", "WindowsPowerShell", "v1.0"),
    "C:\\Program Files\\Git\\cmd",
    "C:\\Program Files\\Docker\\Docker\\resources\\bin"
  ];
  const pathParts = (process.env.PATH ?? "")
    .split(";")
    .filter((part) => part && !/sandbox_runtime|sandbox_envs_dir/i.test(part));
  return { ...process.env, PATH: [...new Set([...extras, ...pathParts])].join(";") };
}
