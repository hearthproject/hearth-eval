---
title: 评测结果
description: 当前代码的真实消融矩阵、Terminal-Bench pilot、参考基线与未完成评测。
outline: [2, 3]
---

# 评测结果

本页只记录可回看的真实运行。2026-12-02 矩阵是冻结的正式机制主结果，2026-12-03 的续测是独立实验组，2026-12-01 矩阵只作为历史快照保留。任何缺失结果都明确写“未完成”或使用 `null`，不用 0 代替。

## 2026-12-02 正式消融矩阵

运行条件：真实网关 `https://amr-link.open-design.ai/v1`，协议 `openai-responses`，模型 `deepseek-v4.1-flash`，Docker 沙箱，`hearth-os` executor。10 道消融题 × 3 次重复 × 4 变体，共 **120/120 runs 到达终态**。

| 变体 | 实验 ID | passed | failed | needs_review | objective ≥80 | 精确成本 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| baseline | `EXP-20261202061911-c38199` | 19 | 3 | 8 | 27/30 | $0.135257 |
| ledger-off | `EXP-20261202061911-841f09` | 25 | 1 | 4 | 29/30 | $0.159749 |
| tools-deferred | `EXP-20261202061911-08912f` | 19 | 5 | 6 | 25/30 | $0.218384 |
| context-compact | `EXP-20261202061911-3b12aa` | 23 | 1 | 6 | 29/30 | $0.129117 |

总计 **86 passed / 10 failed / 24 needs_review**。严格 resolved 通过率为 **86/96 = 89.6%**，objective score ≥80 为 **110/120**。实验级状态仍为 `needs_review`，因为作者与独立人工复核尚未完成。

总用量为 **5,972,460 input / 4,887,168 cached input / 239,661 output / 56,061 reasoning tokens**，精确成本 **$0.642507**，定价覆盖 **119/120**。120/120 均有 5 个证据文件，最大 task duration 为 **251,989 ms**。这个冻结矩阵内没有 600 秒级轨迹。真实 context compactions 为 **0**。

完整证据见 `docs/evidence/real-benchmark-2026-12-02.md`，逐 run 明细见 `docs/evidence/real-benchmark-runs-2026-12-02.csv`，自动报告见 `docs/reports/ablation.md`。

## 2026-12-03 本机续测

新增实验均使用新的 Experiment ID，不修改上面的 120-run 矩阵。逐 run 的模型、provider、协议、沙箱、开始结束时间、token、成本、unresolved、失败分类和证据路径见 `docs/evidence/on-machine-runs-2026-12-03.csv`，完整说明见 `docs/reports/on-machine-continuation-2026-12-03.md`。

| 实验 | Experiment ID | 严格结果 | Token 与成本 | 结论 |
| --- | --- | --- | --- | --- |
| LONG-STRESS-01 run 1 | `EXP-20261202141110-43c264` | 1 needs_review，746,424 ms | 101,912 / 93,184 / 3,296 / 1,454，`$0.007133` exact | objective 100、judge 100，不计 strict pass |
| LONG-STRESS-01 run 2 | `EXP-20261203000732-1e922c` | 1 needs_review，748,184 ms | 135,577 / 125,440 / 3,195 / 1,264，`$0.007628` exact | objective 100、judge 100，不计 strict pass |
| Native 多样本 | `EXP-20261203002438-a3193a` | 3 passed / 4 failed / 2 needs_review | 28,421 / 0 / 9,562 / 0，`$0.0200007` derived | strict 3/9，resolved 3/7 |
| Desktop 多样本 | `EXP-20261203002824-abfd32` | 2 passed / 7 failed / 1 needs_review | 436,706 / 344,192 / 38,302 / 20,539，manifest 合计 `$0.075783` exact | strict 2/10，resolved 2/9 |
| Compaction baseline | `EXP-20261203003700-031f0d` | 0 passed / 5 failed / 1 needs_review | 1,096,634 / 571,904 / 39,003 / 26,362，`$0.207655` exact | 0/6 strict，28 compactions |
| Compaction target | `EXP-20261203004507-c70c43` | 0 passed / 4 failed / 2 needs_review | 980,306 / 491,904 / 39,207 / 28,059，`$0.196520` exact | 0/6 strict，33 compactions |
| LONG-TOOL-02 clean rerun | `EXP-20261203060855-74ea9a` | 1 needs_review | 65,118 / 58,752 / 1,911 / 425，`$0.004556` exact | objective 100，不计 strict pass |

两条长程 run 都真实执行四个 scrypt 阶段，共 1,600 轮，并由 stage 文件与 command verifier 复算。两条均为 `needs_review`，满足 600–900 秒轨迹要求，但没有满足严格通过。

受控压缩实验使用相同两题、三次重复和相同预算触发条件。paired bootstrap 使用 6 对样本、seed 42、2,000 次重采样。target − baseline 的输入 token 为 **-19,388（95% CI -52,854 到 +5,662）**，成本为 **-$0.001856（-$0.011690 到 +$0.004354）**，compactions 为 **+0.833（-0.833 到 +2.167）**，strict-pass difference 为 **0（0 到 0）**。压缩获得更多触发次数，但没有证明 token 或成功率收益。

诊断 Agent 预注册 6 个已知根因样本，5 个有效。原始标签下 primary-cause accuracy 为 **4/5 = 80%**，expected-cause-present 为 **5/5 = 100%**，误诊率为 **1/5 = 20%**，漏诊率为 **0**，证据引用有效性为 **25/25 = 100%**。`DIAG-KNOWN-06` 的原标签 environment 按 trace/manifest 合同修订为 grader，修订后 primary-cause accuracy 为 5/5。诊断 Agent 自主复跑为 0，人工 clean rerun 修正率为 1/1。

官方 Terminal-Bench 2.1 Codex 五题尝试 `EXP-20261203-TB21-CODEX5-01` 没有有效 reward。Harbor job `86049ea0-da75-4b95-833d-12c4459dc3d3` 的 5 个 trial 全部在 Codex 安装阶段遇到 setup timeout、apt 502 或网络连接错误，计 8 次 retry event。输入、输出、成本与 pass rate 均为 `null`，分类为 `blocked_by_external_service`。

89 个官方任务的镜像 metadata 已测得。压缩总量为 20.968 GB，五题校准投影解压为 76.999 GB，测量时本机剩余 34.05 GB。agent 与 verifier timeout 上限分别合计 42.208 和 41.433 小时。`89×1` 和 `89×5` 均判定为 `not_feasible_on_this_machine`，没有启动。

## 正式矩阵结论

### RQ1 操作账本

baseline 在 194 次副作用调用中有 11 次重复，ledger-off 在 212 次中有 17 次重复。逐 run 重复副作用率 **3.9% vs 4.7%**，配对差 **+0.9 pp（95% CI -1.7 到 +3.9 pp，n=30）**。区间跨 0，账本收益未得到证明，结论为**不确定**。

### RQ2 延迟工具目录

`tools-deferred` 平均输入 **59,278 tokens**，baseline **43,125**，配对差 **+16,154（95% CI +5,812 到 +26,944，n=30）**。配对通过率差 **-11.8 pp（95% CI -29.4 到 0.0 pp，n=17，excluded=13）**；成本增加 **$0.0028/run（95% CI +$0.0018 到 +$0.0038）**。输入 token 与成本增加且没有通过率收益，结论为**明确负结果**。

### RQ3 上下文压缩

`context-compact` 通过率 **95.8%**，baseline **86.4%**，配对差 **+11.8 pp（95% CI 0.0 到 +29.4 pp，n=17，excluded=13）**；平均输入 **40,598 vs 43,125 tokens**，配对差 **-2,526（95% CI -11,822 到 +6,130，n=30）**。120 runs 的真实压缩次数为 **0**，机制没有触发。正向点估计不能归因于上下文压缩，稳定因果收益**未得到证明**。

辅助实验 `EXP-20261202103904-a0377f` 在显式触发线修复后产生了 3 次和 5 次真实压缩，两题 objective score 均为 100，且均完整读取全文。这证实压缩触发链工作，不证明 token 节省或成功率收益。旧 v1 实验因 1-token 错误阈值无效。证据见 `docs/evidence/compaction-trigger-2026-12-02.md`。

### 失败分类

10 条失败中，8 条是 token 预算中止，1 条是 `LONG-TOOL-02` 在权限边界被连续拒绝后主动停止，1 条是 `LONG-PERM-01` 以 `run-agent exited 2` 结束。它们不能自动等同于模型能力失败。

## Terminal-Bench 2.1 Hearth pilot

### 官方流程主结果

Harbor job `888b9792-9e8b-4f4f-8e3c-14bb218dd936`：**8/10 reward 1**，Harbor exceptions **0**，输入 **2,647,554 tokens**，cached **2,415,360**，输出 **118,128**。根据 trial 文件计算，总墙钟 P50/P95 约为 **157.3s / 304.3s**，agent 执行 P50/P95 约为 **110.1s / 192.9s**。

`nginx-request-logging` 与 `password-recovery` 的失败原因是 verifier 依赖安装在网络阶段失败，不能当成模型答错。

| 指标 | official-flow 结果 |
| --- | --- |
| 成功率 | 8/10 = 80.0% |
| Wilson 95% | 49.0%–94.3% |
| 总墙钟 P50 / P95 | 157.3s / 304.3s |
| agent 执行 P50 / P95 | 110.1s / 192.9s |
| token / 题 | 264,755 input、241,536 cached、11,813 output |
| $/solved | 不可计算，Harbor 返回 `cost_usd=null` |
| 失败分类 | verifier 依赖安装网络错误 2/2 |

### 条件兼容复跑

Harbor job `a5b66709-9d98-46de-9c24-fcfe2de19935`：**2/2 reward 1**、exceptions **0**，额外输入 **330,609**、cached **297,728**、输出 **19,879**。`fix-git` 还使用过本地网络兼容任务副本。

因此可以写成 **official-flow 8/10，加 conditional compatibility rerun 后为 10/10 compatibility aggregate**。不能写成官方原样 Terminal-Bench 10/10 score。

## Codex 参考基线

官方流程参考运行在 Harbor 安装 NVM 时因 `raw.githubusercontent.com` 超时失败，属于基础设施异常，不能计分。

兼容性子集最终获得 **5/5 unique tasks reward 1、0 Harbor exceptions**。有效结果来自 job `5a9f9f86-8330-490d-a77c-1a916a585294`、`04e81ab6-1bc6-414d-99de-ecabc401a230` 和 `326020d2-c0f9-4446-8576-6c4c3599c0c1`。任务为 `fix-code-vulnerability`、`fix-git`、`git-leak-recovery`、`git-multibranch`、`log-summary-date-ranges`。有效 trial 合计 **1,053,054 input / 954,752 cached / 56,472 output tokens**，总墙钟 P50 **190.5s**、最大值 **316.2s**，Harbor `cost_usd=null`。

`fix-git` 的首个兼容 trial 因镜像环境没有 pytest 导致 verifier reward 0，属于 verifier 基础设施问题，已从参考能力分数排除。最终补跑保留官方两个 MD5 断言，移除仅用于 CTRF 报告的 pytest 依赖。全部参考值仍是**本地兼容子集**，不是官方原样 5 题 baseline。

## Eval 级 unknown 恢复

独立实验 `EXP-20261202095736-e6a1da` 对 `LONG-CODE-03`、`LONG-OPS-01`、`LONG-OPS-02` 各运行一次。3/3 运行都是 `unknown`，score 都是 null，3/3 都有 `dispatched` 账本事实和 `operation.unknown` trace event。实验状态为 `needs_review`，每条运行的 5 个基础证据文件齐全。

该实验用于验证“dispatch 已持久化后 `SIGKILL`”的 eval 级恢复链。它不计入 120 次消融矩阵，也不把 `unknown` 当失败或通过。完整 run/task ID 与复现条件见 `docs/evidence/recovery-unknown-2026-12-02.md`。

## 其他可引用证据

| 证据 | 结果 | 口径 |
| --- | --- | --- |
| Docker 沙箱真实容器 | **2/2 通过** | Windows 与 Linux CI 真实容器 |
| 操作账本 | **140 settled / 5 unknown** | OS 生产记录 |
| 崩溃恢复矩阵 | **8 个崩溃点 / 0 重复副作用** | 确定性故障注入 |
| Eval 级恢复 | **3/3 `unknown`** | 独立真实实验，3/3 dispatched evidence |
| 压缩触发辅助实验 | **3 + 5 次真实压缩** | v2 两题，objective 100/100，仅证明触发链 |
| 受控压缩收益 | **6 对，收益未证明** | baseline/target 均 0 strict pass，输入与成本区间跨 0 |
| 历史 Native smoke | **3/3 严格通过** | 三个单次 case，只作入口验收 |
| Native 同 provider 多样本 | **3/9 strict，3/7 resolved** | `EXP-20261203002438-a3193a`，九条真实 run |
| Desktop 多样本 | **2/10 strict，2/9 resolved** | `EXP-20261203002824-abfd32`，五题两重复 |
| 桌面 / CSV 交付验收 | **2/2 通过** | 历史单场景加确定性列结构、坏输入、重复交付和恢复测试 |
| 已知根因诊断 | **4/5 原始 accuracy，25/25 引用有效** | 5 个有效样本，1 个 unavailable，标签修订留档 |
| 600–900 秒真实轨迹 | **2 条 needs_review** | scrypt 四阶段真实计算，objective 和 judge 均 100 |
| 评测题量 | **71 道离线题，18 道长程题** | v2 catalog |
| 当前正式消融 | **120/120** | 4 变体 × 10 题 × 3 次 |
| Hearth Terminal-Bench 条件汇总 | **10/10 compatibility aggregate** | official 8/10 + 条件复跑 2/2 |
| Codex 参考兼容子集 | **5/5** | 本地镜像与条件的 5 个任务 |

## 尚未完成的评测与条件

- 作者评审 **0/30**、独立评审 **0/30**，数据库 `human_reviews=0`。reviewer κ、judge-human κ、false pass、false fail 均为 `blocked_by_human`。
- Terminal-Bench official `89×1` 与 `89×5` 已判定为 `not_feasible_on_this_machine`。更大的 Linux 主机与明确预算仍需用户提供。
- 官方原样 Codex 五题已尝试，但 5/5 trial 都受外部安装网络或 setup timeout 阻断，分类为 `blocked_by_external_service`。0 个有效 reward，不计算模型通过率。
- Native 已补齐同 provider 三题三重复，仍缺第二个 provider、跨模型与人工复核。九样本不能代表总体通过率。
- Desktop 已有五题两重复和确定性 Markdown/CSV 故障、重复交付与恢复测试，仍缺更大桌面应用矩阵和人工复核。
- 受控压缩只有 6 对样本，区间仍宽，严格通过仍为 0/6。不能将 token 点估计下降写成稳定收益。
- 诊断 Agent 只有 5 个有效已知根因样本，足以做 smoke evaluation，不足以形成总体准确率区间。
- 正式 registry 发布和三个外部 issue/PR 尚未执行，等待用户明确授权。
- 最终推送后的提交需在 GitHub Actions 对同一 SHA 取得连续三次 success。仓库文本不预写尚不存在的 run 链接。

## 表述边界

- 2026-12-02 矩阵代表当前代码；2026-12-01 矩阵只作历史对照。
- 单一网关、单一模型、单机、自建 10 题、3 次重复，不能外推为模型排名。
- `needs_review` 不计入 resolved 分母，也不能当严格通过。
- Terminal-Bench 结果只写 pilot subset 和 compatibility aggregate，不写官方全量 score。
- 没有人工复核就不得声称 judge 已校准。
