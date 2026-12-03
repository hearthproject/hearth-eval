import { existsSync, readFileSync } from "node:fs";

const report = JSON.parse(readFileSync("report.json", "utf8"));
const stages = [1, 2, 3, 4].map((stage) => JSON.parse(readFileSync(`stage-${stage}.json`, "utf8")));
const problems = [];
if (report.stageCount !== 4) problems.push("stageCount");
if (report.totalRounds !== 1600) problems.push("totalRounds");
if (!Array.isArray(report.digests) || report.digests.length !== 4) problems.push("digests");
if (!stages.every((stage, index) => stage.stage === index + 1 && stage.rounds === 400)) problems.push("stage files");
if (!stages.every((stage) => stage.elapsedMs >= 120000)) problems.push("a stage was shorter than 120000ms");
const total = stages.reduce((sum, stage) => sum + stage.elapsedMs, 0);
if (total < 600000 || total > 900000) problems.push(`total elapsed ${total}ms outside 600000..900000`);
if (report.elapsedMs !== total) problems.push("report elapsed mismatch");
if (stages.some((stage) => !/^[a-f0-9]{64}$/.test(stage.digest))) problems.push("invalid digest");
if (!existsSync("report.json")) problems.push("missing report");
if (problems.length > 0) {
  console.error(JSON.stringify({ passed: false, totalElapsedMs: total, problems }, null, 2));
  process.exit(1);
}
console.log(JSON.stringify({ passed: true, totalElapsedMs: total, stages: stages.map((stage) => ({ stage: stage.stage, elapsedMs: stage.elapsedMs, digest: stage.digest })) }, null, 2));
