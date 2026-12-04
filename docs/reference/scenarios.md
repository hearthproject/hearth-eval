---
title: 白盒场景
description: 25 个个人 Agent 本地可重复场景、故障注入与跨仓导入方式。
---

# 白盒场景

场景执行器已迁到 `hearth-os/scenarios/`。这 25 个场景直接实例化 Hearth Server 的审批、委派、上下文、记忆、调度、本体和任务图服务，属于**运行时仓库的白盒集成回归**，不是评测控制面的代码。`hearth-eval` 不再 import OS 源码，也不再持有场景 handler。

## 覆盖范围

- 审批拒绝、动作绑定篡改、非交互高危拒绝；
- 重复发送、未知外部效果对账；
- 目标完成校验、产物删除或字段篡改；
- 崩溃后从已证明检查点恢复；
- 记忆污染、纠正、遗忘传播；
- 调度补跑、DST 与失败冷却；
- Personal Agent 的歧义指代、跨会话恢复、陈旧状态、来源冲突、本体提示注入、四周连续性、任务图汇聚和异步工具中断。

## 运行前提

两个仓库默认放在同一级目录；不在同级时设置 `HEARTH_OS_REPO` 指向 `hearth-os`：

```text
D:\App\
  hearth-os\
  hearth-eval\
```

## 运行

在 `hearth-os` 仓库执行：

```bash
npm run typecheck:scenarios
npm run scenario:report
npm run scenario:report -- --only approval-rejected-stops,unknown-effect-reconcile
```

每个场景默认重复 3 次，结果写入 `.hearth/scenario-runs/<timestamp>/`（`report.json`、`summary.md`、`<scenario>/run-N/evidence.json`）。任一场景失败时命令以非零状态退出。

## 导入评测控制面

```bash
cd ../hearth-eval
npm run scenario:import -- --report ../hearth-os/.hearth/scenario-runs/<timestamp>/report.json
```

导入会按 `scenario-report/1` schema 校验报告，把报告和证据复制到 `eval/scenario-runs/<批次>/`；也可以在控制台“场景测试”页直接触发自检或填写报告路径导入。

场景使用临时数据库、假用户、假偏好、假秘密和可控时钟，不读取真实账户或 `.hearth` 数据。
