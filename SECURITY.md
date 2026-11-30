# Security policy

更新：2026-11-30。

Hearth Eval 是本地评测工具，默认只监听 `127.0.0.1`，不暴露公网。它处理两类敏感数据：

1. 评测任务的输入与 golden artifacts；
2. 模型/工具的轨迹、token 与成本。

## 报告漏洞

不要开公开 issue。请把复现步骤、影响范围、版本与最小 PoC 发到仓库维护者的私密渠道（GitHub Security Advisory 或项目邮箱）。我们会在 7 天内确认，修复后公开致谢（除非你要求匿名）。

## 安全边界

- Eval server 不读取 OS SQLite；跨仓证据只经版本化 HTTP。
- 真实 provider key 只从环境变量读取，不写入报告、日志或 fixture。
- 导入的报告路径必须位于允许的 artifact 根目录；路径穿越按 400 拒绝。
- 评测运行默认 `offline`；真实模型 / 真实 Benchmark 需要显式配置 provider 与数据集，仓库不内置“真实跑分”开关。
- 报告必须带 `provenance`；`unknown` 条目不参与排序。
- 交付验收与诊断的变更接口只接受本机来源；交付验收拒绝覆盖已有文件与路径穿越。

## 已知限制

- 没有多租户隔离；单机单用户假设。
- 本地 artifact 目录的权限依赖操作系统账户，不是强制沙箱。
- 第三方 benchmark 导入只做 schema/路径校验，不执行其中的代码。
