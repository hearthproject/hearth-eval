# ADR-0004：Wilson / pass@k / 样本量门槛

## Context

旧报告只给一个百分比，30 题 40–60% 的波动被当成能力结论；没有区间，也没有多 seed 口径。

## Decision

1. 主指标 `pass@1` 必须带 Wilson 95% 区间、scored 样本数、needs_review/grader_error 计数。
2. 多 trial 报告给 `pass@k`；k 必须显式，不能默认。
3. 样本量 < 30 只给“探索性”标签，不出能力结论。
4. 成本给 totalUsd、perSolvedUsd、tokens；未定价模型不得把 cost 当 0。
5. 延迟给 p50/p95。

## Consequences

- 所有汇总函数必须可复算，UI 不能自己算一套。
- 小样本实验仍可做，但不能对外当成绩。
- 旧报告需要迁移或标 legacy。

## Exit criteria

当统计口径变更时，新增 ADR 并保留旧实现，不能静默改公式。
