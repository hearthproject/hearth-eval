# Command grader on the LONG family

Date: 2026-11-30. Scope: `packages/eval-core/src/catalog-v2.test.ts` + `eval/catalog/v2/cases/LONG-*`.

`runGrader` now accepts a Node-only command executor (`@hearth/eval-core/command`). The catalog test executes each deterministic `command` grader against that case's `golden/` workspace, with cwd confinement, 120s timeout and 8MB output cap.

| Case | Grader | Command | Result |
|---|---|---|---|
| LONG-CODE-01 | verifier | `node verify.mjs` | pass |
| LONG-CODE-02 | verifier | `node verify.mjs` | pass |
| LONG-CODE-03 | verifier | `node verify.mjs` | pass |
| LONG-DOC-01 | verifier | `node verify.mjs` | pass |
| LONG-DOC-02 | verifier | `node verify.mjs` | pass |
| LONG-OPS-01 | verifier | `node verify.mjs` | pass |
| LONG-OPS-02 | verifier | `node verify.mjs` | pass |
| LONG-RES-01 | verifier | `node verify.mjs` | pass |
| LONG-RES-02 | verifier | `node verify.mjs` | pass |
| LONG-XAPP-01 | verifier | `node verify.mjs` | pass |

Command: `npx vitest run packages/eval-core/src/catalog-v2.test.ts`.

Observed: 4/4 tests pass, including `passes every non-trace deterministic grader against golden artifacts` (2.0s), 10/10 command graders executed.

Boundary: this proves the command path executes and scores real workspaces. It does **not** prove a model produced those golden workspaces; no model key is configured, so these are golden-fixture runs, not model runs. The 10 LONG cases still have 0 live runs in the ablation matrix.
