---
title: '评测级未知状态恢复证据（2026-12-02）'
description: '三次恢复任务在进程被杀后保留 dispatched 事实、unknown 状态与完整证据。'
---

# 评测级未知状态恢复证据（2026-12-02）

## 范围

本页记录 `hearth-eval` 对 `HearthOsAgentAdapter` 与 `scripts/bench/run-agent.ts` 的真实运行，不是只跑夹具的适配器测试。第一次运行暴露了缺少 Docker 镜像；第二次使用已验证的本地 Node 22 镜像，到达预期恢复状态。

## 环境

- Eval 检出：`D:\App\hearth-eval`，本地 `main`
- Hearth OS 检出：`D:\App\hearth-os`，本地 `main`
- 执行器：`hearth-os`
- 模型：`deepseek-v4.1-flash`
- 协议：`openai-responses`
- 沙箱：Docker
- 运行镜像标签：`node:22-bookworm-slim`
- 标签背后的镜像：`hearth-node22-sandbox-local:latest`
- 镜像 ID：`sha256:17beb0ce8c9c3897631b98acb11f532e2ab10557848ee23ee960f1cf10884b94`
- 已验证运行时：Node `v22.23.5`
- 恢复任务：`LONG-CODE-03`、`LONG-OPS-01`、`LONG-OPS-02`
- 崩溃探针：`--crash-after-dispatch true`
- 自动重试：关闭
- 自动评分：关闭

拉取官方标签时 Docker Hub 无响应。现有本地镜像已用于已验证的 Docker pilot，先用 `node --version` 检查，再在本地打上 `node:22-bookworm-slim` 标签，使 Eval 适配器与运行时使用同一镜像契约。

## 保留的基础设施失败

实验 `EXP-20261202094405-6e2c39` 在镜像标签存在之前运行，三次运行全部 `failed`，错误为 `node:22-bookworm-slim` 不存在。该实验作为证据保留，不计入恢复运行。

## 通过的恢复实验

实验：`EXP-20261202095736-e6a1da`

名称：`recovery-unknown-2026-12-02-r2`
实验状态：`needs_review`

| 任务 | 运行 ID | 任务状态 | 运行状态 | 分数 | trace 步数 | 账本阶段 |
|---|---|---|---:|---:|---|
| `LONG-CODE-03` | `bbc3438b-455f-4aad-91ef-7433a215275b` | `unknown` | `unknown` | null | 2 | 2 次 `dispatched` |
| `LONG-OPS-01` | `314159a4-61bf-41b7-926c-f75ea0d2f53b` | `unknown` | `unknown` | null | 2 | 2 次 `dispatched` |
| `LONG-OPS-02` | `0ed6cd10-140e-44aa-b226-bd5cf1fee00b` | `unknown` | `unknown` | null | 2 | 2 次 `dispatched` |

实验摘要报告 3 次运行、0 passed、0 failed、3 needs review、0 resolved、unresolved 3，没有 resolved 通过率。Unknown 运行不进入 resolved 分母。

## 证据检查

每次运行都满足：

- Agent 进程在持久化 dispatch 事实之后结束；
- 任务状态为 `unknown`；
- 运行分数为 `null` 而不是 0；
- `operations.jsonl` 含 `dispatched` 事实；
- 任务视图暴露 `recovery.operations`；
- `/api/runs/:id` 含 `operation.unknown` trace 事件；
- 产物目录含 `manifest.json`、`trace.json`、`graders.json`、`stdout.log`、`stderr.log`；
- 实验保持 `needs_review` 等待对账。

运行产物在：

```text
D:\App\hearth-eval\.hearth\eval-artifacts\EXP-20261202095736-e6a1da\
```

对应操作账本在：

```text
D:\App\hearth-eval\.hearth\agent-runs\hearth-os-<task-id>\operations.jsonl
```

## 解读

这关闭了三个恢复任务在评测级的 `unknown` 恢复标准：它证明被杀掉的 Hearth OS 进程留下持久 dispatch 证据，Eval 适配器保留该证据，运行保持 unresolved 等待对账。

它不证明每个工具副作用都被回滚。`unknown` 刻意表示账本无法确定确切外部效果；本恢复实验本身没有提供这些轨迹。

## 复现

启动 `hearth-eval`，设置以下变量，不要把 API key 打印出来：

```powershell
$env:HEARTH_OS_ROOT='D:\App\hearth-os'
$env:HEARTH_OS_BASE_URL='https://amr-link.open-design.ai/v1'
$env:HEARTH_OS_MODEL='deepseek-v4.1-flash'
$env:HEARTH_OS_PROTOCOL='openai-responses'
$env:HEARTH_OS_SANDBOX='docker'
$env:HEARTH_OS_RECOVERY_CRASH_CASES='LONG-CODE-03,LONG-OPS-01,LONG-OPS-02'
```

用 `executorIds=["hearth-os"]`、一次重复、`autoJudge=false`、`autoRetry=false` 提交同样三个任务，然后检查 `/api/experiments/:id` 与 `/api/runs/:id`。
