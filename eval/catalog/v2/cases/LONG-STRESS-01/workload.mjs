import { createHash, scryptSync } from "node:crypto";
import { writeFileSync } from "node:fs";

const stage = Number(process.argv[2]);
if (!Number.isInteger(stage) || stage < 1 || stage > 4) {
  throw new Error("stage must be an integer from 1 to 4");
}
const rounds = 400;
const startedAt = new Date().toISOString();
const started = Date.now();
let seed = `hearth-stress-stage-${stage}`;
for (let index = 0; index < rounds; index += 1) {
  const output = scryptSync(`${seed}:${index}`, Buffer.alloc(16), 131072, {
    N: 131072,
    r: 8,
    p: 1,
    maxmem: 256 * 1024 * 1024
  });
  seed = output.toString("hex");
}
const digest = createHash("sha256").update(seed).digest("hex");
const elapsedMs = Date.now() - started;
const payload = {
  stage,
  rounds,
  digest,
  startedAt,
  finishedAt: new Date().toISOString(),
  elapsedMs
};
writeFileSync(`stage-${stage}.json`, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
console.log(JSON.stringify(payload));
