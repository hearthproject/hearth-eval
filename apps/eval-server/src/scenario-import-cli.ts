import { resolve } from "node:path";
import { importScenarioReport } from "./scenario-import.ts";

const args = process.argv.slice(2);
const option = (name: string): string | undefined => {
  const index = args.indexOf(name);
  return index >= 0 && index + 1 < args.length ? args[index + 1] : undefined;
};

const reportPath = option("--report");
if (!reportPath) {
  console.error(
    "Usage: npm run scenario:import -- --report <scenario-report.json> [--root <eval-scenario-runs>] [--os-root <hearth-os>]"
  );
  process.exit(1);
}
const root = resolve(option("--root") ?? resolve(process.cwd(), "eval", "scenario-runs"));
const osRoot = resolve(option("--os-root") ?? process.env.HEARTH_OS_REPO ?? resolve(process.cwd(), "..", "hearth-os"));
const batch = importScenarioReport(root, resolve(reportPath), osRoot);
console.log(JSON.stringify({ id: batch.id, total: batch.total, passed: batch.passed, root, osRoot }, null, 2));
