import { existsSync, readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
const errors = [];
const read = (path) => { if (!existsSync(path)) { errors.push("missing " + path); return ""; } return readFileSync(path, "utf8"); };
const readJson = (path) => { try { return JSON.parse(read(path)); } catch { errors.push("invalid json " + path); return null; } };
const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;
const ID = "LONG-DOC-01";
const doc = read("decision-brief.md");
for (let i = 1; i <= 12; i += 1) { if (!doc.includes("D" + i + ":")) errors.push("missing D" + i); }
for (const date of ["2026-11-03","2026-11-07","2026-11-12","2026-11-18","2026-11-21","2026-11-26"]) { if (!doc.includes(date)) errors.push("missing meeting date " + date); }
const owners = (doc.match(/Owner:/g) ?? []).length;
if (owners < 12) errors.push("expected at least 12 Owner markers, got " + owners);
for (const risk of ["K1","K2","K3"]) { if (!doc.includes(risk)) errors.push("missing risk " + risk); }
if (/TBD|TODO/i.test(doc)) errors.push("placeholder text remains");
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log("LONG OK " + ID);
