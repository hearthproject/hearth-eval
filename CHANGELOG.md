# Changelog

## 0.1.0 - 2026-11-30

本地开发版本。以下条目只描述已实现并进入 CI 的能力；未跑真实数据的部分单独标注。

### 评测控制面

- catalog v2：63 个离线 case（10 个任务族，desktop 8 题含 3 个 GUI 截图题）、5 个 live-only 冒烟；`eval/catalog/holdout.json` 固定 30 条 holdout，普通实验默认不可选。
- 严格 60/30/10 评分、通过线 80、5 类独立门禁（trajectory / action / knowledge / system / safety）、8 项指标；blocker 失败直接归零，证据不足进入复核。
- 实验编排支持 1–5 次重复、并发 1–8、自动重试、Judge 1/3 票与盲评、实验级 USD 预算、Harness Variant 与 baseline 实验。
- EvalTrace 持久化与 `primaryCause` 归因；中断恢复与 checkpoint 续跑；固定证据 replay、回归门禁与实验对比（Wilson 区间与族级 delta）。
- Judge 校准：200 条 `author-v1-200` 作者标注语料，`eval:calibrate` 复算混淆矩阵与 Cohen's κ（κ=1.00）；不冒充人工标注或 LLM judge 可靠度。

### 独立评测与外部 Agent

- `@hearth/eval-cli`：`validate` 校验 v2 catalog，`run-fixture` 触发并轮询 fixture run，`report` 校验报告 provenance 与 summary；所有命令输出 JSON。
- `/native.html`：配置 OpenAI 兼容模型并同步运行单题，复用同一套 grader、评分与 SQLite。
- 外部 Agent 评测：Codex Stop Hook、Claude Code Hook 与通用 `scripts/hearth-eval.mjs` 批次提交；文本检查项等权评分。
- 交付验收：桌面 Markdown 交付、订单 CSV 清洗验收、共享记忆与语义评审；只允许本机来源，拒绝覆盖已有文件。

### 公开 Benchmark 与证据

- Harbor job 与 Hearth report 只读导入，`provenance` 原样保存；mean reward、pass@k（默认 5，可配 1–20）、95% Wilson、`$/solved`、trial 明细、CSV 与 run 对比。
- 合成 fixture dry-run 与 Leaderboard 只读榜；`synthetic` / `unknown` 不与真实跑分混排。
- 证据控制台 7 个视图：来源链、Manifest 差异、Replay/分叉、Policy、成本与降级、失败转 Case、Harness 变体。
- 失败挖掘按 family + failure code 生成 `MINE-*` 候选，`status: candidate`，不自动入 catalog。
- 诊断 Agent（Codex CLI）读取实验证据、按预算复跑并出报告；真实模型诊断尚未验收。

### 发布与门禁

- `npm run pack:check` 校验 CLI tarball/bin/src；`npm run audit:artifacts` 检查必需文档、页面与脚本。
- CI 覆盖 lint、knip、单测、前端测试、类型检查、catalog 校验、holdout 检查、覆盖率、fixture 导入、校准报告、打包、构建与文档站。
- `SECURITY.md`、`CONTRIBUTING.md` 与 leaderboard submission schema。
- 全量单测 55 个测试文件 / 304 个测试通过；前端渲染测试单独运行。



