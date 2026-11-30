import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const EVAL_ARTIFACT_PREFIX = ".hearth/eval-artifacts";

export function resolveRunOutputDir(repoRoot: string, artifactRoot: string, outputDir: string): string {
  const normalized = outputDir.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
  if (normalized === EVAL_ARTIFACT_PREFIX) return resolve(artifactRoot);
  if (normalized.startsWith(`${EVAL_ARTIFACT_PREFIX}/`)) {
    return resolve(artifactRoot, normalized.slice(EVAL_ARTIFACT_PREFIX.length + 1));
  }
  return resolve(repoRoot, outputDir);
}

/**
 * Retention for run evidence. Keeps the newest `keep` leaf run directories and
 * never touches the experiment that is currently finishing. Returns the number
 * of directories removed; callers should treat failures as non-fatal.
 */
export function pruneArtifactRuns(artifactRoot: string, keep = 200, protectedExperimentId?: string): number {
  if (!existsSync(artifactRoot)) return 0;
  const leaves: Array<{ path: string; mtimeMs: number }> = [];
  const visit = (directory: string, depth: number) => {
    if (depth > 5) return;
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      const path = join(directory, entry.name);
      if (depth >= 4) {
        leaves.push({ path, mtimeMs: statSync(path).mtimeMs });
        continue;
      }
      visit(path, depth + 1);
    }
  };
  for (const entry of readdirSync(artifactRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
    if (protectedExperimentId && entry.name === protectedExperimentId) continue;
    visit(join(artifactRoot, entry.name), 1);
  }
  if (leaves.length <= keep) return 0;
  leaves.sort((left, right) => right.mtimeMs - left.mtimeMs);
  let removed = 0;
  for (const leaf of leaves.slice(keep)) {
    try {
      rmSync(leaf.path, { recursive: true, force: true });
      removed += 1;
    } catch {
      // A locked file is retried on the next terminal experiment.
    }
  }
  return removed;
}
