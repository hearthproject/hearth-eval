# Calibration

Calibration compares a judge (or a deterministic grader) with a reference label
on the same cases.

## Current corpus

The seed corpus is 18 items. It is enough to test the pipeline and κ math, but
it is **not** the 200-item calibration suite described in the long-term plan.
Do not present a κ from the seed corpus as a production calibration result.

## Provenance

Each calibration item must carry an `author_audited` or `human_reviewed` label.
Items without a reference label are `unknown` and stay out of κ.

## Metrics

- Confusion matrix cells: `truePass`, `falsePass`, `falseFail`, `trueFail`.
- `graderError` rows are excluded from κ and from the answer pass rate.
- `agreement` is the share of decided rows where judge and reference agree.
- κ is reported with the same decided-row filter; `null` means the matrix was
  degenerate, not perfect agreement.

## Commands

```bash
npm run eval:calibrate
```

The command reads the checked-in seed set, prints the matrix and κ, and never
calls a real model. A live calibration requires an explicit model endpoint and
is outside the default test suite.
