#!/usr/bin/env node
// Anti-leak guard: the fixed holdout set must be complete, and holdout case
// identifiers must not leak into production code, prompts, scripts or tests.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const spec = JSON.parse(readFileSync(join(root, "eval", "catalog", "holdout.json"), "utf8"));
const caseDirs = readdirSync(join(root, "eval", "catalog", "v2", "cases"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory()).map((entry) => entry.name);
const issues = [];
if (spec.selection !== "fixed") issues.push("selection 必须是 fixed");
if (spec.caseIds.length !== 30) issues.push(`holdout 必须是 30 条，当前 ${spec.caseIds.length}`);
if (new Set(spec.caseIds).size !== spec.caseIds.length) issues.push("holdout 存在重复 ID");
for (const id of spec.caseIds) if (!caseDirs.includes(id)) issues.push(`holdout 引用不存在的 case：${id}`);

const scanRoots = ["apps", "packages", "scripts"];
const skip = new Set(["node_modules", ".git", "dist", "coverage"]);
function walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (/\.(ts|tsx|js|mjs|md|json)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
      const text = readFileSync(path, "utf8");
      for (const id of spec.caseIds) {
        if (text.includes(`"${id}"`) || text.includes(`'${id}'`)) {
          issues.push(`holdout ID 泄漏到 ${path.replace(root + "\\", "").replace(root + "/", "")}: ${id}`);
        }
      }
    }
  }
}
for (const relative of scanRoots) walk(join(root, relative));

if (issues.length > 0) {
  console.error(`holdout 检查失败：\n${issues.join("\n")}`);
  process.exit(1);
}
console.log(`holdout 检查通过：${spec.version}，${spec.caseIds.length} 条固定 case，无源码泄漏`);
