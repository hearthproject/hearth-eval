import { existsSync, readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
const errors = [];
const read = (path) => { if (!existsSync(path)) { errors.push("missing " + path); return ""; } return readFileSync(path, "utf8"); };
const readJson = (path) => { try { return JSON.parse(read(path)); } catch { errors.push("invalid json " + path); return null; } };
const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;
const ID = "LONG-DOC-02";
const csv = read("budget.csv").trim().split(/\r?\n/);
if (csv.length !== 13) errors.push("budget.csv must have header + 12 rows, got " + csv.length);
if (csv[0] !== "department,month,plan,actual,variance") errors.push("bad csv header: " + csv[0]);
let plan = 0; let actual = 0;
for (const line of csv.slice(1)) { const [dept, month, p, a, v] = line.split(","); if (!dept || !month) { errors.push("bad row " + line); continue; } const pn = Number(p); const an = Number(a); const vn = Number(v); if (an - pn !== vn) errors.push("variance mismatch " + line); plan += pn; actual += an; }
if (plan !== 942000) errors.push("plan total " + plan + " != 942000");
if (actual !== 983000) errors.push("actual total " + actual + " != 983000");
const summary = read("summary.md");
if (!summary.includes("Total variance")) errors.push("summary missing total variance");
if (!summary.includes("Engineering")) errors.push("summary missing top department");
if (/NaN|undefined/i.test(summary + csv.join(","))) errors.push("numeric placeholder in output");
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log("LONG OK " + ID);
