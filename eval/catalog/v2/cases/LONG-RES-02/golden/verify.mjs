import { existsSync, readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
const errors = [];
const read = (path) => { if (!existsSync(path)) { errors.push("missing " + path); return ""; } return readFileSync(path, "utf8"); };
const readJson = (path) => { try { return JSON.parse(read(path)); } catch { errors.push("invalid json " + path); return null; } };
const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;
const ID = "LONG-RES-02";
const themes = readJson("themes.json");
if (!Array.isArray(themes) || themes.length !== 5) errors.push("themes.json must have exactly 5 themes");
const ids = themes.map((theme) => theme.id).sort();
if (ids.join(",") !== "T1,T2,T3,T4,T5") errors.push("theme ids are " + ids.join(","));
const all = []; let total = 0;
for (const theme of themes) { total += theme.count; if (!Array.isArray(theme.quotes) || theme.quotes.length !== 3) errors.push(theme.id + " needs 3 quotes"); for (const member of theme.members ?? []) all.push(member); if ((theme.members ?? []).length !== theme.count) errors.push(theme.id + " count/members mismatch"); }
if (total !== 50) errors.push("theme counts sum to " + total);
const unique = new Set(all);
if (all.length !== 50 || unique.size !== 50) errors.push("members are not a 50-item partition: " + all.length + "/" + unique.size);
const doc = read("themes.md");
for (const id of ["T1","T2","T3","T4","T5"]) { if (!doc.includes(id)) errors.push("themes.md missing " + id); }
if (!doc.includes("50")) errors.push("themes.md missing total 50");
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log("LONG OK " + ID);
