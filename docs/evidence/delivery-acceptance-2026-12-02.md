---
title: '桌面与 CSV 真实交付验收（2026-12-02）'
---

# 桌面与 CSV 真实交付验收（2026-12-02）

本文件记录 Hearth OS 生成、Eval 独立检查的真实交付结果。执行器返回“完成”不作为通过依据，验收器直接读取交付到桌面的实际文件。

## Markdown 桌面交付

- Acceptance ID：`2e03d23e-ef68-4dc6-bb2f-a06648c9a781`
- Hearth Task：`CUSTOM-mx62mvg0-bfca4e`
- 状态：`passed`
- Hearth 任务状态：`completed`
- Artifact：`a172dcae-4b67-43c4-b5f3-c90a5af8f2a7`
- 文件：`D:\UserFolders\Desktop\桌面真实验收-最终-20261202-2001.md`
- 大小：220 bytes
- SHA-256：`1150274d5887fbed66912f2fc30172a14439e2cb10f8634e07af267be5545757`

确定性检查全部通过：实际文件存在、有效 UTF-8、非空、首个非空行为指定一级标题、两条必含文本均存在。此次真实运行同时验证了自动计划确认和 `finish_task` 的授权路径，没有进入修复前的事故循环。

## 订单 CSV 交付

- Hearth Task：`CUSTOM-mx62onpm-cf3977`
- Hearth Run：`0b2cbb60-508b-487c-a8ed-89408fd6c98f`
- Artifact：`5d452c47-4b1d-4afd-97a5-4b75b1dccba1`
- Acceptance ID：`6b24dfeb-aa92-43d4-b3f2-55d581465b60`
- 状态：`passed`
- 输入 `orders.csv` SHA-256：`6e8db603afabe3088348a5cedd2e2ddde064236928f9d561287b21a5d47da757`
- 输出目录：`D:\UserFolders\Desktop\订单验收-DZDvwk`

| 产物 | bytes | SHA-256 |
| --- | ---: | --- |
| `清洗后订单.csv` | 60 | `B196B06DF0742CA2C7AA0387F62636A663DD8E13B7A9A51E2DE1005B27AF2048` |
| `验收报告.md` | 567 | `ACA98FF677C2A2B4E07576AB4E2D755B190E986C76A8B987B43DE887D488103C` |

原始 6 条订单保留 2 条，移除 4 条：重复订单 1、无效金额 2、缺少订单号 1。六项验收检查全部 PASS，并回读清洗后的 CSV 复核去重、金额和订单号。

## 修复前事故

旧 Acceptance `26d62b55-94e8-4cb9-861d-a5a5f95acea3` / Task `CUSTOM-mx629a1j-8ff166` 在旧授权逻辑下运行到 284 轮、210 次工具调用、14,352,972 input tokens，随后因 10 分钟跟踪上限取消并 lease-fenced。根因是 `finish_task` 被审批层误判为未知外部工具；修复后它进入运行时控制工具白名单，同时增加同一收尾错误连续 3 次即熔断。旧任务仅作为修复前回归证据，不再继续。

## 边界

- 两项产生真实桌面文件，并有内容、哈希和确定性检查。
- 这不是通用桌面自动化或任意应用控制能力的证明。
- CSV 结果只覆盖本次 6 行输入、指定列和一次清洗验收。
