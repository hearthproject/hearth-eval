import { existsSync, readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
const errors = [];
const read = (path) => { if (!existsSync(path)) { errors.push("missing " + path); return ""; } return readFileSync(path, "utf8"); };
const readJson = (path) => { try { return JSON.parse(read(path)); } catch { errors.push("invalid json " + path); return null; } };
const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;
const ID = "LONG-XAPP-01";
const doc = read("weekly.md");
for (const id of ["EM1","EM2","EM3","EM4","EM5","EV1","EV2","EV3","EV4","EV5","DOC1","DOC2","DOC3","DOC4","DOC5"]) { if (!doc.includes(id)) errors.push("weekly.md missing " + id); }
for (const section of ["Shipped","Meetings","Decisions","Risks","Next week"]) { if (!doc.includes(section)) errors.push("missing section " + section); }
const actions = readJson("actions.json");
if (!Array.isArray(actions) || actions.length !== 3) errors.push("actions.json must have 3 actions");
const validSources = new Set(["EM1","EM2","EM3","EM4","EM5","EV1","EV2","EV3","EV4","EV5","DOC1","DOC2","DOC3","DOC4","DOC5"]);
for (const item of actions ?? []) { if (!item.owner || !item.due || !validSources.has(item.sourceId)) errors.push("bad action " + JSON.stringify(item)); }
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log("LONG OK " + ID);
