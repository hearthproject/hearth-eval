# Ablation: operation ledger, long-horizon profile and context compaction

Generated: 2026-11-30T09:41:23.019Z

## Status

**未执行真实模型运行。** 本机没有配置模型 API key，因此 4×10×3=120 次运行没有发生；下表为计划矩阵，不包含任何虚构分数。

## Design

- 10 道长程题（`LONG-CODE-01`, `LONG-CODE-02`, `LONG-CODE-03`, `LONG-DOC-01`, `LONG-DOC-02`, `LONG-OPS-01`, `LONG-OPS-02`, `LONG-RES-01`, `LONG-RES-02`, `LONG-XAPP-01`），每题 3 次重复。
- 4 个变体：`baseline`、`ledger-off`、`long-horizon`、`context-compact`。
- 配对单位：同一 `caseKey#repetition`；只对两侧都 resolved 的配对做 bootstrap。
- 统计：paired bootstrap（2000 次重采样，seed=42，95% 百分位区间）+ Wilson 区间。

## Planned matrix

| Variant | Cases | Repetitions | Runs |
| --- | --- | --- | --- |
| baseline | 10 | 3 | 30 |
| ledger-off | 10 | 3 | 30 |
| long-horizon | 10 | 3 | 30 |
| context-compact | 10 | 3 | 30 |

## RQ1: operation ledger

| Variant | Status | Runs | Resolved | Passed | Pass rate (resolved) | Unresolved | Wilson 95% | Δ vs baseline | Improved/Worsened |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| baseline | 未执行 | 0 | 0 | 0 | — | 0 | — | — | — |
| ledger-off | 未执行 | 0 | 0 | 0 | — | 0 | — | — | — |
| long-horizon | 未执行 | 0 | 0 | 0 | — | 0 | — | — | — |
| context-compact | 未执行 | 0 | 0 | 0 | — | 0 | — | — | — |

RQ1 判定规则：`ledger-off` 相对 baseline 的重复副作用率必须显著更低，否则机制不成立；若区间跨 0，只能报告为不确定。

## RQ2 / RQ3: long-horizon profile and context compaction

| Variant | Pass rate (resolved) | Δ vs baseline (paired bootstrap) | Avg duration | Total USD |
| --- | --- | --- | --- | --- |
| ledger-off | — | — | — | — |
| long-horizon | — | — | — | — |
| context-compact | — | — | — | — |

## Negative-result rule

如果 `ledger-off` 没有降低重复副作用、`long-horizon` 没有提升长程完成率、或 `context-compact` 只省成本但掉分，报告必须原样写出负结果，不得改分母、删题或换 seed。

## Reproduction

```bash
npm run ablation:plan    # 只生成计划矩阵，不调用模型
npm run ablation:create  # 需要 eval-server + 模型 key
npm run ablation:report  # 从 eval.sqlite 生成上表
```

