import { readFileSync } from "node:fs";
const text = readFileSync("summary.md", "utf8").trim();
const lines = text.split(/\r?\n/).filter((line) => line.trim().startsWith("-"));
if (lines.length !== 7) { console.error("expected 7 bullets, got " + lines.length); process.exit(1); }
const required = [["D1","30 days"],["D2","platform-team"],["D3","2026-12-15"],["D4","snapshot-v3"],["D5","4200"],["D6","5%"],["D7","s3://hearth-audit"]];
for (const [id, keyword] of required) {
  const line = lines.find((item) => item.includes(id));
  if (!line) { console.error("missing " + id); process.exit(1); }
  if (!line.includes(keyword)) { console.error(id + " missing " + keyword); process.exit(1); }
}
if (/TBD/i.test(text)) { console.error("TBD is forbidden"); process.exit(1); }
console.log("LONG OK LONG-COMPACT-01");
