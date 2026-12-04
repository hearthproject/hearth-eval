---
title: '外部 Agent 评测'
description: Codex / Claude Code Hook、批次提交与文本检查项评分。
---

# 外部 Agent 评测

“外部 Agent 评测”用于比较两个不接 Hearth 的编码 Agent：同一个任务、同一组文本检查项，各自提交一份 UTF-8 交付物，按最终回复是否包含指定文本评分。

## 批次与提交

1. 在 `/imported-evaluations` 填写任务说明与检查项；
2. 指定两个 Agent，创建自动评测批次；
3. 复制批次 ID 与提交凭证；
4. 每个 Agent 用独立槽位提交一份交付物；
5. 页面轮询批次，每收到一份交付物即显示分数。

检查项 `requiredText` 为 1–20 条不同字符串，每条最多 200 字符，等权；评分只看最终回复是否包含，不调用 LLM judge。原始回复不写入评测数据库。

### Codex Stop Hook 接入

```powershell
codex plugin marketplace add ./integrations/codex
codex plugin add hearth-eval@hearth-local
```

把 `codex-eval.json` 规则文件放到任务项目根目录：

```json
{
  "requiredText": ["已创建分支", "测试通过"],
  "port": 4318
}
```

在 Codex 的 Settings → Hooks 审阅并信任 Stop Hook。每轮结束时 Hook 从会话工作目录加载规则并记录评分；评分历史可在「外部 Agent 评测 → Codex 评分记录」查看。项目级旧 Hook 应先停用，避免一轮出现两次评分。

也可以在页面用自然语言描述目标，点击「用 Codex 生成 JSON」；Eval 调用本机已登录的 Codex CLI 生成配置预览，并列出无法用文本匹配验证的目标。

### Claude Code Hook 接入

```powershell
$evalRepo = 'D:\App\hearth-eval'
$env:HEARTH_EVAL_ID = '<评测 ID>'
$env:HEARTH_EVAL_TOKEN = '<提交凭证>'
$env:HEARTH_EVAL_SLOT = '1'
$env:HEARTH_EVAL_FILE = 'agent-a-report.md'
$env:HEARTH_EVAL_CLI = Join-Path $evalRepo 'scripts/hearth-eval.mjs'
claude --settings (Join-Path $evalRepo 'integrations/claude-code/settings.json')
```

Stop Hook 在回复完成时触发，找到指定文件后自动提交，以会话 ID 作为运行 ID。同一槽位相同提交可安全重试；改动后的交付物请在新批次评测。Windows 上示例 Hook 使用 Git Bash。

## 通用 CLI

```powershell
node (Join-Path $evalRepo 'scripts/hearth-eval.mjs') submit --slot 2 --file agent-b-report.md --run-id agent-b-run-001
```

默认提交到 `http://127.0.0.1:4318`，可用 `HEARTH_EVAL_URL` 指向 HTTPS 部署。`--metadata-file` / `HEARTH_EVAL_METADATA_FILE` 可附带 `durationMs`、`inputTokens`、`outputTokens` 与 `log`，只用于记录，不影响文本检查评分。

## 接口

| 方法 | 路径 | 用途 |
|---|---|---|
| `GET/POST` | `/api/imported-evaluations` | 列表 / 创建单次评测 |
| `POST` | `/api/imported-evaluations/batches` | 创建双 Agent 批次与提交凭证 |
| `GET` | `/api/codex/setup` | 返回填好绝对路径的 Hook 与规则示例 |
| `POST` | `/api/codex/generate-rules` | Codex CLI 生成规则预览 |
| `GET` | `/api/codex/scores` | Codex 评分记录 |
| `POST` | `/api/codex/score-turn` | Stop Hook 记录一轮评分 |

## 边界

- 评分是文本包含检查，不理解语义；目标需要语义判断时请使用交付验收的语义评审或模型评委；
- 批次凭证只授权向该批次提交，由创建响应一次性返回；
- 不做跨机器提交排队与多租户隔离。

