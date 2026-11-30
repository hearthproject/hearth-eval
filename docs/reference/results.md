---
title: 评测结果
description: 当前可引用与不可引用的评测数字、Docker pilot 验收与 Harbor pilot 阻塞状态。
outline: [2, 3]
---

# 评测结果

本页只写两种东西：已经实际发生、可回看的证据；以及明确标为“未执行”的缺口。历史 v1 的 60% 不再作为标题数字引用。

## 当前可引用的证据

| 证据 | 结果 | 口径 |
|---|---|---|
| Docker 沙箱真实容器 | **2/2 通过** | `node:22-bookworm-slim`，只读 rootfs + workspace 写入 + 默认断网；见 `docs/reports/docker-pilot.md` |
| 操作账本 | **140 settled / 5 unknown** | OS `run_operations`，unknown 保留、不自动重放 |
| 崩溃恢复矩阵 | **8 个崩溃点 / 0 重复副作用** | `packages/agent-runtime/src/operations/runtime-operations.test.ts` |
| 评测题量 | **63 道离线题，10 道长程题** | v2 catalog；长程题 30–60 步、600–900s |
| 消融计划 | **4 变体 × 10 题 × 3 次 = 120 runs** | `docs/reports/ablation-plan.json`；未执行，见下 |

## 外部 pilot：Terminal-Bench 子集（10 题）

状态：**未执行**。原因：本机没有配置模型 API key；Harbor 数据集与容器运行时也没有在本轮接通。没有真实运行就不填分数。

| 指标 | 结果 |
|---|---|
| 成功率 | 未执行（无 key） |
| Wilson 95% | 未执行（无 key） |
| P50 / P95 墙钟 | 未执行（无 key） |
| token / 题 | 未执行（无 key） |
| $ / solved | 未执行（无 key；价格快照已就绪） |
| 参考基线（Codex CLI / 裸 ReAct，5 题） | 未执行（无 key） |

标题只能写 “Terminal-Bench pilot subset (10 tasks)”，不能写 “TB score”。等 key 到位后按 `integrations/harbor/README.md` 的合同跑；`results.md` 只接收带实验 ID、提交、模型、超时和失败分类的结果。

## 失败分类（当前 DB 的真实分布）

以下来自现有 327 条历史 run 的复核原因，不是 pilot 结果，只用于说明失败面：

| 类别 | 数量 |
|---|---:|
| judge unavailable | 51 |
| failed sample | 40 |
| judge conflict | 27 |
| sampled | 19 |
| 其他（timeout / missing artifact / permission） | 其余 |

历史 run 的 `output_dir` 327/327 不存在，产物已被保留策略清理；因此不能用旧 run 做 failure taxonomy 的逐文件复核，也不能倒推 $/task。

## 历史 v1（仅作背景，不作当前成绩）

v1 30 题、8 族、`native`、单次、自动评分与重试：最好一轮 18/30，累计定向确认 19/30，最近一轮 12/30。样本小、单次、自建题，且早于最后四个归一化修复；不引用为通过率。

## 口径边界

- 没有 `human_reviews >= 30` 就不报 judge-human κ；当前是 0 条。
- 没有 120/120 status 就不报消融收益；当前是 0 次执行。
- 没有真实 pilot 就不报外部分数；当前 Docker 只证明 provider 可用，不证明模型能力。
- 自动测试、场景运行和一次实验都不能替代真实账户、真实设备或长期运行验收。
