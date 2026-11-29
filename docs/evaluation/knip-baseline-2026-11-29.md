# Knip 基线（hearth-eval，2026-11-29）

`knip.json` 的 `files/exports/types/duplicates/enumMembers` 改为 `warn`，用于真实报告死代码而不阻断 CI。Wave 8 才要求清零。

## 基线数量

| 类别 | 数量 |
| --- | ---: |
| Unused files | 1 |
| Unused devDependencies | 1 |
| Unused exports | 29 |
| Unused exported types | 5 |

完整输出可由 `npm run knip` 复现。当前门禁要求退出码为 0，且基线数量不再增加。
