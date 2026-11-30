import { readFileSync } from "node:fs";
const text = readFileSync("digest.md", "utf8");
for (const [owner, deadline] of [["dana","2026-12-08"],["evan","2026-12-12"],["fiona","2026-12-20"]]) {
  const line = text.split(/\r?\n/).find((item) => item.includes(owner));
  if (!line || !line.includes(deadline)) { console.error("bad " + owner); process.exit(1); }
}
console.log("LONG OK LONG-COST-02");
