import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import type { ScenarioBatchDetail } from "@hearth/eval-core";
import { EVAL_CONTRACT_VERSION } from "@hearth/eval-contract";
import { reportSchema, scenarioBatchFromReport } from "./scenario-reports.ts";

// Imports a scenario-report/1 document emitted by hearth-os/scenarios.
// Hearth Eval never runs the scenarios itself: it validates the report,
// persists it under eval/scenario-runs/<id>/ and returns the normalized batch.
export function importScenarioReport(root: string, reportPath: string, osRoot?: string): ScenarioBatchDetail {
  const raw: unknown = JSON.parse(readFileSync(reportPath, "utf8"));
  const parsed = reportSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `invalid scenario report (contract ${EVAL_CONTRACT_VERSION}): ${parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ")}`
    );
  }
  const id = parsed.data.startedAt.replace(/[:.]/g, "-");
  const batch = scenarioBatchFromReport(id, parsed.data);
  if (!batch) throw new Error("invalid scenario report: could not normalize runs");
  const directory = join(root, id);
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, "report.json"), JSON.stringify(parsed.data, null, 2));
  for (const run of parsed.data.runs) {
    if (!run.evidencePath) continue;
    const candidates = isAbsolute(run.evidencePath)
      ? [run.evidencePath]
      : [resolve(osRoot ?? process.cwd(), run.evidencePath), resolve(dirname(reportPath), run.evidencePath)];
    const found = candidates.find((candidate) => existsSync(candidate));
    if (!found) continue;
    try {
      const evidence = JSON.parse(readFileSync(found, "utf8")) as unknown;
      const runDir = join(directory, run.scenarioId, `run-${run.repetition}`);
      mkdirSync(runDir, { recursive: true });
      writeFileSync(join(runDir, "evidence.json"), JSON.stringify(evidence, null, 2));
    } catch {
      // Evidence may have been produced on another machine; keep the report.
    }
  }
  return batch;
}
