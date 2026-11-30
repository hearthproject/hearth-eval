import { readFileSync } from "node:fs";
const text = readFileSync("triage.md", "utf8");
for (const [severity, count] of [["P0","7"],["P1","21"],["P2","43"],["P3","49"]]) {
  if (!new RegExp(severity + "[^\\n]*" + count).test(text)) { console.error("bad count " + severity); process.exit(1); }
}
for (const service of ["search", "scheduler", "auth"]) {
  if (!text.includes(service)) { console.error("missing top service " + service); process.exit(1); }
}
console.log("LONG OK LONG-COST-01");
