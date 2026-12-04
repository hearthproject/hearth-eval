---
title: '脱敏证据归档'
description: '评测证据 ZIP 的大小、哈希、范围与解压校验结果。'
status: archived
---

# 脱敏证据归档

> 归档文档：以下内容只用于追溯历史设计与旧结果，不代表当前实现或当前成绩。

这些归档由本地 Eval 产物与报告在 2026-12-02 和 2026-12-03 生成。归档不包含数据库、provider 配置、环境转储和凭据。每个 ZIP 含 `README.md`、`inventory.csv` 和 `SHA-256SUMS`。

| 归档 | 字节 | SHA-256 |
|---|---:|---|
| [official-120-run-2026-12-02.zip](official-120-run-2026-12-02.zip) | 3706364 | `e58ecc8e3d0c1c4c55de1630410088db86e321d55951e8f03f44d3583a4092a9` |
| [native-2026-12-02.zip](native-2026-12-02.zip) | 68933 | `bcef4895b5d07adaad3f72c0ffe75493c8b07022a70da876a0c2be274f625362` |
| [recovery-unknown-2026-12-02.zip](recovery-unknown-2026-12-02.zip) | 24683 | `755bf44d2752ee2eb875e297f950daf623c0d52b0c1bb0f792429952bbf3b296` |
| [compaction-trigger-2026-12-02.zip](compaction-trigger-2026-12-02.zip) | 255543 | `32e4276939595a823796dcb778f0db0d5eaa2226a6ce004514226c419c02cd82` |
| [diagnosis-agent-2026-12-02.zip](diagnosis-agent-2026-12-02.zip) | 7625 | `cf58363cb1e616ec037be7503b26189ff066d6fbff3e3adbb5fbd8fd7ac5952f` |
| [harbor-results-2026-12-02.zip](harbor-results-2026-12-02.zip) | 16120 | `1b0fa1674f9187ba0f066c5f82c0af089bc36db7786084947852a5ed2237a660` |
| [harbor-jobs-sanitized-2026-12-02.zip](harbor-jobs-sanitized-2026-12-02.zip) | 1320467 | `45ec757bf65468488cdf5a5ed050de1c244cfa8cb6db1ee5dc4bc99a18334948` |
| [long-horizon-2026-12-03.zip](long-horizon-2026-12-03.zip) | 34760 | `e32374144a76b23be211553685a640d33fa756bee841de8ff3bd446930f500d2` |
| [native-repetition-2026-12-03.zip](native-repetition-2026-12-03.zip) | 70889 | `f6c2dee598571b7761ed0107d9197fce33905267d4af5ee11fcae56636e3e45b` |
| [desktop-repetition-2026-12-03.zip](desktop-repetition-2026-12-03.zip) | 86142 | `901771d1683cb599dd520ca10bcc101550698bba98449cc0eaf1176e8a2f6d94` |
| [controlled-compaction-2026-12-03.zip](controlled-compaction-2026-12-03.zip) | 769633 | `9981b5ddbe4cab2640c72f996b883a023b8ab0f8f3dce7d30c7ed82e4d76852f` |
| [diagnosis-known-root-2026-12-03.zip](diagnosis-known-root-2026-12-03.zip) | 89033 | `f87e5a2de59f8f677a85a745dc8c393ad824db3c59d865515a039e49ef968b4a` |
| [official-codex-5-2026-12-03.zip](official-codex-5-2026-12-03.zip) | 43622 | `a314821f2792478cfa5daf128c68e74a4ff8f6f0c22a784cea73ec5f13960a84` |

## 与公开结果的关系

| 归档 | 范围 |
|---|---|
| official-120-run | 只含已发布矩阵；新实验不覆盖它 |
| native | 最终 smoke case 加上保留用于回归的无效祖先 |
| recovery-unknown | 评测级 unknown 恢复，不是通过/失败 |
| compaction-trigger | 触发证明与无效祖先，不是收益估计 |
| diagnosis-agent | 脱敏的诊断 API 导出与报告 |
| harbor-results | 报告级抽取，单独保留便于快速审计 |
| harbor-jobs-sanitized | 本地可用的全部六个 Harbor job 目录，含 trial 日志、异常与 verifier 产物；凭据和 secret 模式值已脱敏 |
| long-horizon-2026-12-03 | 两条修正后的 LONG-STRESS-01 终态运行，按实验和 run 分区；每条含四个 verifier 阶段，合计 600–900 秒。均为 `needs_review`、objective 100，不是严格通过 |
| native-repetition-2026-12-03 | CODE-01、DOC-01、CAL-02 的同 provider 九次 Native 运行，各三次重复；成本按记录的定价快照推导 |
| desktop-repetition-2026-12-03 | DESK-01 到 DESK-05 的十次真实桌面运行，各两次重复；确定性 Markdown/CSV 测试与此真实 Agent 结果分开记录 |
| controlled-compaction-2026-12-03 | 十二次同预算的 LONG-COMPACT-01/02 配对运行，附记录的 seed 42 配对 bootstrap 分析 |
| diagnosis-known-root-2026-12-03 | 六个预注册样本、五份有效诊断、一个显式 unavailable、标签修订、来源路径和一次干净的人工 LONG-TOOL-02 复跑 |
| official-codex-5-2026-12-03 | 官方 Terminal-Bench 2.1 五题 Codex 尝试，保留全部五个 trial 目录与基础设施错误，以及 89 镜像磁盘可行性估算。没有产生 reward 或模型 token |

## 归档校验

2026-12-02，七个归档解压到临时暂存目录。归档级 SHA-256 全部匹配，内部 `SHA-256SUMS` 列出的 2,430 个条目全部存在且哈希一致；secret 模式扫描未发现 OpenAI key、bearer token、通用 API key 赋值、GitHub token、AWS access key 标识或私钥头。

2026-12-03，六个新 ZIP 独立解压到 `D:/Temp/hearth-evidence-verify-20261203-1621-7f`。内部 `SHA-256SUMS` 列出的 321 个条目全部存在且哈希一致。所有解压出的文本文件都扫描过，未含 OpenAI key、bearer token、通用 secret 赋值、GitHub token、AWS access key 标识或私钥头。运行证据路径为 `runs/<experiment-id>/<case>/r<repetition>/<run-id>/artifacts`；Harbor 证据保留在 `trials/<trial-name>`。

这些是脱敏证据归档。它们支持审计已报告结果，但不代表每个原始 trace、二进制、数据库或含凭据的运行时文件都已公开。

