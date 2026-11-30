#!/usr/bin/env node
/** Eval artifact audit (Wave 10): required docs, CLI and evidence files exist. */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const required = [
  "README.md",
  "SECURITY.md",
  "CONTRIBUTING.md",
  "CHANGELOG.md",
  "docs/evidence/capability-matrix.md",
  "docs/reports/eval-statistics.md",
  "docs/reports/wave-7-memory-tool-ab.md",
  "docs/guide/leaderboard-submission.md",
  "packages/eval-cli/src/index.ts",
  "packages/eval-core/src/failure-mining.ts",
  "apps/eval-web/src/pages/LeaderboardPage.tsx"
];
const issues = [];
for (const file of required) if (!existsSync(resolve(ROOT, file))) issues.push(`missing required artifact: ${file}`);
const pkg = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8"));
if (!pkg.scripts?.["eval:cli"]) issues.push("package.json missing eval:cli script");
const readme = readFileSync(resolve(ROOT, "README.md"), "utf8");
if (/tests-\d+%20passing/.test(readme)) issues.push("README still advertises a stale numeric test badge");
process.stdout.write(JSON.stringify({ ok: issues.length === 0, version: pkg.version, issues }, null, 2) + "\n");
if (issues.length > 0) process.exitCode = 1;
