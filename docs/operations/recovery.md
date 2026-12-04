---
title: 备份与恢复
description: 评测数据库、产物根、场景报告与配置的备份和恢复顺序。
---

# 备份与恢复

评测台的数据分成三块：SQLite 主库、产物目录和场景报告目录。只备份数据库不足以恢复一次实验。

## 需要备份的内容

| 路径 | 内容 | 是否必需 |
|---|---|---|
| `.hearth/eval/eval.sqlite` | 实验、run、trial、评分、复核、Benchmark 元数据 | 是 |
| `.hearth/eval-artifacts/` | 运行产物与预览文件 | 是，缺失会导致产物预览失败 |
| `eval/scenario-runs/` | 导入的场景报告与证据 | 需要保留历史时备份 |
| `.env` 与系统配置导出 | 端口、评委、存储路径 | 建议 |

## 恢复顺序

1. 停止 `npm run dev`。
2. 恢复 SQLite 文件与 `eval-artifacts/`，保持相对路径不变。
3. 如备份了 `eval/scenario-runs/`，恢复到同一位置。
4. 启动服务，确认 `GET /api/health` 与 `/api/system` 返回正常。
5. 抽查一条历史 run 的产物和一条已导入场景批次。

## 注意

- 数据库与产物根必须来自同一时间点。只恢复数据库会让 run 指向不存在的产物。
- 不要直接编辑 SQLite；需要修正时走控制台或 API。
- 评测配置中的 API Key 只保存在服务端，导出配置时确认是否包含密钥。
