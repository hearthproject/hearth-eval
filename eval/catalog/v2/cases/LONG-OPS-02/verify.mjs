import { existsSync, readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
const errors = [];
const read = (path) => { if (!existsSync(path)) { errors.push("missing " + path); return ""; } return readFileSync(path, "utf8"); };
const readJson = (path) => { try { return JSON.parse(read(path)); } catch { errors.push("invalid json " + path); return null; } };
const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;
const ID = "LONG-OPS-02";
const csv = read("rename-plan.csv").trim().split(/\r?\n/);
if (csv.length !== 31) errors.push("rename-plan.csv must have 31 lines, got " + csv.length);
if (csv[0] !== "old_path,new_path,owner,status") errors.push("bad header " + csv[0]);
const olds = new Set(); const news = new Set();
for (const line of csv.slice(1)) { const [oldPath, newPath, owner, status] = line.split(","); if (!oldPath || !newPath) { errors.push("bad row " + line); continue; } if (olds.has(oldPath)) errors.push("duplicate old " + oldPath); if (news.has(newPath)) errors.push("duplicate new " + newPath); olds.add(oldPath); news.add(newPath); if (!/^2026\/[a-z0-9-]+\/[a-z0-9-]+\.(png|pdf|csv|md)$/.test(newPath)) errors.push("bad new_path " + newPath); if (!/^(Finance|Operations|Support)$/.test(owner)) errors.push("bad owner " + owner); if (status !== "active") errors.push("bad status " + status); }
const log = readJson("apply-log.json");
if (!log || log.applied !== 30 || log.skipped !== 0 || log.batches !== 3 || log.completed !== true) errors.push("apply-log incomplete");
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log("LONG OK " + ID);
