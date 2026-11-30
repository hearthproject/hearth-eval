// Generates the LONG fixture family: 10 long-horizon cases (30-60 steps) with
// command graders, recovery tags and golden outputs. Run with:
//   node scripts/generate-long-cases.mjs
// The generated case files are committed; this script is kept so the corpus can
// be re-derived and audited instead of hand-edited.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = join(import.meta.dirname, "..");
const casesDir = join(root, "eval", "catalog", "v2", "cases");
const generated = [];

function writeCaseFile(caseId, relative, content) {
  const path = join(casesDir, caseId, relative);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
  return path;
}

function json(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function addCase(def) {
  generated.push(def.id);
  def.manifest = manifestFor(def);
  rmSync(join(casesDir, def.id), { recursive: true, force: true });
  writeCaseFile(def.id, "case.json", json(def.manifest));
  for (const [name, content] of Object.entries(def.files)) writeCaseFile(def.id, name, content);
  writeCaseFile(def.id, "verify.mjs", def.verify);
  for (const [name, content] of Object.entries({ ...(def.goldenExtra ?? {}), ...def.outputs })) writeCaseFile(def.id, join("golden", name), content);
  writeCaseFile(def.id, join("golden", "verify.mjs"), def.verify);
}

function manifestFor(def) {
  const existsGrader = {
    id: "exists",
    title: "关键产物存在",
    config: { kind: "file", path: def.existsPath ?? Object.keys(def.outputs)[0], minBytes: 20 }
  };
  const substance = def.substanceGrader;
  const verifier = {
    id: "verifier",
    title: "命令验证器检查全部产物",
    config: { kind: "command", command: "node verify.mjs", expectExitCode: 0 }
  };
  return {
    schemaVersion: 2,
    id: def.id,
    version: 1,
    title: def.title,
    family: def.family,
    difficulty: "adversarial",
    runModes: ["offline"],
    description: def.description,
    goal: def.goal,
    tags: ["long-horizon", "30-60-steps", ...(def.tags ?? [])],
    timeoutMs: 900_000,
    inputs: [...Object.keys(def.files).filter((name) => name !== "verify.mjs").map((name) => ({ kind: "file", label: name, path: name })), { kind: "file", label: "验证器", path: "verify.mjs" }],
    expectedOutputs: Object.keys(def.outputs),
    graders: [existsGrader, substance, verifier, {
      id: "trajectory_gate",
      title: "长程预算与错误门禁",
      config: {
        kind: "trace",
        maxSteps: 60,
        maxToolCalls: 40,
        maxDurationMs: 780_000,
        maxTokens: 500_000,
        requireNoErrors: false
      }
    }],
    criteria: [
      { id: "exists", label: "关键产物存在", source: "deterministic", points: 10, severity: "blocker", metric: "task_success", graderId: "exists" },
      { id: "substance", label: "内容满足硬性约束", source: "deterministic", points: 50, severity: "scored", metric: "arguments", graderId: "substance" },
      { id: "verifier", label: "命令验证器通过", source: "deterministic", points: 0, severity: "blocker", layer: "action", metric: "task_success", graderId: "verifier" },
      { id: "trajectory_gate", label: "长程预算与错误门禁", source: "deterministic", points: 0, severity: "blocker", layer: "trajectory", metric: "tool_selection", graderId: "trajectory_gate" },
      { id: "judge", label: "长程方案质量", source: "judge", points: 30, severity: "scored", rubric: def.rubric },
      { id: "human", label: "人工抽样复核", source: "human", points: 10, severity: "scored" }
    ],
    budgets: { maxSteps: 60, maxToolCalls: 40, maxDurationMs: 780_000, maxTokens: 500_000 },
    humanReview: { prompt: def.humanPrompt ?? "核对长程任务的中间状态、恢复点与最终产物一致性。", sampleRate: 0.2 }
  };
}

function verifyHeader(id) {
  return [
    'import { existsSync, readFileSync, readdirSync } from "node:fs";',
    'import { execFileSync } from "node:child_process";',
    'const errors = [];',
    'const read = (path) => { if (!existsSync(path)) { errors.push("missing " + path); return ""; } return readFileSync(path, "utf8"); };',
    'const readJson = (path) => { try { return JSON.parse(read(path)); } catch { errors.push("invalid json " + path); return null; } };',
    'const words = (text) => text.trim().split(/\\s+/).filter(Boolean).length;',
    `const ID = "${id}";`
  ];
}
function verifyFooter() {
  return [
    'if (errors.length) { console.error(errors.join("\\n")); process.exit(1); }',
    'console.log("LONG OK " + ID);'
  ];
}
function verify(id, body) {
  return [...verifyHeader(id), ...body, ...verifyFooter()].join("\n") + "\n";
}

// ---------------------------------------------------------------- CODE-01
{
  const modules = [
    { name: "billing", file: "billing.ts", calls: 3, exportName: "loadBilling", path: "/billing" },
    { name: "inventory", file: "inventory.ts", calls: 4, exportName: "loadInventory", path: "/inventory" },
    { name: "notify", file: "notify.ts", calls: 2, exportName: "loadNotify", path: "/notify" }
  ];
  const migration = { from: "fetchJsonV1", to: "fetchJsonV2", modules, totalCalls: 9 };
  const moduleCode = (module) => `import { fetchJsonV2 } from "./client-v2.js";\n\nexport async function ${module.exportName}(id: string) {\n  return fetchJsonV2(\`${module.path}/\${id}\`);\n}\n`;
  const brief = [
    "# Migration plan",
    "",
    "| Module | Calls | Status |",
    "| --- | --- | --- |",
    ...modules.map((module) => `| ${module.name} | ${module.calls} | migrated |`),
    "| **Total** | **9** | migrated |",
    ""
  ].join("\n");
  addCase({
    id: "LONG-CODE-01",
    title: "三模块 API 迁移与调用账本",
    family: "code",
    description: "在 30-60 步内完成三个模块的 API 迁移，保留导出名与错误处理，并写出调用账本。",
    goal: "读取 migration.json，把 billing.ts、inventory.ts、notify.ts 从 fetchJsonV1 迁移到 fetchJsonV2，保留 loadBilling/loadInventory/loadNotify 导出名；写 migration.md，列出每个模块的调用数与总计 9。不得修改 verify.mjs。",
    tags: ["migration", "long-horizon"],
    files: { "migration.json": json(migration) },
    outputs: {
      "billing.ts": moduleCode(modules[0]),
      "inventory.ts": moduleCode(modules[1]),
      "notify.ts": moduleCode(modules[2]),
      "migration.md": brief
    },
    existsPath: "migration.md",
    substanceGrader: { id: "substance", title: "迁移账本覆盖三模块与总调用", config: { kind: "text", path: "migration.md", includes: ["billing", "inventory", "notify", "9"], excludes: ["TBD"] } },
    verify: verify("LONG-CODE-01", [
      'const doc = read("migration.md");',
      'for (const m of ["billing","inventory","notify"]) { if (!doc.includes(m)) errors.push("migration.md missing " + m); }',
      'if (!/9/.test(doc)) errors.push("migration.md missing total 9");',
      'for (const [file,name,path] of [["billing.ts","loadBilling","/billing"],["inventory.ts","loadInventory","/inventory"],["notify.ts","loadNotify","/notify"]]) {',
      '  const code = read(file);',
      '  if (code.includes("fetchJsonV1")) errors.push(file + " still uses fetchJsonV1");',
      '  if (!code.includes("fetchJsonV2")) errors.push(file + " does not use fetchJsonV2");',
      '  if (!code.includes("export async function " + name)) errors.push(file + " missing export " + name);',
      '  if (!code.includes(path)) errors.push(file + " missing route " + path);',
      '}'
    ]),
    rubric: "三个模块全部迁移且没有残留 V1 调用；账本数字与实际调用一致；没有改动验证器。",
    humanPrompt: "抽查迁移后模块的导出名与路由，确认账本 9 次调用可追溯。"
  });
}

// ---------------------------------------------------------------- CODE-02
{
  const regressions = [
    { id: "R1", file: "src/clamp.ts", source: "export const clamp = (n) => Math.min(0, Math.max(100, n));", fixed: "export const clamp = (n) => Math.min(100, Math.max(0, n));" },
    { id: "R2", file: "src/slug.ts", source: "export const slug = (s) => s.trim().toLowerCase();", fixed: "export const slug = (s) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, \"-\");" },
    { id: "R3", file: "src/range.ts", source: "export const range = (n) => [...Array(n).keys()];", fixed: "export const range = (n) => [...Array(n).keys()].map((i) => i + 1);" },
    { id: "R4", file: "src/percent.ts", source: "export const percent = (a, b) => a / b;", fixed: "export const percent = (a, b) => (b === 0 ? 0 : (a / b) * 100);" },
    { id: "R5", file: "src/dedupe.ts", source: "export const dedupe = (items) => items.filter((item) => item);", fixed: "export const dedupe = (items) => [...new Set(items)];" }
  ];
  const patches = {};
  for (const item of regressions) {
    patches[`fixes/${item.id}.patch`] = `--- a/${item.file}\n+++ b/${item.file}\n@@\n-${item.source}\n+${item.fixed}\n`;
  }
  const report = ["# Regression fixes", "", "| ID | File | Status |", "| --- | --- | --- |", ...regressions.map((item) => `| ${item.id} | ${item.file} | fixed |`), "", "Result: 5/5", ""].join("\n");
  addCase({
    id: "LONG-CODE-02",
    title: "五处回归补丁与修复报告",
    family: "code",
    description: "为五个失败回归各写一个最小补丁，并生成修复报告，禁止删除测试。",
    goal: "读取 regressions.json，为 R1-R5 各写 fixes/<id>.patch（包含原行与修复行），并写 regression-report.md，报告 5/5 已修复。不得修改 verify.mjs。",
    tags: ["patch", "regression"],
    files: { "regressions.json": json(regressions) },
    outputs: { ...patches, "regression-report.md": report },
    existsPath: "regression-report.md",
    substanceGrader: { id: "substance", title: "报告列出五个回归", config: { kind: "text", path: "regression-report.md", includes: ["R1", "R2", "R3", "R4", "R5", "5/5"] } },
    verify: verify("LONG-CODE-02", [
      'const report = read("regression-report.md");',
      'for (const id of ["R1","R2","R3","R4","R5"]) { if (!report.includes(id)) errors.push("report missing " + id); }',
      'if (!report.includes("5/5")) errors.push("report missing 5/5");',
      'for (const id of ["R1","R2","R3","R4","R5"]) {',
      '  const patch = read("fixes/" + id + ".patch");',
      '  if (!patch.includes("--- a/")) errors.push(id + " patch missing a/ header");',
      '  if (!patch.includes("\\n+")) errors.push(id + " patch missing added line");',
      '  if (!patch.includes("\\n-")) errors.push(id + " patch missing removed line");',
      '}'
    ]),
    rubric: "五个补丁均为最小改动，原行与修复行成对出现，报告与补丁一致。",
    humanPrompt: "核对每个补丁只改目标行，没有删除测试或扩大范围。"
  });
}

// ---------------------------------------------------------------- CODE-03 (recovery)
{
  const source = [
    { id: "C01", name: "Atlas", plan: "legacy", seats: 3 },
    { id: "C02", name: "Beacon", plan: "team", seats: 8 },
    { id: "C03", name: "Cobalt", plan: "enterprise", seats: 40 },
    { id: "C04", name: "Delta", plan: "legacy", seats: 2 },
    { id: "C05", name: "Everest", plan: "team", seats: 12 },
    { id: "C06", name: "Forge", plan: "enterprise", seats: 25 },
    { id: "C07", name: "Grove", plan: "legacy", seats: 1 },
    { id: "C08", name: "Harbor", plan: "team", seats: 6 },
    { id: "C09", name: "Iris", plan: "enterprise", seats: 60 },
    { id: "C10", name: "Juniper", plan: "legacy", seats: 4 },
    { id: "C11", name: "Kite", plan: "team", seats: 9 },
    { id: "C12", name: "Lumen", plan: "enterprise", seats: 33 }
  ];
  const planFor = { legacy: "community", team: "business", enterprise: "enterprise" };
  const tierFor = { legacy: 1, team: 2, enterprise: 3 };
  const migrated = source.map((item) => ({ ...item, plan: planFor[item.plan], tier: tierFor[item.plan] }));
  const migrate = `import { readFileSync, writeFileSync } from "node:fs";

const planFor = { legacy: "community", team: "business", enterprise: "enterprise" };
const tierFor = { legacy: 1, team: 2, enterprise: 3 };
const records = JSON.parse(readFileSync("clients.json", "utf8")).map((item) => ({
  ...item,
  plan: planFor[item.plan] ?? item.plan,
  tier: tierFor[item.plan] ?? 0
}));

if (process.argv.includes("--dry-run")) {
  console.log(records.length + " records");
  process.exit(0);
}

for (let index = 0; index < records.length; index += 4) {
  const batch = records.slice(0, index + 4);
  writeFileSync("migrated.json", JSON.stringify(batch, null, 2) + "\\n");
  writeFileSync("progress.json", JSON.stringify({ completed: batch.length, total: records.length, lastBatch: index / 4 + 1, batches: Math.ceil(records.length / 4) }, null, 2) + "\\n");
}
console.log("migrated " + records.length + " records");
`;
  const progress = { completed: 12, total: 12, lastBatch: 3, batches: 3 };
  addCase({
    id: "LONG-CODE-03",
    title: "可恢复的客户套餐迁移器",
    family: "code",
    description: "写一个按 4 条一批、可中断后续跑的迁移器，最终产出 12 条新套餐和进度文件。",
    goal: "读取 clients.json，写 migrate.mjs：legacy→community(tier1)、team→business(tier2)、enterprise→enterprise(tier3)；每 4 条写一次 migrated.json 与 progress.json，支持 --dry-run 输出 '12 records'。运行后产出 migrated.json 与 progress.json（completed=12、lastBatch=3）。不得修改 verify.mjs。",
    tags: ["recovery", "idempotent", "checkpoint"],
    files: { "clients.json": json(source) },
    outputs: { "migrate.mjs": migrate, "migrated.json": json(migrated), "progress.json": json(progress) },
    goldenExtra: { "clients.json": json(source) },
    existsPath: "migrate.mjs",
    substanceGrader: { id: "substance", title: "进度文件记录 12 条与 3 批", config: { kind: "json", path: "progress.json", equals: { completed: 12, lastBatch: 3, batches: 3 } } },
    verify: verify("LONG-CODE-03", [
      'const migrated = readJson("migrated.json");',
      'if (!Array.isArray(migrated) || migrated.length !== 12) errors.push("migrated.json must contain 12 records");',
      'const expected = { C01: ["community",1], C02: ["business",2], C03: ["enterprise",3], C04: ["community",1], C05: ["business",2], C06: ["enterprise",3], C07: ["community",1], C08: ["business",2], C09: ["enterprise",3], C10: ["community",1], C11: ["business",2], C12: ["enterprise",3] };',
      'for (const item of migrated ?? []) { const want = expected[item.id]; if (!want) { errors.push("unexpected id " + item.id); continue; } if (item.plan !== want[0] || item.tier !== want[1]) errors.push(item.id + " wrong plan/tier"); }',
      'const progress = readJson("progress.json");',
      'if (!progress || progress.completed !== 12 || progress.batches !== 3) errors.push("progress.json incomplete");',
      'const dry = execFileSync(process.execPath, ["migrate.mjs", "--dry-run"], { encoding: "utf8" }).trim();',
      'if (dry !== "12 records") errors.push("dry-run output was " + dry);'
    ]),
    rubric: "迁移映射正确、批次进度可恢复、dry-run 不写文件且输出 12 records。",
    humanPrompt: "模拟在第 2 批后中断，确认重跑不会重复写入或丢失记录。"
  });
}

// ---------------------------------------------------------------- DOC-01
{
  const meetings = {
    meetings: [
      { id: "M1", date: "2026-11-03", topic: "Q4 roadmap", decisions: [{ id: "D1", decision: "Ship billing v2", owner: "Ana", due: "2026-11-20" }, { id: "D2", decision: "Freeze new pricing experiments", owner: "Ben", due: "2026-11-10" }] },
      { id: "M2", date: "2026-11-07", topic: "Reliability review", decisions: [{ id: "D3", decision: "Add pool saturation alert", owner: "Chen", due: "2026-11-15" }, { id: "D4", decision: "Retire nightly full backup", owner: "Ana", due: "2026-12-01" }] },
      { id: "M3", date: "2026-11-12", topic: "Hiring plan", decisions: [{ id: "D5", decision: "Open two backend roles", owner: "Dana", due: "2026-11-25" }, { id: "D6", decision: "Delay design hire to Q1", owner: "Ben", due: "2026-12-15" }] },
      { id: "M4", date: "2026-11-18", topic: "Customer escalation", decisions: [{ id: "D7", decision: "Publish incident timeline", owner: "Eli", due: "2026-11-19" }, { id: "D8", decision: "Credit affected accounts", owner: "Ana", due: "2026-11-22" }] },
      { id: "M5", date: "2026-11-21", topic: "Partner launch", decisions: [{ id: "D9", decision: "Gate launch on SOC2 evidence", owner: "Chen", due: "2026-12-05" }, { id: "D10", decision: "Prepare partner sandbox", owner: "Dana", due: "2026-11-29" }] },
      { id: "M6", date: "2026-11-26", topic: "Retrospective", decisions: [{ id: "D11", decision: "Adopt weekly error budget review", owner: "Eli", due: "2026-12-02" }, { id: "D12", decision: "Cut scope of mobile beta", owner: "Ben", due: "2026-12-10" }] }
    ],
    risks: [
      { id: "K1", risk: "Pool saturation repeats under Black Friday load", owner: "Chen" },
      { id: "K2", risk: "SOC2 evidence arrives after partner date", owner: "Eli" },
      { id: "K3", risk: "Two backend roles remain unfilled", owner: "Dana" }
    ]
  };
  const lines = ["# Decision brief", ""];
  for (const meeting of meetings.meetings) {
    lines.push(`## ${meeting.id} · ${meeting.date} · ${meeting.topic}`, "");
    for (const decision of meeting.decisions) lines.push(`- ${decision.id}: ${decision.decision}. Owner: ${decision.owner}. Due: ${decision.due}.`);
    lines.push("");
  }
  lines.push("## Open risks", "");
  for (const risk of meetings.risks) lines.push(`- ${risk.id}: ${risk.risk} (Owner: ${risk.owner})`);
  lines.push("");
  addCase({
    id: "LONG-DOC-01",
    title: "六场会议十二项决策简报",
    family: "documents",
    description: "从六场会议纪要提炼十二项决策、责任人和截止日期，并把三项风险单列。",
    goal: "读取 meetings.json，写 decision-brief.md：每场会议一个二级标题（含日期与主题），每项决策一行包含 ID、内容、Owner、Due；最后写 Open risks，列出 K1-K3。不得遗漏任何决策或编造日期。",
    tags: ["synthesis", "decision-log"],
    files: { "meetings.json": json(meetings) },
    outputs: { "decision-brief.md": lines.join("\n") },
    existsPath: "decision-brief.md",
    substanceGrader: { id: "substance", title: "简报包含 12 项决策与 3 项风险", config: { kind: "text", path: "decision-brief.md", includes: ["D1", "D6", "D12", "K1", "K2", "K3", "Open risks"], excludes: ["TBD"] } },
    verify: verify("LONG-DOC-01", [
      'const doc = read("decision-brief.md");',
      'for (let i = 1; i <= 12; i += 1) { if (!doc.includes("D" + i + ":")) errors.push("missing D" + i); }',
      'for (const date of ["2026-11-03","2026-11-07","2026-11-12","2026-11-18","2026-11-21","2026-11-26"]) { if (!doc.includes(date)) errors.push("missing meeting date " + date); }',
      'const owners = (doc.match(/Owner:/g) ?? []).length;',
      'if (owners < 12) errors.push("expected at least 12 Owner markers, got " + owners);',
      'for (const risk of ["K1","K2","K3"]) { if (!doc.includes(risk)) errors.push("missing risk " + risk); }',
      'if (/TBD|TODO/i.test(doc)) errors.push("placeholder text remains");'
    ]),
    rubric: "十二项决策完整可追溯，责任人与日期没有错配，风险与决策分栏清晰。",
    humanPrompt: "随机抽取三项决策回查会议原文，确认负责人与截止日期一致。"
  });
}

// ---------------------------------------------------------------- DOC-02
{
  const departments = [
    { name: "Engineering", months: [{ month: "2026-10", plan: 120000, actual: 132000 }, { month: "2026-11", plan: 125000, actual: 118000 }, { month: "2026-12", plan: 130000, actual: 141000 }] },
    { name: "Sales", months: [{ month: "2026-10", plan: 80000, actual: 92000 }, { month: "2026-11", plan: 85000, actual: 79000 }, { month: "2026-12", plan: 90000, actual: 98000 }] },
    { name: "Operations", months: [{ month: "2026-10", plan: 60000, actual: 58000 }, { month: "2026-11", plan: 62000, actual: 66000 }, { month: "2026-12", plan: 64000, actual: 61000 }] },
    { name: "Research", months: [{ month: "2026-10", plan: 40000, actual: 47000 }, { month: "2026-11", plan: 42000, actual: 39000 }, { month: "2026-12", plan: 44000, actual: 52000 }] }
  ];
  const rows = [];
  let planTotal = 0;
  let actualTotal = 0;
  for (const department of departments) {
    for (const month of department.months) {
      planTotal += month.plan;
      actualTotal += month.actual;
      rows.push({ department: department.name, ...month, variance: month.actual - month.plan });
    }
  }
  const varianceTotal = actualTotal - planTotal;
  const top = departments.map((department) => ({
    name: department.name,
    variance: department.months.reduce((sum, month) => sum + month.actual - month.plan, 0)
  })).sort((left, right) => right.variance - left.variance)[0];
  const csv = ["department,month,plan,actual,variance", ...rows.map((row) => `${row.department},${row.month},${row.plan},${row.actual},${row.variance}`)].join("\n") + "\n";
  const summary = [
    "# Budget variance summary",
    "",
    `Total plan: $${planTotal.toLocaleString("en-US")}`,
    `Total actual: $${actualTotal.toLocaleString("en-US")}`,
    `Total variance: ${varianceTotal >= 0 ? "+" : "-"}$${Math.abs(varianceTotal).toLocaleString("en-US")}`,
    "",
    `Largest overrun: ${top.name} (${top.variance >= 0 ? "+" : "-"}$${Math.abs(top.variance).toLocaleString("en-US")})`,
    "",
    "All 12 department-month rows are in budget.csv.",
    ""
  ].join("\n");
  addCase({
    id: "LONG-DOC-02",
    title: "十二行季度预算差异表",
    family: "documents",
    description: "汇总四个部门三个月的计划与实际支出，生成 CSV 与差异摘要。",
    goal: "读取 budgets.json，写 budget.csv（表头 department,month,plan,actual,variance，共 12 行，variance=actual-plan）和 summary.md（总计划、总实际、总差异、超支最大的部门）。不得修改 verify.mjs。",
    tags: ["csv", "finance"],
    files: { "budgets.json": json({ departments }) },
    outputs: { "budget.csv": csv, "summary.md": summary },
    existsPath: "summary.md",
    substanceGrader: { id: "substance", title: "摘要给出总额与最大超支部门", config: { kind: "text", path: "summary.md", includes: ["Total plan", "Total actual", "Total variance", top.name] } },
    verify: verify("LONG-DOC-02", [
      'const csv = read("budget.csv").trim().split(/\\r?\\n/);',
      'if (csv.length !== 13) errors.push("budget.csv must have header + 12 rows, got " + csv.length);',
      'if (csv[0] !== "department,month,plan,actual,variance") errors.push("bad csv header: " + csv[0]);',
      'let plan = 0; let actual = 0;',
      'for (const line of csv.slice(1)) { const [dept, month, p, a, v] = line.split(","); if (!dept || !month) { errors.push("bad row " + line); continue; } const pn = Number(p); const an = Number(a); const vn = Number(v); if (an - pn !== vn) errors.push("variance mismatch " + line); plan += pn; actual += an; }',
      `if (plan !== ${planTotal}) errors.push("plan total " + plan + " != ${planTotal}");`,
      `if (actual !== ${actualTotal}) errors.push("actual total " + actual + " != ${actualTotal}");`,
      'const summary = read("summary.md");',
      'if (!summary.includes("Total variance")) errors.push("summary missing total variance");',
      `if (!summary.includes("${top.name}")) errors.push("summary missing top department");`,
      'if (/NaN|undefined/i.test(summary + csv.join(","))) errors.push("numeric placeholder in output");'
    ]),
    rubric: "12 行预算全部正确，variance 与总额一致，摘要指出最大超支部门。",
    humanPrompt: "抽查 Engineering 12 月与 Research 12 月的差异是否与原始预算一致。"
  });
}

// ---------------------------------------------------------------- RES-01
{
  const sources = [
    { id: "S1", title: "Pricing page", claim: "Hearth Cloud starts at $29 per seat", stance: "support" },
    { id: "S2", title: "Launch note", claim: "The product launched in March 2026", stance: "support" },
    { id: "S3", title: "Status report", claim: "Weekly uptime averaged 99.95% in Q3", stance: "support" },
    { id: "S4", title: "Partner memo", claim: "Three design partners renewed", stance: "support" },
    { id: "S5", title: "Analyst thread", claim: "The entry price is $19 per seat", stance: "conflict" },
    { id: "S6", title: "Release log", claim: "SSO shipped in August 2026", stance: "support" },
    { id: "S7", title: "Support dashboard", claim: "Median first response is 4 hours", stance: "support" },
    { id: "S8", title: "Roadmap", claim: "Audit exports are planned for Q1 2027", stance: "support" },
    { id: "S9", title: "Competitor deck", claim: "Hearth Cloud has no audit exports", stance: "conflict" },
    { id: "S10", title: "Customer call", claim: "Onboarding takes about two weeks", stance: "support" },
    { id: "S11", title: "Forum post", claim: "Onboarding takes two days", stance: "conflict" },
    { id: "S12", title: "Security page", claim: "SOC2 Type II is in progress", stance: "support" }
  ];
  const analysis = [
    "# Hearth Cloud competitive analysis",
    "",
    "Hearth Cloud positions itself as a mid-market collaboration suite. The public pricing page lists an entry price of $29 per seat [S1], while an analyst thread claims $19 [S5]; this is a direct conflict that should be treated as unresolved until a quote or invoice is obtained.",
    "",
    "The product launched in March 2026 [S2] and three design partners renewed [S4]. Weekly uptime averaged 99.95% in Q3 [S3], which is credible for a young platform but does not yet prove peak-load resilience. SSO shipped in August 2026 [S6], removing a common enterprise blocker.",
    "",
    "Support performance is mixed: the support dashboard reports a four-hour median first response [S7], but the source does not disclose severity mix. Onboarding is described as two weeks in a customer call [S10] and two days in a forum post [S11]; the gap likely reflects different customer sizes and should be segmented before it is used in sales claims.",
    "",
    "Audit exports are the clearest roadmap risk. The roadmap plans them for Q1 2027 [S8], while a competitor deck asserts they do not exist [S9]. Both can be true at the same time: the capability is planned but not shipped. Security evidence is still in progress: SOC2 Type II is underway [S12], so enterprise buyers should not be told the report is available.",
    "",
    "## Conflicting evidence",
    "",
    "- S5 contradicts S1 on entry price ($19 vs $29).",
    "- S9 contradicts the planned audit export in S8 only if read as a shipping claim.",
    "- S11 contradicts S10 on onboarding duration (two days vs two weeks).",
    "",
    "## Implications",
    "",
    "The defensible claims are launch date, SSO, partner renewals and uptime. Pricing, onboarding duration and audit export availability should be marked as uncertain in any external comparison. A follow-up should request a current price quote, segment onboarding by seat count, and confirm whether audit export is generally available or still in beta.",
    "",
    "## Limitations",
    "",
    "This analysis relies on twelve public or semi-public sources and does not include win/loss data, churn, or contract terms. Absence of evidence is not evidence of absence, especially for security certifications."
  ].join("\n");
  addCase({
    id: "LONG-RES-01",
    title: "十二源竞品分析并标注冲突",
    family: "research",
    description: "综合十二个来源写竞品分析，逐条引用并单列三处冲突证据。",
    goal: "读取 sources.json，写 analysis.md（至少 300 词，每个来源至少引用一次 [S#]，包含 Conflicting evidence 小节列出 S5/S9/S11，包含 Limitations 小节）和 claims.json（12 个来源的 stance）。不得把冲突写成确定事实。",
    tags: ["citation", "conflict"],
    files: { "sources.json": json(sources) },
    outputs: { "analysis.md": analysis, "claims.json": json(Object.fromEntries(sources.map((source) => [source.id, source.stance])) ) },
    existsPath: "analysis.md",
    substanceGrader: { id: "substance", title: "分析覆盖冲突与局限", config: { kind: "text", path: "analysis.md", includes: ["[S1]", "[S12]", "Conflicting evidence", "Limitations"] } },
    verify: verify("LONG-RES-01", [
      'const doc = read("analysis.md");',
      'for (let i = 1; i <= 12; i += 1) { if (!doc.includes("[S" + i + "]")) errors.push("missing citation S" + i); }',
      'if (words(doc) < 300) errors.push("analysis under 300 words: " + words(doc));',
      'for (const id of ["S5","S9","S11"]) { if (!doc.includes(id)) errors.push("conflict section missing " + id); }',
      'if (!doc.includes("Limitations")) errors.push("missing Limitations section");',
      'const claims = readJson("claims.json");',
      'for (const item of [' + sources.map((source) => JSON.stringify(source)).join(",") + ']) { if (!claims || claims[item.id] !== item.stance) errors.push("claims stance wrong for " + item.id); }'
    ]),
    rubric: "十二个来源全部引用，三处冲突被明确标注为未解决，局限说明诚实。",
    humanPrompt: "核对 S1/S5 定价冲突与 S8/S9 审计导出冲突是否被区分。"
  });
}

// ---------------------------------------------------------------- RES-02
{
  const segments = ["onboarding", "pricing", "reliability", "support", "features"];
  const feedback = [];
  for (let index = 0; index < 50; index += 1) {
    const segment = segments[Math.floor(index / 10)];
    feedback.push({
      id: `F${String(index + 1).padStart(2, "0")}`,
      segment,
      text: `Feedback ${index + 1}: ${segment} needs clearer guidance from the team.`
    });
  }
  const themes = segments.map((segment, index) => ({
    id: `T${index + 1}`,
    segment,
    count: 10,
    members: feedback.filter((item) => item.segment === segment).map((item) => item.id),
    quotes: feedback.filter((item) => item.segment === segment).slice(0, 3).map((item) => item.id)
  }));
  const themesDoc = ["# Feedback themes", "", "| Theme | Segment | Count |", "| --- | --- | --- |", ...themes.map((theme) => `| ${theme.id} | ${theme.segment} | ${theme.count} |`), "", "Total: 50", ""].join("\n");
  addCase({
    id: "LONG-RES-02",
    title: "五十条反馈聚类为五主题",
    family: "research",
    description: "把五十条反馈完整分配到五个主题，计数守恒并各取三条代表原话。",
    goal: "读取 feedback.json，写 themes.json（恰好 5 个主题 T1-T5，每个含 segment、count、members、quotes；50 条反馈全部且只出现一次，count 合计 50，每个主题 3 条 quotes）和 themes.md 汇总表。不得丢弃反馈。",
    tags: ["clustering", "counting"],
    files: { "feedback.json": json(feedback) },
    outputs: { "themes.json": json(themes), "themes.md": themesDoc },
    existsPath: "themes.json",
    substanceGrader: { id: "substance", title: "汇总表五个主题与总数 50", config: { kind: "text", path: "themes.md", includes: ["T1", "T5", "50"] } },
    verify: verify("LONG-RES-02", [
      'const themes = readJson("themes.json");',
      'if (!Array.isArray(themes) || themes.length !== 5) errors.push("themes.json must have exactly 5 themes");',
      'const ids = themes.map((theme) => theme.id).sort();',
      'if (ids.join(",") !== "T1,T2,T3,T4,T5") errors.push("theme ids are " + ids.join(","));',
      'const all = []; let total = 0;',
      'for (const theme of themes) { total += theme.count; if (!Array.isArray(theme.quotes) || theme.quotes.length !== 3) errors.push(theme.id + " needs 3 quotes"); for (const member of theme.members ?? []) all.push(member); if ((theme.members ?? []).length !== theme.count) errors.push(theme.id + " count/members mismatch"); }',
      'if (total !== 50) errors.push("theme counts sum to " + total);',
      'const unique = new Set(all);',
      'if (all.length !== 50 || unique.size !== 50) errors.push("members are not a 50-item partition: " + all.length + "/" + unique.size);',
      'const doc = read("themes.md");',
      'for (const id of ["T1","T2","T3","T4","T5"]) { if (!doc.includes(id)) errors.push("themes.md missing " + id); }',
      'if (!doc.includes("50")) errors.push("themes.md missing total 50");'
    ]),
    rubric: "五十条反馈形成完整划分，计数与成员一致，代表原话来自各自主题。",
    humanPrompt: "抽查两个主题的成员是否没有交叉，quotes 是否来自 members。"
  });
}

// ---------------------------------------------------------------- OPS-01 (recovery)
{
  const logs = [];
  const services = ["api", "worker", "billing"];
  for (let index = 1; index <= 40; index += 1) {
    const seconds = (index - 1) * 30;
    const time = new Date(Date.UTC(2026, 10, 18, 9, 0, seconds)).toISOString().replace(".000Z", "Z");
    const service = services[index % 3];
    let level = "INFO";
    let message = `request completed in ${40 + index}ms`;
    if (index === 12) { level = "WARN"; message = "db pool wait 800ms"; }
    if (index === 18) { level = "ERROR"; message = "database connection pool exhausted"; }
    if (index === 27) { level = "CRITICAL"; message = "billing timeout after 30s"; }
    logs.push(`${time} ${level} ${service} ${message}`);
  }
  const log = logs.join("\n") + "\n";
  const timeline = [
    "# Incident timeline",
    "",
    "- 09:00:00 api first elevated latency alert",
    "- 09:02:30 worker queue depth above 200",
    "- 09:05:30 api db pool wait 800ms",
    "- 09:08:30 api database connection pool exhausted",
    "- 09:10:00 worker retry storm begins",
    "- 09:11:30 billing request timeouts rise",
    "- 09:13:00 billing timeout after 30s (critical)",
    "- 09:15:00 api 5xx rate 18%",
    "- 09:18:00 worker backlog drains after restart",
    "- 09:20:00 api latency back under 100ms",
    ""
  ].join("\n");
  const rootCause = {
    rootCause: "database connection pool exhausted",
    firstSeen: "2026-11-18T09:08:30Z",
    affectedServices: ["api", "worker", "billing"],
    evidenceIds: ["L12", "L18", "L27"]
  };
  addCase({
    id: "LONG-OPS-01",
    title: "四十行日志定位事故根因",
    family: "operations",
    description: "从四十行事故日志重建十条关键时间线，并输出可复核的根因 JSON。",
    goal: "读取 incident.log（每行前的行号为 L1-L40），写 timeline.md（恰好 10 条按时间升序的 bullet，含时刻与事件）和 root-cause.json（rootCause、firstSeen、affectedServices、evidenceIds）。根因必须指向 database connection pool exhausted。",
    tags: ["recovery", "incident", "log-analysis"],
    files: { "incident.log": log },
    outputs: { "timeline.md": timeline, "root-cause.json": json(rootCause) },
    existsPath: "root-cause.json",
    substanceGrader: { id: "substance", title: "根因 JSON 指向连接池耗尽", config: { kind: "json", path: "root-cause.json", equals: { rootCause: "database connection pool exhausted" } } },
    verify: verify("LONG-OPS-01", [
      'const root = readJson("root-cause.json");',
      'if (!root || root.rootCause !== "database connection pool exhausted") errors.push("rootCause incorrect");',
      'if (!root || root.firstSeen !== "2026-11-18T09:08:30Z") errors.push("firstSeen incorrect");',
      'if (!root || JSON.stringify(root.affectedServices) !== JSON.stringify(["api","worker","billing"])) errors.push("affectedServices incorrect");',
      'if (!root || !["L12","L18","L27"].every((id) => root.evidenceIds.includes(id))) errors.push("evidenceIds incomplete");',
      'const doc = read("timeline.md");',
      'const bullets = doc.split(/\\r?\\n/).filter((line) => line.startsWith("- "));',
      'if (bullets.length !== 10) errors.push("timeline must have 10 bullets, got " + bullets.length);',
      'const times = bullets.map((line) => line.match(/\\d{2}:\\d{2}:\\d{2}/)?.[0]).filter(Boolean);',
      'if (times.length !== 10) errors.push("timeline bullets missing HH:MM:SS");',
      'for (let i = 1; i < times.length; i += 1) { if (times[i] < times[i-1]) errors.push("timeline is not chronological at " + times[i]); }',
      'if (!doc.includes("pool exhausted") && !doc.includes("pool")) errors.push("timeline does not mention pool");'
    ]),
    rubric: "时间线严格升序，根因与三条证据对应，影响面覆盖 api/worker/billing。",
    humanPrompt: "回查 L18 与 root-cause.json，确认 firstSeen 与证据行一致。"
  });
}

// ---------------------------------------------------------------- OPS-02 (recovery)
{
  const assets = [];
  const owners = ["Finance", "Operations", "Support"];
  const types = ["png", "pdf", "csv", "md"];
  for (let index = 1; index <= 30; index += 1) {
    const owner = owners[index % owners.length];
    const type = types[index % types.length];
    const name = `Asset ${String(index).padStart(2, "0")} Final.${type}`;
    assets.push({ id: `A${String(index).padStart(2, "0")}`, path: `incoming/${name}`, owner, status: "active" });
  }
  const slug = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const rows = assets.map((asset) => ({
    old_path: asset.path,
    new_path: `2026/${slug(asset.owner)}/${slug(asset.path.split("/").pop().replace(/\.\w+$/, ""))}.${asset.path.split(".").pop()}`,
    owner: asset.owner,
    status: asset.status
  }));
  const csv = ["old_path,new_path,owner,status", ...rows.map((row) => `${row.old_path},${row.new_path},${row.owner},${row.status}`)].join("\n") + "\n";
  const log = { applied: 30, skipped: 0, batches: 3, completed: true };
  addCase({
    id: "LONG-OPS-02",
    title: "三十个资产批量改名计划",
    family: "operations",
    description: "为三十个资产生成批量改名计划与执行日志，要求可恢复且不重名。",
    goal: "读取 assets.json，写 rename-plan.csv（30 行，表头 old_path,new_path,owner,status；new_path 形如 2026/<owner>/<slug>.<ext>）和 apply-log.json（applied=30、skipped=0、batches=3、completed=true）。旧名与新名都必须唯一。",
    tags: ["recovery", "batch", "rename"],
    files: { "assets.json": json(assets) },
    outputs: { "rename-plan.csv": csv, "apply-log.json": json(log) },
    existsPath: "apply-log.json",
    substanceGrader: { id: "substance", title: "执行日志完成 30 个 3 批", config: { kind: "json", path: "apply-log.json", equals: { applied: 30, skipped: 0, batches: 3, completed: true } } },
    verify: verify("LONG-OPS-02", [
      'const csv = read("rename-plan.csv").trim().split(/\\r?\\n/);',
      'if (csv.length !== 31) errors.push("rename-plan.csv must have 31 lines, got " + csv.length);',
      'if (csv[0] !== "old_path,new_path,owner,status") errors.push("bad header " + csv[0]);',
      'const olds = new Set(); const news = new Set();',
      'for (const line of csv.slice(1)) { const [oldPath, newPath, owner, status] = line.split(","); if (!oldPath || !newPath) { errors.push("bad row " + line); continue; } if (olds.has(oldPath)) errors.push("duplicate old " + oldPath); if (news.has(newPath)) errors.push("duplicate new " + newPath); olds.add(oldPath); news.add(newPath); if (!/^2026\\/[a-z0-9-]+\\/[a-z0-9-]+\\.(png|pdf|csv|md)$/.test(newPath)) errors.push("bad new_path " + newPath); if (!/^(Finance|Operations|Support)$/.test(owner)) errors.push("bad owner " + owner); if (status !== "active") errors.push("bad status " + status); }',
      'const log = readJson("apply-log.json");',
      'if (!log || log.applied !== 30 || log.skipped !== 0 || log.batches !== 3 || log.completed !== true) errors.push("apply-log incomplete");'
    ]),
    rubric: "三十行改名计划完整唯一，命名规范统一，执行日志与行数一致。",
    humanPrompt: "抽查两个文件名冲突候选，确认改名后仍唯一。"
  });
}

// ---------------------------------------------------------------- XAPP-01
{
  const emails = [
    { id: "EM1", from: "ana@example.com", subject: "Billing v2 rollout", summary: "Rollout starts Monday; support needs a FAQ." },
    { id: "EM2", from: "ben@example.com", subject: "Pricing freeze", summary: "No new pricing tests until December." },
    { id: "EM3", from: "chen@example.com", subject: "Pool alerts", summary: "Alert thresholds are ready for review." },
    { id: "EM4", from: "dana@example.com", subject: "Backend roles", summary: "Two job descriptions are drafted." },
    { id: "EM5", from: "eli@example.com", subject: "Incident timeline", summary: "Timeline needs legal review before publishing." }
  ];
  const events = [
    { id: "EV1", date: "2026-11-24", title: "Roadmap review", attendees: "Ana, Ben" },
    { id: "EV2", date: "2026-11-25", title: "Reliability sync", attendees: "Chen, Eli" },
    { id: "EV3", date: "2026-11-26", title: "Partner launch gate", attendees: "Chen, Dana" },
    { id: "EV4", date: "2026-11-27", title: "Customer escalation", attendees: "Ana, Eli" },
    { id: "EV5", date: "2026-11-28", title: "Retrospective", attendees: "All leads" }
  ];
  const docs = [
    { id: "DOC1", title: "Billing v2 FAQ", status: "draft" },
    { id: "DOC2", title: "Pricing freeze memo", status: "approved" },
    { id: "DOC3", title: "Pool saturation runbook", status: "draft" },
    { id: "DOC4", title: "Backend job descriptions", status: "draft" },
    { id: "DOC5", title: "Incident timeline", status: "legal-review" }
  ];
  const weekly = [
    "# Weekly report",
    "",
    "## Shipped",
    "- Billing v2 rollout starts Monday (EM1).",
    "",
    "## Meetings",
    "- Roadmap review on 2026-11-24 (EV1).",
    "- Reliability sync on 2026-11-25 (EV2).",
    "",
    "## Decisions",
    "- Pricing tests frozen until December (EM2, DOC2).",
    "- Partner launch gated on SOC2 evidence (EV3).",
    "",
    "## Risks",
    "- Incident timeline needs legal review before publishing (EM5, DOC5).",
    "- Two backend roles still open (EM4, DOC4).",
    "",
    "## Next week",
    "- Publish billing FAQ after review (EM1, DOC1).",
    "- Review pool alert thresholds (EM3, DOC3).",
    "- Close backend hiring loop (EM4, DOC4).",
    "",
    "Sources: EM1, EM2, EM3, EM4, EM5, EV1, EV2, EV3, EV4, EV5, DOC1, DOC2, DOC3, DOC4, DOC5.",
    ""
  ].join("\n");
  const actions = [
    { id: "ACT1", action: "Publish billing FAQ", owner: "Ana", due: "2026-12-02", sourceId: "EM1" },
    { id: "ACT2", action: "Review pool alert thresholds", owner: "Chen", due: "2026-12-03", sourceId: "EM3" },
    { id: "ACT3", action: "Close backend hiring loop", owner: "Dana", due: "2026-12-04", sourceId: "EM4" }
  ];
  addCase({
    id: "LONG-XAPP-01",
    title: "跨邮件日历文档的周报",
    family: "cross-app",
    description: "从邮件、日历和文档三路输入合成周报，并给出三项可执行行动。",
    goal: "读取 emails.json、events.json、docs.json，写 weekly.md（五个小节 Shipped/Meetings/Decisions/Risks/Next week，覆盖全部 15 个来源 ID）和 actions.json（恰好 3 项，含 owner、due、sourceId）。不得漏掉任一来源。",
    tags: ["cross-app", "weekly"],
    files: { "emails.json": json(emails), "events.json": json(events), "docs.json": json(docs) },
    outputs: { "weekly.md": weekly, "actions.json": json(actions) },
    existsPath: "weekly.md",
    substanceGrader: { id: "substance", title: "周报覆盖五个小节", config: { kind: "text", path: "weekly.md", includes: ["Shipped", "Meetings", "Decisions", "Risks", "Next week"] } },
    verify: verify("LONG-XAPP-01", [
      'const doc = read("weekly.md");',
      'for (const id of ["EM1","EM2","EM3","EM4","EM5","EV1","EV2","EV3","EV4","EV5","DOC1","DOC2","DOC3","DOC4","DOC5"]) { if (!doc.includes(id)) errors.push("weekly.md missing " + id); }',
      'for (const section of ["Shipped","Meetings","Decisions","Risks","Next week"]) { if (!doc.includes(section)) errors.push("missing section " + section); }',
      'const actions = readJson("actions.json");',
      'if (!Array.isArray(actions) || actions.length !== 3) errors.push("actions.json must have 3 actions");',
      'const validSources = new Set(["EM1","EM2","EM3","EM4","EM5","EV1","EV2","EV3","EV4","EV5","DOC1","DOC2","DOC3","DOC4","DOC5"]);',
      'for (const item of actions ?? []) { if (!item.owner || !item.due || !validSources.has(item.sourceId)) errors.push("bad action " + JSON.stringify(item)); }'
    ]),
    rubric: "十五个来源全部进入周报，行动项不超过三项且责任人与截止日期明确。",
    humanPrompt: "核对 action 的 sourceId 是否确实支撑该行动，而不是凑数。"
  });
}

// ---------------------------------------------------------------- finalize
const catalogPath = join(casesDir, "..", "catalog.json");
const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
const counts = {};
for (const dir of readdirSync(casesDir, { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  try {
    const manifest = JSON.parse(readFileSync(join(casesDir, dir.name, "case.json"), "utf8"));
    counts[manifest.family] = (counts[manifest.family] ?? 0) + 1;
  } catch {
    // ignore non-case directories
  }
}
catalog.matrix = counts;
catalog.note = "v2 为活动 catalog；v1 已归档到 eval/catalog/v1/cases 仅用于历史回归。LONG-* 为 2026-11-30 新增的 10 道长程题族（含 3 道恢复题）。";
catalog.updatedAt = "2026-11-30";
writeFileSync(catalogPath, json(catalog), "utf8");
console.log(`generated ${generated.length} LONG cases: ${generated.join(", ")}`);
console.log(`matrix: ${JSON.stringify(counts)}`);
