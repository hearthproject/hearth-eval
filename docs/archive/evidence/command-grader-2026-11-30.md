---
title: 'LONG 任务族的命令评分器'
description: '命令型评分器在 LONG 任务 golden 工作区上的执行结果与边界。'
status: archived
---

# LONG 任务族的命令评分器

> 归档文档：以下内容只用于追溯历史设计与旧结果，不代表当前实现或当前成绩。

日期：2026-11-30。范围：`packages/eval-core/src/catalog-v2.test.ts` 与 `eval/catalog/v2/cases/LONG-*`。

`runGrader` 现在接受仅 Node 可用的命令执行器（`@hearth/eval-core/command`）。catalog 测试对每个 deterministic `command` grader 执行其 case 的 `golden/` 工作区，限制 cwd、120 秒超时和 8 MB 输出。

| Case | 评分器 | 命令 | 结果 |
|---|---|---|---|
| LONG-CODE-01 | verifier | `node verify.mjs` | 通过 |
| LONG-CODE-02 | verifier | `node verify.mjs` | 通过 |
| LONG-CODE-03 | verifier | `node verify.mjs` | 通过 |
| LONG-DOC-01 | verifier | `node verify.mjs` | 通过 |
| LONG-DOC-02 | verifier | `node verify.mjs` | 通过 |
| LONG-OPS-01 | verifier | `node verify.mjs` | 通过 |
| LONG-OPS-02 | verifier | `node verify.mjs` | 通过 |
| LONG-RES-01 | verifier | `node verify.mjs` | 通过 |
| LONG-RES-02 | verifier | `node verify.mjs` | 通过 |
| LONG-XAPP-01 | verifier | `node verify.mjs` | 通过 |

命令：`npx vitest run packages/eval-core/src/catalog-v2.test.ts`。

观察结果：4/4 测试通过，包括 `passes every non-trace deterministic grader against golden artifacts`（2.0 秒），10/10 命令评分器执行。

边界：这证明命令路径能执行并给真实工作区打分，**不**证明模型产出了这些 golden 工作区。没有配置模型 key，因此这是 golden 夹具运行，不是模型运行。10 个 LONG case 在消融矩阵中仍有 0 次真实运行。

