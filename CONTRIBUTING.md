# Contributing to Hearth Eval

更新：2026-12-04。文档站：<https://hearthproject.github.io/hearth-eval/>。默认直接在 `main` 上小步提交；每个提交必须可独立回滚。

## 本地门禁

```bash
npm ci
npm run lint
npm run knip
npm run typecheck
npm test
npm run test:web
npm run eval:holdout:check
npm run eval:cli -- validate --repo . --json
npm run pack:check
npm run audit:artifacts
npm run docs:build
```

当前全量单测与 `npm run test:web` 均通过；具体文件与用例数随代码变化，以命令输出为准。

## 新增 case

1. 在 `eval/catalog/v2/cases/<ID>/` 放 `case.json`、`input.json`、`golden/`；
2. `case.json` 必须 schema v2，包含 `family`、`runModes`、`graders`、`criteria`、`budgets`；
3. 每个 deterministic grader 必须能对 golden 通过；
4. 更新 `eval/catalog/v2/catalog.json` 的 family 计数；
5. 跑 `npx tsx packages/eval-cli/src/index.ts validate --repo . --json`，必须 `ok: true`。

禁止把未验证的 candidate 直接放进 catalog。失败挖掘的候选带 `status: candidate`，人工确认后才迁移。

## 证据与数字

- 通过率必须带分母与区间；小样本标 `low_sample`；
- A/B 结论只在配对 bootstrap 区间不跨 0 时给 `better/worse`；
- `synthetic` 与 `real` 必须显式标注，不能混排；
- 没有真实跑分时写 `real_run_pending`，不要编造。

## 文档更新

改功能、命令、路由、环境变量或题库数量时，同步更新 README 与 `docs/` 对应页面；新增页面由 `docs/.vitepress/sidebar.mts` 自动收录，重跑侧栏生成脚本后检查构建。文档中的数字必须有代码或运行记录支撑，不能把 fixture 写成真实跑分。

## 代码边界

- `packages/eval-core` 不依赖 server/web；
- `apps/eval-server` 只做 HTTP/编排/存储；
- `apps/eval-web` 不直接读 SQLite；
- 单文件目标 < 1500 行；新增拆分优先按领域，不按技术层。


