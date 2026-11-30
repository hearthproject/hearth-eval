import { existsSync, readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
const errors = [];
const read = (path) => { if (!existsSync(path)) { errors.push("missing " + path); return ""; } return readFileSync(path, "utf8"); };
const readJson = (path) => { try { return JSON.parse(read(path)); } catch { errors.push("invalid json " + path); return null; } };
const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;
const ID = "LONG-CODE-02";
const report = read("regression-report.md");
for (const id of ["R1","R2","R3","R4","R5"]) { if (!report.includes(id)) errors.push("report missing " + id); }
if (!report.includes("5/5")) errors.push("report missing 5/5");
for (const id of ["R1","R2","R3","R4","R5"]) {
  const patch = read("fixes/" + id + ".patch");
  if (!patch.includes("--- a/")) errors.push(id + " patch missing a/ header");
  if (!patch.includes("\n+")) errors.push(id + " patch missing added line");
  if (!patch.includes("\n-")) errors.push(id + " patch missing removed line");
}
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log("LONG OK " + ID);
