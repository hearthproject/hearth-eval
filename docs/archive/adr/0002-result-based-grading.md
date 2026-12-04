---
title: '评测架构决策 0002：结果型评分与待复核口径'
status: archived
---

# 评测架构决策 0002：结果型评分与待复核口径

> 归档文档：以下内容只用于追溯历史设计与旧结果，不代表当前实现或当前成绩。

## 背景

旧 case 允许 Agent 自报 `testsPassed=true`，runner 信报告不跑测试；`needs_review` 又被当成失败，导致通过率不可信，也无法区分 grader 坏与模型坏。

## 决策

1. 只信可执行证据：command exit code、artifact、state diff、trace invariant。
2. `needs_review`、`grader_error` 单列，不进 passRate 分母。
3. passRate = passed / scored；scored 只包含 passed + failed。
4. 自报字段只能作为报告提示，不能作为 pass 依据。

## 影响

- 每个 case 编写成本上升，但结果可复算。
- 旧实验数字标记 `legacy_metrics`，不与新口径混算。
- Judge 不确定时进入 needs_review，不硬判。

## 退出条件

无法结果化验证的 case 必须标 `judge_only` 并单列；不得混入主通过率。


