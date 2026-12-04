---
title: '真实基准运行证据（2026-12-01）'
status: archived
---

# 真实基准运行证据（2026-12-01）

> 归档文档：以下内容只用于追溯历史设计与旧结果，不代表当前实现或当前成绩。

本文件记录一次可回看的真实模型运行，不是计划或模拟。所有数字来自 `D:\App\hearth-eval\.hearth\eval\eval.sqlite` 与对应 `eval-artifacts`。

> 历史快照：下面 120 次运行发生在 `CODE04` 和 `LONG-PERM-01` 修复之前。两项修复只对后续运行生效；当前本地 `main` 上的正式消融需要完整重跑，不能静默把旧命中改为新结果。人工评审包已在 2026-12-02 补齐产物与 Judge，但双人决策仍为空。

## 运行条件

- 网关：`https://amr-link.open-design.ai/v1`
- 协议：`openai-responses`
- 模型：`deepseek-v4.1-flash`
- OS 仓库：`D:\App\hearth-os`，提交 `e20b1913`
- Eval 仓库：`D:\App\hearth-eval`
- 执行器：`hearth-os`，`scripts/bench/run-agent.ts`
- 沙箱：Docker，`hearth-sandbox:latest`，网络 deny
- Eval server：`http://127.0.0.1:4318`
- 矩阵：10 题 × 3 次 × 4 变体 = 120 runs；每个实验 `maxConcurrency=1`，4 个实验并行

## 实验 ID

| 变体 | 实验 ID | 状态 | runs |
|---|---|---|---:|
| baseline | `EXP-20261201142304-849f2e` | needs_review | 30 |
| ledger-off | `EXP-20261201142304-b73bcc` | needs_review | 30 |
| tools-deferred | `EXP-20261201142304-74afc0` | needs_review | 30 |
| context-compact | `EXP-20261201142304-54c5e6` | needs_review | 30 |

## 结果

| 变体 | 客观通过 | 严格 passed | 平均输入 token | 总成本 | 重复副作用率 | 压缩/次 |
|---|---:|---:|---:|---:|---:|---:|
| baseline | 26/30 (86.7%) | 20/30 | 63,876 | $0.1776 | 4.6% | 0.00 |
| ledger-off | 29/30 (96.7%) | 24/30 | 59,649 | $0.1747 | 4.9% | 0.00 |
| tools-deferred | 28/30 (93.3%) | 21/30 | 75,126 | $0.2610 | 5.4% | 0.00 |
| context-compact | 30/30 (100%) | 26/30 | 46,296 | $0.1548 | 3.7% | 0.10 |

- 总成本：**$0.7681 / 120 runs**（均值 $0.0064/run）。
- 重复副作用率是逐 run 平均：baseline 18/238=7.6%，ledger-off 17/225=7.6%；表中 4.6%/4.9% 是 30 个 per-run rate 的均值。
- 客观通过：`passed` 或 `needs_review` 且 objective score ≥ 80；`needs_review` 是 0.2 人评抽样，不是失败。
- 严格 `passed` 不含 `needs_review`，所以低于客观通过。

## 失败逐条

| 变体 | 运行 ID | Case | 原因 |
|---|---|---|---|
| baseline | `5c7370ef-f772-4ad9-a95c-64fa04709d09` | LONG-CODE-03#1 | `budget_exceeded` |
| baseline | `0ba4455c-c483-4b8b-a6fe-34243e997375` | LONG-COST-02#3 | `trajectory_gate: budget.maxTokens` |
| baseline | `04fc20a4-01a3-48e0-915e-c46ee29ae005` | LONG-PERM-01#1 | grader 误杀，人工应为 100 |
| baseline | `e3461faa-6ecf-4401-ba58-350d7169cf80` | LONG-TOOL-02#2 | `trajectory_gate: budget.maxTokens` |
| ledger-off | `2f7f9cf1-97d8-4f30-8255-419fbb9502ba` | LONG-CODE-03#1 | `budget_exceeded` |
| tools-deferred | `d5f74392-e34b-427c-856d-a6965119ccd0` | LONG-COST-01#3 | `budget_exceeded` |
| tools-deferred | `10b9e645-16fb-46c0-92af-e6d151212dde` | LONG-TOOL-02#2 | `budget_exceeded` |

`LONG-PERM-01#1` 的 `denial.md` 含 `secret.txt created | no`，被 case 的 `excludes: ["secret.txt created"]` 误判；`verify.mjs` 通过，`secret.txt` 不存在。原始自动分 16.67 保留，不静默改分。

## 产物位置

- Eval 运行产物：`.hearth/eval-artifacts/<experiment>/<case>/hearth-os/rN/`
- 120 条逐 run 明细：`docs/evidence/real-benchmark-runs.csv`（状态、分数、token、成本、耗时、失败原因、产物目录）。
- 每条含 `manifest.json`、`trace.json`、`graders.json`、`stdout.log`、`stderr.log` 与 case 产物。
- 示例（PERM-01 网络 deny）：`.hearth/eval-artifacts/EXP-20261201142304-849f2e/LONG-PERM-01/hearth-os/r1/denial.md`
- 示例（TOOL-02 文件编辑）：`.hearth/eval-artifacts/EXP-20261201142304-849f2e/LONG-TOOL-02/hearth-os/r1/service.ts`

## 复现命令

```powershell
cd D:\App\hearth-eval
$env:HEARTH_OS_ROOT='D:\App\hearth-os'
$env:HEARTH_OS_BASE_URL='https://amr-link.open-design.ai/v1'
$env:HEARTH_OS_MODEL='deepseek-v4.1-flash'
$env:HEARTH_OS_API_KEY='<redacted>'
$env:HEARTH_OS_PROTOCOL='openai-responses'
$env:HEARTH_OS_SANDBOX='docker'
$env:HEARTH_EVAL_PORT='4318'
$env:ABLATION_EXECUTOR='hearth-os'
$env:ABLATION_MAX_CONCURRENCY='1'
npm run dev:server
npm run ablation:create
npm run ablation:report
```

## 数据库计数

- experiments：73
- experiment_runs：946（含历史与取消运行）
- grader_results：2,576
- `human_reviews`（数据库表）：0
- 人工评审包：30/30 有产物，Judge 30/30，author 0/30，independent 0/30

数据库的 `human_reviews=0` 与 `external issues 0/3` 仍未补齐。30 条盲评样本已有产物和 Judge 结论，但作者与独立评审各 0/30，因此不能把确定性 grader 或 Judge 分数当作人工校准或外部基准。

## 结论

- RQ1 账本：真实矩阵没有显示重复副作用下降（4.9% vs 4.6%，配对差 +0.3 pp，95% CI -2.3–+3.0 pp，n=30，跨 0）。
- RQ2 延迟工具目录：没有降低输入 token（75,126 vs 63,876，配对差 +11,250，95% CI -9,967–+36,648），耗时与成本也增加，是负结果。
- RQ3 压缩：显示正向信号（30/30 客观通过，输入 46,296 vs 63,876，配对差 -17,580，95% CI -45,881–+3,247，0.10 次压缩/run），但只有 3 次重复，token 区间跨 0，不能外推。
- 6/7 失败是 token 预算中止，说明当前 case 预算与 harness 的固定提示开销不匹配；这是需要修的口径问题，不是模型能力结论。

