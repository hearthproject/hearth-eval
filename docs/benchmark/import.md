---
title: '导入公开基准报告'
description: 从 Harbor job、Hearth report 或合成夹具导入公开基准数据。
---

# 导入公开基准报告

Hearth Eval 只读导入外部 benchmark 结果，不启动 Docker 或 Harbor，也不把 fixture 当成模型分数。

## 报告来源

| 来源 | 入口 | provenance |
|---|---|---|
| Harbor job | `POST /api/benchmarks/import` 或 `npm run bench:import -- --job <job>` | `harbor_job` |
| Hearth report | `POST /api/benchmarks/import-hearth` 或 `npm run bench:import -- --hearth-report <report.json>` | 原样复制 |
| 合成 fixture | `eval/fixtures/terminal-mini-report.json` | `synthetic_fixture` |

Hearth report 接受 `hearth-bench-suite-report/1` 与 `hearth-benchmark-report/1`。相同输入幂等；`--dry-run` 只解析与汇总，不写库。

## 缺失字段

reward、token 或耗时缺失时记为 `null` 并附 warning，不记 0。没有 provenance 的报告按 `unknown` 导入，不参与真实排序。

## 导入后看什么

- `/benchmarks`：每条 run 的 provenance 徽标；合成 run 用警告色。
- `/benchmarks/:id`：mean reward、pass@k、Wilson 95%、p50/p95、成本与失败分类。
- `/leaderboard`：只读本地 run，按“全部 / 真实跑分 / 合成 fixture”筛选。

## 报告模板

```text
Benchmark: <name>
Provenance: synthetic_fixture | harbor_job | real_model | unknown
Model: <provider/model or scripted>
Tasks: <passed>/<total>, Wilson 95% <lower>-<upper>
Latency: p50 <ms>, p95 <ms>
Failures: <category>: <count>
Not a model score: yes|no
```

## 边界

- 本仓库尚未对真实 Terminal-Bench 数据集跑出分数；adapter 与 fixture 只是契约，不是成绩。
- `synthetic_fixture` 不能与 `real_model` / `harbor_job` 比较。
- 导出的 CSV 与报告必须保留 provenance 列。
