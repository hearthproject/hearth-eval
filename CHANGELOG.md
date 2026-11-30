# Changelog

## 0.1.0 - 2026-11-30

### Wave 8/9 基础

- 新增 `@hearth/eval-cli`：`validate` 校验 v2 catalog，`run-fixture` 触发并轮询 fixture run，`report` 校验报告 provenance 与 summary；所有命令输出 JSON。
- 新增失败挖掘：按 family + failure code 聚类，生成确定性 `MINE-*` 候选；候选 `status: candidate`，不自动入 catalog。
- 新增 Leaderboard 页：只读本地 benchmark runs，`real/synthetic/unknown` 标签，合成条目不进入真实排序。
- 新增统计报告：`docs/reports/eval-statistics.md`、Wave 7 A/B fixture 报告。
- 新增 `SECURITY.md`、`CONTRIBUTING.md` 与 leaderboard submission schema。
