# Provenance

Every run, review and benchmark row carries a provenance label. The label is
data, not decoration: the UI and exports must show it before showing a score.

## Labels

| Label | Meaning |
|---|---|
| `synthetic_fixture` | Scripted or fixture agent; exercises the pipeline only. |
| `real_model` | A real model endpoint produced the answer. |
| `harbor_job` | Imported from a Harbor job directory with verifier rewards. |
| `dry_run` | Parsed and summarized, not written to the database. |
| `unknown` | No provenance was recorded; never treat as real. |

## Rules

1. Do not turn a fixture pass rate into a model score.
2. Do not drop `needs_review` rows to make a pass rate look better.
3. Re-importing identical bytes is idempotent; the same digest maps to the same
   run id.
4. Missing verifier reward or token usage becomes a warning, not a zero.
5. A benchmark report without provenance is imported as `unknown` and labelled
   as such.

## Review records

Review provenance stores reviewer, decision, note and timestamp. A review that
changes a verdict must keep the original score and the reviewer identity.
