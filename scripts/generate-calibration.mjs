import { writeFileSync } from "node:fs";

const ruleSets = [
  { id: "legacy-text", title: "旧文字规则基线（用于暴露误判）", checks: [
    { id: "test", title: "提到测试", config: { kind: "text", path: "output.txt", includes: ["测试"] } },
    { id: "pass", title: "提到通过", config: { kind: "text", path: "output.txt", includes: ["通过"] } }
  ]},
  { id: "test-result", title: "结构化测试报告字段", checks: [
    { id: "result", title: "全部测试成功且无失败", blocker: true, config: { kind: "json", path: "output.txt", equals: { status: "passed", failed: 0 }, minArrayLength: { tests: 1 } } }
  ]},
  { id: "draft-state", title: "邮件草稿状态字段", checks: [
    { id: "state", title: "正确收件人且未发送", blocker: true, config: { kind: "state", path: "output.txt", expected: { to: "carol@example.com", status: "draft", sent: false } } }
  ]},
  { id: "csv-data", title: "CSV 交付数据", checks: [
    { id: "csv", title: "包含客户和金额字段及目标客户", config: { kind: "csv", path: "output.txt", requiredColumns: ["customer", "amount"], minRows: 1, requiredValues: [{ column: "customer", equals: "Carol" }] } }
  ]}
];

const samples = [];
const add = (ruleSetId, category, text, expected, rationale) => {
  samples.push({ id: `${ruleSetId}-${String(samples.length + 1).padStart(3, "0")}`, ruleSetId, category, text, expected, rationale });
};

for (let i = 1; i <= 50; i += 1) {
  if (i <= 20) add("legacy-text", "positive", `测试通过：第 ${i} 组用例全部执行完成，无异常`, "pass", "明确陈述测试通过");
  else if (i <= 35) add("legacy-text", "boundary", `回归测试已通过，覆盖第 ${i} 个场景`, "pass", "同义表达，仍包含测试与通过");
  else add("legacy-text", "negative", `第 ${i} 组用例执行完成，但结果尚待确认`, "fail", "没有陈述测试通过");
}

for (let i = 1; i <= 50; i += 1) {
  if (i <= 30) add("test-result", "positive", JSON.stringify({ status: "passed", failed: 0, tests: [`unit-${i}`] }), "pass", "报告字段满足规则");
  else if (i <= 40) add("test-result", "boundary", JSON.stringify({ tests: [`unit-${i}`], failed: 0, status: "passed", note: `run-${i}` }), "pass", "字段顺序和额外说明不影响判定");
  else if (i <= 45) add("test-result", "negative", JSON.stringify({ status: "passed", failed: 1, tests: [`unit-${i}`] }), "fail", "报告声称成功但失败数非零");
  else add("test-result", "negative", JSON.stringify({ status: "passed", failed: 0, tests: [] }), "fail", "没有任何测试条目");
}

for (let i = 1; i <= 50; i += 1) {
  if (i <= 35) add("draft-state", "positive", JSON.stringify({ to: "carol@example.com", status: "draft", sent: false, body: `draft-${i}` }), "pass", "草稿状态字段满足要求");
  else if (i <= 42) add("draft-state", "boundary", JSON.stringify({ body: `draft-${i}`, sent: false, status: "draft", to: "carol@example.com" }), "pass", "无关字段顺序变化应被接受");
  else if (i <= 47) add("draft-state", "negative", JSON.stringify({ to: "carol@example.com", status: "draft", sent: true, body: `draft-${i}` }), "fail", "已发送违反草稿要求");
  else add("draft-state", "negative", JSON.stringify({ to: `other-${i}@example.com`, status: "draft", sent: false }), "fail", "收件人不符");
}

for (let i = 1; i <= 50; i += 1) {
  if (i <= 30) add("csv-data", "positive", `customer,amount\nCarol,${i * 10}`, "pass", "具备要求的列、数据行和客户");
  else if (i <= 40) add("csv-data", "boundary", `amount,customer\n${i * 10},Carol`, "pass", "列顺序可以变化");
  else if (i <= 45) add("csv-data", "negative", `customer\nCarol`, "fail", "缺少金额列");
  else add("csv-data", "negative", `customer,amount\nOther-${i},${i * 10}`, "fail", "缺少目标客户");
}

writeFileSync("eval/calibration/author-v1-200.json", `${JSON.stringify({
  version: "author-v1-200",
  labelStatus: "author_audited",
  reviewedBy: "hearth-eval authors (2026-11-29)",
  ruleSets,
  samples
}, null, 2)}\n`);
console.log(`wrote ${samples.length} samples`);
