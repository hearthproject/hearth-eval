---
title: '人工复核状态'
description: '30 条盲评样本的作者、独立评审与 Judge 完成度。'
---

# 人工复核状态

生成时间：2026-12-03T10:40:38Z。

## 当前状态

- 作者：0/30 条带产物的决策，文件 `D:\App\hearth-eval\eval\calibration\human-review-author.jsonl`
- 独立评审：0/30 条带产物的决策，文件 `D:\App\hearth-eval\eval\calibration\human-review-independent.jsonl`
- Judge 决策可用：30/30

**尚不能评分。** 作者与独立评审各需至少 30 条带产物的决策。

## 未关闭的门禁

- 作者：已记录 0/30 条带产物的决策。
- 独立评审：已记录 0/30 条带产物的决策。

## 规则

- 要求：作者与独立评审各自决定至少 30 条带产物样本。
- Judge 歧义：没有 Judge 决策的样本保持 `unknown`，不进入 judge-human κ。
- 当前：author=0，independent=0；judge=30/30。
