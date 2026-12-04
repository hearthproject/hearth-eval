---
title: '评测全周期'
description: 从创建实验到人工复核、回放与对比的完整状态流转。
---

# 评测全周期

## 状态流转

```mermaid
stateDiagram-v2
  [*] --> queued
  queued --> created: 创建 Hearth 任务
  created --> running
  created --> blocked
  running --> waiting: 等待审批 / 输入
  waiting --> running
  running --> grading
  grading --> passed
  grading --> failed
  grading --> needs_review
  needs_review --> passed: 人工 pass
  needs_review --> failed: 人工 fail
  needs_review --> needs_review: 人工 unknown
  queued --> cancelled
  running --> cancelled
  grading --> cancelled
```

实验级状态另有 `queued`、`running`、`grading`、`needs_review`、`completed`、`failed`、`cancelled`。运行级 `needs_review` 不会计入通过率分母，直到人工给出结论。

## 创建实验

实验配置保存 case 集合、executor 集合、重复次数（1–5）、运行模式、并发（1–8）、自动评委、Judge 票数（1 或 3）、盲评、自动重试、可选 baseline 实验、Harness Variant 与实验级 USD 预算。创建实验时只生成运行记录，不修改 case 事实。

## 生成运行

每个运行有稳定的 `externalRef`：

```text
eval:<experiment>:<case>:<executor>:r<repetition>
```

重复提交同一请求时幂等返回原 Hearth 任务；请求内容变化时返回冲突，避免同一运行被执行两次。

## 执行与轨迹

评测服务轮询 Hearth 任务状态，记录：

- 任务创建与 Hearth task ID；
- 运行中、等待输入或等待审批；
- 每次 attempt、Token、耗时与 USD 成本；
- 审批次数和重试次数；
- 最终产物、`primaryCause` 与失败原因。

任务进入 `waiting_approval` 时，运行保持等待而不是自动批准。EvalTrace 分页写入 `run_traces`，超限时标记 `truncated`。

## 评分

任务结束后先运行确定性 grader（文件、文本、JSON、CSV、数量、命令、状态、邮件草稿、轨迹），再按 case 配置调用 judge（单票或三票盲评），最后计算 blocker、分数和复核触发条件。详细规则见[评分与复核](/guides/scoring)。

## 人工复核

复核决定为 `pass`、`fail` 或 `unknown`：

- `pass`、`fail` 会重新计算运行状态并清除复核触发；
- `unknown` 保留待复核状态；
- 记录 reviewer、分数、备注和更新时间，并保留原始触发原因与 `humanOverride=true`。

## 对比与回归

对比同时检查：

- 运行模式、重复次数、executor 集合与 case 集合是否一致；
- case 版本集合、Judge 模型与运行环境是否一致；
- 任务族差异是否被总体平均分掩盖。

不满足对齐条件时返回 `aligned: false` 和明确警告。固定证据 replay 按 `case + executor + repetition` 对齐基线；基线通过但回放非通过，或分数下降 ≥ 5 分记为回归。
