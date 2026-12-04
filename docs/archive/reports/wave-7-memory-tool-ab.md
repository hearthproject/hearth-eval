---
title: '第七轮：记忆与工具选择 A/B 夹具'
status: archived
---

# 第七轮：记忆与工具选择 A/B 夹具

> 归档文档：以下内容只用于追溯历史设计与旧结果，不代表当前实现或当前成绩。

更新：2026-11-30。证据等级：`fixture_verified`。**本文中的所有通过数都是合成 fixture，不是模型跑分，也不能引用为通过率。**

## 为什么需要这组 fixture

Wave 7 改了两条排序链路：

1. Memory 召回从纯词法变成 lexical + dense + RRF，并按层级衰减；
2. 延迟工具目录从“名字包含”变成 BM25-lite + 动词/精确名 rerank。

两条链路都需要一个可复算的 A/B 基线，否则只能凭感觉说“更好了”。这组 fixture 固定 case、重复次数和 seed，只验证配对比较数学与指标口径；它不启动模型、不落真实任务。

## Fixture 定义

- 位置：`packages/eval-core/src/memory-tool-ab.test.ts`
- 变体：`baseline-lexical` vs `candidate-hybrid-rrf`（MEM）；`baseline-name-match` vs `candidate-rerank`（TOOL）
- 样本：MEM-01…MEM-10、TOOL-01…TOOL-10，各 1 次重复，按 `caseKey + repetition` 对齐
- seed：`20261130`；bootstrap 2000 次，95% 置信
- 每个 `passed` 是 fixture 作者写入的确定性检查结果，不是模型输出

## 可复算指标

| 指标 | 含义 |
| --- | --- |
| `alignedPairs` | 可按 case+repetition 对齐的成对样本数，当前 10 |
| `passRateDelta` | 右变体减左变体的配对通过差，bootstrap 区间 |
| `costDeltaUsd` / `latencyDeltaMs` | 右减左的成本与耗时差，bootstrap 区间 |
| `direction` | 区间下界 > 0 为 `better`，上界 < 0 为 `worse`，全 0 为 `same`，否则 `inconclusive` |

TOOL fixture 的 candidate 延迟全部低于 baseline，因此 `latencyDeltaMs.upper < 0`；MEM candidate 的通过差下界大于 0，方向为 `better`。这两个断言都在测试里。

## 复算

```bash
cd D:/App/hearth-eval
npx vitest run packages/eval-core/src/memory-tool-ab.test.ts
```

同一 seed 的两次 `compareVariants` 结果必须完全相等，测试已断言。

## 不声称的内容

- 不声称 Hearth 在 MEM/TOOL 上达到任何通过率；
- 不声称候选变体在真实模型上一定更好；
- 不把 fixture 的 9/10 写成 live 跑分。真实 A/B 需要真实 provider、真实 MEM/TOOL 任务执行与价格快照，当前未执行。

