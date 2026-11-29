# Statistics

All numbers in the UI come from stored run rows. Nothing is estimated from a
sample that was not recorded.

## Run scoring

- `scored = passed + failed`. A `needs_review` run is excluded from the
  denominator until a reviewer decides it.
- `passRate = passed / scored`. `null` when `scored = 0`.
- `wilson95` is the 95% Wilson score interval for `passRate`. It is not a
  normal approximation and stays inside `[0, 1]`.
- `pass@k` uses the unbiased estimator `1 - C(n-c, k) / C(n, k)` over trials,
  where `n` is the trial count, `c` the passed count, and `k` the requested
  sample count. It is `null` when `k > n`.

## Latency and cost

- `p50` and `p95` are nearest-rank percentiles over recorded durations.
- Cost is summed only from trials with a known price. `costPerSolvedUsd` is
  `null` when no task was resolved, never zero by default.

## Calibration

`calibrationStats` reports `truePass`, `trueFail`, `falsePass`, `falseFail`,
`unknown` and `graderError` cells, plus Cohen's κ over decided rows only:

\[
\kappa = \frac{p_o - p_e}{1 - p_e}
\]

`p_e = 1` or zero decided rows returns `null`. A high raw pass rate with low κ
means the judges agree with each other but not with the reference labels.

## Failure taxonomy

`FAILURE_CATEGORIES` is `infra`, `model`, `grader`, `judge`, `case_ambiguity`,
`safety`, `timeout`, `unknown`. A failure count is computed from rows; it is not
a judgment about blame.
