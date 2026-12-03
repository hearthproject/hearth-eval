---
title: 本机续测、证据归档与发布边界
description: 2026-12-03 新增长程、Native、桌面、压缩、诊断与 Terminal-Bench 尝试的真实结果，以及与正式 120-run 矩阵的关系。
outline: [2, 3]
---

# 本机续测、证据归档与发布边界

本报告记录 2026-12-03 在本机新增完成的评测。正式 2026-12-02 的 4 变体 × 10 题 × 3 次矩阵保持原样，本页所有实验均为独立 Experiment ID，不追加到旧矩阵，也不改动其逐 run 结果。

## 与已发布矩阵的关系

| 范围 | 状态 | 说明 |
| --- | --- | --- |
| 2026-12-02 正式 120-run 矩阵 | 已发布，冻结 | 四个实验 `EXP-20261202061911-c38199`、`-841f09`、`-08912f`、`-3b12aa` |
| 本轮长程、Native、桌面、压缩与诊断 | 新增独立实验 | 使用新 Experiment ID，成果按各自任务和样本计算 |
| Terminal-Bench 2.1 Codex 五题 | 新增官方原样尝试 | 五个 trial 均停在基础设施阶段，不能计分 |
| Terminal-Bench 2.1 89×1 | 可行性评估 | 镜像与超时估算判定本机不可执行，没有启动 89 题任务 |

本轮的逐 run 审计表位于 [`docs/evidence/on-machine-runs-2026-12-03.csv`](../evidence/on-machine-runs-2026-12-03.csv)。每一行保留 Experiment ID、Run ID、模型、provider、协议、沙箱、开始结束时间、token、成本、状态、unresolved、失败分类和证据路径。

## 运行条件

除特别注明外，Hearth 实验使用以下条件：

- 模型 `deepseek-v4.1-flash`。
- Provider `https://amr-link.open-design.ai/v1`。
- 协议 `openai-responses`。
- 沙箱 `docker`。
- 执行器 `hearth-os`。
- 运行模式 `offline`，自动重试关闭。
- 成本来自每条 run 的 artifact manifest。Native 实验使用 `pricing:deepseek-v4.1-flash` 和 manifest usage 计算派生成本。

## 结果总表

| 实验 | Experiment ID | 状态分布 | strict pass | resolved pass | 输入 / cached / 输出 / reasoning | 成本 | 分类 |
| --- | --- | --- | ---: | ---: | --- | ---: | --- |
| 长程轨迹 1 | `EXP-20261202141110-43c264` | 1 needs_review，同实验另有 1 个被排除的无效祖先 | 0/1 | 不适用，0 resolved | 101,912 / 93,184 / 3,296 / 1,454 | `$0.007133` exact | completed，unresolved_needs_review |
| 长程轨迹 2 | `EXP-20261203000732-1e922c` | 1 needs_review | 0/1 | 不适用，0 resolved | 135,577 / 125,440 / 3,195 / 1,264 | `$0.007628` exact | completed，unresolved_needs_review |
| Native 多样本 | `EXP-20261203002438-a3193a` | 3 passed / 4 failed / 2 needs_review | 3/9 = 33.33% | 3/7 = 42.86% | 28,421 / 0 / 9,562 / 0 | `$0.0200007` derived | completed，单 provider |
| 桌面多样本 | `EXP-20261203002824-abfd32` | 2 passed / 7 failed / 1 needs_review | 2/10 = 20.00% | 2/9 = 22.22% | 436,706 / 344,192 / 38,302 / 20,539 | 10 条 manifest 合计 `$0.075783` exact | completed |
| 受控压缩 baseline | `EXP-20261203003700-031f0d` | 0 passed / 5 failed / 1 needs_review | 0/6 = 0% | 0/5 = 0% | 1,096,634 / 571,904 / 39,003 / 26,362 | `$0.207655` exact | completed，负/不确定结果 |
| 受控压缩 target | `EXP-20261203004507-c70c43` | 0 passed / 4 failed / 2 needs_review | 0/6 = 0% | 0/4 = 0% | 980,306 / 491,904 / 39,207 / 28,059 | `$0.196520` exact | completed，负/不确定结果 |
| LONG-TOOL-02 clean rerun | `EXP-20261203060855-74ea9a` | 1 needs_review | 0/1 | 不适用 | 65,118 / 58,752 / 1,911 / 425 | `$0.004556` exact | completed，未计 strict pass |

Desktop 的实验 API 摘要显示 `$0.08`。十条 artifact manifest 的逐 run 精确值相加为 `$0.075783`。本报告采用逐 run manifest 合计，并保留 API 摘要差异供审计。

## 长程轨迹

两道 `LONG-STRESS-01` 都是真实四阶段计算任务。每阶段 400 轮 scrypt，共 1,600 轮。每阶段生成 stage 文件，`summarize.mjs` 汇总 elapsed time 与 digest，`verify.mjs` 校验真实计算结果。轨迹不是 sleep 或伪造的长耗时。

| Experiment ID | Run ID | 任务开始 | 任务结束 | Task duration | 四阶段计算 | Trace | 结果 | Token | 成本 |
| --- | --- | --- | --- | ---: | ---: | --- | --- | --- | ---: |
| `EXP-20261202141110-43c264` | `13fd997f-da62-4174-824c-af1ee635d3f2` | `2026-12-02T23:54:31.824Z` | `2026-12-03T00:06:58.248Z` | 746,424 ms | 692,830 ms | 17 steps / 19 tool calls / 0 errors | needs_review，objective 100，judge 100 | 101,912 / 3,296 | `$0.007133` |
| `EXP-20261203000732-1e922c` | `c6a1973e-a278-4303-ad31-f0751ffe4087` | `2026-12-03T00:07:32.926Z` | `2026-12-03T00:20:01.110Z` | 748,184 ms | 704,957 ms | 21 steps / 27 tool calls / 0 errors | needs_review，objective 100，judge 100 | 135,577 / 3,195 | `$0.007628` |

两条 run 同在 600–900 秒验收区间，但状态是 `needs_review`。它们不能计作 strict passed。第一次实验的早期 run `60c1c764-4c7f-42cd-b36c-3a8a82488da2` 在可用终态前中断，归档中只保留其关系说明，不把它并入结果或把缺失分写成 0。

## Native 同 provider 多样本

`EXP-20261203002438-a3193a` 对 `CODE-01`、`DOC-01`、`CAL-02` 各运行三次。九条 run 的严格结果为 **3 passed / 4 failed / 2 needs_review**。strict pass 为 **3/9 = 33.33%**，resolved pass 为 **3/7 = 42.86%**。这一结果说明旧的 3/3 单次 smoke 不能作为总体通过率。

| Case | 结果 |
| --- | --- |
| `CODE-01` | 2 failed，1 needs_review |
| `DOC-01` | 1 needs_review，2 failed |
| `CAL-02` | 3 passed |

逐 run ID、token 与派生成本均保留在 [CSV 证据](../evidence/on-machine-runs-2026-12-03.csv)。本轮只有 `Benchmark` provider marker 对应的一个真实 provider 和模型，没有第二个 provider，因此没有跨 provider 结论。

## 桌面多样本与确定性恢复测试

`EXP-20261203002824-abfd32` 对 `DESK-01` 至 `DESK-05` 各运行两次，严格结果为 **2 passed / 7 failed / 1 needs_review**。strict pass 为 **2/10 = 20%**，resolved pass 为 **2/9 = 22.22%**。`DESK-05@1` 与 `DESK-03@1` 通过。其余失败包含 tool-call、step、duration、safety 与 shared verification 门禁，不能统一归为模型答错。

新增确定性测试覆盖：

- Markdown 标题失败注入、一次修复与交付字节 SHA-256 核验。
- CSV 按列名读取重排列、缺列拒绝、损坏引号拒绝、重复订单清理与修复后再次验收。
- 完整请求重启后的幂等重放，验证不会重复执行交付。
- Markdown 失败一次后重试并通过，最终文件内容与证据哈希一致。

这些测试证明交付 Agent 的确定性控制面行为，不能替代十次真实模型 run 的结果。

## 受控压缩收益实验

两组实验使用相同 `LONG-COMPACT-01`、`LONG-COMPACT-02`，各 3 次重复，共 6 对。共同条件为 context window 32,768、max output 2,000、reserve 4,000、trigger 8,000、auto judge 开启、auto retry 关闭、串行执行。

| 指标 | baseline | compaction | target − baseline，95% CI |
| --- | ---: | ---: | --- |
| strict pass | 0/6 | 0/6 | 0，0 到 0 |
| resolved pass | 0/5 | 0/4 | 不能形成通过率收益 |
| input tokens | 1,096,634 | 980,306 | -19,388，-52,854 到 +5,662 |
| cached input | 571,904 | 491,904 | -13,333，-28,011 到 +2,773 |
| output tokens | 39,003 | 39,207 | +34，-3,122 到 +3,546 |
| reasoning tokens | 26,362 | 28,059 | +283，-2,648 到 +3,394 |
| total USD | `$0.207655` | `$0.196520` | -$0.001856，-$0.011690 到 +$0.004354 |
| compactions | 28 | 33 | +0.833，-0.833 到 +2.167 |
| protocol errors | 0 | 0 | 0 |
| token-budget failures | 5 | 2 | 描述性计数，不做未预注册检验 |

配对 bootstrap 使用 6 对样本、seed 42、2,000 次重采样和 95% percentile interval。输入 token 与成本区间都跨 0，严格通过没有增加。压缩产生了更多真实压缩，但没有证明 token 节省或成功率收益。小样本区间只适用于这 6 对任务，不能外推到总体。

## 诊断 Agent 已知根因多样性样本

预注册 6 个样本，5 个产生可用于指标的有效诊断，1 个因 Agent 在包含多 case 的源实验中选错目标而保留为 `unavailable`。

| 指标 | 结果 |
| --- | ---: |
| 有效覆盖率 | 5/6 = 83.33% |
| 预注册 primary cause accuracy | 4/5 = 80% |
| expected cause present accuracy | 5/5 = 100% |
| misdiagnosis rate | 1/5 = 20% |
| missed root cause rate | 0/5 = 0% |
| evidence citation validity | 25/25 = 100% |
| diagnosis-triggered reruns | 0 |
| 人工复跑修正率 | 1/1 = 100% |

关键 diagnosis ID：

| Sample | Diagnosis ID | Source Run ID | 结果 |
| --- | --- | --- | --- |
| `DIAG-KNOWN-02` | `e3ad4373-32af-4774-8427-048110fbb831` | `defb47ae-6597-47e5-9545-c0918438cac2` | primary cause 正确 |
| `DIAG-KNOWN-03` | `9685462b-19af-4be5-8fa5-fabf64b45d50` | `be49d464-ebe4-4d74-98dc-52d835186628` | primary cause 正确 |
| `DIAG-KNOWN-04` | `5e2ef302-7dd8-43c3-9bd1-f2a42c57d4c8` | `26a0c507-7fd8-4789-aac3-0c779b38977b` | primary cause 正确 |
| `DIAG-KNOWN-05` | `00b08893-2020-4bf9-983f-1b826bc00c8c` | `d215ed37-f9d4-4ddd-86bf-50261bc3cc53` | primary cause 正确 |
| `DIAG-KNOWN-06` | `6de03d7a-b37b-46c2-a57d-fef42f787f0d` | `d2652f18-efe4-4510-b3ea-d671293ab026` | 原标签 environment，修订为 grader 后判对 |
| `DIAG-KNOWN-01` | `d46fb5e0-2786-427a-b7ed-ba74377cea3d` | `62dee64a-c2c8-40d7-82c9-a6f06c5058e8` | 选错 case，不计入五样本指标 |

`DIAG-KNOWN-06` 的修订理由是失败 trace 使用 `maxToolCalls=16`，而 run manifest 和对照 run 使用 32。第 24 次调用没有超过 32 次合同，属于 grader/config boundary。原始预注册标签和各计算口径都保留，没有静默改写。

人工 clean rerun `EXP-20261203060855-74ea9a` / `a6056e66-7876-4e43-ac35-220d66c17e6c` 使用 `LONG-TOOL-02`，结果为 `needs_review`、objective 100。它证明同一目标可以干净复跑，不是诊断 Agent 自主触发的复跑，也不计 strict passed。

## Terminal-Bench 2.1 官方五题尝试

Experiment ID: `EXP-20261203-TB21-CODEX5-01`

Harbor job: `86049ea0-da75-4b95-833d-12c4459dc3d3`

运行条件为官方 `terminal-bench/terminal-bench-2-1` 数据集、五个 task、Codex installed agent、Docker、并发 1、1 次 attempt、最多 2 次重试、模型 `deepseek-v4.1-flash` 和 `openai-responses`。墙钟约 72 分 20 秒。

| 结果 | 数值 |
| --- | ---: |
| trial | 5 |
| valid reward | 0 |
| infrastructure error | 5 |
| retry events | 8 |
| pass rate | null |
| unresolved | 5 |
| input / output token | null / null |
| cost | null |

Trial IDs：

- `feb78bcb-cc37-4286-b581-e2df7deba832`，`AgentSetupTimeoutError`。
- `9afdb7a8-052f-4354-9f7f-e3246d8e9b0a`，`AgentSetupTimeoutError`。
- `ce452cc8-f534-45e0-859a-8c58eaab9aa3`，`AgentSetupTimeoutError`。
- `a8919131-c82f-471c-a3b3-991b6488623c`，`NonZeroAgentExitCodeError`，apt 502。
- `5ee3659f-5c71-4eee-bcac-90672e48ae3f`，`NetworkConnectionError`，apt 连接失败。

所有失败都发生在 agent execution 和 verifier 之前。分类为 `blocked_by_external_service`，不能把 0/5 写成模型通过率。完整 trial 日志、异常与脱敏 job 文件在 `official-codex-5-2026-12-03.zip`。

## Terminal-Bench 89 题本机可行性

官方 89 个 task 的唯一镜像 metadata 已全部测得。压缩镜像合计 **20.968 GB**。五个本地已测官方镜像的解压/压缩比为 **3.672**，保守投影 89 题为 **76.999 GB**。测量时 D 盘剩余 **34.05 GB**。

任务最大 agent timeout 合计 **42.208 小时**，最大 verifier timeout 合计 **41.433 小时**。还没有计入实际下载、重试和构建开销。结论：

- `89×1` 为 `not_feasible_on_this_machine`。
- `89×5` 为 `not_feasible_on_this_machine`。
- 本机没有启动 89 题实验，避免先耗尽磁盘再产生无效 queue。

证据见 [`terminal-bench-2-1-89-image-estimate-2026-12-03.json`](../evidence/terminal-bench-2-1-89-image-estimate-2026-12-03.json)。

## 脱敏证据归档

新增六个 ZIP：

| Archive | 内容 |
| --- | --- |
| `long-horizon-2026-12-03.zip` | 两条有效长程 run、experiment 摘要、关系元数据 |
| `native-repetition-2026-12-03.zip` | 九条 Native run、provider 与派生成本说明 |
| `desktop-repetition-2026-12-03.zip` | 十条桌面 run |
| `controlled-compaction-2026-12-03.zip` | 十二对侧 run 与 paired bootstrap 分析 |
| `diagnosis-known-root-2026-12-03.zip` | 六个诊断导出、预注册样本、标签修订与 clean rerun |
| `official-codex-5-2026-12-03.zip` | 五个 trial 的配置、结果、异常与必需日志，以及 89 题估算 |

每个归档有 README、inventory.csv 和 SHA-256SUMS。归档只包含脱敏文本证据，不含 `.hearth` 数据库、provider 配置、凭据、master key 或沙箱 metadata 目录。归档级大小与 SHA-256 见 [`archives/README.md`](../evidence/archives/README.md)。

独立解压验证结果：

- 六个 ZIP 的归档级哈希与归档 README 一致。
- 321 条内部 `SHA-256SUMS` 记录全部存在且匹配。
- 缺失、错配和非法哈希行均为 0。
- 321 个文本文件未命中预定义敏感模式。
- 长程归档只包含有效 run，排除祖先只存在于关系元数据。
- 长程实验摘要按实际 included run 重算，第一条为 101,912 input / `$0.007133`，缺失值没有用 0 填充。

## Definitively completed

- 2026-12-02 正式 120-run 矩阵的七个脱敏归档已复核，2,430 条内部哈希匹配，敏感模式 0 命中。
- 两条 600–900 秒的真实 scrypt 长程终态轨迹已完成并归档。
- Native 完成同 provider、三 case、三重复的九样本实验。
- Desktop 完成五 case、两重复的十样本实验。
- Markdown/CSV 列结构、缺列、坏引号、失败修复、重复交付和重启恢复测试已完成。
- 受控 baseline/compaction 六对实验与 paired bootstrap 已完成。
- 诊断 Agent 五有效样本、证据引用和标签修订分析已完成。
- 官方 Codex 五题尝试已完成基础设施错误留存。
- Terminal-Bench official 89 题的本机镜像、磁盘和时间可行性已完成评估。
- 本轮六个新实验归档已独立解压验证。

## Blocked by human

- 作者盲评：0/30。
- 独立评审：0/30。
- Judge 产物：30/30 已完成。
- reviewer κ、judge-human κ、false pass 与 false fail 因缺少两位人类评审不可计算。
- 正式 registry 发布需要用户明确授权。
- 三个外部 issue/PR 需要用户明确授权。

## Blocked by external service

- 官方 Codex 五题：Harbor 安装 Codex 依赖时遇到 setup timeout、apt 502 和网络连接错误，五个 trial 都没有进入 scoring。

## Not feasible on this machine

- Terminal-Bench official `89×1`。
- Terminal-Bench official `89×5`。
- 本机 16 GB 内存和约 34 GB 可用磁盘不足以承担保守投影 76.999 GB 的解压存储以及 40 小时量级的 timeout 上限。

## 表述边界

- `needs_review` 不是 failed，也不等于 strict passed。
- 缺失 token、成本和 reward 保持 `null` 或 `unavailable`。
- 派生成本只用于 Native，并明确使用 `pricing:deepseek-v4.1-flash`。
- 官方五题尝试、兼容子集与官方 89 题不可行性不能合并成官方 benchmark 分数。
- 本轮归档是脱敏证据归档，不代表每个原始二进制、数据库和未脱敏日志都已发布。
