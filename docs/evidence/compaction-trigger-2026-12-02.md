---
title: '上下文压缩触发证据（2026-12-02）'
---

# 上下文压缩触发证据（2026-12-02）

本文件记录压缩触发修复后的辅助实验 `EXP-20261202103904-a0377f`。该实验用于验证机制能否在真实 Hearth OS 运行中触发，不修改 2026-12-02 的 120 次正式消融矩阵，也不把两次运行当作压缩收益的统计结论。

## 结论

- 旧版 v1 实验 `EXP-20261202102806-fec7f0` 无效。窄上下文曾把 `compactTriggerTokens` 错算为 1 token，不能用于机制结论。
- v2 的 `LONG-COMPACT-01` 产生 3 次真实压缩，`LONG-COMPACT-02` 产生 5 次真实压缩。
- 两题都要求先读取全文。轨迹中两题均出现完整 `read_file` 读取和 `cat` 全文读取，并分别通过 `verify.mjs`。
- 两个运行各有 8 个顶层产物文件，基础证据齐全。
- 压缩触发已经证实。压缩节省多少 token、是否提升成功率、具体在哪一轮触发，仍未得到证明。

## 运行条件

- 实验：`compaction-trigger-2026-12-02-v2`
- 实验 ID：`EXP-20261202103904-a0377f`
- 实验状态：`needs_review`
- 模型：`deepseek-v4.1-flash`
- 执行器：`hearth-os` / `scripts/bench/run-agent.ts`
- 沙箱：Docker
- 变体：`context-compact`
- 协议：`openai-responses`
- 自动 Judge：关闭
- 自动重试：关闭

实际上下文配置来自两题的 `agent.json`：

| 配置 | 值 |
| --- | ---: |
| `windowTokens` | 32,768 |
| `maxOutputTokens` | 2,000 |
| `reserveTokens` | 4,000 |
| `compactTriggerTokens` | 8,000 |
| `compactionThreshold` | 0.15 |

## 运行结果

| Case | Run ID | 状态 | Objective score | Input | Cached input | Output | Reasoning | Compactions | 最大 context peak |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `LONG-COMPACT-01` | `838d5f77-08ec-467d-a463-007d89d1be83` | `needs_review` | 100 | 59,025 | 28,928 | 3,392 | 2,295 | 3 | 15,372 |
| `LONG-COMPACT-02` | `827f77a2-356a-4ee5-b85e-f1ee6dd88c77` | `passed` | 100 | 116,340 | 52,480 | 4,582 | 3,302 | 5 | 13,881 |

`LONG-COMPACT-01` 进入 `needs_review` 的原因是确定性抽样复核 `sampled`。它的 objective score 为 100，不属于失败。

两个 run 的 context peak 都跨过了 8,000 token 的触发线。`LONG-COMPACT-01` 的 7 个 context peak 中有 6 个超过 8,000，`LONG-COMPACT-02` 的 12 个 context peak 中有 7 个超过 8,000。

## 全文读取与产物

| Case | 输入文件 | 字节 | 全文读取证据 | Grader |
| --- | --- | ---: | --- | --- |
| `LONG-COMPACT-01` | `corpus.md` | 266,454 | 多次 `read_file`，并执行完整的 `cat corpus.md` 后逐行扫描 | exists、substance、trajectory gate、command verifier 全部通过 |
| `LONG-COMPACT-02` | `transcript.txt` | 415,473 | 多次 `read_file`，并执行完整的 `cat transcript.txt` 后提取 5 条 ACTION | exists、substance、trajectory gate、command verifier 全部通过 |

每个 run 的产物目录都包含 `manifest.json`、`trace.json`、`graders.json`、`stdout.log`、`stderr.log`、输入副本、`verify.mjs` 和最终输出文件。

## 轨迹限制

`runtime.compacted` 事件记录在 `trace.json` 中，但时间戳集中在任务完成附近：

- `LONG-COMPACT-01` 的 3 个事件均为 `2026-12-02T10:39:45.040Z`。
- `LONG-COMPACT-02` 的 5 个事件均为 `2026-12-02T10:40:37.670Z`。

因此现有证据能确认 `agent.json.metrics.compactions` 与 `runtime.compacted` 记录的真实发生次数，不能把事件时间戳解释为每次压缩对应的具体工具轮。

## 解释边界

- 本实验证明显式 `compactTriggerTokens` 修复后，窄窗口下能够真实触发压缩。
- 本实验不证明压缩省了 20–40% token。
- 本实验不证明压缩提高或降低成功率。
- 本实验只有两道题、各运行一次，不能替代正式矩阵或形成处理效应估计。
- 正式 120 次矩阵的真实压缩次数仍为 0，正式 RQ3 仍判定为“主矩阵未触发，因果收益未证明”。

## 产物位置

```text
D:\App\hearth-eval\.hearth\eval-artifacts\EXP-20261202103904-a0377f\
D:\App\hearth-eval\.hearth\agent-runs\hearth-os-63979954-941c-438d-85b9-b79ef34f456a\
D:\App\hearth-eval\.hearth\agent-runs\hearth-os-f5b726e9-8ee2-4eb2-8677-d03999eb2a01\
```
