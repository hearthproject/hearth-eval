---
title: '统计口径'
description: Wilson 区间、pass@k、延迟/成本、校准与失败分类的字段定义。
---

# 统计口径

UI 中的所有数字都来自已持久化的 run / trial 行，不从样本外估算。

## 运行评分

- `scored = passed + failed`。`needs_review` 在人工给出结论前不计入分母。
- `passRate = passed / scored`；`scored = 0` 时为 `null`。
- `wilson95` 是 95% Wilson score interval，不是正态近似，始终落在 `[0, 1]`。
- `pass@k` 使用无偏估计 `1 - C(n-c, k) / C(n, k)`，其中 `n` 为 trial 数、`c` 为通过数、`k` 为采样次数；`k > n` 时为 `null`。Benchmark 默认展示 pass@5，可配置 1–20。

## 延迟与成本

- `p50` / `p95` 采用 nearest-rank 百分位，只统计已记录耗时。
- 成本只累加有已知价格的 trial；`costPerSolvedUsd = costUsd / resolvedTasks`，`resolvedTasks = 0` 时为 `null`，不默认写 0。
- `inputTokens + outputTokens` 为总 token；cached 单独展示，不重复加总。

## 校准

`calibrationStats` 报告 `truePass`、`trueFail`、`falsePass`、`falseFail`、`unknown`、`graderError` 与仅基于已判定行的 Cohen's κ：

\[
\kappa = \frac{p_o - p_e}{1 - p_e}
\]

`p_e = 1` 或没有已判定行时返回 `null`。高通过率但低 κ，说明评委彼此一致、却与参考标签不一致。

## 失败分类

`FAILURE_CATEGORIES`：`infra`、`model`、`grader`、`judge`、`case_ambiguity`、`safety`、`timeout`、`unknown`。失败计数来自行数据，不是责任判断；`grader_error` 进入复核而不是直接判失败。

## Provenance 与样本门槛

- 通过率必须带分母与 95% 区间；`n < 30` 标 `low_sample`，不参与“更好/更差”的结论。
- 变体 A/B 使用配对 bootstrap（2000 次，固定 seed），区间跨 0 时为 `inconclusive`。
- `synthetic` / `fixture` 不得写成通过率；没有 `provenance` 的报告按 `unknown` 处理，不参与排序。
## Wilson 区间公式

95% Wilson score interval 的计算为：

\[
\frac{\hat p + \frac{z^2}{2n} \pm z\sqrt{\frac{\hat p(1-\hat p)}{n}+\frac{z^2}{4n^2}}}{1+\frac{z^2}{n}}
\]

单组通过率必须带区间。`12/30` 与 `120/300` 的 40% 不是同一证据强度；区间重叠时，A/B 方向只能是 `inconclusive`。

## 配对比较与 bootstrap

- 先按 `caseKey + repetition` 对齐，再计算逐对差值。
- 对差值做 2000 次 bootstrap，默认 seed `20261127`；报告固定 seed 以便复算。
- 输出 `passRateDelta`、`costDeltaUsd`、`latencyDeltaMs`、`scoreDelta` 及区间。
- 方向判定：区间下界大于 0 为 `better`，上界小于 0 为 `worse`，全 0 为 `same`，其余 `inconclusive`。
- 样本不足 10 对时写入 warning，不允许包装成“显著提升”。

## 复算入口

```bash
npx vitest run packages/eval-core/src/metrics.test.ts packages/eval-core/src/scoring.test.ts packages/eval-core/src/variant-lab.test.ts
```

真实跑分需要真实 provider 与数据集，仓库没有“一键打开真实跑分”的开关，也不声称已执行。当前真实矩阵与结果见[评测结果](../results/index.md)。

## 相关页面

- [校准](./calibration.md)
- [评分与复核](./scoring.md)
- [数据来源标签](../reference/provenance.md)

