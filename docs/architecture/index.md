---
title: '系统架构'
description: 评测控制面、Hearth 运行桥接、独立评测入口、数据目录与信任边界。
---

# 系统架构

## 职责划分

```mermaid
flowchart TB
  UI[Eval Web Console] --> API[Eval Server]
  NATIVE[/native.html/] --> API
  API --> STORE[(SQLite：14 张评测表 + 4 张 Benchmark 表)]
  API --> RUNNER[EvalRunner]
  API --> ACC[AcceptanceAgent]
  API --> DIAG[DiagnosisAgent]
  API --> BENCH[Benchmark import]
  RUNNER --> AA[AgentAdapter]
  RUNNER --> JA[JudgeAdapter]
  AA -->|default| HC[HearthClient]
  AA -->|optional| COMP[CompositeAdapter]
  AA -->|standalone| NAT[NativeAgentClient]
  JA -->|default| HJ[HearthJudgeAdapter]
  JA -->|standalone| LJ[LocalJudge]
  HC -->|create task / task view / artifacts| HEARTH[Hearth Agent]
  COMP -->|run-agent JSON| HS[Hearth OS run-agent]
  NAT -->|OpenAI compatible| LLM[LLM provider]
  HJ -->|judge request| HEARTH
  API -->|HTTP only| EVID[OS Evidence API]
  CORE[eval-core] --> API
  CORE --> UI
  CASE[eval/catalog/v2/cases] --> CORE
```

| 模块 | 职责 |
|---|---|
| `apps/eval-web` | 控制台、实验创建、轨迹、复核、对比、证据、Benchmark、失败挖掘、诊断、交付验收与系统状态 |
| `apps/eval-web/native` | 独立 `/native.html`：配置 OpenAI 兼容模型并运行单题 |
| `apps/eval-server` | 生命周期编排、SQLite、评分、验收、诊断、Benchmark 导入与产物托管 |
| `apps/eval-server/agent-adapter.ts` | `AgentAdapter` 契约：创建任务、任务视图、产物、取消与健康检查 |
| `apps/eval-server/judge-adapter.ts` | `JudgeAdapter` 契约与 Hearth / 本地评委实现 |
| `apps/eval-server/evidence-client.ts` | 只经 HTTP 读取 OS manifest、exchange、provenance、policy、cost 与 replay |
| `packages/eval-core` | API 契约、case schema、grader、评分、指标、Benchmark 统计、holdout 与场景统计 |
| `packages/eval-contract` | 跨仓版本契约：`EVAL_CONTRACT_VERSION`、`EVAL_BRIDGE_VERSION`、bridge 与 scenario-report schema |
| `apps/eval-server/scenario-*` | 场景报告导入、自检与 catalog 展示，不执行 OS 场景 |
| `packages/eval-cli` | `hearth-eval` CLI：catalog 校验、fixture 运行与报告摘要 |
| `eval/catalog/v2/cases` | 活动任务事实来源：输入、manifest 与 golden（71 题） |
| `eval/catalog/v2/live` | live-only 冒烟任务，不进入离线矩阵 |
| `eval/catalog/holdout.json` | 固定 30 条 holdout，普通实验默认不可选 |
| `eval/catalog/v1/cases` | 旧 63 题只读归档 |
| `hearth-os/scenarios`（外部） | 直接实例化 OS 服务的 24 个白盒集成场景（P0 14 / P1 10，共 72 次运行），eval 只导入报告 |

## 两个运行仓库

评测 Agent 不复制 Hearth 的运行时。它把任务交给 Hearth，然后读取任务视图并保存评测侧证据。

```text
Hearth: 意图 → 任务 → 执行 → 审批 → 产物
Eval:   case → run → 等待任务 → 评分 → 复核 → 实验汇总
```

评测服务通过两个窄接口驱动 Agent 与裁判，默认实现都指向 Hearth；独立运行时可替换为本地实现：

| 接口 | 方法 | 默认实现 |
|---|---|---|
| `AgentAdapter` | `createTask`、`getTask`、`getArtifacts`、`cancelTask`、`health` | `HearthClient`；可选 `CompositeAdapter`（Hearth OS run-agent）与 `NativeAgentClient` |
| `JudgeAdapter` | `judge({ artifacts, criteria, ... })` | `HearthJudgeAdapter` 转调 `POST /api/eval/judge`；独立模式使用 `LocalJudge` |

`EvalRunner` 只依赖 `AgentAdapter.getArtifacts` 返回的 `ArtifactMap`，以相对输出路径为键；Hearth 默认实现按 `HEARTH_EVAL_ARTIFACT_ROOT` 解析受管产物。新增 Agent 后端只需实现 adapter 接口，不需要复制实验编排、SQLite、复核或控制台。

评测服务通过以下接口访问 Hearth：

- `GET /api/eval/health`（桥接版本与端点清单）
- `POST /api/eval/tasks`（受控任务创建）
- `GET /api/eval/tasks/:taskId`（任务视图）
- `POST /api/eval/tasks/:taskId/cancel`（取消）
- `GET /api/eval/tasks/:taskId/trace`（分页 EvalTrace）
- `GET /api/eval/tasks/:taskId/artifacts`（产物清单）
- `POST /api/eval/judge`（模型评委）
- 所有响应带 `x-hearth-eval-bridge: 1.0.0`；不存在 operator 接口。

场景报告从 `POST /api/scenarios/import` 导入；本地自检与 catalog 由 `/api/scenarios/self-check`、`/api/scenarios/catalog` 提供。

## 数据模型

`store-schema.ts` 维护 14 张评测表：`case_versions`、`experiments`、`experiment_runs`、`experiment_manifests`、`grader_results`、`human_reviews`、`eval_events`、`run_traces`、`regression_cases`、`acceptance_jobs`、`shared_acceptance_memory`、`diagnosis_jobs`、`codex_scores`、`imported_evaluations`。

`benchmark-store.ts` 在同一 SQLite 连接上维护 4 张 Benchmark 表：`benchmark_datasets`、`benchmark_tasks`、`benchmark_runs`、`benchmark_trials`。

## 数据边界

| 路径 | 所属 |
|---|---|
| `hearth-os/.hearth/artifacts` | 个人 Agent 正式产物 |
| `hearth-os/.hearth/eval-artifacts` | 评测运行产物 |
| `hearth-eval/.hearth/eval` | 评测 SQLite |
| `hearth-eval/.hearth/eval-artifacts` | 独立运行的评测产物 |
| `hearth-eval/eval/catalog/v2/cases` | 活动任务与输入 |
| `hearth-eval/eval/scenario-runs` | 本地场景证据，已忽略 |

评测输入只从 `HEARTH_EVAL_INPUT_ROOT` 读取；输出只写 `.hearth/eval-artifacts/`；离线模式禁用 URL 输入和网络。Eval 不直接打开 OS SQLite，跨仓证据只经版本化 HTTP。

## 安全原则

1. 不接受任意本地路径；
2. 不把评测产物混入正式任务产物；
3. 不跳过 Hearth 的审批、沙箱和权限模型；
4. 模型评委不可用时进入人工复核，不伪造通过；
5. 重启恢复只标记未完成运行，不重放未知外部副作用；
6. 交付验收只允许本机来源，拒绝覆盖已有文件与路径穿越。


