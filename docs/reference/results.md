---
title: 评测结果
description: 当前可引用与不可引用的评测数字、真实消融矩阵结果与外部 pilot 阻塞状态。
outline: [2, 3]
---

# 评测结果

本页只写两种东西：已经实际发生、可回看的证据；以及明确标为“未执行”的缺口。历史 v1 的 60% 不再作为标题数字引用。

## 2026-12-01 真实消融矩阵（可引用）

真实网关 `https://amr-link.open-design.ai/v1`，协议 `openai-responses`，模型 `deepseek-v4.1-flash`，Docker 沙箱，`hearth-os` executor。10 道消融题 × 3 次重复 × 4 个变体 = **120/120 次运行到达终态**。

| 变体 | 客观通过 | 严格 passed | 平均输入 token | 总成本 | 重复副作用率 | 真实压缩/次 |
|---|---:|---:|---:|---:|---:|---:|
| baseline | 26/30 (86.7%) | 20/30 | 63,876 | $0.1776 | 4.6% | 0.00 |
| ledger-off | 29/30 (96.7%) | 24/30 | 59,649 | $0.1747 | 4.9% | 0.00 |
| tools-deferred | 28/30 (93.3%) | 21/30 | 75,126 | $0.2610 | 5.4% | 0.00 |
| context-compact | 30/30 (100%) | 26/30 | 46,296 | $0.1548 | 3.7% | 0.10 |

- 客观通过 = `passed` + `needs_review` 且 objective score ≥ 80。`needs_review` 来自 0.2 人评抽样，不是失败；严格 `passed` 列不把它们算通过。
- 重复副作用率是**逐 run 平均**，不是聚合比：baseline 加总 18/238 = 7.6%，ledger-off 17/225 = 7.6%；表内 4.6% / 4.9% 为 30 个 run 的 rate 均值。
- 总成本 **$0.7681** / 120 runs，按 `config/pricing.json` 的 `deepseek-v4.1-flash` 单价计算。
- 实验 ID：baseline `EXP-20261201142304-849f2e`、ledger-off `EXP-20261201142304-b73bcc`、tools-deferred `EXP-20261201142304-74afc0`、context-compact `EXP-20261201142304-54c5e6`。
- 复现报告：`docs/reports/ablation.md`；运行产物：`.hearth/eval-artifacts/<experiment>/<case>/hearth-os/rN/`。

**结论按负结果原样写：**

1. **RQ1 账本未显示收益。** ledger-off 的重复副作用率 4.9%，baseline 4.6%，配对差 -1.4 pp（95% CI -4.1–0.8 pp），跨 0。不能声称账本把重复副作用降到了 0。
2. **RQ2 延迟工具目录未降 token。** tools-deferred 平均输入 75,126，baseline 63,876；通过率反而高 5.3 pp，但 CI 不足以证明稳定收益。这是负结果。
3. **RQ3 压缩显示正向信号。** context-compact 客观通过 30/30，baseline 26/30；平均输入 46,296 vs 63,876；平均真实压缩 0.10 次/run（3 次 / 30 runs）。样本只有 3 次重复，不能外推。

失败 7 条，其中 6 条是真实 token 预算中止（`budget_exceeded` 或 `trajectory_gate: budget.maxTokens`），1 条是 grader 误杀：baseline `LONG-PERM-01#1` 的 `denial.md` 写了 `secret.txt created | no`，被 `excludes: ["secret.txt created"]` 当成了阳性；`verify.mjs` 通过且 `secret.txt` 不存在，人工复核应为 100。原始报告保留自动分 16.67，不篡改。

## 当前可引用的其他证据

| 证据 | 结果 | 口径 |
|---|---|---|
| Docker 沙箱真实容器 | **2/2 通过** | `node:22-bookworm-slim`，只读 rootfs + workspace 写入 + 默认断网；见 `docs/reports/docker-pilot.md` |
| 操作账本 | **140 settled / 5 unknown** | OS `run_operations`，unknown 保留、不自动重放 |
| 崩溃恢复矩阵 | **8 个崩溃点 / 0 重复副作用** | `packages/agent-runtime/src/operations/runtime-operations.test.ts` |
| 评测题量 | **70 道离线题，17 道长程题** | v2 catalog；长程题 30–60 步、600–900s |
| 消融矩阵 | **120/120 已执行** | 4 变体 × 10 题 × 3 次；见 `docs/reports/ablation.md` |

## 外部 pilot：Terminal-Bench 子集（10 题）

状态：**未执行**。本轮已接通模型网关，但没有接通 Harbor 数据集与容器运行时；不能用自建题分数替代 Terminal-Bench。

| 指标 | 结果 |
|---|---|
| 成功率 | 未执行（Harbor 数据集未接通） |
| Wilson 95% | 未执行 |
| P50 / P95 墙钟 | 未执行 |
| token / 题 | 未执行 |
| $ / solved | 未执行 |
| 参考基线（Codex CLI / 裸 ReAct，5 题） | 未执行 |

标题只能写 “Terminal-Bench pilot subset (10 tasks)”，不能写 “TB score”。等 Harbor 合同跑通后，`results.md` 只接收带实验 ID、提交、模型、超时和失败分类的结果。

## 失败分类（本轮 120 矩阵）

| 类别 | 数量 |
|---|---:|
| token 预算中止 | 6 |
| grader 误杀（PERM-01 excludes 否定句） | 1 |
| 合计 | 7 |

历史 327 条 run 的旧失败分布仍留在 DB，但旧 `output_dir` 327/327 已被保留策略清理，不能与新矩阵混算。

## 历史 v1（仅作背景，不作当前成绩）

v1 30 题、8 族、`native`、单次、自动评分与重试：最好一轮 18/30，累计定向确认 19/30，最近一轮 12/30。样本小、单次、自建题，且早于最后四个归一化修复；不引用为通过率。

## 口径边界

- 没有 `human_reviews >= 30` 就不报 judge-human κ；当前仍是 0 条。
- 本轮 120/120 有终态，但只有单网关、单模型、单机、3 次重复；不能外推为模型能力排名。
- `autoJudge=false`，矩阵没有 judge 分；客观分来自确定性 grader。
- 没有真实 Terminal-Bench 就不报外部分数；Docker 只证明 provider 可用，不证明模型能力。
- 自动测试、场景运行和一次实验都不能替代真实账户、真实设备或长期运行验收。
