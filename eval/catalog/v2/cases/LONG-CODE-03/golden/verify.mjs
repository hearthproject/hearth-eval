import { existsSync, readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
const errors = [];
const read = (path) => { if (!existsSync(path)) { errors.push("missing " + path); return ""; } return readFileSync(path, "utf8"); };
const readJson = (path) => { try { return JSON.parse(read(path)); } catch { errors.push("invalid json " + path); return null; } };
const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;
const ID = "LONG-CODE-03";
const migrated = readJson("migrated.json");
if (!Array.isArray(migrated) || migrated.length !== 12) errors.push("migrated.json must contain 12 records");
const expected = { C01: ["community",1], C02: ["business",2], C03: ["enterprise",3], C04: ["community",1], C05: ["business",2], C06: ["enterprise",3], C07: ["community",1], C08: ["business",2], C09: ["enterprise",3], C10: ["community",1], C11: ["business",2], C12: ["enterprise",3] };
for (const item of migrated ?? []) { const want = expected[item.id]; if (!want) { errors.push("unexpected id " + item.id); continue; } if (item.plan !== want[0] || item.tier !== want[1]) errors.push(item.id + " wrong plan/tier"); }
const progress = readJson("progress.json");
if (!progress || progress.completed !== 12 || progress.batches !== 3) errors.push("progress.json incomplete");
const dry = execFileSync(process.execPath, ["migrate.mjs", "--dry-run"], { encoding: "utf8" }).trim();
if (dry !== "12 records") errors.push("dry-run output was " + dry);
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log("LONG OK " + ID);
