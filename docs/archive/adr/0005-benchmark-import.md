---
title: '评测架构决策 0005：基准导入格式与来源标签'
status: archived
---

# 评测架构决策 0005：基准导入格式与来源标签

> 归档文档：以下内容只用于追溯历史设计与旧结果，不代表当前实现或当前成绩。

## 背景

benchmark_* 表在代码里存在，但本地库没有初始化和真实数据；外部 Harbor/SWE-bench 报告格式不统一，容易把不同口径混在一起。

## 决策

1. 统一 `BenchmarkReport` schema：dataset digest、harness commit、model、pricing、run、metrics、cost、latency、failures、artifacts。
2. 导入必须带 provenance；缺 provenance 拒绝入库。
3. 重复导入按 `reportHash` 幂等；同 dataset 不同 harness/model 不允许直接比较。
4. 报告 UI 显示 provenance、dataset、harness、model、预算；不可比时拒绝出结论。

## 影响

- 需要维护 schema 版本与迁移。
- 外部报告要先转换，不能直接塞 JSON。
- 真实 run 与 fixture 在同一张表但不同 provenance，查询必须过滤。

## 退出条件

当 schema v2 出现时，旧报告可读但标记 legacy；不允许静默重算。


