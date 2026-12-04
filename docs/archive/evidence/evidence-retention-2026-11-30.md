---
title: '连续十次运行的证据保留'
description: 'EvalRunner 连续十次运行的证据目录、时间字段与 token 字段检查。'
status: archived
---

# 连续十次运行的证据保留

> 归档文档：以下内容只用于追溯历史设计与旧结果，不代表当前实现或当前成绩。

日期：2026-11-30。范围：`apps/eval-server/src/runner.test.ts`。

测试 `retains ten consecutive evidence directories with timings and token fields` 通过真实 `EvalRunner`、假 Agent 和假 Judge 跑两批、每批 5 次重复，然后逐个检查运行。

每次运行验证：

- `output_dir` 存在且唯一；
- `manifest.json`、`trace.json`、`graders.json`、`stdout.log`、`stderr.log` 全部存在；
- `queuedAt`、`taskStartedAt`、`taskFinishedAt`、`gradedAt` 已填充；
- usage 含 `inputTokens`、`outputTokens`、`cachedInputTokens`、`reasoningTokens`；
- manifest 有 `cost.usd` 字段（没有定价快照时为 `null`）；
- 保留策略保留全部 10 次运行（默认 `artifactRetention` 200）。

观察：10/10 证据目录完整，测试通过。

边界：Agent 与 Judge 都是确定性夹具。这证明证据管线与 schema，不证明模型行为或每任务成本。真实 10 次成本报告仍需模型 key，当前列为未执行。

