---
title: '榜单数据格式'
---

# 榜单数据格式

更新：2026-11-30。适用范围：`/leaderboard` 页面与本地导入的 benchmark 报告。

## 原则

1. 榜单只读本地 `benchmark_runs`，不接收手填数字。
2. 每条记录必须有 `provenance`；`synthetic` / `fixture` 用警告色徽标，不能当成 `real` 成绩。
3. 没有原始报告路径、dataset 版本或 harness 版本的条目不能上榜。
4. 不伪造 star、用户数、通过率。

## 提交 JSON

```json
{
  "schemaVersion": 1,
  "dataset": { "name": "terminal-bench", "version": "2.1" },
  "harness": { "name": "hearth", "version": "0.9.0" },
  "model": "provider/model-name",
  "provenance": "harbor_job|real_model|synthetic_fixture",
  "reportPath": "bench/reports/terminal-bench-2-1.json",
  "summary": { "trials": 30, "passRate": 0.4, "passAt5": 0.6, "costUsd": 12.3 },
  "trials": [
    { "taskKey": "tb-01", "attempt": 1, "status": "passed", "reward": 1, "durationMs": 1200 }
  ]
}
```

## 导入路径

- 原始 Harbor job → Benchmark 页「导入 job」（provenance=`harbor_job`，榜单按 real 展示）；
- Hearth `bench:report` JSON → Benchmark 页「导入 Hearth 报告」（provenance 原样保存）；
- 导入后榜单页只做展示与排序，不接收手填数字。

## 评审

真实条目需要至少一条可重跑命令或报告文件哈希；合成条目只用于回归，不作为能力声明。缺少这些字段时，榜单显示 `unknown`，且不参与真实排序。
