---
title: 'Hearth Eval 文档'
description: Hearth Eval 评测控制面的中文文档。
---

# Hearth Eval 文档

Hearth Eval 是独立于 Agent 运行时的评测控制面。它维护任务目录、创建实验、驱动被测 Agent 执行、保存轨迹、运行评分与门禁、排队人工复核，并把两次实验放回同一张表比较。

本站只提供阅读，不包含在线评测、交互式运行或后台服务。真实分数必须由实际运行产生，合成 fixture 不会被写成模型成绩。

## 从哪里开始

| 你想了解 | 先读 |
|---|---|
| 怎么启动 | [快速开始](./getting-started/quick-start.md) |
| 端口和日常重启 | [启动评测台](./getting-started/local-start.md) |
| 怎么建实验 | [实验生命周期](./guides/lifecycle.md) |
| 评分与统计 | [评分与门禁](./guides/scoring.md)、[统计口径](./guides/statistics.md) |
| 怎么导入场景报告 | [导入场景报告](./guides/scenario-import.md) |
| 怎么接 Hearth OS | [与 Hearth OS 联调](./guides/hearth-os-integration.md) |
| 当前能力与结果 | [能力矩阵](./evidence/capability-matrix.md)、[评测结果](./results/index.md) |
| 架构与契约 | [系统架构](./architecture/index.md)、[评测契约包](./reference/eval-contract.md) |

## 仓库边界

Hearth Eval 负责 task catalog、holdout、graders、实验编排、SQLite、评测台、人工复核、历史结果、公开 Benchmark 导入、外部 Agent 评测、`packages/eval-contract` 契约包，以及场景报告的导入与展示。

白盒场景由 [hearth-os](https://hearthproject.github.io/hearth-os/) 的 `scenarios/` 执行；Eval 只导入 `scenario-report/1` 报告，不运行场景，也不 import OS 源码。

## 文档约定

- 站点可见标题与正文使用中文；代码标识符、API、命令和外部产品名保留英文。
- 文件名使用英文 kebab-case。
- 所有通过率必须带分母与区间；没有 provenance 的数字不进入结论。
- 历史实验、旧基线和过期矩阵放在[归档](./archive/index.md)。
