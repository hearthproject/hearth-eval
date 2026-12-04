import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import type { ArtifactMap } from "@hearth/eval-core";
import { loadCaseCatalog } from "@hearth/eval-core/node";
import { EvalStore } from "./store.ts";
import { resolveRunOutputDir } from "./artifact-path.ts";
import { LocalJudge } from "./local-judge.ts";
import { ProviderStore } from "./provider-store.ts";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const evalDb = join(repoRoot, ".hearth", "eval", "eval.sqlite");
const calibrationDir = join(repoRoot, "eval", "calibration");
const reportDir = join(repoRoot, "docs", "results");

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
  decision: "pass" | "fail" | null;
  reviewer: string | null;
  note: string;
}

interface KeyRow {
  sampleId: string;
  runId: string;
  experimentId: string;
  caseKey: string;
  judgeDecision: "pass" | "fail" | "unknown";
  judgeScore: number | null;
  reviewReasons: string[];
  variantId: string;
  runStatus: string;
  judgeReason?: string | null;
  judgeConfidence?: number | null;
  judgeEvidence?: string[];
  judgeModel?: string | null;
  judgePromptHash?: string | null;
  judgeLabelSource?: "recorded" | "local-judge" | null;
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

function collectJudgeArtifacts(directory: string, expectedOutputs: string[] = []): ArtifactMap {
  const artifacts: ArtifactMap = {};
  if (!existsSync(directory)) return artifacts;
  const candidates: Array<{ path: string; relativePath: string; size: number; priority: number }> = [];
  const expected = new Set(expectedOutputs.map((path) => path.replace(/\\/g, "/")));
  const visit = (current: string, depth: number) => {
    if (depth > 12) return;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue;
      const path = join(current, entry.name);
      if (entry.isDirectory()) {
        visit(path, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      const stats = statSync(path);
      if (stats.size > 20 * 1024 * 1024) continue;
      const relativePath = path.slice(directory.length + 1).replace(/\\/g, "/");
      const priority = expected.has(relativePath)
        ? 100
        : ["manifest.json", "graders.json", "stdout.log", "stderr.log", "trace.json"].includes(entry.name)
          ? 50
          : 0;
      candidates.push({ path, relativePath, size: stats.size, priority });
    }
  };
  visit(directory, 0);
  candidates.sort((left, right) =>
    right.priority - left.priority
    || Number(expected.has(right.relativePath)) - Number(expected.has(left.relativePath))
    || left.size - right.size
    || left.relativePath.localeCompare(right.relativePath)
  );

  const maxArtifacts = 250;
  const maxTextCharacters = 120_000;
  const maxPerArtifact = 40_000;
  let textCharacters = 0;
  for (const candidate of candidates.slice(0, maxArtifacts)) {
    const extension = extname(candidate.relativePath).toLowerCase();
    const readable = [".md", ".json", ".txt", ".csv", ".log", ".js", ".mjs", ".ts", ".html", ".xml", ".yaml", ".yml"].includes(extension);
    let text = "";
    if (readable && textCharacters < maxTextCharacters) {
      const raw = readFileSync(candidate.path, "utf8");
      const available = Math.min(maxPerArtifact, maxTextCharacters - textCharacters);
      text = clipEvidence(raw, available);
      textCharacters += text.length;
    }
    artifacts[candidate.relativePath] = { text, bytes: candidate.size };
  }
  return artifacts;
}

function clipEvidence(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const marker = `\n\n[... ${text.length - limit} characters omitted from the middle; full file remains on disk ...]\n\n`;
  const content = Math.max(0, limit - marker.length);
  const head = Math.ceil(content * 0.6);
  const tail = content - head;
  return `${text.slice(0, head)}${marker}${tail > 0 ? text.slice(-tail) : ""}`;
}
interface PacketCandidate {
  run: ReturnType<EvalStore["listRuns"]>[number];
  caseItem: ReturnType<typeof loadCaseCatalog>["cases"][number];
  excerpts: Array<{ path: string; text: string; bytes: number }>;
  variantId: string;
}

const REVIEW_STATUSES = ["failed", "needs_review", "passed", "error", "unknown"] as const;

function variantIdForExperiment(experiment: { name: string; config: { harnessVariantId?: string | null } }): string {
  return experiment.config.harnessVariantId ?? experiment.name.replace(/^ablation-/, "");
}

function packetCandidates(
  store: EvalStore,
  catalog: Map<string, ReturnType<typeof loadCaseCatalog>["cases"][number]>,
  limit: number
): PacketCandidate[] {
  const scope = arg("scope", "recent");
  if (scope === "pending") {
    return store.listPendingReviewRuns(limit).flatMap((run) => {
      const caseItem = catalog.get(run.caseKey);
      if (!caseItem) return [];
      const directory = resolveRunOutputDir(repoRoot, join(repoRoot, ".hearth", "eval-artifacts"), run.outputDir);
      return [{ run, caseItem, excerpts: collectArtifacts(directory, caseItem.manifest.expectedOutputs), variantId: "pending" }];
    });
  }
  if (scope !== "recent") throw new Error(`未知 --scope ${scope}；使用 recent 或 pending`);

  const prefix = arg("experiment-prefix", "ablation-");
  const experiments = store.listExperiments(500)
    .filter((experiment) => !prefix || experiment.name.startsWith(prefix))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  const latestByVariant = new Map<string, (typeof experiments)[number]>();
  for (const experiment of experiments) {
    const variantId = variantIdForExperiment(experiment);
    if (!latestByVariant.has(variantId)) latestByVariant.set(variantId, experiment);
  }

  const strata = new Map<string, PacketCandidate[]>();
  for (const [variantId, experiment] of [...latestByVariant].sort(([left], [right]) => left.localeCompare(right))) {
    const runs = store.listRuns(experiment.id).sort((left, right) =>
      left.caseKey.localeCompare(right.caseKey, "en", { numeric: true }) || left.repetition - right.repetition
    );
    for (const run of runs) {
      if (!REVIEW_STATUSES.includes(run.status as (typeof REVIEW_STATUSES)[number])) continue;
      const caseItem = catalog.get(run.caseKey);
      if (!caseItem) continue;
      const directory = resolveRunOutputDir(repoRoot, join(repoRoot, ".hearth", "eval-artifacts"), run.outputDir);
      const excerpts = collectArtifacts(directory, caseItem.manifest.expectedOutputs);
      if (excerpts.length === 0) continue;
      const key = `${variantId}\u0000${run.status}`;
      const group = strata.get(key) ?? [];
      group.push({ run, caseItem, excerpts, variantId });
      strata.set(key, group);
    }
  }

  const ordered = [...strata.entries()].sort(([left], [right]) => {
    const [leftVariant, leftStatus] = left.split("\u0000");
    const [rightVariant, rightStatus] = right.split("\u0000");
    const statusDiff = REVIEW_STATUSES.indexOf(leftStatus as (typeof REVIEW_STATUSES)[number]) -
      REVIEW_STATUSES.indexOf(rightStatus as (typeof REVIEW_STATUSES)[number]);
    return statusDiff || (leftVariant ?? "").localeCompare(rightVariant ?? "");
  });
  const selected: PacketCandidate[] = [];
  for (let depth = 0; selected.length < limit; depth += 1) {
    let progressed = false;
    for (const [, group] of ordered) {
      const candidate = group[depth];
      if (!candidate) continue;
      selected.push(candidate);
      progressed = true;
      if (selected.length >= limit) break;
    }
    if (!progressed) break;
  }
  return selected;
}

function exportPacket() {
  const limit = Math.max(1, Math.min(100, Number(arg("limit", "50"))));
  const outPath = arg("out", join(calibrationDir, "human-review-packet.jsonl"))!;
  const keyPath = arg("key", join(calibrationDir, "human-review-key.json"))!;
  const authorOutPath = arg("author-out", join(calibrationDir, "human-review-author.jsonl"))!;
  const independentOutPath = arg("independent-out", join(calibrationDir, "human-review-independent.jsonl"))!;
  const store = new EvalStore(evalDb);
  const catalog = new Map<string, ReturnType<typeof loadCaseCatalog>["cases"][number]>();
  for (const item of loadCaseCatalog(repoRoot, "eval/catalog/v1/cases").cases) catalog.set(item.manifest.id, item);
  for (const item of loadCaseCatalog(repoRoot, "eval/catalog/v2/cases").cases) catalog.set(item.manifest.id, item);
  const candidates = packetCandidates(store, catalog, limit);
  if (candidates.length < 30) {
    store.close();
    throw new Error(`带产物的候选 run 只有 ${candidates.length} 条，少于 30；先补跑或检查 --scope。`);
  }
  const packet: PacketRow[] = [];
  const key: KeyRow[] = [];
  for (const [index, candidate] of candidates.entries()) {
    const sampleId = `HR-${String(index + 1).padStart(3, "0")}`;
    const { run, caseItem, excerpts } = candidate;
    const judgeRecords = store.listGraderResults(run.id).filter((record) => record.source === "judge");
    const graderRecords = store.listGraderResults(run.id);
    const judgePassed = judgeRecords.length === 0 ? null : judgeRecords.every((record) => record.passed);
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
      reviewReasons: run.reviewReasons,
      variantId: candidate.variantId,
      runStatus: run.status
    });
  }
  store.close();
  mkdirSync(dirname(outPath), { recursive: true });
  const packetText = `${packet.map((row) => JSON.stringify(row)).join("\n")}\n`;
  for (const path of [outPath, authorOutPath, independentOutPath]) writeFileSync(path, packetText, "utf8");
  writeFileSync(
    keyPath,
    `${JSON.stringify({ schemaVersion: 1, generatedAt: new Date().toISOString(), rows: key }, null, 2)}\n`,
    "utf8"
  );
  console.log(`exported ${packet.length} blinded samples -> ${outPath}`);
  console.log(`author review copy -> ${authorOutPath}`);
  console.log(`independent review copy -> ${independentOutPath}`);
  const present = packet.filter((row) => row.artifactAvailability === "present").length;
  const distribution = new Map<string, number>();
  for (const row of key) {
    const label = `${row.variantId}/${row.runStatus}`;
    distribution.set(label, (distribution.get(label) ?? 0) + 1);
  }
  console.log(`artifact availability: ${present}/${packet.length} present`);
  console.log(`stratified coverage: ${[...distribution].sort(([left], [right]) => left.localeCompare(right)).map(([label, count]) => `${label}=${count}`).join(", ")}`);
  if (present === 0)
    console.warn(
      "WARNING: 0 samples have artifact files; this packet is NOT reviewable. Re-run real experiments before human review."
    );
  console.log(`judge key (do not give reviewers) -> ${keyPath}`);
  if (packet.length < 30) process.exit(1);
}

async function judgePacket(): Promise<void> {
  const keyPath = arg("key", join(calibrationDir, "human-review-key.json"))!;
  const force = process.argv.includes("--force");
  const limit = Math.max(1, Math.min(100, Number(arg("limit", "30"))));
  const loadedKey = JSON.parse(readFileSync(keyPath, "utf8")) as { schemaVersion: number; generatedAt: string; rows: KeyRow[] };
  const store = new EvalStore(evalDb);
  const catalog = new Map<string, ReturnType<typeof loadCaseCatalog>["cases"][number]>();
  for (const item of loadCaseCatalog(repoRoot, "eval/catalog/v1/cases").cases) catalog.set(item.manifest.id, item);
  for (const item of loadCaseCatalog(repoRoot, "eval/catalog/v2/cases").cases) catalog.set(item.manifest.id, item);
  const judge = new LocalJudge(new ProviderStore({ file: join(repoRoot, ".hearth", "judge-providers.json"), timeoutMs: 180_000 }));
  let completed = 0;
  try {
    for (const row of loadedKey.rows.slice(0, limit)) {
      if (!force && row.judgeDecision !== "unknown") continue;
      const run = store.getRun(row.runId);
      if (!run) throw new Error(`judge packet 中的 run 不存在：${row.runId}`);
      const caseItem = catalog.get(run.caseKey);
      if (!caseItem) throw new Error(`judge packet 中的 case 不存在：${run.caseKey}`);
      const outputDir = resolveRunOutputDir(repoRoot, join(repoRoot, ".hearth", "eval-artifacts"), run.outputDir);
      const deterministic = store.listGraderResults(run.id)
        .filter((record) => record.source === "deterministic" && record.passed !== null)
        .map((record) => ({ criterionId: record.criterionId, passed: record.passed === true, reason: record.reason }));
      const response = await judge.judge({
        artifacts: collectJudgeArtifacts(outputDir, caseItem.manifest.expectedOutputs),
        criteria: [{
          id: "overall",
          label: "任务总体通过判定",
          rubric: [
            `目标：${caseItem.manifest.goal}`,
            `期望产物：${caseItem.manifest.expectedOutputs.join(", ")}`,
            `人工复核关注：${caseItem.manifest.humanReview.prompt}`,
            "请根据产物是否真正满足目标和约束，判定整体 pass 或 fail。验证器失败、关键产物缺失、错误完成核心目标时必须 fail；只存在不影响目标的轻微格式问题仍可 pass。"
          ].join("\n"),
          points: 10
        }],
        deterministic,
        locale: "zh"
      });
      const criterion = response.criteria.find((item) => item.id === "overall");
      if (!criterion) throw new Error(`judge 未返回 overall：${run.id}`);
      row.judgeDecision = criterion.passed ? "pass" : "fail";
      row.judgeScore = criterion.passed ? 100 : 0;
      row.judgeReason = criterion.reason;
      row.judgeConfidence = criterion.confidence;
      row.judgeEvidence = criterion.evidence;
      row.judgeModel = response.model;
      row.judgePromptHash = response.promptHash;
      row.judgeLabelSource = "local-judge";
      completed += 1;
      writeFileSync(keyPath, `${JSON.stringify(loadedKey, null, 2)}\n`, "utf8");
      console.log(`judged ${completed}/${limit}: ${row.sampleId} ${row.caseKey} -> ${row.judgeDecision} (${criterion.confidence.toFixed(3)})`);
    }
  } finally {
    store.close();
  }
  writeFileSync(keyPath, `${JSON.stringify(loadedKey, null, 2)}\n`, "utf8");
  const known = loadedKey.rows.filter((row) => row.judgeDecision !== "unknown").length;
  console.log(`judge labels: ${known}/${loadedKey.rows.length} known -> ${keyPath}`);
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

interface ReviewSet {
  label: string;
  path: string;
  rows: PacketRow[];
}

function readPacket(path: string): PacketRow[] {
  return readFileSync(path, "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line) as PacketRow);
}

function judgeCoverage(keyPath: string): { known: number; total: number } {
  if (!existsSync(keyPath)) return { known: 0, total: 0 };
  const key = JSON.parse(readFileSync(keyPath, "utf8")) as { rows: KeyRow[] };
  return {
    known: key.rows.filter((row) => row.judgeDecision !== "unknown").length,
    total: key.rows.length
  };
}

function writeStatusReport(reviewSets: ReviewSet[], now: string): string {
  const rows = reviewSets[0]?.rows ?? [];
  const artifactBacked = reviewSets.map((set) => ({
    ...set,
    decided: set.rows.filter((row) => (row.decision === "pass" || row.decision === "fail") && row.artifactAvailability === "present")
  }));
  const bothReviewed = artifactBacked.length === 2 && artifactBacked.every((set) => set.decided.length >= 30);
  const reasons: string[] = [];
  for (const set of artifactBacked) {
    const present = set.rows.filter((row) => row.artifactAvailability === "present").length;
    if (present === 0) {
      reasons.push(`- ${set.label}: no sample carries an artifact excerpt.`);
    } else if (present < set.rows.length) {
      reasons.push(`- ${set.label}: ${present}/${set.rows.length} samples carry artifact excerpts.`);
    }
    if (set.decided.length < 30) reasons.push(`- ${set.label}: ${set.decided.length}/30 artifact-backed decisions recorded.`);
  }
  const judgePath = arg("key", join(calibrationDir, "human-review-key.json"))!;
  const judge = judgeCoverage(judgePath);
  if (judge.known < 30) reasons.push(`- judge key: ${judge.known}/${judge.total} samples have a judge decision; judge-human κ cannot reach 30 pairs yet.`);
  const markdown = [
    "# Human review report",
    "",
    `Generated: ${now}`,
    "",
    "## Status",
    "",
    ...artifactBacked.map((set) => `- ${set.label}: ${set.decided.length}/${set.rows.length} artifact-backed decisions, file \`${set.path}\``),
    `- judge decisions available: ${judge.known}/${judge.total}`,
    "",
    bothReviewed
      ? "**Human queues complete.** Run `npm run eval:human:score` to write inter-reviewer agreement and judge agreement where judge labels exist."
      : "**Not ready to score.** Both the author and independent reviewer need at least 30 artifact-backed decisions.",
    ""
  ];
  if (!bothReviewed || judge.known < 30) {
    markdown.push("## Gates still open", "", ...(reasons.length > 0 ? reasons : ["- Human decisions are not complete."]), "");
  }
  markdown.push(
    "## Gate",
    "",
    "- Required: author and independent reviewer each decide at least 30 artifact-backed samples.",
    "- Judge ambiguity: samples without a judge decision remain `unknown` and do not enter judge-human κ.",
    `- Current: ${artifactBacked.map((set) => `${set.label}=${set.decided.length}`).join(", ") || "no queue"}; judge=${judge.known}/${judge.total}.`,
    ""
  );
  mkdirSync(reportDir, { recursive: true });
  const reportPath = join(reportDir, "human-review-report.md");
  writeFileSync(reportPath, markdown.join("\n"), "utf8");
  console.log(`wrote ${reportPath}`);
  console.log(
    `${artifactBacked.map((set) => `${set.label}=${set.decided.length}/${set.rows.length}`).join(" ")} judge=${judge.known}/${judge.total} samples=${rows.length}`
  );
  return reportPath;
}

function statusPacket() {
  const explicitFile = arg("file");
  const sets: ReviewSet[] = explicitFile
    ? [{ label: "review", path: explicitFile, rows: readPacket(explicitFile) }]
    : [
        { label: "author", path: arg("author-file", join(calibrationDir, "human-review-author.jsonl"))!, rows: [] },
        { label: "independent", path: arg("independent-file", join(calibrationDir, "human-review-independent.jsonl"))!, rows: [] }
      ].map((set) => ({ ...set, rows: readPacket(set.path) }));
  writeStatusReport(sets, new Date().toISOString());
}

function scorePacket() {
  const keyPath = arg("key", join(calibrationDir, "human-review-key.json"))!;
  const authorPath = arg("author-file", join(calibrationDir, "human-review-author.jsonl"))!;
  const independentPath = arg("independent-file", join(calibrationDir, "human-review-independent.jsonl"))!;
  const authorRows = readPacket(authorPath);
  const independentRows = readPacket(independentPath);
  const authorById = new Map(authorRows.map((row) => [row.sampleId, row]));
  const independentById = new Map(independentRows.map((row) => [row.sampleId, row]));
  const key = JSON.parse(readFileSync(keyPath, "utf8")) as { rows: KeyRow[] };
  const keyById = new Map(key.rows.map((row) => [row.sampleId, row]));
  const reviewed: Array<{ author: PacketRow; independent: PacketRow; key: KeyRow }> = [];
  for (const [sampleId, author] of authorById) {
    const independent = independentById.get(sampleId);
    const keyRow = keyById.get(sampleId);
    if (!independent || !keyRow) continue;
    if (author.artifactAvailability !== "present" || independent.artifactAvailability !== "present") continue;
    if (!["pass", "fail"].includes(author.decision ?? "") || !["pass", "fail"].includes(independent.decision ?? "")) continue;
    reviewed.push({ author, independent, key: keyRow });
  }
  if (reviewed.length < 30) {
    throw new Error(`两位评审共同完成且带产物的决策只有 ${reviewed.length} 条，少于 30；拒绝生成校准结论。`);
  }
  const authorName = reviewed[0]?.author.reviewer || "author";
  const independentName = reviewed[0]?.independent.reviewer || "independent";
  if (authorName === independentName) throw new Error("作者评审与独立评审不能使用同一个 reviewer 名称");
  const store = new EvalStore(evalDb);
  const now = new Date().toISOString();
  for (const item of reviewed) {
    for (const [review, reviewer] of [[item.author, authorName], [item.independent, independentName]] as const) {
      const decision = review.decision;
      if (decision !== "pass" && decision !== "fail") continue;
      store.upsertHumanReview({
        id: randomUUID(),
        runId: item.key.runId,
        reviewer,
        decision,
        score: decision === "pass" ? 100 : 0,
        note: review.note ?? "",
        createdAt: now,
        updatedAt: now
      });
    }
  }
  store.close();
  const interReviewer = reviewed.map((item) => ({
    judge: item.author.decision === "pass",
    human: item.independent.decision === "pass"
  }));
  const interKappa = cohensKappa(interReviewer);
  const disagreements = interReviewer.filter((pair) => pair.judge !== pair.human).length;
  const judgePairs = reviewed
    .filter((item) => item.author.decision === item.independent.decision && item.key.judgeDecision !== "unknown")
    .map((item) => ({ judge: item.key.judgeDecision === "pass", human: item.author.decision === "pass" }));
  const judgeKappa = cohensKappa(judgePairs);
  const humanPass = judgePairs.filter((pair) => pair.human).length;
  const humanFail = judgePairs.length - humanPass;
  const falsePass = judgePairs.filter((pair) => pair.judge && !pair.human).length;
  const falseFail = judgePairs.filter((pair) => !pair.judge && pair.human).length;
  const agreement = interReviewer.length === 0
    ? null
    : (interReviewer.filter((pair) => pair.judge === pair.human).length / interReviewer.length) * 100;
  const markdown = [
    "# Human review report",
    "",
    `Generated: ${now}`,
    "",
    "## Status",
    "",
    `- Author queue: \`${authorPath}\``,
    `- Independent queue: \`${independentPath}\``,
    `- Co-reviewed artifact-backed decisions: ${reviewed.length}`,
    `- Judge decisions available on co-reviewed consensus: ${judgePairs.length}`,
    "",
    "## Inter-reviewer agreement",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Reviewers | ${authorName}, ${independentName} |`,
    `| Agreement | ${agreement === null ? "—" : `${agreement.toFixed(1)}%`} |`,
    `| Cohen's κ | ${interKappa === null ? "—" : interKappa.toFixed(3)} |`,
    `| Disagreements | ${disagreements} |`,
    "",
    "## Judge agreement",
    "",
    judgePairs.length === 0
      ? "Judge-human κ is unavailable on this matrix because the judge key contains no known decisions. The human inter-reviewer result remains valid and is stored separately."
      : [
          "| Metric | Value |",
          "| --- | --- |",
          `| Judge-human pairs | ${judgePairs.length} |`,
          `| Cohen's κ | ${judgeKappa === null ? "—" : judgeKappa.toFixed(3)} |`,
          `| Human pass / fail | ${humanPass} / ${humanFail} |`,
          `| False pass | ${falsePass}${humanFail > 0 ? ` (${((falsePass / humanFail) * 100).toFixed(1)}%)` : ""} |`,
          `| False fail | ${falseFail}${humanPass > 0 ? ` (${((falseFail / humanPass) * 100).toFixed(1)}%)` : ""} |`
        ].join("\n"),
    "",
    "Double-blind rule: each reviewer receives an identical blank queue. Reviewer files are scored together only after both queues are complete; the judge key remains hidden until then.",
    ""
  ].join("\n");
  mkdirSync(reportDir, { recursive: true });
  const reportPath = join(reportDir, "human-review-report.md");
  writeFileSync(reportPath, markdown, "utf8");
  console.log(`wrote ${reportPath}`);
  console.log(`coReviewed=${reviewed.length} interKappa=${interKappa === null ? "—" : interKappa.toFixed(3)} judgePairs=${judgePairs.length}`);
}

const command = process.argv[2] ?? "export";
if (command === "export") exportPacket();
else if (command === "status") statusPacket();
else if (command === "judge") await judgePacket();
else if (command === "score") scorePacket();
else {
  console.error(`unknown command: ${command}`);
  process.exit(1);
}

