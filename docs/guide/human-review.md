---
title: 人工盲评工具
description: 30 条 artifact-backed 盲评队列的本地打分流程、双人规则与 Cohen's κ 计算。
---

# 人工盲评工具

人工盲评用于回答“LLM judge 和真人判断是否一致”，它不能被 Agent 自评替代。当前队列为 **30 条带真实产物的样本**，作者与独立评审各 30 条，双方完成后才允许计算 κ。

## 硬性规则

- 作者与独立评审必须是**两个不同的人**，`reviewer` 署名不能相同；`eval:human:score` 会拒绝同名。
- 评审人只看 `human-review-author.jsonl` / `human-review-independent.jsonl`，不能看 `eval/calibration/human-review-key.json`（judge 标签）。
- 每条样本必须带产物摘录（`artifactAvailability=present`）才计入 30 条门槛。
- `needs_review` 不是 failed，评审时按实际产物判断，不按运行状态判断。
- 现有 `author-v1-200` 语料是规则型 grader 与作者标注的一致性证明，**不能**当作 LLM judge 人工校准。

## 本地打分表单

仓库自带离线页面 `docs/public/tools/human-review.html`，不联网、不上传任何数据：

- 本地打开：直接双击 `docs/public/tools/human-review.html`。
- 文档站打开：构建后访问 `/hearth-eval/tools/human-review.html`。

使用步骤：

1. 作者载入 `eval/calibration/human-review-author.jsonl`；独立评审载入 `eval/calibration/human-review-independent.jsonl`。
2. 填写评审人署名（两位评审必须不同）。
3. 逐条按 `1` 判通过、`2` 判不通过；可选填写判断依据。判定后自动跳到下一条未判定样本，进度保存在浏览器 localStorage，可断点继续。
4. 30 条全部判定后点“导出 JSONL”，用导出的文件覆盖同名队列文件。
5. 任一方未完成时运行 `npm run eval:human:status` 查看进度；双方 30/30 后运行 `npm run eval:human:score`。

## 命令与产物

```bash
cd D:/App/hearth-eval
npm run eval:human:verify
npm run eval:human:status
npm run eval:human:score
```

- `verify` 检查两份队列是否各 30 条、产物是否 30/30 齐全、队列是否仍为空白、judge 标签是否泄漏。
- `status` 读取两份队列与 judge key，更新 `docs/reports/human-review.md`，报告双方判定数和 judge 覆盖。
- `score` 只在双方各 30 条 artifact-backed 决策齐全时生成校准结论，并写入 `docs/reports/human-review.md`。
- `score` 同时把人工决策写入评测库的 `human_reviews`，并输出 reviewer 间 agreement、Cohen's κ、judge-human κ、false pass、false fail。
- 提交更新后的 `docs/reports/human-review.md` 作为人工校准证据；没有这份报告就不能宣称 judge 已校准。

## 本机验证记录（2026-12-03）

```text
$ npm run eval:human:verify
human review packet ok: rows=30, artifacts=30/30, judge=30/30, blank=30/30
```

同一天用 Edge headless 对表单做了端到端校验：载入 30 条、连续键盘判定 30 条、导出 30 行合法 JSONL，`decision`、`reviewer`、`note` 均写入，`artifactAvailability` 为 30/30 present。该测试使用临时导出副本，没有改动真实评审队列，也没有运行 `score`。

## 当前状态

截至 2026-12-03：author `0/30`、independent `0/30`、judge `30/30`、samples `30`。因此 reviewer κ、judge-human κ、false pass 与 false fail 仍不可计算。这个缺口只能由两位真人完成，不能由 Agent 代填。
