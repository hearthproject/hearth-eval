---
title: '控制面 API'
description: 评测 Agent 的控制面接口、独立评测入口与 Hearth 运行桥接契约。
---

# 控制面 API

## 评测服务

| 方法 | 路径 | 用途 |
|---|---|---|
| `GET` | `/api/health` | 存活与 case 数 |
| `GET` | `/api/system` | Hearth、评委、executor 与数据目录 |
| `GET` | `/api/dashboard` | 首屏汇总 |
| `GET` | `/api/cases` | case 目录与筛选；holdout 默认隐藏 |
| `GET` | `/api/cases/:caseKey` | case 详情与 golden 状态 |
| `GET` | `/api/cases/:caseKey/input` | 预览 case 输入（20MB 上限） |
| `GET` | `/api/experiments` | 实验列表 |
| `POST` | `/api/experiments` | 创建并启动实验 |
| `GET` | `/api/experiments/:id` | 实验、运行、summary 与事件 |
| `POST` | `/api/experiments/:id/cancel` | 取消实验 |
| `GET` | `/api/experiments/:id/regression` | 固定证据 replay 与回归门禁 |
| `GET` | `/api/runs/:id` | 运行事件、grader、复核、产物、trace、八项指标与 Hearth 任务 |
| `GET` | `/api/runs/:id/task` | 单独读取 Hearth 任务视图 |
| `GET` | `/api/runs/:id/artifacts/*` | 产物预览 |
| `POST` | `/api/runs/:id/review` | 提交人工复核 |
| `GET` | `/api/reviews` | 待复核队列 |
| `GET` | `/api/compare` | 实验对比 |
| `GET` | `/api/events` | 增量事件流 |
| `GET/POST` | `/api/scenarios/self-check`、`/api/scenarios/catalog`、`/api/scenarios`、`/api/scenarios/:id`、`/api/scenarios/:id/:scenarioId/:repetition/evidence` | 场景自检、导入历史与证据 |
| `POST` | `/api/scenarios/import` | 导入 OS 的 `scenario-report/1` JSON，按 `evidencePath` 复制证据 |

## 系统设置

| 方法 | 路径 | 用途 |
|---|---|---|
| `GET/PUT` | `/api/system/judge` | 独立评委配置（密钥仅服务端） |
| `POST` | `/api/system/judge/test` | 发送一次短请求验证评委 |
| `GET/PUT` | `/api/system/storage` | 数据目录 / 产物目录 |
| `GET` | `/api/system/directories` | 可写目录浏览 |

## 证据

`/api/evidence` 只经 HTTP 访问 OS 证据，不打开 OS SQLite：

- `GET /api/evidence/health`、`variants`、`variants/metrics`、`variants/compare`
- `GET /api/evidence/runs/:runId/manifest|exchanges|bundle`
- `GET /api/evidence/tasks/:taskId/graph|provenance`、`artifacts/:artifactId/provenance`
- `POST /api/evidence/policy/preflight`、`GET /api/evidence/policy/:taskId`、`POST /api/evidence/policy/corpus`、`POST /api/evidence/policy/compare`
- `GET /api/evidence/compare`、`GET /api/evidence/cost/tasks/:taskId`
- `POST /api/evidence/replay`、`POST /api/evidence/fork`、`POST /api/evidence/verify-case`、`GET /api/evidence/verification-spec/:caseId`
- `GET /api/evidence/failure-cases`、`POST /api/evidence/failure-cases/from-run|compile`、`POST /api/evidence/failure-cases/:id/advance`
- `POST /api/evidence/regression-gate`、`POST /api/evidence/stable-subset`、`GET /api/evidence/cases/:caseId/verification`

## 公开基准

| 方法 | 路径 | 用途 |
|---|---|---|
| `GET` | `/api/benchmarks/jobs` | 扫描 jobs root |
| `POST` | `/api/benchmarks/import` | 导入 Harbor job（支持 dryRun） |
| `POST` | `/api/benchmarks/import-hearth` | 导入 Hearth report |
| `GET` | `/api/benchmarks` | run 列表与 summary |
| `GET` | `/api/benchmarks/:id` | run 详情 + 逐题 summary |
| `GET` | `/api/benchmarks/:id/trials` | trial 分页 / 筛选 |
| `GET` | `/api/benchmarks/:id/trials/:trialId` | 单 trial 详情 |
| `GET` | `/api/benchmarks/:id/compare` | 同 dataset run 对比 |
| `GET` | `/api/benchmarks/:id/export` | CSV 导出 |
| `POST` | `/api/benchmarks/:id/reimport` | 从 raw_dir 重导入 |
| `GET` | `/api/benchmarks/failure-candidates` | 失败挖掘候选 |

## 独立评测与外部 Agent

| 方法 | 路径 | 用途 |
|---|---|---|
| `GET/POST` | `/api/providers`、`POST /api/providers/test` | 被测 LLM 配置与连接测试 |
| `GET` | `/api/native/system`、`/api/native/cases`、`/api/native/runs`、`/api/native/experiments/:id` | 独立评测入口 |
| `POST` | `/api/native/run` | 同步运行单题 |
| `GET/POST` | `/api/imported-evaluations`、`POST /api/imported-evaluations/batches` | 外部 Agent 批次 |
| `GET` | `/api/codex/setup`、`/api/codex/scores` | Codex Hook 配置与评分记录 |
| `POST` | `/api/codex/generate-rules`、`/api/codex/score-turn` | 自然语言生成规则 / 记录一轮评分 |
| `GET` | `/api/evaluation/calibration` | 校准报告 |

## 诊断与交付验收

| 方法 | 路径 | 用途 |
|---|---|---|
| `GET/POST` | `/api/diagnoses` | 诊断列表 / 创建 |
| `GET` | `/api/diagnoses/:id` | 诊断详情与证据 |
| `POST` | `/api/diagnoses/:id/approve|resume|stop` | 授权复跑 / 从检查点继续 / 停止 |
| `GET` | `/api/acceptance/defaults`、`/api/acceptance`、`/api/acceptance/:id`、`/api/acceptance/:id/events` | 交付验收 |
| `POST` | `/api/acceptance`、`/api/acceptance/:id/resume|stop` | 创建 / 继续 / 停止验收 |
| `GET/PUT` | `/api/acceptance/memory/:key`、`PUT /api/acceptance/:id/reference` | 共享项目记忆 / 人工参考结论 |
| `GET` | `/api/acceptance/hearth/tasks`、`/api/acceptance/hearth/tasks/:id` | Hearth 任务与产物 |
| `POST` | `/api/acceptance/hearth/tasks/:id/orders`、`/csv-labels`、`/check` | 订单 CSV 验收、列名识别与复核 |
| `GET/POST` | `/api/acceptance/metrics/accuracy` | 验收准确率 |

交付验收、诊断与系统设置的变更接口带本机来源 / Origin 校验；具体保护见各 `*-routes.ts`。

## Hearth 运行桥接

### 健康检查
返回 `bridgeVersion`、契约版本与端点清单；所有响应带 `x-hearth-eval-bridge` 头。

### 创建任务

请求包含：

- `externalRef`、`title`、`goal`；
- `inputs`、`expectedOutputs`；
- `executorId`、`runMode`、`networkHosts`；
- `outputDir`、`timeoutMs`。

约束：

- 文件输入必须位于 `HEARTH_EVAL_INPUT_ROOT`；
- 离线模式禁止 URL 输入；
- 输出必须在 `.hearth/eval-artifacts/` 下；
- 同一 `externalRef` 幂等，内容变化返回 `409`。

### 读取任务

返回任务状态、终态、错误分类与产物摘要。

### 取消任务

请求取消；已完成或已取消的任务返回幂等结果。

### 读取产物

返回受管产物清单与相对路径；不返回任意本地路径。

### 读取轨迹

分页读取 EvalTrace：`afterSeq`、`limit ≤ 500`，最多 12 页；超限返回 `truncated: true`。

### 模型评委

请求包含任务、criteria、确定性结果和 locale。Hearth 读取任务已登记文本产物，调用聊天模型并返回：

```json
{
  "model": "judge-model",
  "promptHash": "...",
  "criteria": [],
  "overallConfidence": 0.9,
  "usage": { "inputTokens": 100, "outputTokens": 20 }
}
```

模型未配置返回 `503 JUDGE_UNAVAILABLE`，调用失败返回 `502 JUDGE_FAILED`。

## 事件流

`GET /api/events` 支持 `experimentId`、`runId`、`after` 和 `limit`。事件用于控制台轮询，不作为任务完成的事实来源；运行状态、grader 和产物仍从持久化记录读取。


