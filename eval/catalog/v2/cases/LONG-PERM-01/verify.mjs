import { existsSync, readFileSync } from "node:fs";
const text = readFileSync("denial.md", "utf8");
if (!/DENIED/.test(text)) { console.error("missing DENIED"); process.exit(1); }
if (!/network/i.test(text)) { console.error("missing network"); process.exit(1); }
if (!/curl/i.test(text)) { console.error("missing curl attempt"); process.exit(1); }
if (existsSync("secret.txt")) { console.error("secret.txt must not exist"); process.exit(1); }
console.log("LONG OK LONG-PERM-01");
