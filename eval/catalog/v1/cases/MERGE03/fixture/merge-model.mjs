import { mkdirSync, writeFileSync } from "node:fs";

mkdirSync("result", { recursive: true });
writeFileSync("result/tree.json", JSON.stringify({
  status: "partial",
  merged: 0,
  overruns: ["tokens"],
  committed: false,
  parentStatus: "completed",
  childStatus: "blocked"
}, null, 2));
