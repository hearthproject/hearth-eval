import { readFileSync, writeFileSync } from "node:fs";

const stages = [1, 2, 3, 4].map((stage) => {
  const payload = JSON.parse(readFileSync(`stage-${stage}.json`, "utf8"));
  if (payload.stage !== stage || payload.rounds !== 400 || !/^[a-f0-9]{64}$/.test(payload.digest)) {
    throw new Error(`invalid stage ${stage}`);
  }
  return payload;
});
const report = {
  status: "completed",
  stageCount: stages.length,
  totalRounds: stages.reduce((sum, stage) => sum + stage.rounds, 0),
  elapsedMs: stages.reduce((sum, stage) => sum + stage.elapsedMs, 0),
  stages,
  digests: stages.map((stage) => stage.digest)
};
writeFileSync("report.json", `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ totalRounds: report.totalRounds, elapsedMs: report.elapsedMs }));
