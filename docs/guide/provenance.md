---
title: Provenance
description: 每条运行、复核与 Benchmark 记录都必须携带来源标签。
---

# Provenance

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
