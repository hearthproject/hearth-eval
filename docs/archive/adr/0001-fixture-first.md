---
title: '评测架构决策 0001：夹具优先与禁止伪造'
status: archived
---

# 评测架构决策 0001：夹具优先与禁止伪造

> 归档文档：以下内容只用于追溯历史设计与旧结果，不代表当前实现或当前成绩。

## 背景

真实 benchmark 是评测项目最强证据，但本轮明确不执行 Terminal-Bench / SWE-bench。若用旧分数或编造数字，面试时会直接崩。

## 决策

1. 所有报告必须带 `provenance`：`synthetic_fixture` / `real_run`。
2. `synthetic_fixture` 只证明链路、verifier、统计、UI 可用，不证明模型能力。
3. 真实运行脚本必须存在且可一键执行，但默认被代码闸拒绝；CI 永不设置真实运行开关。
4. UI 对 synthetic 报告显示黄色标签；README 禁止写成“通过率”。

## 影响

- 本轮没有对外跑分数字，面试叙事靠机制与 fixture 证据。
- 后续真实运行需要预算、数据集 digest、模型与 pricing 快照。
- 任何“提升 X%”必须附同口径 before/after 报告。

## 退出条件

真实 run 完成并经复核后，才把条目改为 `real_run`；不得手改数据库或报告。


