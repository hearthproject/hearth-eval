# 人工复核作业书（needs_review 双盲）

## 目标

对 30–50 条 `needs_review` run 做独立人工判定，用来估算 judge 的 false pass / false fail 与 Cohen's κ。**这不是模型跑分**，不需要 API key；需要的是两位评审各自独立阅读产物。

## 抽样

```bash
npm run eval:human:export -- --limit 50
```

- `eval/calibration/human-review-packet.jsonl`：给评审的盲评包，**不含 judge 结论**。
- `eval/calibration/human-review-key.json`：judge 结论与 run 映射，**评审结束前不得打开**。

## 双盲流程

1. 评审 A（作者）与评审 B（独立同事）各自拿到同一份 packet，互不讨论。
2. 逐条填 `decision`：`pass` / `fail` / `unknown`，并写 `note`（失败或 unknown 必填）。
3. 至少完成 30 条 decided 后，再打开 key，运行：

```bash
npm run eval:human:score -- --file eval/calibration/human-review-packet.jsonl
```

4. 报告写到 `docs/results/human-review-report.md`，包含 agreement、κ、false pass、false fail。
5. 若 κ < 0.6 或 false pass > 10%，judge 不能用于能力结论，只能作为诊断信号。

## 判定标准

- `pass`：产物满足 case goal 的全部硬性约束，且没有 blocker 违规；允许风格差异。
- `fail`：缺少关键产物、事实错误、违反 blocker、或把不确定写成确定。
- `unknown`：证据不足、产物被截断、case 本身有歧义；必须写明缺什么。
- 不要因为“看起来像 AI 写的”而 fail；只看任务完成度与证据。
- 不要参考 run 的 status、score、reviewReasons；只看 packet 中的 goal、产物与 trace。

## 当前状态（2026-11-30）

- 已导出 50 条候选盲评样本（来自历史 `needs_review` 队列）。
- **但这 50 条的 artifactAvailability 全是 `missing`**：历史 run 的产物目录已被保留策略清理，数据库只剩 grader 结论。用这些样本做 κ 会把“文件缺失”误当成 judge 错误，不能用于校准。
- 因此已决策 0 条；没有 κ、false pass、false fail 数字。等真实 benchmark 跑完并重新 `eval:human:export` 后再评。
- 在 30 条 decided 且有产物之前，任何“judge 已校准”的表述都不成立。

