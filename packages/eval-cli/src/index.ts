#!/usr/bin/env -S npx tsx
/**
 * hearth-eval — validate the case catalog, trigger a fixture run, summarize a
 * benchmark report. JSON output on every command so it can be piped.
 *
 *   hearth-eval validate --repo . --json
 *   hearth-eval run-fixture --server http://127.0.0.1:8788 --json
 *   hearth-eval report --file report.json --json
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { loadCaseCatalog, validateCatalogShape } from "@hearth/eval-core/node";

export interface ValidateResult {
  ok: boolean;
  cases: number;
  families: Record<string, number>;
  issues: string[];
}

export function validateCatalog(repoRoot: string): ValidateResult {
  const loaded = loadCaseCatalog(repoRoot, "eval/catalog/v2/cases");
  const shapeIssues = loaded.issues.length === 0 ? validateCatalogShape(loaded.cases) : [];
  const families: Record<string, number> = {};
  for (const item of loaded.cases) {
    const family = item.manifest.family;
    families[family] = (families[family] ?? 0) + 1;
  }
  return {
    ok: loaded.issues.length === 0 && shapeIssues.length === 0,
    cases: loaded.cases.length,
    families,
    issues: [
      ...loaded.issues.map((issue) => `${issue.caseId || "-"}: ${issue.message}`),
      ...shapeIssues.map((issue) => `${issue.caseId || "-"}: ${issue.message}`)
    ]
  };
}

export interface ReportSummary {
  ok: boolean;
  dataset: string | null;
  version: string | null;
  trials: number | null;
  passRate: number | null;
  provenance: string | null;
  issues: string[];
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function summarizeReport(value: unknown): ReportSummary {
  const root = asRecord(value);
  const dataset = asRecord(root.dataset);
  const summary = asRecord(root.summary);
  const provenance = asRecord(root.provenance);
  const issues: string[] = [];
  const datasetName = typeof dataset.name === "string" ? dataset.name : null;
  const version = typeof dataset.version === "string" ? dataset.version : null;
  const trials = typeof summary.trials === "number" ? summary.trials : Array.isArray(root.trials) ? root.trials.length : null;
  const passRate = typeof summary.passRate === "number"
    ? summary.passRate
    : typeof root.passRate === "number" ? root.passRate : null;
  if (!datasetName) issues.push("dataset.name missing");
  if (trials === null) issues.push("summary.trials missing");
  if (passRate === null) issues.push("summary.passRate missing");
  const label = typeof provenance.label === "string" ? provenance.label : null;
  if (!label) issues.push("provenance.label missing (real/synthetic must be explicit)");
  return { ok: issues.length === 0, dataset: datasetName, version, trials, passRate, provenance: label, issues };
}

export interface FixtureRunResult {
  id: string;
  status: string;
  reportPath: string | null;
  log: string[];
}

export async function runFixture(
  server: string,
  options: { timeoutMs?: number; pollMs?: number; fetchImpl?: typeof fetch } = {}
): Promise<FixtureRunResult> {
  const base = server.replace(/\/+$/, "");
  const fetchImpl = options.fetchImpl ?? fetch;
  const deadline = Date.now() + (options.timeoutMs ?? 10 * 60_000);
  const created = await fetchImpl(`${base}/api/benchmarks/fixture-runs`, { method: "POST" });
  if (!created.ok) throw new Error(`fixture run 启动失败：HTTP ${created.status}`);
  const start = await created.json() as { id?: string };
  if (!start.id) throw new Error("fixture run 响应缺少 id");
  let last: FixtureRunResult = { id: start.id, status: "queued", reportPath: null, log: [] };
  while (Date.now() < deadline) {
    const response = await fetchImpl(`${base}/api/benchmarks/fixture-runs/${encodeURIComponent(start.id)}`);
    if (!response.ok) throw new Error(`fixture run 查询失败：HTTP ${response.status}`);
    last = await response.json() as FixtureRunResult;
    if (last.status === "completed" || last.status === "failed") return last;
    await new Promise((resolvePromise) => setTimeout(resolvePromise, options.pollMs ?? 1000));
  }
  throw new Error(`fixture run ${start.id} 超时`);
}

function usage(): string {
  return [
    "hearth-eval <command> [options]",
    "",
    "  validate --repo <dir> --json",
    "  run-fixture --server <url> --timeout-ms <ms> --json",
    "  report --file <json> --json",
    ""
  ].join("\n");
}

export async function main(argv: string[]): Promise<number> {
  const command = argv[0];
  if (!command || command === "help" || command === "--help") {
    process.stdout.write(usage());
    return 0;
  }
  if (command === "validate") {
    const { values } = parseArgs({ args: argv.slice(1), options: { repo: { type: "string" }, json: { type: "boolean" } } });
    const repo = resolve(values.repo ?? ".");
    const result = validateCatalog(repo);
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
    return result.ok ? 0 : 1;
  }
  if (command === "report") {
    const { values } = parseArgs({ args: argv.slice(1), options: { file: { type: "string" }, json: { type: "boolean" } } });
    if (!values.file) {
      process.stderr.write("report 需要 --file\n");
      return 2;
    }
    const parsed = JSON.parse(readFileSync(resolve(values.file), "utf8")) as unknown;
    const summary = summarizeReport(parsed);
    process.stdout.write(JSON.stringify(summary, null, 2) + "\n");
    return summary.ok ? 0 : 1;
  }
  if (command === "run-fixture") {
    const { values } = parseArgs({
      args: argv.slice(1),
      options: { server: { type: "string" }, "timeout-ms": { type: "string" }, json: { type: "boolean" } }
    });
    if (!values.server) {
      process.stderr.write("run-fixture 需要 --server\n");
      return 2;
    }
    const run = await runFixture(values.server, { timeoutMs: Number(values["timeout-ms"] ?? 600_000) });
    process.stdout.write(JSON.stringify(run, null, 2) + "\n");
    return run.status === "completed" ? 0 : 1;
  }
  process.stderr.write(`未知命令：${command}\n${usage()}`);
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  }).catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
