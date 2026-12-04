---
title: 指南
description: 任务目录、实验生命周期、评分、复核、导入与诊断的完整流程。
---

# 指南

本分类按“做一件事”的完整流程组织，命令和判断标准可以直接照做。

## 建立与运行实验

- [任务目录](./task-catalog.md)：71 个离线 case、30 条 holdout、5 个 live-only 冒烟与 10 个任务族。
- [实验生命周期](./lifecycle.md)：创建、排队、执行、评分、复核、完成与取消。
- [评分与门禁](./scoring.md)：确定性检查、模型评委、5 类独立门禁与 60/30/10 权重。
- [统计口径](./statistics.md)：Wilson 区间、pass@k、成本、延迟、校准与失败分类。
- [Judge 校准](./calibration.md)：作者语料、混淆矩阵、Cohen's κ 与人工复核边界。
- [人工盲评](./human-review.md)：30 条样本、两名独立评审与门禁。

## 接入其他 Agent 与数据

- [导入场景报告](./scenario-import.md)：把 `hearth-os` 的 `scenario-report/1` 导入控制面。
- [与 Hearth OS 联调](./hearth-os-integration.md)：环境变量、受控任务、trace、产物与 judge。
- [原生 LLM 评测](./native-evaluation.md)：不接 Hearth，直接跑单题。
- [外部 Agent 评测](./external-agent-evaluation.md)：Codex Hook、Claude Code Hook 与通用 CLI 批次。
- [交付验收](./delivery-acceptance.md)：桌面交付、CSV 清洗、共享记忆与语义评审。
- [失败挖掘](./failure-mining.md)：从失败运行生成候选 case。
- [诊断 Agent](./diagnosis-agent.md)：读取证据、按预算复跑并输出根因报告。
- [证据控制台](./evidence-console.md)：manifest、replay、policy、成本与降级七个视图。
- [Live 冒烟](./live-smoke.md)：5 个只跑真实环境的冒烟任务。
