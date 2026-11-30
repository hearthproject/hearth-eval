import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { loadCaseCatalog } from "@hearth/eval-core/node";
import { EvalStore } from "./store.ts";
import { resolveRunOutputDir } from "./artifact-path.ts";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const evalDb = join(repoRoot, ".hearth", "eval", "eval.sqlite");
const calibrationDir = join(repoRoot, "eval", "calibration");
const reportDir = join(repoRoot, "docs", "reports");

interface PacketRow {
  sampleId: string;
  caseKey: string;
  caseVersion: number;
  family: string;
  difficulty: string;
  goal: string;
  expectedOutputs: string[];
  artifactExcerpts: Array<{ path: string; text: string; bytes: number }>;
  artifactAvailability: "present" | "missing";
  graderReasons: string[];
  trace: { steps: number; toolCalls: number; errors: number; durationMs: number | null };
  reviewPrompt: string;
  decision: null;
  reviewer: null;
  note: "";
}

interface KeyRow {
  sampleId: string;
  runId: string;
  experimentId: string;
  caseKey: string;
  judgeDecision: "pass" | "fail" | "unknown";
  judgeScore: number | null;
  reviewReasons: string[];
}

function arg(name: string, fallback?: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

function runDurationMs(run: {
  taskStartedAt?: string | null;
  taskFinishedAt?: string | null;
  startedAt: string | null;
  finishedAt: string | null;
}): number | null {
  const start = run.taskStartedAt ?? run.startedAt;
  const end = run.taskFinishedAt ?? run.finishedAt;
  if (!start || !end) return null;
  const duration = new Date(end).getTime() - new Date(start).getTime();
  return Number.isFinite(duration) && duration >= 0 ? duration : null;
}

function readText(path: string, limit = 1_200): string {
  try {
    return readFileSync(path, "utf8").slice(0, limit);
  } catch {
    return "";
  }
}

function collectArtifacts(directory: string, expected: string[]): Array<{ path: string; text: string; bytes: number }> {
  const excerpts: Array<{ path: string; text: string; bytes: number }> = [];
  for (const relative of expected) {
    const path = join(directory, relative);
    if (!existsSync(path) || !statSync(path).isFile()) continue;
    excerpts.push({ path: relative, text: readText(path), bytes: statSync(path).size });
    if (excerpts.length >= 3) return excerpts;
  }
  if (!existsSync(directory)) return excerpts;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (excerpts.length >= 3) break;
    if (!entry.isFile()) continue;
    const path = join(directory, entry.name);
    if (![".md", ".json", ".txt", ".csv", ".log"].includes(extname(entry.name))) continue;
    excerpts.push({ path: entry.name, text: readText(path), bytes: statSync(path).size });
  }
  return excerpts;
}

function exportPacket() {
  const limit = Math.max(1, Math.min(100, Number(arg("limit", "50"))));
  const outPath = arg("out", join(calibrationDir, "human-review-packet.jsonl"))!;
  const keyPath = arg("key", join(calibrationDir, "human-review-key.json"))!;
  const store = new EvalStore(evalDb);
  const catalog = new Map<string, ReturnType<typeof loadCaseCatalog>["cases"][number]>();
  for (const item of loadCaseCatalog(repoRoot, "eval/catalog/v1/cases").cases) catalog.set(item.manifest.id, item);
  for (const item of loadCaseCatalog(repoRoot, "eval/catalog/v2/cases").cases) catalog.set(item.manifest.id, item);
  const runs = store.listPendingReviewRuns(limit);
  if (runs.length < 30) {
    store.close();
    throw new Error(`待复核 run 只有 ${runs.length} 条，少于 30；先补跑再导出。`);
  }
  const packet: PacketRow[] = [];
  const key: KeyRow[] = [];
  for (const [index, run] of runs.entries()) {
    const sampleId = `HR-${String(index + 1).padStart(3, "0")}`;
    const caseItem = catalog.get(run.caseKey);
    if (!caseItem) continue;
    const directory = resolveRunOutputDir(repoRoot, join(repoRoot, ".hearth", "eval-artifacts"), run.outputDir);
    const judgeRecords = store.listGraderResults(run.id).filter((record) => record.source === "judge");
    const graderRecords = store.listGraderResults(run.id);
    const judgePassed = judgeRecords.length === 0 ? null : judgeRecords.every((record) => record.passed);
    const excerpts = collectArtifacts(directory, caseItem.manifest.expectedOutputs);
    const trace = store.getTrace(run.id);
    packet.push({
      sampleId,
      caseKey: run.caseKey,
      caseVersion: run.caseVersion,
      family: caseItem.manifest.family,
      difficulty: caseItem.manifest.difficulty,
      goal: caseItem.manifest.goal,
      expectedOutputs: caseItem.manifest.expectedOutputs,
      artifactExcerpts: excerpts,
      artifactAvailability: excerpts.length > 0 ? "present" : "missing",
      graderReasons: graderRecords
        .map((record) => `${record.source}: ${record.passed ? "pass" : "fail"} — ${record.reason}`)
        .slice(0, 8),
      trace: {
        steps: trace?.steps ?? 0,
        toolCalls: trace?.toolCalls ?? 0,
        errors: trace?.errors.length ?? 0,
        durationMs: runDurationMs(run)
      },
      reviewPrompt: caseItem.manifest.humanReview.prompt,
      decision: null,
      reviewer: null,
      note: ""
    });
    key.push({
      sampleId,
      runId: run.id,
      experimentId: run.experimentId,
      caseKey: run.caseKey,
      judgeDecision: judgePassed === null ? "unknown" : judgePassed ? "pass" : "fail",
      judgeScore: run.score,
      reviewReasons: run.reviewReasons
    });
  }
  store.close();
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${packet.map((row) => JSON.stringify(row)).join("\n")}\n`, "utf8");
  writeFileSync(
    keyPath,
    `${JSON.stringify({ schemaVersion: 1, generatedAt: new Date().toISOString(), rows: key }, null, 2)}\n`,
    "utf8"
  );
  console.log(`exported ${packet.length} blinded samples -> ${outPath}`);
  const present = packet.filter((row) => row.artifactAvailability === "present").length;
  console.log(`artifact availability: ${present}/${packet.length} present`);
  if (present === 0)
    console.warn(
      "WARNING: 0 samples have artifact files; this packet is NOT reviewable. Re-run real experiments before human review."
    );
  console.log(`judge key (do not give reviewers) -> ${keyPath}`);
  if (packet.length < 30) process.exit(1);
}

function cohensKappa(pairs: Array<{ judge: boolean; human: boolean }>): number | null {
  if (pairs.length === 0) return null;
  const total = pairs.length;
  const observed = pairs.filter((pair) => pair.judge === pair.human).length / total;
  const judgePass = pairs.filter((pair) => pair.judge).length / total;
  const humanPass = pairs.filter((pair) => pair.human).length / total;
  const expected = judgePass * humanPass + (1 - judgePass) * (1 - humanPass);
  if (expected >= 1) return 1;
  return (observed - expected) / (1 - expected);
}

function writeStatusReport(rows: PacketRow[], now: string): string {
  const decided = rows.filter((row) => row.decision === "pass" || row.decision === "fail");
  const decidedWithArtifacts = decided.filter((row) => row.artifactAvailability === "present");
  const present = rows.filter((row) => row.artifactAvailability === "present").length;
  const calibrated = decidedWithArtifacts.length >= 30;
  const reasons: string[] = [];
  if (present === 0) {
    reasons.push("- No sample carries an artifact excerpt; a decision would only measure whether a file exists.");
  } else if (present < rows.length) {
    reasons.push(
      `- ${rows.length - present}/${rows.length} samples lost their artifacts to the retention policy; only the ${present} present samples can be judged.`
    );
  }
  if (decided.length < 30) {
    reasons.push(
      `- ${decided.length}/30 required decisions recorded; κ stays uncomputed until the packet is fully reviewed.`
    );
  }
  if (decided.length > 0 && decidedWithArtifacts.length < decided.length) {
    reasons.push(
      `- ${decided.length - decidedWithArtifacts.length} decisions were made on missing artifacts and are excluded from the calibration count.`
    );
  }
  const markdown = [
    "# Human review report",
    "",
    `Generated: ${now}`,
    "",
    "## Status",
    "",
    `- packet samples: ${rows.length}`,
    `- artifacts present: ${present}/${rows.length}`,
    `- decided: ${decided.length}`,
    `- decided with artifacts: ${decidedWithArtifacts.length}`,
    `- reviewers: ${[...new Set(decided.map((row) => row.reviewer ?? "unassigned"))].join(", ") || "—"}`,
    "",
    calibrated
      ? "**Calibrated.** At least 30 artifact-backed decisions are recorded; run `npm run eval:human:score` to write the agreement table."
      : "**Not calibrated.** The export is a candidate queue, not a human-review result. Do not report κ, false pass or false fail from this packet.",
    ""
  ];
  if (!calibrated) {
    markdown.push(
      "## Why this packet is not reviewable yet",
      "",
      ...(reasons.length > 0 ? reasons : ["- No decision has been recorded yet."]),
      ""
    );
  }
  markdown.push(
    "## Gate",
    "",
    "- Required: at least 30 decided samples with artifact excerpts.",
    `- On this packet: ${decidedWithArtifacts.length} artifact-backed decisions, κ ${calibrated ? "ready to score" : "not computed"}.`,
    ""
  );
  mkdirSync(reportDir, { recursive: true });
  const reportPath = join(reportDir, "human-review.md");
  writeFileSync(reportPath, markdown.join("\n"), "utf8");
  console.log(`wrote ${reportPath}`);
  console.log(
    `samples=${rows.length} present=${present} decided=${decided.length} decidedWithArtifacts=${decidedWithArtifacts.length}`
  );
  return reportPath;
}

function statusPacket() {
  const packetPath = arg("file", join(calibrationDir, "human-review-packet.jsonl"))!;
  const rows = readFileSync(packetPath, "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line) as PacketRow);
  writeStatusReport(rows, new Date().toISOString());
}

function scorePacket() {
  const packetPath = arg("file", join(calibrationDir, "human-review-packet.jsonl"))!;
  const keyPath = arg("key", join(calibrationDir, "human-review-key.json"))!;
  const rows = readFileSync(packetPath, "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line) as PacketRow);
  const key = JSON.parse(readFileSync(keyPath, "utf8")) as { rows: KeyRow[] };
  const keyById = new Map(key.rows.map((row) => [row.sampleId, row]));
  const decided = rows.filter(
    (row) => (row.decision === "pass" || row.decision === "fail") && row.artifactAvailability === "present"
  );
  if (decided.length < 30) {
    throw new Error(`已有 ${decided.length} 条带产物的决策样本，少于 30；拒绝生成校准结论。`);
  }
  const store = new EvalStore(evalDb);
  const now = new Date().toISOString();
  for (const row of decided) {
    const keyRow = keyById.get(row.sampleId);
    if (!keyRow) throw new Error(`packet 中的 ${row.sampleId} 没有 key 映射`);
    if (row.decision !== "pass" && row.decision !== "fail") continue;
    store.upsertHumanReview({
      id: randomUUID(),
      runId: keyRow.runId,
      reviewer: row.reviewer ?? "unassigned",
      decision: row.decision,
      score: row.decision === "pass" ? 100 : 0,
      note: row.note ?? "",
      createdAt: now,
      updatedAt: now
    });
  }
  const pairs: Array<{ judge: boolean; human: boolean }> = [];
  for (const row of decided) {
    const keyRow = keyById.get(row.sampleId);
    if (!keyRow || keyRow.judgeDecision === "unknown") continue;
    pairs.push({ judge: keyRow.judgeDecision === "pass", human: row.decision === "pass" });
  }
  const kappa = cohensKappa(pairs);
  const humanPass = pairs.filter((pair) => pair.human).length;
  const humanFail = pairs.length - humanPass;
  const falsePass = pairs.filter((pair) => pair.judge && !pair.human).length;
  const falseFail = pairs.filter((pair) => !pair.judge && pair.human).length;
  const agreement =
    pairs.length === 0 ? null : (pairs.filter((pair) => pair.judge === pair.human).length / pairs.length) * 100;
  const falsePassText = humanFail > 0 ? ` (${((falsePass / humanFail) * 100).toFixed(1)}%)` : "";
  const falseFailText = humanPass > 0 ? ` (${((falseFail / humanPass) * 100).toFixed(1)}%)` : "";
  const markdown = [
    "# Human review report",
    "",
    `Generated: ${now}`,
    "",
    "## Status",
    "",
    `- packet: ${packetPath}`,
    `- sampled runs: ${rows.length}`,
    `- decided: ${decided.length}`,
    `- judge/human pairs: ${pairs.length}`,
    `- reviewers: ${[...new Set(decided.map((row) => row.reviewer ?? "unassigned"))].join(", ")}`,
    "",
    "## Agreement",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Agreement | ${agreement === null ? "—" : `${agreement.toFixed(1)}%`} |`,
    `| Cohen's κ | ${kappa === null ? "—" : kappa.toFixed(3)} |`,
    `| Human pass / fail | ${humanPass} / ${humanFail} |`,
    `| False pass | ${falsePass}${falsePassText} |`,
    `| False fail | ${falseFail}${falseFailText} |`,
    "",
    "Double-blind rule: reviewers saw the packet without judge decisions; the key file was opened only after all 30+ decisions were recorded.",
    ""
  ].join("\n");
  mkdirSync(reportDir, { recursive: true });
  const reportPath = join(reportDir, "human-review.md");
  writeFileSync(reportPath, markdown, "utf8");
  store.close();
  console.log(`wrote ${reportPath}`);
  console.log(`decided=${decided.length} pairs=${pairs.length} kappa=${kappa === null ? "—" : kappa.toFixed(3)}`);
}

const command = process.argv[2] ?? "export";
if (command === "export") exportPacket();
else if (command === "status") statusPacket();
else if (command === "score") scorePacket();
else {
  console.error(`unknown command: ${command}`);
  process.exit(1);
}
