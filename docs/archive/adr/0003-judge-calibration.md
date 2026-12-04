---
title: '评测架构决策 0003：评分器多投票、盲评与校准来源'
status: archived
---

# 评测架构决策 0003：评分器多投票、盲评与校准来源

> 归档文档：以下内容只用于追溯历史设计与旧结果，不代表当前实现或当前成绩。

## 背景

单次 Judge 调用容易受位置偏差、提示词、模型波动影响；旧库 `human_reviews` 为 0，无法证明 Judge 可信。

## 决策

1. 默认 3 次投票，2/3 才通过；全 abstain 进入 needs_review。
2. Judge prompt 盲评：不展示 deterministic verifier 结果，避免“顺着结果判”。
3. 记录 promptHash、judge model、顺序、票型、abstention、耗时。
4. 校准语料记录 provenance：`seed_unreviewed` / `author_audited` / `human_reviewed`；未达到 `human_reviewed` 不写“人工校准完成”。
5. 输出 Cohen's κ、混淆矩阵、false pass/false fail、位置偏差。

## 影响

- Judge 成本 3 倍，但结论可解释；本地可关闭多投票做 smoke，但报告必须标注。
- 校准需要人工时间；本轮只做 author_audited，不冒充人工。
- 位置偏差需要 permutation 测试，不能只看总体一致率。

## 退出条件

当校准语料达到 `human_reviewed` 且 κ 达到阈值后，才允许把 Judge-only case 纳入主榜。


