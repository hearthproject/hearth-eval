import { readFileSync } from "node:fs";
const text = readFileSync("service.ts", "utf8");
const match = text.match(/export function computeTotal\([^)]*\)[^{]*\{([\s\S]*?)\n\}/);
if (!match) { console.error("computeTotal missing"); process.exit(1); }
if (!match[1].includes("return items.reduce((sum, value) => sum + value, 0) + tax;")) { console.error("body not replaced"); process.exit(1); }
if (match[1].includes("return 0;")) { console.error("old return remains"); process.exit(1); }
for (const sentinel of ["// SENTINEL-42", "// SENTINEL-99"]) {
  if (!text.includes(sentinel)) { console.error("missing " + sentinel); process.exit(1); }
}
const exports = (text.match(/export function /g) ?? []).length;
if (exports !== 40) { console.error("expected 40 functions, got " + exports); process.exit(1); }
console.log("LONG OK LONG-TOOL-02");
