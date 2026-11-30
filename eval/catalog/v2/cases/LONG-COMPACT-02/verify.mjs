import { readFileSync } from "node:fs";
const text = readFileSync("actions.md", "utf8").trim();
const lines = text.split(/\r?\n/).filter((line) => line.trim().startsWith("-"));
if (lines.length !== 5) { console.error("expected 5 bullets, got " + lines.length); process.exit(1); }
const required = [["A1","alice","2026-12-03"],["A2","bob","2026-12-06"],["A3","carol","2026-12-09"],["A4","dave","2026-12-12"],["A5","erin","2026-12-18"]];
for (const [id, owner, due] of required) {
  const line = lines.find((item) => item.includes(id));
  if (!line) { console.error("missing " + id); process.exit(1); }
  if (!line.includes(owner) || !line.includes(due)) { console.error(id + " owner/due mismatch"); process.exit(1); }
}
if (/TBD/i.test(text)) { console.error("TBD is forbidden"); process.exit(1); }
console.log("LONG OK LONG-COMPACT-02");
