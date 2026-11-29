# Benchmark provenance and no-fabrication policy

`hearth-eval` imports data produced by `hearth-os` benchmark runs. It must never
claim that a fixture run is a real model score.

## Report sources

- Harbor job: `POST /api/benchmarks/import` reads trial directories and
  verifier rewards. Provenance is `harbor_job`.
- Hearth report: `POST /api/benchmarks/import-hearth` reads a
  `hearth-bench-suite-report/1` or `hearth-benchmark-report/1` JSON and copies
  its `provenance` field. `synthetic_fixture` stays `synthetic_fixture`.

Both paths are idempotent for identical input. A dry-run parses and summarizes
without writing a row.

## UI labels

`BenchmarksPage` shows a provenance badge next to every run. A synthetic run
uses the warning colour. `BenchmarkDetailPage` shows pass@k, Wilson 95%, p50/p95,
cost and a failure taxonomy; all are computed from stored trials.

## No-fabrication checklist

1. The benchmark suite is only run with `npm run bench:fixture` unless a real
   endpoint and Docker image are explicitly provided.
2. A missing reward, token count or duration is `null` plus a warning.
3. `synthetic_fixture` reports are not comparable to `real_model` reports.
4. This repository has not run Terminal-Bench or SWE-bench against a real
   dataset; the adapters and fixture tests are contracts, not scores.
5. Every exported CSV and report keeps the provenance column.

## Report template

```text
Benchmark: <name>
Provenance: synthetic_fixture | real_model
Model: <provider/model or scripted>
Tasks: <passed>/<total>, Wilson 95% <lower>-<upper>
Latency: p50 <ms>, p95 <ms>
Failures: <category>: <count>
Not a model score: yes|no
```
