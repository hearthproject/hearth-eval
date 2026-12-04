---
title: '新增任务指南'
---

# 新增任务指南

## 1. 一个 case 必须交付什么

- `case.json`：schemaVersion 2，含 `goal`、`inputs`、`expectedOutputs`、`graders`、`criteria`、`budgets`。
- `input.json`（若适用）：任务输入，禁止放真实密钥、个人隐私或外网地址。
- `golden/`：可离线复现的参考产物；不要求逐字相同，但必须能通过 deterministic graders。
- 所有 `deterministic` grader 必须有对应 criterion；`blocker` 失败即 case 失败。

## 2. 证据等级

- `implemented`：有实现，且测试通过。
- `fixture_verified`：用确定性 fixture / fake model 跑通端到端。
- `real_run_pending`：能力具备，但未用真实模型/真实服务验证。
- `not_implemented`：没有实现，不得在 matrix 中写 implemented。

## 3. 结果型验证（Wave 3 起强制）

1. 不能只信 `result.json` 里的 `testsPassed`、`success` 等自报字段。
2. 代码题必须使用 `command` grader 真跑测试；测试命令在工作区内执行，默认无网。
3. 需要外部副作用（邮件、日历、任务）时，使用 `state` grader 读取 mock service 的 `mock-state.json`；禁止真实外发。
4. `command` 和 `state` 单元用于硬事实，建议设为 blocker；不得只信被测 Agent 的自报结果。

## 4. 评分与校准

- `judge` criterion 必须写可观察的 rubric；正式实验建议 3 票盲评，允许弃权，本地 smoke 可用 1 票但必须标注。
- 新增或修改 deterministic 规则后，运行 `npm run eval:calibrate -- eval/calibration/author-v1-200.json`。
- 目标：Cohen's κ ≥ 0.8，误放过率 ≤ 5%。未达标不得写“已验证准确率”；当前 200 条 author-audited 语料的 κ=1 只证明规则与作者标注对齐，不是 LLM judge 的人工一致性。

## 5. Holdout 规则

- `eval/catalog/holdout.json` 固定 30 条；不得增删。
- 普通实验不得选择 holdout（`assertSelectable` 会拒绝）；只有 `HEARTH_ALLOW_HOLDOUT=1` 的最终评测可运行。
- 提交前运行 `npm run eval:holdout:check`；源码、prompt、脚本中出现 holdout case ID 即失败。
- 不得把 holdout 的输入、golden 或结果放入训练/检索/提示词材料。

## 6. 评审流程

1. 本地编译 catalog：`npm run typecheck`，并运行 `npm run eval:cli -- validate --repo . --json`。
2. 跑相关测试：`npm test` 或 `npx vitest run <file>`。
3. 更新 `docs/evidence/capability-matrix.md`，写真实文件、真实测试、真实限制。
4. Commit message 英文，按 case / 能力拆分，不把未验证能力写成 implemented。
