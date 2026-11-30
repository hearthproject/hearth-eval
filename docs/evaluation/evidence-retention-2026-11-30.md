# Evidence retention: ten consecutive runs

Date: 2026-11-30. Scope: `apps/eval-server/src/runner.test.ts`.

Test: `retains ten consecutive evidence directories with timings and token fields` runs two batches of 5 repetitions through the real `EvalRunner`, fake agent and fake judge, then inspects every run.

Proven per run:

- `output_dir` exists and is unique;
- `manifest.json`, `trace.json`, `graders.json`, `stdout.log`, `stderr.log` all exist;
- `queuedAt`, `taskStartedAt`, `taskFinishedAt`, `gradedAt` are populated;
- usage has `inputTokens`, `outputTokens`, `cachedInputTokens`, `reasoningTokens`;
- manifest has a `cost.usd` field (null when no pricing snapshot is configured);
- retention keeps all 10 runs (default `artifactRetention` 200).

Observed: 10/10 evidence directories complete; test passes.

Boundary: the agent and judge are deterministic fixtures. This proves the evidence pipeline and schema, not model behavior or $/task. A real 10-run cost report still requires a model key and is listed as not executed.
