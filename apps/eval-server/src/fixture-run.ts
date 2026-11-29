import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

export type FixtureRunStatus = "queued" | "running" | "completed" | "failed";

export interface FixtureRunRecord {
  id: string;
  status: FixtureRunStatus;
  startedAt: string;
  finishedAt: string | null;
  reportPath: string | null;
  log: string[];
  error: string | null;
}

export interface FixtureRunnerOptions {
  hearthRoot: string;
  outputRoot: string;
  /** Injectable for tests; defaults to spawning the real fixture script. */
  spawnFixture?: (input: { hearthRoot: string; reportPath: string; onLog: (line: string) => void }) => Promise<{ exitCode: number | null; stderr: string }>;
  timeoutMs?: number;
}

/** Runs the OS synthetic benchmark end to end; never a model score. */
export class FixtureRunService {
  private readonly runs = new Map<string, FixtureRunRecord>();
  private readonly hearthRoot: string;
  private readonly outputRoot: string;
  private readonly spawnFixture: NonNullable<FixtureRunnerOptions["spawnFixture"]>;
  private readonly timeoutMs: number;

  constructor(options: FixtureRunnerOptions) {
    this.hearthRoot = resolve(options.hearthRoot);
    this.outputRoot = resolve(options.outputRoot);
    this.timeoutMs = options.timeoutMs ?? 10 * 60_000;
    this.spawnFixture = options.spawnFixture ?? ((input) => spawnFixtureScript(input, this.timeoutMs));
    mkdirSync(this.outputRoot, { recursive: true });
  }

  start(): FixtureRunRecord {
    const id = `fixture-${randomUUID()}`;
    const reportPath = join(this.outputRoot, id, "terminal-mini.json");
    mkdirSync(join(this.outputRoot, id), { recursive: true });
    const record: FixtureRunRecord = {
      id,
      status: "queued",
      startedAt: new Date().toISOString(),
      finishedAt: null,
      reportPath: null,
      log: [],
      error: null
    };
    this.runs.set(id, record);
    void this.execute(record, reportPath);
    return record;
  }

  get(id: string): FixtureRunRecord | null {
    return this.runs.get(id) ?? null;
  }

    private async execute(record: FixtureRunRecord, reportPath: string): Promise<void> {
    record.status = "running";
    try {
      const result = await this.spawnFixture({
        hearthRoot: this.hearthRoot,
        reportPath,
        onLog: (line) => record.log.push(line)
      });
      if (result.exitCode !== 0) throw new Error(`fixture exited ${result.exitCode}: ${result.stderr.slice(-2_000)}`);
      if (!existsSync(reportPath)) throw new Error(`fixture report missing: ${reportPath}`);
      record.reportPath = reportPath;
      record.status = "completed";
    } catch (error) {
      record.status = "failed";
      record.error = error instanceof Error ? error.message : String(error);
    } finally {
      record.finishedAt = new Date().toISOString();
    }
  }
}

function spawnFixtureScript(input: { hearthRoot: string; reportPath: string; onLog: (line: string) => void }, timeoutMs: number): Promise<{ exitCode: number | null; stderr: string }> {
  return new Promise((resolvePromise) => {
    const cli = join(input.hearthRoot, "node_modules", "tsx", "dist", "cli.mjs");
    const script = join(input.hearthRoot, "scripts", "bench", "fixture.ts");
    if (!existsSync(cli) || !existsSync(script)) {
      resolvePromise({ exitCode: 1, stderr: `hearth-os fixture runner not installed: ${input.hearthRoot}` });
      return;
    }
    const child = spawn(process.execPath, [cli, script, "--report", input.reportPath, "--keep", "true"], {
      cwd: input.hearthRoot,
      windowsHide: true,
      env: { ...process.env, CI: "1" }
    });
    let stderr = "";
    let killed = false;
    const timer = setTimeout(() => {
      killed = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => {
      for (const line of chunk.toString("utf8").split(/\r?\n/).filter(Boolean)) input.onLog(line);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
      for (const line of chunk.toString("utf8").split(/\r?\n/).filter(Boolean)) input.onLog(line);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      resolvePromise({ exitCode: null, stderr: `${stderr}${error.message}` });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolvePromise({ exitCode: killed ? null : code, stderr: killed ? `${stderr}fixture timed out after ${timeoutMs}ms` : stderr });
    });
  });
}

export function readFixtureReport(record: FixtureRunRecord): unknown {
  if (!record.reportPath || !existsSync(record.reportPath)) return null;
  return JSON.parse(readFileSync(record.reportPath, "utf8")) as unknown;
}
