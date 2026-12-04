---
title: '证据控制台'
description: 来源链、Manifest 差异、Replay/分叉、Policy、成本、失败转 Case 与 Harness 变体。
---

# 证据控制台

`/evidence` 统一查看 Hearth OS Runtime 产生的评测证据。Eval 只经 HTTP 读取，不打开 OS SQLite；所有页面结论都带来源与完整性标记。

## 七个视图

| 视图 | 内容 |
|---|---|
| 来源链 | 任务 → 产物 → provenance chain；缺失字段标 `incomplete_provenance` |
| Manifest 差异 | 两个 run / 实验的 Runtime Manifest 字段差异与版本指纹 |
| Replay / 分叉 | 固定证据 replay；按 checkpoint 分叉并比较首次差异分类 |
| Policy 策略 | 单任务 policy 决策、preflight、语料保存与两组 policy 对比 |
| 成本与降级 | task / run 的 USD 成本、降级与预算告警 |
| 失败转 Case | 从失败 run 装载目标、输入、产物、观测与归因，编译为回归 Case |
| Harness 变体 | variant 列表、指标与成对比较（含 Wilson 区间） |

## 前置条件

- Hearth OS 提供 evidence API 与 `/api/eval/*` bridge；
- Eval 的 `HEARTH_URL` 指向同一台 OS；
- 证据视图依赖 run manifest / artifact provenance 完整；缺失时显示缺口，不推断。

## 常用接口

- `GET /api/evidence/health`、`/api/evidence/variants`、`/api/evidence/variants/metrics`、`/api/evidence/variants/compare`
- `GET /api/evidence/runs/:runId/manifest|exchanges|bundle`
- `GET /api/evidence/tasks/:taskId/graph|provenance`、`/api/evidence/artifacts/:artifactId/provenance`
- `POST /api/evidence/policy/preflight`、`GET /api/evidence/policy/:taskId`、`POST /api/evidence/policy/corpus|compare`
- `POST /api/evidence/replay`、`POST /api/evidence/fork`、`POST /api/evidence/verify-case`
- `POST /api/evidence/failure-cases/from-run|compile`、`GET /api/evidence/failure-cases`、`POST /api/evidence/failure-cases/:id/advance`
- `POST /api/evidence/regression-gate`、`POST /api/evidence/stable-subset`

## 边界

- Replay 只重算评分，不重放外部副作用；不可回放时明确标记，不算通过。
- 分叉结果受 checkpoint 与 Runtime 版本约束，不是“任意时间点重跑”。
- 失败转 Case 需要失败运行；非失败运行必须显式 `force`。
- 证据控制台不替代真实运行：没有 manifest 或 provenance 时，页面不能给出通过结论。

