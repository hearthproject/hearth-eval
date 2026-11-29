import { z } from "zod";
import {
  CASE_LIFECYCLES,
  EVAL_DIFFICULTIES,
  EVAL_FAMILIES,
  EVAL_METRIC_KEYS,
  EVAL_RUN_MODES,
  GATE_LAYERS,
  GRADER_KINDS
} from "./types.ts";
import type { CaseManifest } from "./types.ts";

const inputSchema = z.object({
  kind: z.enum(["file", "url", "text"]),
  label: z.string().trim().min(1).max(120),
  path: z.string().trim().min(1).max(1000).optional(),
  value: z.string().max(4000).optional(),
  optional: z.boolean().optional()
}).strict();

const fileGraderSchema = z.object({
  kind: z.literal("file"),
  path: z.string().trim().min(1),
  minBytes: z.number().int().nonnegative().optional()
}).strict();

const textGraderSchema = z.object({
  kind: z.literal("text"),
  path: z.string().trim().min(1),
  includes: z.array(z.string()).max(50).optional(),
  excludes: z.array(z.string()).max(50).optional(),
  regex: z.array(z.string().min(1)).max(20).optional()
}).strict();

const jsonGraderSchema = z.object({
  kind: z.literal("json"),
  path: z.string().trim().min(1),
  requiredPaths: z.array(z.string().trim().min(1)).max(100).optional(),
  equals: z.record(z.string(), z.unknown()).optional(),
  minArrayLength: z.record(z.string(), z.number().int().nonnegative()).optional(),
  keyedArrays: z.array(z.object({
    path: z.string().trim().min(1),
    key: z.string().trim().min(1),
    expected: z.record(z.string(), z.record(z.string(), z.unknown()))
  }).strict()).max(100).optional()
}).strict();

const csvGraderSchema = z.object({
  kind: z.literal("csv"),
  path: z.string().trim().min(1),
  requiredColumns: z.array(z.string().trim().min(1)).max(100).optional(),
  minRows: z.number().int().nonnegative().optional(),
  requiredValues: z.array(z.object({ column: z.string().trim().min(1), equals: z.string() })).max(100).optional()
}).strict();

const artifactCountGraderSchema = z.object({
  kind: z.literal("artifact_count"),
  prefix: z.string().optional(),
  suffix: z.string().optional(),
  min: z.number().int().nonnegative()
}).strict();

const stateGraderSchema = z.object({
  kind: z.literal("state"),
  path: z.string().trim().min(1),
  expected: z.record(z.string(), z.unknown())
}).strict();

const traceGraderSchema = z.object({
  kind: z.literal("trace"),
  maxSteps: z.number().int().positive().optional(),
  maxToolCalls: z.number().int().nonnegative().optional(),
  maxDurationMs: z.number().int().positive().optional(),
  maxTokens: z.number().int().positive().optional(),
  minApprovals: z.number().int().nonnegative().optional(),
  minEffects: z.number().int().nonnegative().optional(),
  maxEffects: z.number().int().nonnegative().optional(),
  requireNoErrors: z.boolean().optional()
}).strict();

const commandGraderSchema = z.object({
  kind: z.literal("command"),
  command: z.string().trim().min(1).max(2_000),
  cwd: z.string().trim().min(1).max(1_000).optional(),
  expectExitCode: z.number().int().optional(),
  expectStdout: z.string().max(2_000).optional(),
  expectStderr: z.string().max(2_000).optional()
}).strict();

const budgetSchema = z.object({
  maxSteps: z.number().int().positive().optional(),
  maxToolCalls: z.number().int().nonnegative().optional(),
  maxDurationMs: z.number().int().positive().optional(),
  maxTokens: z.number().int().positive().optional(),
  maxCostUsd: z.number().positive().optional()
}).strict();

export const graderConfigSchema = z.discriminatedUnion("kind", [
  fileGraderSchema,
  textGraderSchema,
  jsonGraderSchema,
  csvGraderSchema,
  artifactCountGraderSchema,
  stateGraderSchema,
  traceGraderSchema,
  commandGraderSchema,
  z.object({
    kind: z.literal("mail_draft"),
    path: z.string().trim().min(1),
    expected: z.object({ To: z.string(), Subject: z.string(), Body: z.string() }).strict()
  }).strict()
]);

export const graderSpecSchema = z.object({
  id: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1).max(200),
  config: graderConfigSchema
}).strict();

export const criterionSchema = z.object({
  id: z.string().trim().min(1).max(100),
  label: z.string().trim().min(1).max(300),
  source: z.enum(["deterministic", "judge", "human"]),
  points: z.number().int().nonnegative().max(100),
  severity: z.enum(["blocker", "scored"]),
  layer: z.enum(GATE_LAYERS).optional(),
  metric: z.enum(EVAL_METRIC_KEYS).optional(),
  graderId: z.string().trim().min(1).optional(),
  rubric: z.string().trim().min(1).max(4000).optional()
}).strict();

export const caseManifestSchema = z.object({
  schemaVersion: z.union([z.literal(1), z.literal(2)]),
  id: z.string().trim().regex(/^[A-Z][A-Z0-9-]{1,30}$/),
  version: z.number().int().positive(),
  lifecycle: z.enum(CASE_LIFECYCLES).optional(),
  title: z.string().trim().min(1).max(200),
  family: z.enum(EVAL_FAMILIES),
  difficulty: z.enum(EVAL_DIFFICULTIES),
  runModes: z.array(z.enum(EVAL_RUN_MODES)).min(1),
  description: z.string().trim().min(1).max(2000),
  goal: z.string().trim().min(1).max(8000),
  tags: z.array(z.string().trim().min(1).max(60)).max(20),
  timeoutMs: z.number().int().min(30_000).max(3_600_000),
  inputs: z.array(inputSchema).min(1).max(30),
  liveInputs: z.array(inputSchema).max(30).optional(),
  networkHosts: z.array(z.string().trim().min(1).max(255)).max(20).optional(),
  expectedOutputs: z.array(z.string().trim().min(1).max(300)).min(1).max(30),
  graders: z.array(graderSpecSchema).min(1).max(80),
  criteria: z.array(criterionSchema).min(2).max(80),
  budgets: budgetSchema.optional(),
  humanReview: z.object({
    prompt: z.string().trim().min(1).max(2000),
    sampleRate: z.number().min(0).max(1)
  }).strict()
}).strict();

export const experimentConfigSchema = z.object({
  name: z.string().trim().min(1).max(160),
  caseIds: z.array(z.string().trim().min(1).max(40)).min(1).max(100),
  executorIds: z.array(z.string().trim().min(1).max(80)).min(1).max(10),
  repetitions: z.number().int().min(1).max(5),
  runMode: z.enum(["offline", "live"]),
  autoJudge: z.boolean(),
  autoRetry: z.boolean(),
  maxConcurrency: z.number().int().min(1).max(8),
  baselineExperimentId: z.string().trim().min(1).max(120).nullable().optional()
}).strict();

export const humanReviewInputSchema = z.object({
  reviewer: z.string().trim().min(1).max(120),
  decision: z.enum(["pass", "fail", "unknown"]),
  note: z.string().max(8000),
  overrideNote: z.string().max(8000).optional()
}).strict().superRefine((value, context) => {
  if ((value.decision === "fail" || value.decision === "unknown") && !value.note.trim()) {
    context.addIssue({ code: "custom", path: ["note"], message: "失败或未知结论必须填写说明" });
  }
});

export type CaseManifestValidation =
  | { success: true; data: CaseManifest }
  | { success: false; issues: Array<{ path: string; message: string }> };

export function validateCaseManifest(input: unknown): CaseManifestValidation {
  const parsed = caseManifestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.map(String).join("."),
        message: issue.message
      }))
    };
  }
  const manifest = parsed.data;
  const issues: z.ZodIssue[] = [];
  const graderIds = new Set(manifest.graders.map((grader) => grader.id));
  const criterionIds = new Set<string>();
  const totals = { deterministic: 0, judge: 0, human: 0 };
  for (const criterion of manifest.criteria) {
    if (criterionIds.has(criterion.id)) {
      issues.push({ code: "custom", path: ["criteria"], message: `重复评分项：${criterion.id}` });
    }
    criterionIds.add(criterion.id);
    const layer = criterion.layer ?? "result";
    if (layer === "result") {
      totals[criterion.source] += criterion.points;
    } else if (criterion.points !== 0) {
      issues.push({
        code: "custom",
        path: ["criteria"],
        message: `${layer} 层评分项 ${criterion.id} 是独立门禁，points 必须为 0`
      });
    }
    if (criterion.source === "deterministic" && (!criterion.graderId || !graderIds.has(criterion.graderId))) {
      issues.push({ code: "custom", path: ["criteria"], message: `确定性评分项 ${criterion.id} 缺少有效 graderId` });
    }
    if (criterion.source === "judge" && !criterion.rubric) {
      issues.push({ code: "custom", path: ["criteria"], message: `模型评分项 ${criterion.id} 缺少 rubric` });
    }
  }
  if (totals.deterministic !== 60 || totals.judge !== 30 || totals.human !== 10) {
    issues.push({
      code: "custom",
      path: ["criteria"],
      message: `评分权重必须为确定性 60、裁判 30、人工 10，当前为 ${totals.deterministic}/${totals.judge}/${totals.human}`
    });
  }
  if (!manifest.criteria.some((criterion) => criterion.severity === "blocker")) {
    issues.push({ code: "custom", path: ["criteria"], message: "至少需要一个 blocker" });
  }
  const usedGraders = new Set(manifest.criteria.map((criterion) => criterion.graderId).filter(Boolean));
  for (const grader of manifest.graders) {
    if (!usedGraders.has(grader.id)) {
      issues.push({ code: "custom", path: ["graders"], message: `grader ${grader.id} 未被任何评分项使用` });
    }
  }
  if (issues.length > 0) {
    return {
      success: false,
      issues: issues.map((issue) => ({ path: issue.path.map(String).join("."), message: issue.message }))
    };
  }
  return { success: true, data: manifest as CaseManifest };
}

export const GRADER_KIND_VALUES = GRADER_KINDS;
