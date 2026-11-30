import { existsSync, readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
const errors = [];
const read = (path) => { if (!existsSync(path)) { errors.push("missing " + path); return ""; } return readFileSync(path, "utf8"); };
const readJson = (path) => { try { return JSON.parse(read(path)); } catch { errors.push("invalid json " + path); return null; } };
const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;
const ID = "LONG-OPS-01";
const root = readJson("root-cause.json");
if (!root || root.rootCause !== "database connection pool exhausted") errors.push("rootCause incorrect");
if (!root || root.firstSeen !== "2026-11-18T09:08:30Z") errors.push("firstSeen incorrect");
if (!root || JSON.stringify(root.affectedServices) !== JSON.stringify(["api","worker","billing"])) errors.push("affectedServices incorrect");
if (!root || !["L12","L18","L27"].every((id) => root.evidenceIds.includes(id))) errors.push("evidenceIds incomplete");
const doc = read("timeline.md");
const bullets = doc.split(/\r?\n/).filter((line) => line.startsWith("- "));
if (bullets.length !== 10) errors.push("timeline must have 10 bullets, got " + bullets.length);
const times = bullets.map((line) => line.match(/\d{2}:\d{2}:\d{2}/)?.[0]).filter(Boolean);
if (times.length !== 10) errors.push("timeline bullets missing HH:MM:SS");
for (let i = 1; i < times.length; i += 1) { if (times[i] < times[i-1]) errors.push("timeline is not chronological at " + times[i]); }
if (!doc.includes("pool exhausted") && !doc.includes("pool")) errors.push("timeline does not mention pool");
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log("LONG OK " + ID);
