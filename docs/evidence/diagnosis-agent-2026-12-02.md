---
title: '诊断 Agent 真实运行证据（2026-12-02）'
---

# 诊断 Agent 真实运行证据（2026-12-02）

## 运行

- 目标实验：`EXP-20261202061911-c38199`（`ablation-baseline`）
- 任务：`771ee04b-0415-455d-9070-6cda0ef03e87`
- 模型：`deepseek-v4.1-flash`
- 结果：`completed`，8/12 个模型决策步，7 条成功证据，0 次复跑。

同一实验上另有一条 12/12 步后失败的记录：`b1b67155-a94e-4d5b-9cf2-ca7252144ebd`。模型实际名称已持久化，但 Codex CLI 在决策对象顶层附加了 schema 不允许的 `error` 字段。适配器现在只在该对象同时包含合法 `tool` 时移除这个额外字段，随后仍用严格 Zod schema 校验所有决策和报告字段。

## 已产出的报告

诊断读取目标实验、失败运行、评分结果与文本产物后，报告了以下事实：

- baseline 共 30 次运行，19 通过、3 失败、8 待复核。
- `LONG-COST-01` 的两次失败分别使用 68,935 和 63,923 token，超过任务规定的 60,000 上限。任务产物和命令验证器已通过，失败来自 `trajectory_gate`。
- `LONG-TOOL-02` 的一次失败在读取后连续遇到路径权限拒绝并停止，命令验证器报告目标内容未替换。
- 没有同 case、同执行器的历史基线，且本次未授权复跑，因此“Agent 退化”仍标为 `unknown`。权限故障同样没有被单次失败外推为稳定环境问题。

报告指出的限制包括 `read_experiment` 内容截断、未完整核对全部 30 次运行、未检查历史时点的服务健康，以及没有复跑统计。该单次诊断证明真实模型可以完成证据读取和受约束报告，不证明诊断准确率，也不构成 Agent 退化的统计结论。

## 一致性与回归

- `GET /api/experiments`、dashboard 和实验详情现在都由当前 runs 重新汇总，不回退到陈旧 `summary_json`。
- 诊断 Agent 的 `list_experiments`、`read_experiment` 同样读取实时 summary。
- baseline 当前 `needsReview=8`，`tools-deferred` 当前为 6，不再出现诊断证据中的历史 11。
- 回归覆盖 app API 的两条旧 summary 路径、诊断读取实时 summary，以及 Codex 额外 `error` 字段的窄范围兼容。
