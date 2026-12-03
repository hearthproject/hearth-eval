---
title: 独立 LLM 评测
description: 不接 Hearth，直接用 OpenAI 兼容模型运行单个 case。
---

# 独立 LLM 评测

`/native.html` 是评测台之外的轻量入口：不依赖 Hearth 主服务，配置一个 OpenAI 兼容模型后直接运行单个 case，并复用同一套 catalog、grader、评分与 SQLite。

## 使用

```powershell
cd D:\App\hearth-eval
npm ci
npm run dev
```

打开 <http://127.0.0.1:5175/native.html>：

1. 填写模型名称、API 地址、API Key，点击测试连接并保存为 provider；
2. 从下拉选择 case；
3. 点击运行，等待同步返回状态、得分、逐项 grader 与轨迹。

内置 DeepSeek、OpenAI、通义千问预设，也可选择“自定义”。provider 配置保存在 `.hearth/eval/providers.json`，密钥只留在服务端。

## 评分

原生运行复用 `packages/eval-core` 的 60/30/10、独立门禁与八项指标；需要 judge 时使用“系统 → LLM 状态与模型评委”的独立评委配置，不读取 Hearth 聊天模型。未配置评委时，judge 项进入人工复核。

## 接口

| 方法 | 路径 | 用途 |
|---|---|---|
| `GET/POST` | `/api/providers` | provider 列表 / 新增 |
| `POST` | `/api/providers/test` | 连接测试 |
| `GET` | `/api/native/system` | 引擎、provider、executor 与 catalog 状态 |
| `GET` | `/api/native/cases` | 可用 case（含 family 计数与 hasJudge） |
| `POST` | `/api/native/run` | 同步运行单题 |
| `GET` | `/api/native/runs`、`/api/native/experiments/:id` | 原生运行记录 |

## 边界

- 单题同步执行，不进入多 case 实验编排，也没有自动重试与并发控制；
- 只调用声明为 OpenAI 兼容的 endpoint，不读取其他本地应用密钥；
- 2026-12-02 历史 smoke 中，`CODE-01@3`、`DOC-01@2`、`CAL-02@1` 三次均严格通过，证据见 [`docs/evidence/native-evaluation-2026-12-02.md`](../evidence/native-evaluation-2026-12-02.md)。这些单次 case 只作入口验收。
- 2026-12-03 的同 provider 多样本 `EXP-20261203002438-a3193a` 对三个 case 各重复三次，结果为 **3 passed / 4 failed / 2 needs_review**。strict pass 为 **3/9 = 33.33%**，resolved pass 为 **3/7 = 42.86%**。`CODE-01` 为 2 failed / 1 needs_review，`DOC-01` 为 1 needs_review / 2 failed，`CAL-02` 为 3 passed。
- 这些 run 使用 `deepseek-v4.1-flash` 与 `https://amr-link.open-design.ai/v1`。Harbor 没有为 Native 聚合成本，manifest usage 经 `pricing:deepseek-v4.1-flash` 计算的派生总成本为 **$0.0200007**。
- 当前只有一个真实 provider marker，没有第二个 provider，也没有跨 provider 或跨模型结论。逐 run ID 与证据路径见 [`on-machine-runs-2026-12-03.csv`](../evidence/on-machine-runs-2026-12-03.csv)。
- 原生运行记录与普通实验共用 `experiments` / `experiment_runs` 表，通过引擎前缀区分。
