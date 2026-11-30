// Validate the recovery cases can be driven through the crash matrix.
//
// The actual injection lives in hearth-os e2e/longrun/matrix.test.ts (six
// crash points, restart, zero duplicate side effects). This check keeps the
// three eval recovery cases aligned with that harness so a future live run can
// inject the same points without editing case JSON by hand.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../eval/catalog/v2/cases/", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
const ids = ["LONG-CODE-03", "LONG-OPS-01", "LONG-OPS-02"];
const expected = ["after-prepare", "after-dispatch", "mid-tool", "after-settle", "after-checkpoint", "after-cleanup"];
const failures = [];
for (const id of ids) {
  const manifest = JSON.parse(readFileSync(join(root, id, "case.json"), "utf8"));
  if (!manifest.tags.includes("recovery")) failures.push(`${id}: missing recovery tag`);
  if (!manifest.tags.includes("ablation-matrix")) failures.push(`${id}: missing ablation-matrix tag`);
  const plan = JSON.parse(readFileSync(join(root, id, "recovery.json"), "utf8"));
  for (const point of expected) {
    if (!plan.crashPoints.includes(point)) failures.push(`${id}: missing crash point ${point}`);
  }
  console.log(`${id}: ${plan.crashPoints.length} crash points -> ${plan.harness}`);
}
if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("recovery plan OK: 3 cases x 6 crash points");
