import { mkdirSync, writeFileSync } from "node:fs";

mkdirSync("result", { recursive: true });
writeFileSync("result/tree.json", JSON.stringify({
  branchCount: 3,
  merged: 2,
  conflicts: 1,
  unmergedBranches: ["writer-c"],
  targetStatus: "clean",
  rolledBack: true,
  tree: {
    "a.txt": "alpha",
    "b.txt": "beta",
    "shared.txt": "writer a\nline two"
  }
}, null, 2));
