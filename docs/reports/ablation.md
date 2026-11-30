# Ablation: operation ledger, deferred tools and context compaction

Generated: 2026-11-30T14:21:36.890Z

## Status

**未执行真实模型运行。** 本机没有配置模型 API key，因此 4×10×3=120 次运行没有发生；下表为计划矩阵，不包含任何虚构分数。

## Design

- 10 道机制消融题（`LONG-CODE-03`, `LONG-COMPACT-01`, `LONG-COMPACT-02`, `LONG-COST-01`, `LONG-COST-02`, `LONG-OPS-01`, `LONG-OPS-02`, `LONG-PERM-01`, `LONG-TOOL-01`, `LONG-TOOL-02`），每题 3 次重复：3 道恢复、2 道压缩、2 道工具选择、2 道成本预算、1 道权限。
- 4 个变体：`baseline`、`ledger-off`（RQ1）、`tools-deferred`（RQ2）、`context-compact`（RQ3）。
- 配对单位：同一 `caseKey#repetition`；只对两侧都 resolved 的配对做 bootstrap。
- RQ1 指标：重复副作用率 = 同一 run 内重复（工具, 目标）的副作用调用 / 副作用调用总数，由 trace 的 `tool.call` 计算，不依赖被消融的 ledger。
- 统计：paired bootstrap（2000 次重采样，seed=42，95% 百分位区间）+ Wilson 区间。

## Planned matrix

| Variant | Cases | Repetitions | Runs |
| --- | --- | --- | --- |
| baseline | 10 | 3 | 30 |
| ledger-off | 10 | 3 | 30 |
| tools-deferred | 10 | 3 | 30 |
| context-compact | 10 | 3 | 30 |

## RQ1: operation ledger

| Variant | Status | Runs | Traced | Side-effect calls | Duplicate effects | Duplicate rate | Δ vs baseline (pp) | Pass rate (resolved) | Wilson 95% |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| baseline | 未执行 | 0 | 0 | 0 | 0 | — | — | — | — |
| ledger-off | 未执行 | 0 | 0 | 0 | 0 | — | — | — | — |
| tools-deferred | 未执行 | 0 | 0 | 0 | 0 | — | — | — | — |
| context-compact | 未执行 | 0 | 0 | 0 | 0 | — | — | — | — |

RQ1 判定规则：`ledger-off` 的重复副作用率应显著**高于** baseline（区间下界 > 0），否则 ledger 的机制价值不成立；若区间跨 0，只能报告为不确定。

## RQ2: deferred tool catalogue

| Variant | Pass rate (resolved) | Δ vs baseline (paired bootstrap) | Avg input tokens | Avg output tokens | Avg duration | Total USD |
| --- | --- | --- | --- | --- | --- | --- |
| tools-deferred | — | — | — | — | — | — |
| baseline | — | — | — | — | — | — |

## RQ3: context compaction

| Variant | Pass rate (resolved) | Δ vs baseline (paired bootstrap) | Avg compactions/run | Avg input tokens | Total USD |
| --- | --- | --- | --- | --- | --- |
| context-compact | — | — | — | — | — |
| baseline | — | — | — | — | — |

## Negative-result rule

如果 `ledger-off` 没有提高重复副作用、`tools-deferred` 没有降低输入 token、或 `context-compact` 只省成本但掉分，报告必须原样写出负结果，不得改分母、删题或换 seed。

## Known negative result (pre-existing data)

历史 OS 事件里有 90 次 `runtime.compacted` end 事件，90/90 为 `compacted:false`：压缩机制执行了检查，但没有真正压缩。新的 2 道压缩题会读取 >20k token 的材料，并让 `context-compact` 在 0.15 阈值触发；如果仍然没有真实压缩，报告必须保留这条负结果。

## Reproduction

```bash
npm run ablation:plan    # 只生成计划矩阵，不调用模型
npm run ablation:create  # 需要 eval-server + 模型 key
npm run ablation:report  # 从 eval.sqlite 生成上表
```

