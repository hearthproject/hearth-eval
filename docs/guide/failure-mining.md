---
title: 失败挖掘与回归 Case
description: 按 family + failure code 聚类、生成候选、人工确认后入库。
---

# 失败挖掘与回归 Case

失败挖掘把已结束运行的失败聚成可复核的候选，避免“每次失败都写一条新 case”或“失败了但没人管”。

## 流程

```text
已结束运行
  → 按 family + failure code 聚类
  → 生成确定性 MINE-* 候选（目标、触发条件、期望行为）
  → status: candidate（不自动入 catalog）
  → 人工确认 → 迁入 eval/catalog/v2/cases
  → 下一次实验作为普通 case 运行
```

候选只带可复算的失败事实与最小复现提示，不把模型自述当证据。候选不自动入库，也不进入 holdout。

## 页面

`/failure-mining` 展示：

- 按 family 与 failure code 的簇；
- 每个簇的运行数、最近样本、主要 `primaryCause`；
- 候选列表与来源 run；
- 页面测试覆盖渲染与空态。

接口 `GET /api/benchmarks/failure-candidates` 返回候选；证据页的“失败转 Case”则从单个失败 run 装载完整现场并编译为 `regression_cases`。

## 与回归门禁的关系

- `regression_cases` 保存从失败运行生成的回归 Case，可在后续实验中复查；
- 失败挖掘候选偏向“同类失败的共性”，回归 Case 偏向“这一次失败的完整现场”；
- 两者都不替代人工判断：候选需要人工确认，回归 Case 需要真实复跑。

## 边界

- 不做语义聚类，不调用 LLM；
- 没有人工迁移按钮，迁移由作者按 case 指南手工完成；
- 簇数量与小样本告警来自运行记录，不包装成“能力退化”。
