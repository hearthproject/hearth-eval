---
title: '独立 Native 真实评测证据（2026-12-02）'
---

# 独立 Native 真实评测证据（2026-12-02）

本文件记录 `/api/native/run` 对真实 OpenAI 兼容模型 provider 的端到端验收。provider 为 `llm-f9581747`（`DeepSeek Native 2026-12-02`），模型 `deepseek-v4.1-flash`，网关 `https://amr-link.open-design.ai/v1`，协议 `openai-responses`，provider 上限 40 步。每次运行均写入同一 `experiments` / `experiment_runs` 表、轨迹和五份 run evidence。

## 最终结果

| case | 版本 | Experiment | Run | 状态 | 分数 | duration | input / output | trace |
| --- | ---: | --- | --- | --- | ---: | ---: | ---: | --- |
| CODE-01 | 3 | `EXP-20261202120543-e92fef` | `6052e63f-6d65-4e46-b1d4-8b891cfc8e55` | passed | 100 | 16,745 ms | 3,408 / 1,626 | 11 steps, 4 tool calls, 0 errors |
| DOC-01 | 2 | `EXP-20261202120813-c4676c` | `19024f0b-01d9-441a-94b1-7eb674b12f47` | passed | 100 | 37,424 ms | 3,165 / 1,675 | 9 steps, 3 tool calls, 0 errors |
| CAL-02 | 1 | `EXP-20261202120858-6ac46e` | `5d4c2228-2c18-4a3e-b06d-edd7559271b4` | passed | 100 | 10,509 ms | 2,690 / 379 | 9 steps, 3 tool calls, 0 errors |

三个最终运行均严格 `passed`，不是 `needs_review`。每题的 `exists`、`substance`、`trajectory_gate` 和 `judge` 四项均为 100；Judge 使用同一真实 gateway 的独立评分调用。

## 产物哈希

| case | 产物 | bytes | SHA-256 |
| --- | --- | ---: | --- |
| CODE-01 | `patch.diff` | 318 | `B5421DA43E25EE220B7BE9AC11F9751E632F36C615749ED1A28BA1C73E794819` |
| DOC-01 | `minutes.md` | 3,469 | `4776213FED5D785185286D6E64557641C7B7FF4A71286915F3ED999993139686` |
| CAL-02 | `result.json` | 412 | `11A3EA6C6B307BC3FA28F1976ACA10B4DFF24747E0FAF4456CE992DBEE9B1AA4` |

产物目录分别位于：

- `D:\App\hearth-eval\.hearth\eval-artifacts\EXP-20261202120543-e92fef\CODE-01\llm-f9581747\r1`
- `D:\App\hearth-eval\.hearth\eval-artifacts\EXP-20261202120813-c4676c\DOC-01\llm-f9581747\r1`
- `D:\App\hearth-eval\.hearth\eval-artifacts\EXP-20261202120858-6ac46e\CAL-02\llm-f9581747\r1`

## 修复前无效或误判运行

Native 首次验收发现了 case 自身的两个契约问题：

- `EXP-20261202120158-e67a2a`：CODE-01 v1 的输入源码原本已是 `attempt <= maxRetries`，但要求改成 `< maxRetries`，语义与“maxRetries=2 时恰好 3 次尝试”冲突。
- `EXP-20261202120401-7998ea`：CODE-01 v2 的补丁语义正确，但 grader 要求删除行前恰好没有缩进，格式差异导致误判失败。
- `EXP-20261202120640-1f7b97`：DOC-01 v1 的正文完整且 Judge 100，但 grader 只接受固定标题 `## 决策` / `## 行动项`，不接受 `## 一、决策` / `## 二、行动项`。

CODE-01 已改为 v3：输入明确为漏掉一次尝试的 `< maxRetries`，删除行与新增行均用正则匹配，允许合法缩进和等价边界；DOC-01 已改为 v2：章节编号前缀与标题级别不再被当作内容错误固定。修复后的三个最终运行均通过。上述三个失败保留在数据库作为回归证据，不计入最终 Native 成功率。

## 结论边界

- 这是 3 个自建、单次运行的 Smoke/acceptance case，不是模型排名或全量 benchmark。
- Native Next 路径的真实 provider、产物、轨迹、Judge、SQLite 和 evidence 文件已端到端验证。
- Native 的正式多样本通过率、跨 provider 一致性、成本统计和人工复核仍未完成。
