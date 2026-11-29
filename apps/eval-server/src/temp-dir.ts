import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

export function hearthTempDir(): string {
  const override = process.env.HEARTH_TEMP_DIR?.trim();
  const dir = override ? resolve(override) : tmpdir();
  mkdirSync(dir, { recursive: true });
  return dir;
}
