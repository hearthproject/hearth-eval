---
title: 校准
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

## provenance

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

命令读取仓库内语料，输出 `CalibrationReport`（summary / groups / rows），不调用真实模型。真实人工标注与真实 judge 校准仍未执行；真人盲评流程见 [人工盲评工具](/guide/human-review)。
