# @hearth/eval-contract

Versioned contract between **hearth-os** (runtime owner) and **hearth-eval**
(evaluation control plane owner).

## Ownership rules

| Asset                                                                             | Owner                             |
| --------------------------------------------------------------------------------- | --------------------------------- |
| Runtime, unit/integration tests, crash recovery matrix                            | hearth-os                         |
| White-box scenarios that instantiate runtime services                             | hearth-os (`scenarios/`)          |
| Scenario manifest + scenario report emitter                                       | hearth-os                         |
| Harbor installed-agent adapter                                                    | hearth-os (`integrations/harbor`) |
| Task catalog, holdout, graders, experiment orchestration, SQLite, console, review | hearth-eval                       |
| Public benchmark import and external agent evaluation                             | hearth-eval                       |
| Scenario report importer and historical display                                   | hearth-eval                       |

## Versioning

- `EVAL_BRIDGE_VERSION` follows semver. Breaking changes bump the major version.
- Hearth Eval accepts the current major and the previous major (`N` / `N-1`).
- Both sides validate the same JSON Schemas in `schema/`:
  - `eval-bridge.v1.json` — HTTP bridge surface (controlled task, task view,
    trace page, artifacts/evidence, judge).
  - `scenario-report.v1.json` — report emitted by `hearth-os/scenarios`.
- Schema files are copied into hearth-os together with a hash check; do not
  hand-edit a copy without bumping the contract version.

## Rules

1. Neither repository imports the other repository's source tree.
2. All cross-repo traffic is versioned JSON over the HTTP bridge or a
   `scenario-report/1` file.
3. Fixtures belong to the side whose parser they test:
   - emitter fixtures live in hearth-os (`bench/`, `scenarios/`);
   - importer fixtures live in hearth-eval (`eval/fixtures/`).
4. Scenario definitions are owned by hearth-os. Hearth Eval only selects
   scenario ids and repetition overrides for an experiment.
