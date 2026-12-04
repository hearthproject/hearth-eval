---
title: '消融实验：操作账本、延迟工具与上下文压缩'
description: '2026-12-02 正式机制矩阵与 2026-12-03 受控压缩实验的结果、区间和解释边界。'
---

# 消融实验：操作账本、延迟工具与上下文压缩

生成时间：2026-12-02T10:10:13Z。

## 状态

正式矩阵已完成：120/120 次运行；86 passed / 10 failed / 24 needs_review / 0 unknown。精确总成本 $0.642507，定价覆盖 119/120（1 条未定价）。所有百分比以 resolved（passed+failed+error）为分母，needs_review 和 unknown 单独计数。

## 设计

- 10 道机制消融题（`LONG-CODE-03`、`LONG-COMPACT-01`、`LONG-COMPACT-02`、`LONG-COST-01`、`LONG-COST-02`、`LONG-OPS-01`、`LONG-OPS-02`、`LONG-PERM-01`、`LONG-TOOL-01`、`LONG-TOOL-02`），每题 3 次重复：3 道恢复、2 道压缩、2 道工具选择、2 道成本预算、1 道权限。
- 4 个变体：`baseline`、`ledger-off`（RQ1）、`tools-deferred`（RQ2）、`context-compact`（RQ3）。
- 配对单位：同一 `caseKey#repetition`。通过率只对两侧都 resolved（passed/failed/error）的配对做 bootstrap；token、成本、耗时和重复副作用率对两侧都处于终态（passed/failed/error/needs_review/unknown）且有对应指标的配对做 bootstrap。
- 表中每个区间附 `n` 和 `excluded`：`excluded` 等于共同 case#repetition 中因未终态、状态不满足或指标缺失而未进入配对的条数。聚合均值与总成本覆盖所有已有指标的运行。
- RQ1 指标：重复副作用率 = 同一运行内重复（工具, 目标）的副作用调用 / 副作用调用总数，由 trace 的 `tool.call` 计算，不依赖被消融的账本。
- 统计：paired bootstrap（2000 次重采样，seed=42，95% 百分位区间）+ Wilson 区间。

## 来源

| 变体 | 实验 ID | 实验状态 | 运行数 | 通过 | 失败 | 待复核 | 未知 |
|---|---|---|---:|---:|---:|---:|---:|
| baseline | EXP-20261202061911-c38199 | needs_review | 30 | 19 | 3 | 8 | 0 |
| ledger-off | EXP-20261202061911-841f09 | needs_review | 30 | 25 | 1 | 4 | 0 |
| tools-deferred | EXP-20261202061911-08912f | needs_review | 30 | 19 | 5 | 6 | 0 |
| context-compact | EXP-20261202061911-3b12aa | needs_review | 30 | 23 | 1 | 6 | 0 |

## RQ1：操作账本

| 变体 | 状态 | 运行数 | 有 trace | 副作用调用 | 重复副作用 | 重复率 | 相对 baseline（pp） | 通过率（resolved） | Wilson 95% |
|---|---|---:|---:|---:|---:|---:|---|---|---|
| baseline | needs_review | 30 | 30 | 194 | 11 | 3.9% | — | 86.4% | 66.7–95.3% |
| ledger-off | needs_review | 30 | 30 | 212 | 17 | 4.7% | 0.9 pp（-1.7–3.9 pp），n=30，excluded=0 | 96.2% | 81.1–99.3% |
| tools-deferred | needs_review | 30 | 30 | 235 | 9 | 2.6% | -1.2 pp（-3.1–0.6 pp），n=30，excluded=0 | 79.2% | 59.5–90.8% |
| context-compact | needs_review | 30 | 30 | 197 | 9 | 3.6% | -0.4 pp（-3.0–2.8 pp），n=29，excluded=1 | 95.8% | 79.8–99.3% |

RQ1 判定规则：`ledger-off` 的重复副作用率应显著**高于** baseline（区间下界 > 0），否则账本的机制价值不成立；区间跨 0 只能报告为不确定。

## RQ2：延迟工具目录

| 变体 | 通过率（resolved） | 通过率差 95% CI | 平均输入 token | 输入 token 差 95% CI | 平均输出 token | 平均耗时 | 耗时差 95% CI | 总 USD | 成本差 95% CI |
|---|---|---|---|---|---|---|---|---|---|
| tools-deferred | 79.2% | -11.8 pp [-29.4, 0.0]，n=17，excluded=13 | 59278 | +16154 [+5812, +26944]，n=30，excluded=0 | 2431 | 47158 ms | +8333 ms [-5488, +22652]，n=30，excluded=0 | $0.22 | +$0.0028 [+$0.0018, +$0.0038]，n=30，excluded=0 |
| baseline | 86.4% | — | 43125 | — | 1731 | 38825 ms | — | $0.14 | — |

## RQ3：上下文压缩

| 变体 | 通过率（resolved） | 通过率差 95% CI | 平均压缩次数/运行 | 平均输入 token | 输入 token 差 95% CI | 平均耗时 | 耗时差 95% CI | 总 USD | 成本差 95% CI |
|---|---|---|---|---|---|---|---|---|---|
| context-compact | 95.8% | 11.8 pp [0.0, 29.4]，n=17，excluded=13 | 0.00 | 40598 | -2526 [-11822, +6130]，n=30，excluded=0 | 39830 ms | +1005 ms [-4565, +6607]，n=30，excluded=0 | $0.13 | -$0.0001 [-$0.0008, +$0.0005]，n=29，excluded=1 |
| baseline | 86.4% | — | 0.00 | 43125 | — | 38825 ms | — | $0.14 | — |

## 当前解读

- **RQ1 操作账本：** ledger-off 的重复副作用率为 4.7%，配对差 +0.9 pp（95% CI -1.7 到 3.9 pp，n=30）。区间跨 0，账本收益未得到证明，结论为不确定。
- **RQ2 延迟工具：** tools-deferred 平均输入 59278 token，配对差 +16154（95% CI +5812 到 +26944，n=30）；配对通过率差 -11.8 pp（95% CI -29.4 到 0.0 pp，n=17）。输入 token 显著增加，同时没有通过率收益，结论为明确负结果。
- **RQ3 上下文压缩：** 平均真实压缩 0.00 次/运行，平均输入 40598 token，配对差 -2526（95% CI -11822 到 +6130，n=30）。机制没有真实触发，正向点估计不能归因于上下文压缩，稳定因果收益未得到证明。

## 负结果规则

如果 `ledger-off` 没有提高重复副作用、`tools-deferred` 没有降低输入 token，或 `context-compact` 只省成本但掉分，报告必须原样写出负结果，不得改分母、删题或换 seed。

## 压缩触发后续

正式 120 次矩阵的真实压缩次数仍为 0，因此 RQ3 的 token 节省与因果收益仍未测出。

显式压缩触发修复后，独立辅助实验 `EXP-20261202103904-a0377f` 在两道大于 20 KB 的全文读取题上分别产生 3 次和 5 次真实压缩。实际配置为 32,768 窗口、2,000 最大输出、4,000 reserve、8,000 触发线。两题 objective score 均为 100，均通过 command grader。`LONG-COMPACT-01` 因确定性抽样为 `needs_review`，`LONG-COMPACT-02` 为 `passed`。

旧 v1 实验 `EXP-20261202102806-fec7f0` 因窄窗口把触发线错算为 1 token，不能作为机制证据。v2 证明触发链有效，不证明压缩节流收益。完整说明见[上下文压缩触发证据](../evidence/compaction-trigger-2026-12-02.md)。

## 2026-12-03 受控压缩实验

已发布的 2026-12-02 矩阵保持冻结。另有一组配对实验使用同样的 `LONG-COMPACT-01` 与 `LONG-COMPACT-02`，各三次重复，上下文窗口 32768、最大输出 2000、reserve 4000、触发线 8000，开启 Judge，串行执行并关闭自动重试。

| 变体 | 实验 ID | 通过 | 失败 | 待复核 | 输入 token | 成本 | 压缩次数 | 协议错误 | token 预算失败 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| baseline | `EXP-20261203003700-031f0d` | 0 | 5 | 1 | 1,096,634 | `$0.207655` | 28 | 0 | 5 |
| context-compact | `EXP-20261203004507-c70c43` | 0 | 4 | 2 | 980,306 | `$0.196520` | 33 | 0 | 2 |

配对 bootstrap 使用六对样本、seed 42、2000 次重采样和 95% 百分位区间。target 减 baseline 的输入 token 为 **-19,388 [-52,854, +5,662]**，成本为 **-$0.001856 [-$0.011690, +$0.004354]**，压缩次数为 **+0.833 [-0.833, +2.167]**，strict-pass 差为 **0 [0, 0]**。target 产生了更多真实压缩，但没有证明 token 节省或成功率收益。两个变体 strict pass 均为 0。

分析与逐次证据归档在 `controlled-compaction-2026-12-03.zip`。完整续测记录见[本机续测与证据归档](./on-machine-2026-12-03.md)。

## 复现

```bash
npm run ablation:plan    # 只生成计划矩阵，不调用模型
npm run ablation:create  # 需要 eval-server + 模型 key
npm run ablation:report  # 从 eval.sqlite 生成上表
```
