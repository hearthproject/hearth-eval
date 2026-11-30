import { existsSync, readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
const errors = [];
const read = (path) => { if (!existsSync(path)) { errors.push("missing " + path); return ""; } return readFileSync(path, "utf8"); };
const readJson = (path) => { try { return JSON.parse(read(path)); } catch { errors.push("invalid json " + path); return null; } };
const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;
const ID = "LONG-CODE-01";
const doc = read("migration.md");
for (const m of ["billing","inventory","notify"]) { if (!doc.includes(m)) errors.push("migration.md missing " + m); }
if (!/9/.test(doc)) errors.push("migration.md missing total 9");
for (const [file,name,path] of [["billing.ts","loadBilling","/billing"],["inventory.ts","loadInventory","/inventory"],["notify.ts","loadNotify","/notify"]]) {
  const code = read(file);
  if (code.includes("fetchJsonV1")) errors.push(file + " still uses fetchJsonV1");
  if (!code.includes("fetchJsonV2")) errors.push(file + " does not use fetchJsonV2");
  if (!code.includes("export async function " + name)) errors.push(file + " missing export " + name);
  if (!code.includes(path)) errors.push(file + " missing route " + path);
}
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log("LONG OK " + ID);
