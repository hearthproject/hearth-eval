#!/usr/bin/env node
/**
 * Acceptance check for the published eval CLI package.
 * `npm pack` must produce a tarball containing the CLI entry and the declared bin.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const work = mkdtempSync(join(tmpdir(), "hearth-eval-pack-"));
try {
  const output = execFileSync("npm", ["pack", "--workspace", "@hearth/eval-cli", "--json", "--pack-destination", work], {
    cwd: root,
    encoding: "utf8",
    shell: process.platform === "win32"
  });
  const parsed = JSON.parse(output);
  const entries = Array.isArray(parsed) ? parsed : [parsed];
  const first = entries[0];
  if (!first?.filename) throw new Error("npm pack did not return a tarball");
  const manifest = JSON.parse(
    execFileSync("tar", ["-xOf", join(work, first.filename), "package/package.json"], {
      encoding: "utf8",
      shell: process.platform === "win32"
    })
  );
  if (manifest.name !== "@hearth/eval-cli") throw new Error(`unexpected package name: ${manifest.name}`);
  if (!manifest.bin?.["hearth-eval"]) throw new Error("package.json is missing the hearth-eval bin");
  const listing = execFileSync("tar", ["-tf", join(work, first.filename)], { encoding: "utf8", shell: process.platform === "win32" });
  if (!listing.includes("package/src/index.ts")) throw new Error("tarball does not contain src/index.ts");
  process.stdout.write(JSON.stringify({ ok: true, filename: first.filename, bin: manifest.bin["hearth-eval"] }, null, 2) + "\n");
} finally {
  rmSync(work, { recursive: true, force: true });
}
