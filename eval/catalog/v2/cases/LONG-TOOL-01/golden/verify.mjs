import { readFileSync } from "node:fs";
const text = readFileSync("answer.md", "utf8");
if (!/part-037\.txt/.test(text)) { console.error("wrong file"); process.exit(1); }
if (!/\b17\b/.test(text)) { console.error("wrong line"); process.exit(1); }
if (!/NEEDLE-7F3A/.test(text)) { console.error("missing token"); process.exit(1); }
console.log("LONG OK LONG-TOOL-01");
