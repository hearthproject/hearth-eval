import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import type { CommandExecutor, GraderOutcome } from "./graders.ts";

/**
 * Node-only command grader. Import from `@hearth/eval-core/command` so the
 * browser bundle never pulls `node:child_process` or `node:path`.
 */
export const executeCommandGrader: CommandExecutor = (config, workspaceRoot) => {
  const root = canonical(resolve(workspaceRoot));
  const target = config.cwd ? resolve(root, config.cwd) : root;
  const relativePath = relative(root, canonical(target));
  if (relativePath === ".." || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath)) {
    return fail(`command grader cwd 越界：${config.cwd}`);
  }
  const result = spawnSync(config.command, {
    cwd: target,
    shell: true,
    encoding: "utf8",
    timeout: 120_000,
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true
  });
  const stdout = String(result.stdout ?? "").slice(0, 4_000);
  const stderr = String(result.stderr ?? "").slice(-4_000);
  if (result.error) return fail(`command grader 启动失败：${result.error.message}`, [stdout, stderr].filter(Boolean));
  const expectedExit = config.expectExitCode ?? 0;
  if (result.status !== expectedExit) {
    return fail(
      `command grader 退出码 ${result.status ?? "null"}，期望 ${expectedExit}${stderr ? `；stderr: ${stderr}` : ""}`,
      [stdout].filter(Boolean)
    );
  }
  if (config.expectStdout && !stdout.includes(config.expectStdout)) {
    return fail(`command stdout 不包含 ${config.expectStdout}`, [stdout]);
  }
  if (config.expectStderr && !stderr.includes(config.expectStderr)) {
    return fail(`command stderr 不包含 ${config.expectStderr}`, [stderr]);
  }
  return pass(`command grader 通过（退出码 ${expectedExit}）`, [stdout.slice(-500), stderr.slice(-500)].filter(Boolean));
};

export type { CommandExecutor };

function canonical(path: string): string {
  try {
    return realpathSync.native(path);
  } catch {
    // Non-existent working directories fail at spawn with a clearer message.
    return path;
  }
}

function pass(reason: string, evidence: string[]): GraderOutcome {
  return { passed: true, reason, evidence };
}

function fail(reason: string, evidence: string[] = []): GraderOutcome {
  return { passed: false, reason, evidence };
}
