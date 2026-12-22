---
title: 导入场景报告
description: 把 hearth-os 的 scenario-report/1 导入评测控制面，保留历史与证据。
---

# 导入场景报告

白盒场景由 `hearth-os` 执行。Hearth Eval 只导入报告、保存历史和展示结果，不运行场景，也不 import OS 源码。

## 生成报告

在 `hearth-os` 仓库执行：

```bash
npm run typecheck:scenarios
npm run scenario:report
```

报告默认写入 `.hearth/scenario-runs/<timestamp>/report.json`，同目录还有 `summary.md` 和逐次 `evidence.json`。报告 schema 为 `scenario-report/1`。

## 导入

```bash
cd D:\App\hearth-eval
npm run scenario:import -- --report ../hearth-os/.hearth/scenario-runs/<timestamp>/report.json
```

也可以使用控制台的“场景测试”页填写报告路径，或调用：

```http
POST /api/scenarios/import
Content-Type: application/json

{ "reportPath": "D:/App/hearth-os/.hearth/scenario-runs/<timestamp>/report.json" }
```

导入会：

1. 按 `packages/eval-contract/schema/scenario-report.v1.json` 校验报告；
2. 按报告中的 `evidencePath` 逐条复制证据；
3. 写入 `eval/scenario-runs/<批次>/`，保留历史批次；
4. 返回规范化后的批次摘要。

## 定位 hearth-os

导入器和自检默认按同级目录推导 `../hearth-os`。不在同级时设置：

```powershell
$env:HEARTH_OS_REPO = "D:\App\hearth-os"
```

## 校验活动场景

在导入报告前，可先校验 Eval fixture 与 OS 活动清单的 ID、优先级和重复次数完全一致，并检查当前 README、文档与架构图的场景事实：

```powershell
npm run scenario:sync:check
```

脚本依次读取 `--os-repo`、`HEARTH_OS_REPO`，最后回落到同级 `../hearth-os`。当前完整活动集为 24 个场景（P0 14 / P1 10，共 72 次运行）。

## 查看历史

控制台“场景测试”页列出已导入批次、逐场景通过率、中位数与证据。`eval/scenario-runs/` 是生成物，不纳入版本控制。

## 边界

- 场景定义唯一真源是 `hearth-os/scenarios/manifest.json`。
- 契约 schema 由 `packages/eval-contract` 拥有，OS 只保留哈希一致的副本。
- 导入失败不会修改既有批次；报告无效时返回校验错误。
