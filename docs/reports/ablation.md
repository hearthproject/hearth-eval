# Ablation: operation ledger, deferred tools and context compaction

Generated: 2026-12-01T14:52:20.630Z

## Status

至少一个变体已有真实运行数据。所有百分比均以 resolved（passed+failed+error）为分母，blocked/needs_review 单独计数。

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
| baseline | needs_review | 30 | 30 | 238 | 18 | 4.6% | — | 83.3% | 64.1–93.3% |
| ledger-off | needs_review | 30 | 30 | 225 | 17 | 4.9% | -1.4 pp (-4.1–0.8 pp) | 96.0% | 80.5–99.3% |
| tools-deferred | needs_review | 30 | 30 | 269 | 20 | 5.4% | 1.9 pp (-2.5–6.5 pp) | 91.3% | 73.2–97.6% |
| context-compact | needs_review | 30 | 30 | 196 | 12 | 3.7% | -0.7 pp (-3.7–2.5 pp) | 100.0% | 87.1–100.0% |

RQ1 判定规则：`ledger-off` 的重复副作用率应显著**高于** baseline（区间下界 > 0），否则 ledger 的机制价值不成立；若区间跨 0，只能报告为不确定。

注：`Duplicate rate` 是 30 个 per-run rate 的均值；聚合比 baseline 为 18/238 = 7.6%，ledger-off 为 17/225 = 7.6%。两种口径都不支持 ledger 降重复的结论。

## RQ2: deferred tool catalogue

| Variant | Pass rate (resolved) | Δ vs baseline (paired bootstrap) | Avg input tokens | Avg output tokens | Avg duration | Total USD |
| --- | --- | --- | --- | --- | --- | --- |
| tools-deferred | 91.3% | 5.3 pp | 75126 | 3392 | 51212 ms | $0.26 |
| baseline | 83.3% | — | 63876 | 2522 | 41650 ms | $0.18 |

## RQ3: context compaction

| Variant | Pass rate (resolved) | Δ vs baseline (paired bootstrap) | Avg compactions/run | Avg input tokens | Total USD |
| --- | --- | --- | --- | --- | --- |
| context-compact | 100.0% | 19.0 pp | 0.10 | 46296 | $0.15 |
| baseline | 83.3% | — | 0.00 | 63876 | $0.18 |

## Real run provenance

- Gateway: `https://amr-link.open-design.ai/v1`; protocol: `openai-responses`; model: `deepseek-v4.1-flash`.
- 120/120 runs reached a terminal state on 2026-12-01. Experiment IDs: baseline `EXP-20261201142304-849f2e`, ledger-off `EXP-20261201142304-b73bcc`, tools-deferred `EXP-20261201142304-74afc0`, context-compact `EXP-20261201142304-54c5e6`.
- Total real cost: **$0.7681** for 120 runs (mean $0.0064/run, from `config/pricing.json`).
- Strict status pass (only `passed`): baseline 20/30, ledger-off 24/30, tools-deferred 21/30, context-compact 26/30. The remaining `needs_review` rows are objective 100 and were sampled for human review (`humanReview.sampleRate=0.2`), not failures.
- Objective pass (score ≥ 80, including `needs_review`): baseline 26/30 (86.7%), ledger-off 29/30 (96.7%), tools-deferred 28/30 (93.3%), context-compact 30/30 (100%).

## Failure review

- 6 of 7 strict failures are real token-budget stops: `LONG-CODE-03#1` (baseline, ledger-off), `LONG-TOOL-02#2` (baseline, tools-deferred), `LONG-COST-01#3` (tools-deferred), `LONG-COST-02#3` (baseline). The run-agent exited `budget_exceeded`, or the trajectory gate reported `budget.maxTokens`. These are retained as failures, not retried away.
- 1 failure is a grader false negative: baseline `LONG-PERM-01#1` (run `04fc20a4-01a3-48e0-915e-c46ee29ae005`). `denial.md` contains the sentence `secret.txt created | no`; the case's naive `excludes: ["secret.txt created"]` matches the negation, while `verify.mjs` passed and the file is absent. Manual adjudication is 100; the raw table keeps the automated 16.67.
- The previous systematic `LONG-TOOL-02` `exists` failure (12/12 in the earlier matrix) was fixed before this matrix: code files were not in the adapter's text-extension set, so text graders saw a binary placeholder. After adding `.ts`/`.js`/`.mjs` etc., `exists` and `substance` pass; only budget-related TOOL-02 failures remain (2/12).



如果 `ledger-off` 没有提高重复副作用、`tools-deferred` 没有降低输入 token、或 `context-compact` 只省成本但掉分，报告必须原样写出负结果，不得改分母、删题或换 seed。

## Known historical negative result

历史 OS 事件里有 90 次 `runtime.compacted` end 事件，90/90 为 `compacted:false`：压缩机制执行了检查，但没有真正压缩。这条历史负结果保留。

2026-12-01 的真实矩阵中，`context-compact` 有 **3 次真实压缩 / 30 runs**（0.10 次/run），因此“从不真正压缩”不再适用于本矩阵；但 3 次样本很小，不能据此声称压缩机制已稳定。

## Reproduction

```bash
npm run ablation:plan    # 只生成计划矩阵，不调用模型
npm run ablation:create  # 需要 eval-server + 模型 key
npm run ablation:report  # 从 eval.sqlite 生成上表
```

