---
title: '数据来源标签'
description: 每条运行、复核与 Benchmark 记录都必须携带来源标签。
---

# 数据来源标签

Provenance 是数据，不是装饰：UI 和导出必须先显示标签，再显示分数。

## 标签

| 标签 | 含义 |
|---|---|
| `synthetic_fixture` | Scripted / fixture agent，只验证链路与统计 |
| `real_model` | 真实模型 endpoint 产出的回答 |
| `harbor_job` | 从 Harbor job 目录导入，带 verifier reward |
| `dry_run` | 只解析与汇总，未写库 |
| `unknown` | 未记录来源；永远不能当成真实 |

## 规则

1. 不把 fixture 通过率写成模型分数。
2. 不删 `needs_review` 行来让通过率更好看。
3. 相同字节重复导入幂等；同一 digest 映射到同一 run id。
4. 缺失 verifier reward 或 token usage 变成 warning，不是 0。
5. 没有 provenance 的 benchmark 报告按 `unknown` 导入并标注，不参与真实排序。

## 复核记录

复核 provenance 保存 reviewer、决定、备注与时间戳。改变 verdict 的复核必须保留原始分数与 reviewer 身份；`humanOverride=true` 与原始触发原因同时保留。

## Benchmark 排序

`/leaderboard` 只读本地 `benchmark_runs`：`synthetic` 用警告色徽标，`unknown` 单独标记，只能用于链路回归；“真实跑分”筛选只显示 real 条目，缺少 dataset、harness、model 或报告路径的条目不显示为 real。

## 报告来源

- **Harbor job**：`POST /api/benchmarks/import` 或 `npm run bench:import -- --job <job>` 读取 trial 目录与 verifier reward，provenance 固定为 `harbor_job`。
- **Hearth report**：`POST /api/benchmarks/import-hearth` 或 `npm run bench:import -- --hearth-report <report.json>` 读取 `hearth-bench-suite-report/1` / `hearth-benchmark-report/1`，原样复制 provenance。
- **合成 fixture**：`eval/fixtures/terminal-mini-report.json` 只用于 CI 与本地链路验证，保持 `synthetic_fixture`。

两条路径对相同输入幂等；`--dry-run` 只解析、汇总，不写库。缺 reward、token 或耗时的 trial 记为 `null` 并附 warning，不记 0。

## 不伪造清单

1. 只有显式提供真实 endpoint、容器镜像与预算时才跑真实任务；仓库本身不启动 Docker/Harbor。
2. 缺失的 reward、token、耗时是 `null` + warning，不是 0。
3. `synthetic_fixture` 报告不能与 `real_model` / `harbor_job` 报告比较。
4. 本仓库尚未对真实 Terminal-Bench 数据集跑出分数；adapter、fixture 与导入测试只是契约，不是成绩。
5. 每个导出的 CSV 与报告都保留 provenance 列；没有 provenance 的条目按 `unknown` 处理，不参与排序。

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

完整导入步骤见[导入 Benchmark 报告](../benchmark/import.md)。
