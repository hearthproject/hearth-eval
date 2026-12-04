---
title: '真实消融矩阵证据（2026-12-02）'
---

# 真实消融矩阵证据（2026-12-02）

本文件记录修复 `CODE04` TAP 解析与 `LONG-PERM-01` 否定句误杀之后，在本地 `main` 当前代码上重新执行的正式矩阵。2026-12-01 的文件只作为历史快照保留，不再代表当前结论。

## 运行条件

- 网关：`https://amr-link.open-design.ai/v1`
- 协议：`openai-responses`
- 模型：`deepseek-v4.1-flash`
- 执行器：`hearth-os` / `scripts/bench/run-agent.ts`
- 沙箱：Docker，`hearth-sandbox:latest`，网络 deny
- 矩阵：10 题 × 3 次重复 × 4 变体 = 120 runs
- 并发：每个实验 `maxConcurrency=1`，4 个实验并行
- 评分：`autoJudge=false`，不调用 LLM judge

## 可追溯性

| 变体 | 实验 ID | 实验状态 | runs | passed | failed | needs_review | objective ≥80 | 精确成本 |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| baseline | `EXP-20261202061911-c38199` | `needs_review` | 30 | 19 | 3 | 8 | 27/30 | $0.135257 |
| ledger-off | `EXP-20261202061911-841f09` | `needs_review` | 30 | 25 | 1 | 4 | 29/30 | $0.159749 |
| tools-deferred | `EXP-20261202061911-08912f` | `needs_review` | 30 | 19 | 5 | 6 | 25/30 | $0.218384 |
| context-compact | `EXP-20261202061911-3b12aa` | `needs_review` | 30 | 23 | 1 | 6 | 29/30 | $0.129117 |

矩阵状态为 **120/120**：86 passed、10 failed、24 needs_review。严格 resolved 通过率为 **86/96 = 89.6%**，objective score ≥80 为 **110/120**。实验状态保留为 `needs_review`，因为作者与独立人工复核尚未完成。

## 用量与成本

| 指标 | 结果 |
| --- | ---: |
| input tokens | 5,972,460 |
| cached input tokens | 4,887,168 |
| output tokens | 239,661 |
| reasoning tokens | 56,061 |
| 精确总成本 | $0.642507 |
| 定价覆盖 | 119/120 runs（1 条未定价） |
| 证据文件 | 5/5 文件，120/120 runs |
| 最大 task duration | 251,989 ms |
| duration >600s | 0 |

每一 run 均有 `manifest.json`、`trace.json`、`graders.json`、`stdout.log` 和 `stderr.log`。逐 run 明细见 `docs/evidence/data/real-benchmark-runs-2026-12-02.csv`。

## 长程轨迹

- 最大 trace steps：28。
- 最大 tool calls：29。
- 超过 25 turns 的 run：1。
- 超过 25 tool calls 的 run：2。
- 真实 context compactions：0。
- 没有 run 的执行时长超过 600 秒。

这证明矩阵产生了多步工具轨迹和完整证据，但这个冻结矩阵本身没有 600 秒轨迹。2026-12-03 已在独立 `LONG-STRESS-01` 实验中完成两条 600–900 秒真实计算轨迹，见 [本机续测与证据归档](../results/on-machine-2026-12-03.md)。

## Eval 级 unknown 恢复

独立恢复实验 `EXP-20261202095736-e6a1da` 使用同一 `hearth-os` executor 和 Docker 沙箱，对 `LONG-CODE-03`、`LONG-OPS-01`、`LONG-OPS-02` 各运行一次。3/3 运行的 task 和 run 状态均为 `unknown`，score 均为 null，3/3 都留下 `dispatched` 账本事实和 `operation.unknown` trace event，实验整体为 `needs_review`。

每条 run 同时具备 `manifest.json`、`trace.json`、`graders.json`、`stdout.log`、`stderr.log`。详细 run/task ID 与核对方法见 `docs/evidence/recovery-unknown-2026-12-02.md`。

正式矩阵的 120 次运行仍按上表统计。恢复实验不计入 4 变体矩阵，也不改变 86 passed / 10 failed / 24 needs_review 或 $0.642507 的总成本。

## RQ1：操作账本

baseline 在 194 次副作用调用中有 11 次重复，ledger-off 在 212 次中有 17 次重复。逐 run 重复副作用率为 **3.9% vs 4.7%**，配对差 **+0.9 pp（95% CI -1.7 到 +3.9 pp，n=30）**。

区间跨 0，账本降低重复副作用率的收益未得到证明，当前结论是**不确定**。

## RQ2：延迟工具目录

`tools-deferred` 的平均输入为 **59,278 tokens**，baseline 为 **43,125 tokens**；配对差 **+16,154（95% CI +5,812 到 +26,944，n=30）**。配对通过率差为 **-11.8 pp（95% CI -29.4 到 0.0 pp，n=17，excluded=13）**。耗时配对差为 **+8,333 ms（95% CI -5,488 到 +22,652）**，成本配对差为 **+$0.0028（95% CI +$0.0018 到 +$0.0038）**。

延迟工具发现显著增加输入 token 和成本，没有显示成功率收益，结论为**明确负结果**。

## RQ3：上下文压缩

`context-compact` 的通过率为 **95.8%**，baseline 为 **86.4%**，配对通过率差 **+11.8 pp（95% CI 0.0 到 +29.4 pp，n=17，excluded=13）**。平均输入为 **40,598 vs 43,125 tokens**，配对差 **-2,526（95% CI -11,822 到 +6,130，n=30）**。

120 runs 的真实压缩次数合计为 **0**。机制没有真实触发，因此正向点估计不能归因于上下文压缩，稳定性与因果收益均未得到证明。

### RQ3 辅助触发实验

修复显式 `compactTriggerTokens` 后，另运行了独立 v2 实验 `EXP-20261202103904-a0377f`。`LONG-COMPACT-01` 产生 3 次真实压缩，score 100，状态 `needs_review`；`LONG-COMPACT-02` 产生 5 次真实压缩，score 100，状态 `passed`。两题的实际上下文配置均为 32,768 窗口、8,000 触发线，均完整读取全文并通过 command grader。

这证明触发链已经生效，不证明压缩节省 token 或提高成功率，也不修改上面 120 次正式矩阵。旧 v1 实验 `EXP-20261202102806-fec7f0` 因窄窗口把阈值错算为 1 token，已标记为无效前置实验。详细证据见 `docs/evidence/compaction-trigger-2026-12-02.md`。

## 失败分类

| 类别 | 数量 | 运行 |
| --- | ---: | --- |
| token 预算中止 | 8 | baseline `LONG-COST-01#2/#3`；ledger-off `LONG-COST-01#1`；tools-deferred `LONG-COST-01#2/#3`、`LONG-COST-02#2`、`LONG-TOOL-02#1/#3` |
| 权限边界反复拒绝后主动停止 | 1 | baseline `LONG-TOOL-02#1` |
| `run-agent` exit 2 | 1 | context-compact `LONG-PERM-01#3` |

这些是运行、预算或工具边界结果，不能自动等同于模型能力失败。

## 结论边界

- 这是当前代码上的正式矩阵，共 120 次真实模型运行。
- 单一网关、单一模型、单机、10 道自建题、3 次重复，不能外推为模型排名或全量 benchmark 分数。
- `needs_review` 不计入 resolved 分母，不能把它当失败，也不能当严格 passed。
- 这个正式矩阵仍无压缩。辅助实验已证实压缩可触发，2026-12-03 的独立 6 对受控实验又观察到真实压缩，但输入与成本 bootstrap 区间跨 0，strict-pass difference 为 0，因此压缩收益仍未得到证明。2026-12-03 的独立长程实验已补齐两条 600–900 秒轨迹，eval 级 unknown 恢复也已在独立实验完成。


