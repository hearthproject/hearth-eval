---
title: 'Hearth Eval 能力证据矩阵'
---

# Hearth Eval 能力证据矩阵

更新：2026-12-04。标签：`implemented` 有实现与测试；`fixture_verified` 用确定性 fixture / fake model 验证；`real_run_pending` 具备执行能力但未跑真实数据；`not_implemented` 当前不支持。

## Wave 0 — 门禁与基线

| 能力 | 证据等级 | 代码/文档 | 测试/证据 | 限制 |
| --- | --- | --- | --- | --- |
| Biome lint | implemented | `biome.json` | `npm run lint`、CI | 保留 warning |
| Knip 基线 | implemented | `knip.json` | 2026-11-30 `npm run knip` exit 0；动态脚本/模板显式 ignore | 历史基线见 `docs/archive/baselines/knip-baseline-2026-11-29.md` |
| 覆盖率阈值 | implemented | `vitest.config.ts` | `npm run coverage` | — |
| 评测 ADR | implemented | `docs/archive/adr/0001`–`0006` | docs build | — |
| 基线记录 | implemented | `docs/archive/baselines/baseline-2026-11-29.md` | `npm test` | — |

## Wave 1 — 安全输入边界

OS 侧负责沙箱与执行；Eval 侧以只读 evidence client、路径约束和命令 runner 保持同一安全语义。见 OS 能力矩阵。

## Wave 2 — 多模态评测

| 能力 | 证据等级 | 代码/文档 | 测试/证据 | 限制 |
| --- | --- | --- | --- | --- |
| 三个 GUI 截图 case | implemented | `eval/catalog/v2/cases/GUI-*` | catalog 编译、fixture 模型 | 合成截图 |
| 图片证据预览 | implemented | `apps/eval-web/src/pages/RunDetailPage.tsx`、`CaseDetailPage.tsx` | `app.test.ts` 图片 raw + case input 路由 | — |

## Wave 3 — 评测可信度

| 能力 | 证据等级 | 代码/文档 | 测试/证据 | 限制 |
| --- | --- | --- | --- | --- |
| 跨仓契约包 | implemented | `packages/eval-contract/src/index.ts`、`scenario.ts`、`schema/` | `npm run typecheck`；`EVAL_CONTRACT_VERSION` / `EVAL_BRIDGE_VERSION` 1.0.0；接受 N/N-1 | 只定义 schema 与版本，不执行 OS 代码 |
| 场景报告导入 | implemented | `apps/eval-server/src/scenario-import.ts`、`scenario-import-cli.ts`、`scenario-reports.ts` | `scenario-self-check.test.ts`；`npm run scenario:import -- --report <report.json>`；`POST /api/scenarios/import` | 报告必须符合 `scenario-report/1`；证据按 `evidencePath` 复制 |
| `grader_error` 一等状态 | implemented | `packages/eval-core/src/scoring.ts`、`apps/eval-server/src/runner.ts` | `scoring.test.ts`、`runner.test.ts` | — |
| needs_review 单列 + Wilson | implemented | `packages/eval-core/src/types.ts`、`metrics.ts` | `metrics.test.ts`、`evaluation.test.ts` | — |
| 可配置 pass@k | implemented | `packages/eval-core/src/benchmark.ts`、`benchmark-routes.ts` | `benchmark.test.ts` | 默认 k=5；导入可传 1–20 |
| command 验证器 | implemented | `packages/eval-core/src/verification.ts` | `verification-state.test.ts`、`code-fixtures.test.ts` | Linux 无网用 unshare，Windows 仅环境变量边界 |
| CODE01/CODE04 真实测试 | implemented | `eval/catalog/v1/cases/CODE01`、`CODE04` | `code-fixtures.test.ts` 真跑 node --test | 使用 fixture 仓库 |
| `state` mock 服务验证 | implemented | `packages/eval-core/src/verification.ts` | `verification-state.test.ts`、`mock-state.test.ts` | 只读 mock 状态文件 |
| Judge 投票/盲评/弃权 | implemented | `packages/eval-core/src/judge-voting.ts` | `judge-voting.test.ts`、`judge-adapter.test.ts` | fake judge |
| Judge 顺序与一致率 | implemented | `judge-voting.ts`、`runner.ts` | `judge-voting.test.ts`；事件 `run.judge-position-bias` | Activity 页展示事件，无独立图表 |
| 校准语料与 κ | implemented | `eval/calibration/author-v1-200.json`、`calibration.ts` | `calibration-author.test.ts`、`eval:calibrate`、`CalibrationPanel.tsx`；[校准指南](../guides/calibration.md)（κ=1.00，157 pos / 43 neg） | 200 条 author-audited，非独立人工标注 |
| 人工复核 provenance/仲裁 | implemented | `apps/eval-server/src/runner.ts`、`ReviewsPage.tsx` | `runner.test.ts` | — |
| 实验 manifest 可比性 | implemented | `packages/eval-core/src/experiment-manifest.ts`、`app.ts` | typecheck、ComparePage 不可比横幅 | fingerprint/provenance/版本任一不同即阻断结论 |
| 失败分类与 triage | implemented | `failure-taxonomy.ts`、`failure-case.ts` | `failure-taxonomy.test.ts` | — |
| difficulty / holdout / 防污染 | implemented | `packages/eval-core/src/holdout.ts`、`eval/catalog/holdout.json` | `holdout.test.ts`、`eval:holdout:check` CI | 30 条固定 holdout |
| Hearth OS adapter 接线 | implemented + real recovery | `apps/eval-server/src/hearth-os-agent-adapter.ts`、`composite-adapter.ts` | `hearth-os-agent-adapter.test.ts`；`EXP-20261202095736-e6a1da` 3/3 `unknown`，3/3 dispatched evidence | 需要 `HEARTH_OS_*` 环境变量才出现在 selector |
| 当前代码正式消融 | implemented + real run | `apps/eval-server/src/ablation-cli.ts`、[消融实验](../results/ablation.md) | `EXP-20261202061911-*` 四实验，120/120；86 passed / 10 failed / 24 needs_review；$0.642507 | RQ1 不确定、RQ2 负结果、RQ3 正式矩阵真实压缩 0 |
| 压缩触发辅助实验 | implemented + real run | `docs/evidence/compaction-trigger-2026-12-02.md` | `EXP-20261202103904-a0377f`：3 + 5 次真实压缩，objective 100/100 | v1 阈值错误已作废；v2 只证明触发，不证明收益 |
| 受控压缩收益 | implemented + real run | [本机续测](../results/on-machine-2026-12-03.md) | `EXP-20261203003700-031f0d` 与 `EXP-20261203004507-c70c43`：6 对，28/33 compactions，paired bootstrap | 两侧 strict pass 均 0，输入与成本区间跨 0，不能证明收益 |
| 600–900 秒真实轨迹 | implemented + real run | `eval/catalog/v2/cases/LONG-STRESS-01/` | `13fd997f-*` 746,424 ms，`c6a1973e-*` 748,184 ms，四阶段 scrypt 与 command verifier | 两条均 `needs_review`，objective/judge 100，不计 strict pass |
| 已知根因诊断评测 | implemented + real run | [本机续测](../results/on-machine-2026-12-03.md) | 6 个预注册样本，5 个有效，原始 primary accuracy 4/5，证据引用 25/25 | smoke evaluation，不足以形成总体准确率区间 |

## Wave 4 — Benchmark 导入与工作台

| 能力 | 证据等级 | 代码/文档 | 测试/证据 | 限制 |
| --- | --- | --- | --- | --- |
| Hearth report 导入 | implemented | `apps/eval-server/src/hearth-benchmark-import.ts` | `hearth-benchmark-import.test.ts` | 幂等 |
| provenance 标签 | implemented | `benchmark-store.ts`、`BenchmarksPage.tsx` | `benchmark-store.test.ts` | — |
| fixture dry-run 面板 | implemented | `apps/eval-server/src/fixture-run.ts`、`BenchmarksPage.tsx` | `fixture-run.test.ts`、页面测试 | 合成 3 题 |
| 报告卡与对比 | implemented | `BenchmarkDetailPage.tsx`、`BenchmarkComparePage.tsx` | UI 测试 | — |
| provenance 政策 | implemented | [来源与口径](../reference/provenance.md) | docs build | — |
| Terminal-Bench 2.1 pilot | implemented + real run | [Terminal-Bench 2.1 接入计划](../benchmark/terminal-bench-2-1.md)、`integrations/harbor`（OS） | Hearth official-flow 8/10、0 exceptions；条件复跑 2/2；Codex 兼容参考 5/5 | 10/10 只是 compatibility aggregate |
| Terminal-Bench official Codex 五题 | attempted, blocked | `harbor-official-codex-5-2026-12-03.json` | `EXP-20261203-TB21-CODEX5-01`，5/5 trial 基础设施错误，8 retries | `blocked_by_external_service`，0 valid reward，token/cost/passRate 为 null |
| Terminal-Bench official 89 题可行性 | assessed | `terminal-bench-2-1-89-image-estimate-2026-12-03.json` | 89 镜像 20.968 GB，保守解压投影 76.999 GB，测量时剩余 34.05 GB | `89×1` 与 `89×5` 均为 `not_feasible_on_this_machine` |

## Wave 5 — Merge 评测

| 能力 | 证据等级 | 代码/文档 | 测试/证据 | 限制 |
| --- | --- | --- | --- | --- |
| 3 个 merge case | fixture_verified | `eval/catalog/v1/cases/MERGE01–03`、`fixture/merge-model.mjs` | `apps/eval-server/src/merge-cases.test.ts` 4 条 | 确定性 fixture model，不是真实 agent 轨迹 |
| final-tree state grader | implemented | `packages/eval-core/src/verification.ts` `StateUnit` | 同一测试断言 `result/tree.json` | 只校验声明的文件/内容，不做语义 diff |

## Wave 6 — 观测消费

| 能力 | 证据等级 | 代码/文档 | 测试/证据 | 限制 |
| --- | --- | --- | --- | --- |
| trace/指标消费 | not_implemented | — | — | Wave 6 实施 |

## 第 7 组：记忆与工具选择 A/B

| 能力 | 证据等级 | 代码/文档 | 测试/证据 | 限制 |
| --- | --- | --- | --- | --- |
| 配对 A/B 统计（RRF、bootstrap CI） | implemented | `packages/eval-core/src/variant-lab.ts` | `variant-lab` 测试；seed 可复现 | 不替代真实模型实验 |
| MEM/TOOL A/B fixture | fixture_verified | `packages/eval-core/src/memory-tool-ab.test.ts`、`docs/archive/reports/wave-7-memory-tool-ab.md` | 2 条测试；10 对样本/族 | 合成检查结果，不是跑分 |

## Wave 8 — 结构

| 能力 | 证据等级 | 代码/文档 | 测试/证据 | 限制 |
| --- | --- | --- | --- | --- |
| runner 行数达标 | implemented | `apps/eval-server/src/runner.ts`（1169 行）+ `runner/analytics.ts` | 按领域拆出 analytics；`typecheck`、`runner.test.ts` | orchestration/grading/judge 仍在单文件内 |
| 评测 store 拆分 | implemented | `apps/eval-server/src/store-schema.ts`、`store-rows.ts`、`store/*.ts` | `store.ts` 26 行入口；DDL 与 row mapper 独立；`store.test.ts` | repository 类仍在 `store/` 各域文件内 |

## Wave 9 — 数据 / CLI / 报告

| 能力 | 证据等级 | 代码/文档 | 测试/证据 | 限制 |
| --- | --- | --- | --- | --- |
| 失败挖掘候选 | implemented | `packages/eval-core/src/failure-mining.ts`、`apps/eval-web/src/pages/FailureMiningPage.tsx` | `failure-mining.test.ts` 2 条 + `/api/benchmarks/failure-candidates` + 页面测试；候选不自动入 catalog | 无人工迁移按钮 |
| hearth-eval CLI | implemented | `packages/eval-cli/src/index.ts`、`scripts/pack-check.mjs` | `index.test.ts` 3 条；validate/run-fixture/report；`npm run pack:check` 校验 tarball/bin/src | `bin` 依赖 tsx；未做全局安装后执行 |
| 统计与 judge 校准报告 | implemented | [统计口径](../guides/statistics.md) | docs build；Wilson/bootstrap 代码 | 无真实人工标注 κ |
| Leaderboard 模板 | implemented | `apps/eval-web/src/pages/LeaderboardPage.tsx`、[排行榜说明](../benchmark/leaderboard.md) | `LeaderboardPage.render.test.tsx` | 本地只读；无提交 API |

## Wave 10 — 发布收口

| 能力 | 证据等级 | 代码/文档 | 测试/证据 | 限制 |
| --- | --- | --- | --- | --- |
| README 入口与边界 | implemented | `README.md` | 文档站入口、OS/Eval 职责划分与本地命令 | 具体评测数字只在文档站维护 |
| CONTRIBUTING / SECURITY | implemented | `CONTRIBUTING.md`、`SECURITY.md` | 规则与门禁 | 无 CLA |
| Artifact audit | implemented | `scripts/artifact-audit.mjs`、`npm run audit:artifacts` | 必需文档/CLI/页面检查 | 未检查外部链接存活 |
| CI 覆盖与 CLI validate | implemented | `.github/workflows/ci.yml` | coverage + eval:cli validate + fixture import + calibration report + pack check | 无真实 provider job |
| 独立 LLM 评测（`/native.html`） | implemented + real run | `native-agent.ts`、`native-routes.ts`、`native-home.tsx` | 历史 smoke：`CODE-01@3`、`DOC-01@2`、`CAL-02@1` 均 passed/100；同 provider 多样本 `EXP-20261203002438-a3193a` 为 3 passed / 4 failed / 2 needs_review | strict 3/9，resolved 3/7；仍无第二 provider 与人工复核 |
| 桌面 / CSV 交付验收 | implemented + real run | `acceptance-*.ts`、`AcceptancePage.tsx` | 历史 Markdown/CSV 真实交付 passed；新增标题失败修复、列名重排、缺列、坏引号、重复交付与重启恢复测试；`EXP-20261203002824-abfd32` 为 2 passed / 7 failed / 1 needs_review | strict 2/10，resolved 2/9；不是任意桌面应用保证 |
| 诊断 Agent | implemented + real run | `diagnosis-*.ts`、`DiagnosisPage.tsx` | 历史 `771ee04b-*` 单次报告；新增 6 样本已知根因集，5 有效，primary accuracy 4/5，evidence citation 25/25，manual rerun correction 1/1 | `DIAG-KNOWN-01` unavailable；`DIAG-KNOWN-06` 标签修订留档；样本量只支持 smoke evaluation |
| 证据控制台 | implemented | `evidence-routes.ts`、`EvidencePage.tsx` | `evidence-routes.test.ts` | 需要 OS 证据服务在线 |
| 失败挖掘 / Leaderboard | implemented | `failure-mining.ts`、`FailureMiningPage.tsx`、`LeaderboardPage.tsx` | `failure-mining.test.ts`、页面测试 | 候选不自动入 catalog；榜单只读本地 benchmark |
| 全仓测试基线 | implemented | `npm test`、`npm run test:web` | 主测试与 web 测试通过，具体数量以命令输出为准 | 不代表真实模型能力 |






