---
title: 与 Hearth OS 联调
description: 评测 Hearth Agent 时需要的环境变量、桥接端点与证据边界。
---

# 与 Hearth OS 联调

评测 Hearth Agent 时，Eval 通过版本化 HTTP 桥接创建任务、读取 trace、取产物并调用 judge。两侧不 import 对方源码。

## 启动顺序

1. 启动 `hearth-os`，确认 `GET /api/ready` 返回 `ok`。
2. 在 OS 中配置至少一个可用执行器。
3. 启动 `hearth-eval`，在“系统”页确认 `hearthReachable`、`artifactRoot` 与 `judgeConfigured`。

## 环境变量

| 变量 | 作用 |
|---|---|
| `HEARTH_OS_REPO` | Eval 定位 OS 仓库，用于场景导入与自检；默认同级 `../hearth-os` |
| `HEARTH_EVAL_ARTIFACT_ROOT` | Eval 读取 OS 受管产物的根，必须与 OS 实际写入目录一致 |
| `HEARTH_EVAL_INPUT_ROOT` | OS 允许读取的评测输入白名单 |
| `HEARTH_EVAL_REPO` | OS 的 `contract:check` 用来比对契约 schema；不设置时只校验本地副本 |

## 桥接端点

OS 暴露以下端点，所有响应带 `x-hearth-eval-bridge: 1.0.0`：

- `GET /api/eval/health`
- `POST /api/eval/tasks`
- `GET /api/eval/tasks/:taskId`
- `POST /api/eval/tasks/:taskId/cancel`
- `GET /api/eval/tasks/:taskId/trace`
- `GET /api/eval/tasks/:taskId/artifacts`
- `POST /api/eval/judge`

字段与错误语义见[评测桥接接口](../reference/eval-contract.md)。

## 边界

- OS 不自动探测同级 Eval；只有设置 `HEARTH_EVAL_REPO` 时才做跨仓契约比对。
- Eval 不直接读 OS SQLite，只经 HTTP 和产物目录。
- 任务失败、等待审批或证据缺失时，Eval 记录为 `failed` / `needs_review` / `blocked`，不猜测通过。
