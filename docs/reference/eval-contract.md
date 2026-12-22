---
title: 评测契约包
description: 两仓共享的 schema、版本策略、所有权与哈希校验。
---

# 评测契约包

`packages/eval-contract` 是 Hearth OS 与 Hearth Eval 之间唯一的跨仓契约源。它只包含 schema、版本常量和类型，不包含运行逻辑。

## 版本

| 常量 | 当前值 | 作用 |
|---|---|---|
| `EVAL_CONTRACT_VERSION` | `1.0.0` | 契约包整体版本 |
| `EVAL_BRIDGE_VERSION` | `1.0.0` | HTTP bridge 版本，写入 `x-hearth-eval-bridge` 响应头 |

版本遵循 semver。破坏性变更提升 major；Eval 接受当前 major 与上一个 major（`N` / `N-1`）。

## 两套 schema

| 文件 | 约束什么 | 由谁产生 |
|---|---|---|
| `schema/eval-bridge.v1.json` | `/api/eval/*` 的控制任务、任务视图、trace、artifacts、judge | hearth-os |
| `schema/scenario-report.v1.json` | 白盒场景运行报告 | hearth-os `scenarios/` |

OS 保留 schema 副本，并用 `npm run contract:check` 校验哈希；设置 `HEARTH_EVAL_REPO` 时与 Eval 的正本比较，不设置时只解析本地副本。

## 所有权

| 资产 | 所有者 |
|---|---|
| 运行时、单测/集成/契约/崩溃恢复矩阵 | hearth-os |
| 直接实例化运行时服务的 24 个白盒场景（P0 14 / P1 10，共 72 次运行）、runner、manifest、report emitter | hearth-os `scenarios/` |
| Harbor installed-agent adapter | hearth-os `integrations/harbor` |
| task catalog、holdout、graders、实验编排、SQLite、控制台、人工复核 | hearth-eval |
| 公开 Benchmark 导入、外部 Agent 评测、场景报告导入与历史展示 | hearth-eval |
| `packages/eval-contract` 与两套 schema | hearth-eval |

## 规则

1. 两个仓库都不 import 对方源码。
2. 跨仓流量只有版本化 JSON：HTTP bridge 或 `scenario-report/1` 文件。
3. fixture 归属被解析的一方：emitter fixture 在 OS 的 `bench/`、`scenarios/`；importer fixture 在 Eval 的 `eval/fixtures/`。
4. 场景定义唯一真源是 `hearth-os/scenarios/manifest.json`；Eval 只选择场景 id 和重复次数。
5. 不手改副本而不升版本。schema 变更必须先改 `packages/eval-contract`，再同步 OS 副本并跑 `contract:check`。

## 相关页面

- [与 Hearth OS 联调](../guides/hearth-os-integration.md)
- [导入场景报告](../guides/scenario-import.md)
- [控制面 API](./api.md)
