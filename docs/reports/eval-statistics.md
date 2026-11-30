# Eval statistics and judge calibration

更新：2026-11-30。证据等级：`implemented`（公式与代码可复算），不含真实模型跑分。

## 为什么先讲统计，再讲分数

评测台上最容易误导人的不是模型，而是小数点数。Hearth Eval 在展示通过率、A/B 差异和 judge 一致性时，固定三件事：分母、区间、provenance。没有这三项的数字不进入结论。

## Wilson 区间

`packages/eval-core/src/benchmark.ts` 的 `wilsonInterval(passed, total)` 用 95% Wilson score interval：

\[
\frac{\hat p + \frac{z^2}{2n} \pm z\sqrt{\frac{\hat p(1-\hat p)}{n}+\frac{z^2}{4n^2}}}{1+\frac{z^2}{n}}
\]

用途：

- 单组通过率必须带区间；`12/30` 与 `120/300` 的 40% 不是同一证据强度。
- 小样本（n<30）在 UI 上标 `low_sample`，不参与“更好/更差”的结论。
- 区间重叠时，A/B 方向只能是 `inconclusive`。

## 配对比较与 bootstrap

`packages/eval-core/src/variant-lab.ts`：

- 先按 `caseKey + repetition` 对齐，再计算逐对差值；
- 对差值做 2000 次 bootstrap，默认 seed `20261127`（报告可固定 seed 复算）；
- 输出 `passRateDelta`、`costDeltaUsd`、`latencyDeltaMs`、`scoreDelta` 及区间；
- 方向判定：区间下界 > 0 为 `better`，上界 < 0 为 `worse`，全 0 为 `same`，其余 `inconclusive`；
- 样本不足 10 对时写入 warning，不允许把它包装成“显著提升”。

## Judge 校准

Judge 不是地面真值，必须和人工抽样对齐。当前校准流程：

1. 人工标注一批 case（`docs/guide/calibration.md`）；
2. judge 独立打分，记录 rubric、模型、temperature、seed；
3. 计算 Cohen's κ：

\[
\kappa = \frac{p_o - p_e}{1 - p_e}
\]

4. 输出混淆矩阵（judge × human）：真阳、假阳、真阴、假阴；
5. κ < 0.6 时，judge 分数只作参考，不进入 blocker；κ ≥ 0.8 才允许作为独立门禁。

`docs/guide/statistics.md` 记录了字段口径；`CalibrationPanel` 展示校准状态。当前仓库有 200 条 `author-v1-200` 作者标注语料（157 正 / 43 负），`npm run eval:calibrate` 复算得到 κ=1.00、accuracy=100%。这证明的是**规则型 grader 与作者标注语料一致**，不是 LLM judge 与独立人工标注一致；仓库仍没有 `human_reviewed` 语料，不能写成“人工校准完成”。

## Provenance 规则

- `real`：真实 provider / 真实 Harbor job，附报告路径与哈希；
- `synthetic_fixture`：fake model / 合成任务，只用于回归；
- `unknown`：字段缺失，榜单不排序；
- 任何页面都不得把 `synthetic` 写成“通过率”，也不得把历史 `12/30` 当作当前能力。

## 复算入口

```bash
cd D:/App/hearth-eval
npx vitest run packages/eval-core/src/metrics.test.ts packages/eval-core/src/scoring.test.ts packages/eval-core/src/variant-lab.test.ts
```

真实跑分需要真实 provider 与真实数据集；仓库没有提供“一键打开真实跑分”的开关，也不声称已执行。
