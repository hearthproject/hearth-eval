import type {
  CaseManifest,
  CaseVersionSummary,
  EvalEventRecord,
  EvalFamily,
  EvalTrace,
  ExperimentComparison,
  ExperimentRecord,
  ExperimentRunRecord,
  ExperimentSummary,
  GraderResultRecord,
  HumanReviewRecord,
  MetricSummary,
  ReviewTriggerKind
} from "./types.ts";

export interface CreateExperimentRequest {
  name?: string;
  caseIds: string[];
  executorIds: string[];
  repetitions: number;
  runMode: "offline" | "live";
  autoJudge: boolean;
  autoRetry: boolean;
  judgeVotes?: 1 | 3;
  judgeBlind?: boolean;
  maxConcurrency: number;
  baselineExperimentId?: string | null;
  harnessVariantId?: string;
  maxCostUsd?: number;
}

export interface CaseCatalogResponse {
  cases: CaseVersionSummary[];
  counts: Record<EvalFamily, number>;
  generatedAt: string;
}

export interface CaseDetailResponse {
  case: CaseVersionSummary;
  manifest: CaseManifest;
  hasGolden: boolean;
}

export interface ExperimentsResponse {
  experiments: ExperimentRecord[];
}

export interface ExperimentDetailResponse {
  experiment: ExperimentRecord;
  runs: ExperimentRunRecord[];
  summary: ExperimentSummary | null;
  events: EvalEventRecord[];
}

export interface RunArtifactView {
  path: string;
  bytes: number;
  mimeType: string;
  preview: string | null;
}

export interface RunDetailResponse {
  run: ExperimentRunRecord;
  case: CaseVersionSummary | null;
  manifest: CaseManifest | null;
  graders: GraderResultRecord[];
  review: HumanReviewRecord | null;
  events: EvalEventRecord[];
  artifacts: RunArtifactView[];
  trace: EvalTrace | null;
  metrics: MetricSummary[];
  hearthTask: Record<string, unknown> | null;
}

export interface ReviewQueueItem {
  run: ExperimentRunRecord;
  case: CaseVersionSummary | null;
  experimentName: string;
  reasons: ReviewTriggerKind[];
  summary: string;
}

export interface ReviewsResponse {
  reviews: ReviewQueueItem[];
}

export interface SubmitReviewRequest {
  decision: "pass" | "fail" | "unknown";
  reviewer?: string;
  note?: string;
}

export interface CompareResponse extends ExperimentComparison {
  leftName: string | null;
  rightName: string | null;
  caseDeltas: CaseDelta[];
  caseVersionMismatches: string[];
  environmentDifferences: EnvironmentDifference[];
}

export interface CaseDelta {
  caseKey: string;
  leftVersions: number[];
  rightVersions: number[];
  leftRuns: number;
  rightRuns: number;
  leftPassRate: number | null;
  rightPassRate: number | null;
  passRateDelta: number | null;
  leftAvgScore: number | null;
  rightAvgScore: number | null;
  scoreDelta: number | null;
  versionMismatch: boolean;
}

export interface EnvironmentDifference {
  label: string;
  left: string | number | null;
  right: string | number | null;
}

export interface ReplayCaseResult {
  runId: string;
  caseKey: string;
  executorId: string;
  repetition: number;
  baselineRunId: string | null;
  baselineStatus: string | null;
  baselineScore: number | null;
  verdict: "passed" | "failed" | "needs_review" | null;
  score: number | null;
  delta: number | null;
  deterministicChanged: boolean;
  changedCriteria: string[];
  regression: boolean;
  reason: string | null;
}

export interface RegressionReport {
  experimentId: string;
  baselineExperimentId: string;
  replayable: number;
  skipped: number;
  regressions: number;
  fixes: number;
  missingEvidence: number;
  blockingMissingEvidence: number;
  regressionBlocked: boolean;
  reasons: string[];
  cases: ReplayCaseResult[];
  generatedAt: string;
}

export interface EvalExecutorOption {
  id: string;
  name: string;
  description: string;
  capabilities: string[];
  canRun: boolean;
  version: string | null;
  issues: string[];
}

export interface EvalSystemResponse {
  evalVersion: string;
  hearthUrl: string;
  hearthReachable: boolean;
  hearthStatus: string;
  judgeConfigured: boolean;
  judgeModel: string | null;
  executors: EvalExecutorOption[];
  catalogCases: number;
  catalogIssues: number;
  artifactRoot: string;
  dataDir: string;
  runningExperiments: number;
  pendingReviews: number;
  generatedAt: string;
}

export interface DashboardResponse {
  catalog: CaseCatalogResponse;
  recentExperiments: ExperimentRecord[];
  latestSummary: ExperimentSummary | null;
  pendingReviews: number;
  runningExperiments: number;
  system: EvalSystemResponse;
}

export interface EvalEventsResponse {
  events: EvalEventRecord[];
}
export interface JudgeSettingsInput {
  providerId?: string;
  providerName?: string;
  protocol?: "openai-chat" | "openai-responses" | "anthropic-messages" | "gemini";
  baseUrl?: string;
  model?: string;
  apiKey?: string;
}
export interface JudgeSettingsResponse {
  configured: boolean;
  settings: Required<Omit<JudgeSettingsInput, "apiKey">> & { hasApiKey: boolean; apiKeyMasked: string | null };
}
export interface JudgeTestResult { ok: boolean; reply?: string; error?: string; elapsedMs?: number }
export interface StorageSettingsResponse {
  current: { dataDir: string; artifactRoot: string };
  next: { dataDir: string; artifactRoot: string };
  overrides: { dataDir: boolean; artifactRoot: boolean };
  restartRequired: boolean;
}
export interface DirectoryListing { path: string; parent: string; directories: Array<{ name: string; path: string }> }
