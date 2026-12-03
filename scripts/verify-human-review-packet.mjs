import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const calibrationDir = join(repoRoot, "eval", "calibration");
const files = {
  author: join(calibrationDir, "human-review-author.jsonl"),
  independent: join(calibrationDir, "human-review-independent.jsonl"),
  key: join(calibrationDir, "human-review-key.json")
};

function readJsonl(path) {
  return readFileSync(path, "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line, index) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        throw new Error(`${path} 第 ${index + 1} 行不是合法 JSON: ${error.message}`);
      }
    });
}

const problems = [];
const author = readJsonl(files.author);
const independent = readJsonl(files.independent);
const key = JSON.parse(readFileSync(files.key, "utf8"));

if (author.length !== 30) problems.push(`author queue has ${author.length} rows, expected 30`);
if (independent.length !== 30) problems.push(`independent queue has ${independent.length} rows, expected 30`);
if (!Array.isArray(key.rows) || key.rows.length !== 30) problems.push(`judge key has ${key.rows?.length ?? 0} rows, expected 30`);

const authorIds = new Set(author.map((row) => row.sampleId));
if (authorIds.size !== author.length) problems.push("author queue has duplicate sampleId");
for (const row of independent) {
  if (!authorIds.has(row.sampleId)) problems.push(`independent sample ${row.sampleId} missing from author queue`);
  if (row.artifactAvailability !== "present") problems.push(`${row.sampleId} has no artifact excerpt`);
  if (row.decision !== null || row.reviewer !== null) problems.push(`${row.sampleId} is not a blank review slot`);
}
for (const row of author) {
  if (row.artifactAvailability !== "present") problems.push(`${row.sampleId} has no artifact excerpt`);
  if (row.decision !== null || row.reviewer !== null) problems.push(`${row.sampleId} is not a blank review slot`);
  if ((row.graderReasons ?? []).some((reason) => /^judge:/.test(reason))) problems.push(`${row.sampleId} leaks judge reasons`);
}
for (const row of key.rows) {
  if (row.judgeDecision === "unknown") problems.push(`${row.sampleId} has unknown judge decision`);
}

if (problems.length > 0) {
  console.error("human review packet verification FAILED");
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}

const present = author.filter((row) => row.artifactAvailability === "present").length;
console.log(`human review packet ok: rows=${author.length}, artifacts=${present}/${author.length}, judge=${key.rows.length}/${key.rows.length}, blank=${author.filter((row) => row.decision === null).length}/${author.length}`);
