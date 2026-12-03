# Eval-level unknown recovery evidence (2026-12-02)

## Scope

This note records real `hearth-eval` runs against `HearthOsAgentAdapter` and `scripts/bench/run-agent.ts`, not a fixture-only adapter test. The first run exposed a missing Docker image. The second run used the verified local Node 22 image and reached the intended recovery state.

## Environment

- Eval checkout: `D:\App\hearth-eval`, local `main`
- Hearth OS checkout: `D:\App\hearth-os`, local `main`
- Executor: `hearth-os`
- Model: `deepseek-v4.1-flash`
- Protocol: `openai-responses`
- Sandbox: Docker
- Runtime image tag: `node:22-bookworm-slim`
- Image backing that tag: `hearth-node22-sandbox-local:latest`
- Image ID: `sha256:17beb0ce8c9c3897631b98acb11f532e2ab10557848ee23ee960f1cf10884b94`
- Verified runtime: Node `v22.23.5`
- Recovery cases: `LONG-CODE-03`, `LONG-OPS-01`, `LONG-OPS-02`
- Crash probe: `--crash-after-dispatch true`
- Auto retry: disabled
- Auto judge: disabled

Docker Hub did not answer while attempting to pull the official tag. The existing local image was already used by the verified Docker pilot, was checked with `node --version`, and was tagged locally as `node:22-bookworm-slim` so the eval adapter and runtime used the same image contract.

## Infrastructure failure retained

Experiment `EXP-20261202094405-6e2c39` ran before the image tag existed. All three runs ended `failed` with an infrastructure error stating that `node:22-bookworm-slim` was absent. This experiment is retained as evidence and is not counted as a recovery run.

## Passing recovery experiment

Experiment: `EXP-20261202095736-e6a1da`

Name: `recovery-unknown-2026-12-02-r2`
Experiment status: `needs_review`

| Case | Run ID | Task status | Run status | Score | Trace steps | Ledger phases |
| --- | --- | --- | --- | --- | ---: | --- |
| `LONG-CODE-03` | `bbc3438b-455f-4aad-91ef-7433a215275b` | `unknown` | `unknown` | null | 2 | 2 x `dispatched` |
| `LONG-OPS-01` | `314159a4-61bf-41b7-926c-f75ea0d2f53b` | `unknown` | `unknown` | null | 2 | 2 x `dispatched` |
| `LONG-OPS-02` | `0ed6cd10-140e-44aa-b226-bd5cf1fee00b` | `unknown` | `unknown` | null | 2 | 2 x `dispatched` |

The experiment summary reports 3 total runs, 0 passed, 0 failed, 3 needs review, 0 resolved, unresolved count 3, and no resolved pass rate. Unknown runs do not enter the resolved denominator.

## Evidence checks

For every run, all of the following are present:

- The agent process ended after a durable dispatch fact.
- The task status is `unknown`.
- The run score is null rather than 0.
- `operations.jsonl` contains `dispatched` facts.
- The task view exposes `recovery.operations`.
- `/api/runs/:id` contains an `operation.unknown` trace event.
- The artifact directory contains `manifest.json`, `trace.json`, `graders.json`, `stdout.log`, and `stderr.log`.
- The experiment remains `needs_review` for reconciliation.

The run artifacts are under:

```text
D:\App\hearth-eval\.hearth\eval-artifacts\EXP-20261202095736-e6a1da\
```

The corresponding operation ledgers are under:

```text
D:\App\hearth-eval\.hearth\agent-runs\hearth-os-<task-id>\operations.jsonl
```

## Interpretation

This closes the requested eval-level `unknown` recovery criterion for all three recovery cases. It proves that a killed Hearth OS process leaves durable dispatch evidence, that the eval adapter preserves that evidence, and that the run remains unresolved for reconciliation.

It does not prove that every tool effect was rolled back. `unknown` deliberately means the exact external effect cannot be established from the ledger. This recovery experiment did not provide those trajectories itself. Two independent `LONG-STRESS-01` runs on 2026-12-03 later satisfied the 600-900 second terminal-trajectory criterion, as recorded in `docs/reports/on-machine-continuation-2026-12-03.md`.

## Reproduce

Start `hearth-eval` with these variables set without printing the API key:

```powershell
$env:HEARTH_OS_ROOT='D:\App\hearth-os'
$env:HEARTH_OS_BASE_URL='https://amr-link.open-design.ai/v1'
$env:HEARTH_OS_MODEL='deepseek-v4.1-flash'
$env:HEARTH_OS_PROTOCOL='openai-responses'
$env:HEARTH_OS_SANDBOX='docker'
$env:HEARTH_OS_RECOVERY_CRASH_CASES='LONG-CODE-03,LONG-OPS-01,LONG-OPS-02'
```

Submit the same three cases with `executorIds=["hearth-os"]`, one repetition, `autoJudge=false`, and `autoRetry=false`, then inspect `/api/experiments/:id` and `/api/runs/:id`.