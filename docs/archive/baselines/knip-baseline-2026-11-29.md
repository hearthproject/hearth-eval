---
title: '依赖检查基线（Knip，2026-11-29）'
status: archived
---

# 依赖检查基线（Knip，2026-11-29）

> 归档文档：以下内容只用于追溯历史设计与旧结果，不代表当前实现或当前成绩。

`knip.json` 的 `files/exports/types/duplicates/enumMembers` 改为 `warn`，用于真实报告死代码而不阻断 CI。Wave 8 才要求清零。

## 基线数量

| 类别 | 数量 |
| --- | ---: |
| Unused files | 1 |
| Unused devDependencies | 1 |
| Unused exports | 29 |
| Unused exported types | 5 |

完整输出可由 `npm run knip` 复现。

> **2026-11-30 更新**：`chore(deadcode): zero knip in eval control plane` 已把上述基线清零；本页保留为 Wave 0 的历史快照。当前门禁要求 `npm run knip` 退出码为 0，且不再新增未使用文件/导出。

