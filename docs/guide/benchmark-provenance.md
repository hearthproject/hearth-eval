---
title: Benchmark 证据与不伪造政策
description: Harbor job 与 Hearth 报告的导入、provenance 标签与“不把 fixture 当跑分”的边界。
---

# Benchmark 证据与不伪造政策

`hearth-eval` 只读导入 `hearth-os` / Harbor 产出的 benchmark 数据，必须始终区分“链路验证”和“真实模型跑分”。

## 报告来源

- **Harbor job**：`POST /api/benchmarks/import` 或 `npm run bench:import -- --job <job>` 读取 trial 目录与 verifier reward。`provenance` 固定为 `harbor_job`。
- **Hearth report**：`POST /api/benchmarks/import-hearth` 或 `npm run bench:import -- --hearth-report <report.json>` 读取 `hearth-bench-suite-report/1` / `hearth-benchmark-report/1` JSON，原样复制 `provenance`；`synthetic_fixture` 保持合成标签。
- **合成 fixture**：`eval/fixtures/terminal-mini-report.json` 只用于 CI 与本地链路验证，`provenance: synthetic_fixture`。

两条路径对相同输入幂等；`--dry-run` 只解析、汇总，不写库。缺 reward、token 或耗时的 trial 记为 `null` 并附 warning，不记 0。

## UI 标签

- `/benchmarks` 每条 run 显示 provenance 徽标；合成 run 用警告色。
- `/benchmarks/:id` 展示 mean reward、pass@k、Wilson 95%、p50/p95、cost 与失败分类，全部由已存 trial 计算。
- `/leaderboard` 只读本地 Benchmark run；`synthetic` / `unknown` 永不与 `real` 混排。缺少 dataset、harness、model 或报告路径的条目不参与真实排序。

## 不伪造清单

1. 只有显式提供真实 endpoint、容器镜像与预算时才跑真实任务；仓库本身不启动 Docker/Harbor。
2. 缺失的 reward、token、耗时是 `null` + warning，不是 0。
3. `synthetic_fixture` 报告不能与 `real_model` / `harbor_job` 报告比较。
4. 本仓库尚未对真实 Terminal-Bench 数据集跑出分数；adapter、fixture 与导入测试只是契约，不是成绩。
5. 每个导出的 CSV 与报告都保留 provenance 列；没有 provenance 的条目按 `unknown` 处理，不参与排序。

## 报告模板

```text
Benchmark: <name>
Provenance: synthetic_fixture | harbor_job | real_model | unknown
Model: <provider/model or scripted>
Tasks: <passed>/<total>, Wilson 95% <lower>-<upper>
Latency: p50 <ms>, p95 <ms>
Failures: <category>: <count>
Not a model score: yes|no
```
