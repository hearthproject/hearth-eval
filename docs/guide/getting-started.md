---
title: 快速开始
description: 启动 Hearth 主服务与独立评测 Agent，创建第一条可追踪实验。
---

# 快速开始

## 前置条件

- Node.js 22.13 或更高版本；
- 只做独立评测时，不需要 Hearth 仓库；需要评测 Hearth Agent 时，再准备可运行的 Hearth 与至少一个 executor；
- 如需自动 judge，需要配置一个 OpenAI 兼容的聊天模型。

推荐目录结构（仅接入 Hearth 与白盒场景时需要）：

```text
D:\App\
  hearth-os\
  hearth-eval\
```

## 1. 启动评测控制面

```powershell
cd D:\App\hearth-eval
npm ci
Copy-Item .env.example .env
npm run dev
```

打开 <http://127.0.0.1:5175>。评测服务监听 `127.0.0.1:4318`，Vite 把 `/api` 代理到该端口。

独立评测先在 `/native.html` 配置被测 LLM，在“系统 → LLM 状态与模型评委”配置独立评委。评委配置与 Hearth 的聊天模型互不影响；未配置或调用失败时，需要评委判断的结果进入人工复核。

需要读取 Hearth 产物时，`HEARTH_EVAL_ARTIFACT_ROOT` 必须与主服务实际写入的产物根一致；遗漏时运行详情会找不到已登记产物，并错误报告 `BLOCKER_FAILED: exists`。重启后先通过 `GET /api/system` 确认 `artifactRoot`、`hearthReachable` 与 `judgeConfigured`。

## 2. 允许 Hearth 读取评测输入（可选）

评测仓库和 Hearth 是两个独立目录。Hearth 只接受 `HEARTH_EVAL_INPUT_ROOT` 白名单下的输入文件。在 `hearth-os/.env` 中加入：

```dotenv
HEARTH_EVAL_MODE=1
HEARTH_EVAL_INPUT_ROOT=D:\App\hearth-eval\eval
```

`HEARTH_EVAL_MODE=1` 开启 operator 操作接口。Linux/macOS 示例：

```dotenv
HEARTH_EVAL_INPUT_ROOT=/home/me/App/hearth-eval/eval
```

## 3. 启动 Hearth（可选）

```powershell
cd D:\App\hearth-os
npm install
npm run dev
```

主服务默认监听 `127.0.0.1:4317`。在 Hearth 控制台确认至少一个 executor 可用。评测服务会通过 `POST /api/eval/tasks` 创建任务，并分页拉取 trace、产物与评分证据。

## 4. 创建实验

1. 打开“任务目录”，确认 case 目录校验通过（v2 共 70 题，30 条 holdout 默认隐藏）；
2. 打开“实验”，选择 case 与 executor；
3. 设置重复次数（1–5）、并发（1–8）、离线/在线模式、Judge 票数与盲评；
4. 创建并启动实验；
5. 在运行详情查看轨迹、grader、产物和 Hearth 任务；
6. 在复核队列处理需要人判断的项目；
7. 用“对比”确认两个实验是否满足对齐条件；用“回归门禁”检查固定证据是否退化。

服务重启后会恢复中断运行并标记需要处理的状态，不会把未完成的任务当作通过。

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `HEARTH_EVAL_HOST` | `127.0.0.1` | 评测服务监听地址 |
| `HEARTH_EVAL_PORT` | `4318` | 评测服务端口 |
| `HEARTH_URL` | `http://127.0.0.1:4317` | Hearth 主服务地址 |
| `HEARTH_EVAL_HEARTH_TIMEOUT_MS` | `120000` | 调用 Hearth 的超时 |
| `HEARTH_EVAL_DATA_DIR` | `.hearth/eval` | SQLite 数据目录 |
| `HEARTH_EVAL_ARTIFACT_ROOT` | `.hearth/eval-artifacts` | 评测产物根目录 |
| `HEARTH_EVAL_CASES_DIR` | `eval/catalog/v2/cases` | 活动 case 目录；可切到 `v2/live` |
| `HEARTH_EVAL_HARBOR_JOBS_ROOT` | `harbor-jobs` | Harbor job 根目录 |
| `HEARTH_EVAL_DESKTOP_DIR` | 系统桌面 | 交付验收目标目录 |
| `HEARTH_ALLOW_HOLDOUT` | 无 | 设为 `1` 才允许最终评测使用 holdout |
| `HEARTH_EVAL_INPUT_ROOT` | 无 | Hearth 允许读取的评测输入根目录（由主服务读取） |

## 生产启动

```bash
npm run build
npm start
```

构建后的控制台位于 `apps/eval-web/dist`，由评测服务在 `4318` 端口直接托管。控制台共有 22 个页面路由、15 个主导航入口，另有独立的 `/native.html` 原生评测页；最新 v1 native 30 题历史结果和复现检查见[评测结果](/reference/results)。

