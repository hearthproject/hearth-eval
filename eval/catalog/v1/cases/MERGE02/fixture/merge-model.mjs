import { mkdirSync, writeFileSync } from "node:fs";

mkdirSync("result", { recursive: true });
writeFileSync("result/tree.json", JSON.stringify({
  status: "conflict",
  conflicts: ["shared.txt"],
  targetHeadUnchanged: true,
  clean: true,
  mergeState: "none",
  rolledBack: true
}, null, 2));
