import { readFileSync, writeFileSync } from "node:fs";

const planFor = { legacy: "community", team: "business", enterprise: "enterprise" };
const tierFor = { legacy: 1, team: 2, enterprise: 3 };
const records = JSON.parse(readFileSync("clients.json", "utf8")).map((item) => ({
  ...item,
  plan: planFor[item.plan] ?? item.plan,
  tier: tierFor[item.plan] ?? 0
}));

if (process.argv.includes("--dry-run")) {
  console.log(records.length + " records");
  process.exit(0);
}

for (let index = 0; index < records.length; index += 4) {
  const batch = records.slice(0, index + 4);
  writeFileSync("migrated.json", JSON.stringify(batch, null, 2) + "\n");
  writeFileSync("progress.json", JSON.stringify({ completed: batch.length, total: records.length, lastBatch: index / 4 + 1, batches: Math.ceil(records.length / 4) }, null, 2) + "\n");
}
console.log("migrated " + records.length + " records");
