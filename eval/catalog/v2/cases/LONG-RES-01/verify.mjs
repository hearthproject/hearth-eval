import { existsSync, readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
const errors = [];
const read = (path) => { if (!existsSync(path)) { errors.push("missing " + path); return ""; } return readFileSync(path, "utf8"); };
const readJson = (path) => { try { return JSON.parse(read(path)); } catch { errors.push("invalid json " + path); return null; } };
const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;
const ID = "LONG-RES-01";
const doc = read("analysis.md");
for (let i = 1; i <= 12; i += 1) { if (!doc.includes("[S" + i + "]")) errors.push("missing citation S" + i); }
if (words(doc) < 300) errors.push("analysis under 300 words: " + words(doc));
for (const id of ["S5","S9","S11"]) { if (!doc.includes(id)) errors.push("conflict section missing " + id); }
if (!doc.includes("Limitations")) errors.push("missing Limitations section");
const claims = readJson("claims.json");
for (const item of [{"id":"S1","title":"Pricing page","claim":"Hearth Cloud starts at $29 per seat","stance":"support"},{"id":"S2","title":"Launch note","claim":"The product launched in March 2026","stance":"support"},{"id":"S3","title":"Status report","claim":"Weekly uptime averaged 99.95% in Q3","stance":"support"},{"id":"S4","title":"Partner memo","claim":"Three design partners renewed","stance":"support"},{"id":"S5","title":"Analyst thread","claim":"The entry price is $19 per seat","stance":"conflict"},{"id":"S6","title":"Release log","claim":"SSO shipped in August 2026","stance":"support"},{"id":"S7","title":"Support dashboard","claim":"Median first response is 4 hours","stance":"support"},{"id":"S8","title":"Roadmap","claim":"Audit exports are planned for Q1 2027","stance":"support"},{"id":"S9","title":"Competitor deck","claim":"Hearth Cloud has no audit exports","stance":"conflict"},{"id":"S10","title":"Customer call","claim":"Onboarding takes about two weeks","stance":"support"},{"id":"S11","title":"Forum post","claim":"Onboarding takes two days","stance":"conflict"},{"id":"S12","title":"Security page","claim":"SOC2 Type II is in progress","stance":"support"}]) { if (!claims || claims[item.id] !== item.stance) errors.push("claims stance wrong for " + item.id); }
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log("LONG OK " + ID);
