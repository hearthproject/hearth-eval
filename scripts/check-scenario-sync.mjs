#!/usr/bin/env node
/** Verify that the Eval fixture and current documentation match the OS scenario manifest. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

function optionValue(argv, name) {
  const index = argv.indexOf(name);
  if (index === -1) return undefined;
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} requires a repository path`);
  return value;
}

function readManifest(path, label) {
  let value;
  try {
    value = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`Unable to read ${label} manifest at ${path}: ${error instanceof Error ? error.message : error}`);
  }
  if (!Array.isArray(value.scenarios)) throw new Error(`${label} manifest must contain a scenarios array`);
  return value;
}

function indexScenarios(manifest, label, issues) {
  const byId = new Map();
  manifest.scenarios.forEach((scenario, index) => {
    if (!scenario || typeof scenario !== "object") {
      issues.push(`${label} scenario at index ${index} must be an object`);
      return;
    }
    if (typeof scenario.id !== "string" || scenario.id.length === 0) {
      issues.push(`${label} scenario at index ${index} has no valid id`);
      return;
    }
    if (byId.has(scenario.id)) issues.push(`${label} manifest contains duplicate id ${scenario.id}`);
    if (scenario.priority !== "P0" && scenario.priority !== "P1") {
      issues.push(`${label} scenario ${scenario.id} has invalid priority ${String(scenario.priority)}`);
    }
    if (!Number.isInteger(scenario.repeat) || scenario.repeat <= 0) {
      issues.push(`${label} scenario ${scenario.id} has invalid repeat ${String(scenario.repeat)}`);
    }
    byId.set(scenario.id, scenario);
  });
  return byId;
}

function scenarioFacts(scenarios) {
  return {
    count: scenarios.length,
    p0: scenarios.filter((scenario) => scenario.priority === "P0").length,
    p1: scenarios.filter((scenario) => scenario.priority === "P1").length,
    runs: scenarios.reduce((total, scenario) => total + scenario.repeat, 0)
  };
}

function requireFacts(file, expectations, issues) {
  const path = resolve(ROOT, file);
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    issues.push(`Unable to read ${file}: ${error instanceof Error ? error.message : error}`);
    return;
  }
  for (const expected of expectations) {
    if (!text.includes(expected)) issues.push(`${file} does not contain current fact: ${expected}`);
  }
}

const issues = [];
try {
  const cliRepo = optionValue(process.argv.slice(2), "--os-repo");
  const osRoot = resolve(cliRepo ?? process.env.HEARTH_OS_REPO ?? resolve(ROOT, "..", "hearth-os"));
  const osManifest = readManifest(resolve(osRoot, "scenarios", "manifest.json"), "Hearth OS");
  const evalManifest = readManifest(resolve(ROOT, "eval", "fixtures", "scenarios.manifest.json"), "Hearth Eval");
  const osScenarios = indexScenarios(osManifest, "Hearth OS", issues);
  const evalScenarios = indexScenarios(evalManifest, "Hearth Eval", issues);
  const facts = scenarioFacts(osManifest.scenarios);

  if (facts.count !== 24 || facts.p0 !== 14 || facts.p1 !== 10 || facts.runs !== 72) {
    issues.push(
      `Hearth OS active scenario totals must be 24/14/10/72, found ${facts.count}/${facts.p0}/${facts.p1}/${facts.runs}`
    );
  }

  for (const [id, osScenario] of osScenarios) {
    const evalScenario = evalScenarios.get(id);
    if (!evalScenario) {
      issues.push(`Eval fixture is missing OS scenario ${id}`);
      continue;
    }
    if (evalScenario.priority !== osScenario.priority) {
      issues.push(`Scenario ${id} priority mismatch: OS ${osScenario.priority}, Eval ${String(evalScenario.priority)}`);
    }
    if (evalScenario.repeat !== osScenario.repeat) {
      issues.push(`Scenario ${id} repeat mismatch: OS ${osScenario.repeat}, Eval ${String(evalScenario.repeat)}`);
    }
  }
  for (const id of evalScenarios.keys()) {
    if (!osScenarios.has(id)) issues.push(`Eval fixture contains scenario absent from OS manifest: ${id}`);
  }

  requireFacts(
    "README.md",
    [
      `${facts.count} 个白盒场景（共 ${facts.runs} 次运行`,
      `scenarios-${facts.count}`,
      `${facts.count} 个本地场景（P0 ${facts.p0} / P1 ${facts.p1}，共 ${facts.runs} 次运行）`,
      `${facts.count} 个场景：P0 ${facts.p0} 个、P1 ${facts.p1} 个，共 ${facts.runs} 次运行`,
      "6 个随 Hearth OS 功能下线而退役的场景",
      `${facts.count} 个白盒场景`
    ],
    issues
  );
  requireFacts(
    "eval/README.md",
    [
      `定义 ${facts.count} 个本地可重复场景`,
      `P0 ${facts.p0} 个、P1 ${facts.p1} 个`,
      `共 ${facts.runs} 次运行`,
      "随 Hearth OS 功能下线而退役的 6 个场景",
      "2026-11-27 在本地隔离环境运行完整场景包，25 个场景共 75 次运行全部通过"
    ],
    issues
  );
  const priorityAndRunFacts = `P0 ${facts.p0} / P1 ${facts.p1}，共 ${facts.runs} 次运行`;
  requireFacts("docs/architecture/index.md", [`${facts.count} 个白盒集成场景`, priorityAndRunFacts], issues);
  requireFacts("docs/reference/eval-contract.md", [`${facts.count} 个白盒场景`, priorityAndRunFacts], issues);
  requireFacts("docs/guides/scenario-import.md", ["npm run scenario:sync:check", priorityAndRunFacts], issues);
  for (const file of [
    "docs/public/diagrams/eval-architecture-light.svg",
    "docs/public/diagrams/eval-architecture-dark.svg"
  ]) {
    requireFacts(
      file,
      [`${facts.count} 个白盒场景`, priorityAndRunFacts, `${facts.count} 个 OS 场景`, `72 次运行`],
      issues
    );
  }

  if (issues.length > 0) {
    console.error(`Scenario synchronization check failed:\n${issues.map((issue) => `- ${issue}`).join("\n")}`);
    process.exitCode = 1;
  } else {
    console.log(
      `Scenario synchronization check passed: ${facts.count} scenarios, P0 ${facts.p0}, P1 ${facts.p1}, ${facts.runs} runs`
    );
  }
} catch (error) {
  console.error(`Scenario synchronization check failed: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}
