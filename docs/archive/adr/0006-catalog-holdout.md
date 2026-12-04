---
title: '评测架构决策 0006：任务目录、holdout 与防污染'
status: archived
---

# 评测架构决策 0006：任务目录、holdout 与防污染

> 归档文档：以下内容只用于追溯历史设计与旧结果，不代表当前实现或当前成绩。

## 背景

Case 从 30 扩到 115 后，难度、家族、holdout 不清晰；如果训练/调参看过所有题，分数会虚高。

## 决策

1. 每个 case 必须有 family、difficulty、tags、verification units、golden 或 fixture。
2. 固定 holdout 集合，实验选择器默认排除；holdout 只在最终确认时解锁。
3. CI 检查 case schema、golden 可复算、holdout 不被普通实验引用。
4. 新增 case 必须先写 author guide 与失败模式，不允许只写 prompt。
5. 失败样本可生成候选 case，但必须人工确认后才入 catalog。

## 影响

- case 数量增长变慢，但质量可解释。
- holdout 需要版本管理；解锁记录必须审计。
- 旧 case 若缺字段，迁移时补默认值并标 legacy。

## 退出条件

当 catalog 需要跨版本比较时，使用固定的 family 矩阵与 holdout digest，不按“题数”比较。


