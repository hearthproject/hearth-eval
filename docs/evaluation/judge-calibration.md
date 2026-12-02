# Judge 校准报告

更新：2026-12-02。证据等级：`implemented`；语料 provenance 为 `author_audited`，**不是独立人工标注，也不冒充真实模型 judge 的 κ**。

## 语料

- 位置：`eval/calibration/author-v1-200.json`
- 版本：`author-v1-200`
- 标注：`author_audited`（reviewedBy: hearth-eval authors, 2026-11-29）
- 规模：200 条，4 个规则集 × 50 条（`legacy-text`、`test-result`、`draft-state`、`csv-data`）
- 标签分布：157 positive / 43 negative

## 复算

```powershell
cd D:\App\hearth-eval
npm run eval:calibrate
```

输出为 `CalibrationReport`：`summary`、`groups`、`rows`。字段定义在 `packages/eval-core/src/calibration.ts`：

- `cohensKappa`：只在 decided 样本上计算；
- `confusionMatrix`：truePass / falsePass / falseFail / trueFail / unknown / graderError；
- `falsePassRate` 分母为 negative，`falseFailRate` 分母为 positive；
- `coverage` 排除 unknown/grader_error。

## 本次结果（2026-11-30）

| 指标 | 值 |
|---|---|
| total | 200 |
| positive / negative | 157 / 43 |
| correct | 200 |
| truePass / falsePass / falseFail / trueFail | 157 / 0 / 0 / 43 |
| unknown / graderError | 0 / 0 |
| Cohen's κ | 1.00 |
| accuracy | 100% |
| false pass rate / false fail rate | 0% / 0% |

四个规则集均为 50 条、κ=1、accuracy=100%。

## 如何解读

这是**规则型 grader 与作者标注语料的一致性**证明，不是 LLM judge 与人类的一致性证明。κ=1 说明这批语料的 expected 与 `checks-v1` 规则完全对齐，也说明语料本身是“可复算的确定性校准集”，不是随机抽样的人工评估集。

计划要求的 Judge 多投票/盲评/abstention/position bias 由 `packages/eval-core/src/judge-voting.ts` 与 fake judge 测试覆盖；它不在这 200 条 κ 数字里。

## 人工复核状态（2026-12-02）

- 已从新 run 重新导出 30 条有产物的盲评样本：`eval/calibration/human-review-packet.jsonl`。
- `artifactAvailability`：30/30；Judge 决策：30/30。
- 作者决策：0/30，文件为 `eval/calibration/human-review-author.jsonl`。
- 独立评审决策：0/30，文件为 `eval/calibration/human-review-independent.jsonl`。
- 当前门禁为 **not ready to score**；reviewer κ、judge-human κ、false pass 与 false fail 均未计算。
- 复核命令：`npm run eval:human:status`。两名评审必须各自独立完成 30 条后才可运行 `npm run eval:human:score`。

## 不声称的内容

- 不声称“人工校准完成”或“human_reviewed”；当前只有 `author_audited`，人工复核为 0 条。
- 不把 κ=1 写成 LLM judge 的可靠度。
- 不把 200 条合成/作者语料写成真实模型跑分。
- 真实 judge 与人类一致性尚未执行；30 条 judge 结果存在，但缺少作者与独立评审决策。UI 的 `CalibrationPanel` 只在 provenance 满足时展示结论。
