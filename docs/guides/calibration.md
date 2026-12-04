---
title: '校准'
description: Judge / grader 与参考标签的一致性、混淆矩阵与 Cohen's κ。
---

# 校准

校准把 judge（或确定性 grader）与同一批 case 的参考标签比较，回答“评分器是否和标准一致”，而不是“分数看起来高不高”。

## 当前语料

- 位置：`eval/calibration/author-v1-200.json`
- 版本：`author-v1-200`，200 条（4 个规则集 × 50 条）
- 标签：`author_audited`（reviewedBy: hearth-eval authors, 2026-11-29）
- 分布：157 positive / 43 negative

> 这是**规则型 grader 与作者标注语料**的一致性证明，不是独立人工标注，也不是 LLM judge 与真人的一致性结论。κ=1.00 说明语料与 `checks-v1` 规则完全对齐；不能写成“Judge 已验证可靠”。

## 来源与版本

每条校准项必须带 `author_audited` 或 `human_reviewed`；没有参考标签的条目是 `unknown`，不进入 κ。当前仓库没有 `human_reviewed` 语料，UI 的 `CalibrationPanel` 只在 provenance 满足时展示结论。

## 指标

- 混淆矩阵：`truePass`、`falsePass`、`falseFail`、`trueFail`；`unknown` 与 `graderError` 单独计数。
- `graderError` 行不进入 κ，也不进入答案通过率。
- `agreement` 是已判定行中 judge 与参考一致的占比。
- κ 使用同一“已判定行”过滤；`null` 表示矩阵退化，不是完全一致。
- `falsePassRate` 分母为 negative，`falseFailRate` 分母为 positive，`coverage` 排除 unknown / graderError。

## 命令

```bash
npm run eval:calibrate
```

命令读取仓库内语料，输出 `CalibrationReport`（summary / groups / rows），不调用真实模型。真实人工标注与真实 judge 校准仍未执行；真人盲评流程见 [人工盲评工具](./human-review.md)。

## 本次复算结果（2026-11-30）

| 指标 | 值 |
|---|---|
| total | 200 |
| positive / negative | 157 / 43 |
| correct | 200 |
| truePass / falsePass / falseFail / trueFail | 157 / 0 / 0 / 43 |
| unknown / graderError | 0 / 0 |
| Cohen's κ | 1.00 |
| accuracy | 100% |
| false pass rate / false fail rate | 0% / 0% |

四个规则集均为 50 条、κ=1、accuracy=100%。这证明的是**规则型 grader 与作者标注语料一致**，不是 LLM judge 与独立人工标注一致。

## 人工复核状态（2026-12-02）

- 已导出 30 条有产物的盲评样本：`eval/calibration/human-review-packet.jsonl`。
- `artifactAvailability` 30/30；Judge 决策 30/30。
- 作者决策 0/30；独立评审决策 0/30。
- 当前门禁为 **not ready to score**；reviewer κ、judge-human κ、false pass 与 false fail 均未计算。
- 查看状态：`npm run eval:human:status`；两名评审各自独立完成 30 条后才可运行 `npm run eval:human:score`。

## 不声称的内容

- 不声称“人工校准完成”或 `human_reviewed`；当前只有 `author_audited`。
- 不把 κ=1 写成 LLM judge 的可靠度。
- 不把 200 条作者语料写成真实模型跑分。




