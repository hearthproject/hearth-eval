import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
  contextWindowTokens?: number;
  maxOutputTokens?: number;
  contextReserveTokens?: number;
}

export interface HearthOsRunInput {
  instruction: string;
  workspace: string;
  outDir: string;
  maxDurationSeconds?: number;
  maxTokens?: number;
  variant?: string;
  /** Explicit recovery probe. The runtime exits after the first durable dispatch fact. */
  crashAfterDispatch?: boolean;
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
  process?: {
    exitCode: number | null;
    signal: NodeJS.Signals | null;
    timedOut: boolean;
    crashed: boolean;
  };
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
  private readonly contextWindowTokens: number | null;
  private readonly maxOutputTokens: number | null;
  private readonly contextReserveTokens: number | null;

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
    this.contextWindowTokens = positiveInteger(options.contextWindowTokens, "contextWindowTokens");
    this.maxOutputTokens = positiveInteger(options.maxOutputTokens, "maxOutputTokens");
    this.contextReserveTokens = positiveInteger(options.contextReserveTokens, "contextReserveTokens");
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
      "--max-tokens", String(input.maxTokens ?? 600_000),
      ...(this.contextWindowTokens ? ["--context-window", String(this.contextWindowTokens)] : []),
      ...(this.maxOutputTokens ? ["--max-output", String(this.maxOutputTokens)] : []),
      ...(this.contextReserveTokens ? ["--context-reserve", String(this.contextReserveTokens)] : []),
      ...(input.crashAfterDispatch ? ["--crash-after-dispatch", "true"] : [])
    ];
  }

  async run(input: HearthOsRunInput): Promise<HearthOsRunResult> {
    const command = this.buildCommand(input);
    const completed = await spawnCapture(command, this.root, this.timeoutMs);
    const outDir = resolve(input.outDir);
    let result: HearthOsRunResult;
    try {
      result = readHearthOsResult(completed.stdout, outDir);
    } catch (error) {
      return {
        schemaVersion: HEARTH_AGENT_RESULT_SCHEMA,
        status: "error",
        summary: error instanceof Error ? error.message : String(error),
        outDir,
        raw: {
          schemaVersion: HEARTH_AGENT_RESULT_SCHEMA,
          status: "error",
          failure: {
            code: "BENCHMARK_PROCESS_CRASHED",
            message: completed.stderr.slice(-2_000)
          }
        },
        process: {
          exitCode: completed.exitCode,
          signal: completed.signal,
          timedOut: completed.timedOut,
          crashed: true
        }
      };
    }
    return {
      ...result,
      process: {
        exitCode: completed.exitCode,
        signal: completed.signal,
        timedOut: completed.timedOut,
        crashed: completed.timedOut || (completed.exitCode !== 0 && (completed.exitCode !== 1 || result.status === "completed"))
      }
    };
  }
}

function positiveInteger(value: number | undefined, name: string): number | null {
  if (value === undefined) return null;
  if (!Number.isSafeInteger(value) || value <= 0) throw new HearthOsAdapterError(`${name} must be a positive integer`);
  return value;
}

export function readHearthOsResult(stdout: string, outDir: string): HearthOsRunResult {
  const hasJson = stdout.includes("{");
  const resultPath = join(outDir, "agent.json");
  if (!hasJson && existsSync(resultPath)) {
    const saved = JSON.parse(readFileSync(resultPath, "utf8")) as Record<string, unknown>;
    return resultFromRaw(saved, outDir);
  }
  return parseHearthOsResult(stdout, outDir);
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
  return resultFromRaw(raw, outDir);
}

function resultFromRaw(raw: Record<string, unknown>, outDir: string): HearthOsRunResult {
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

function spawnCapture(command: string[], cwd: string, timeoutMs: number): Promise<{ stdout: string; stderr: string; exitCode: number | null; signal: NodeJS.Signals | null; timedOut: boolean }> {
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
      resolvePromise({ stdout, stderr: `${stderr}${error.message}`, exitCode: null, signal: null, timedOut });
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      resolvePromise({ stdout, stderr, exitCode: code, signal, timedOut });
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
