import type {
  BenchmarkImportInput,
  BenchmarkImportResult,
  BenchmarkJobCandidate,
  BenchmarkRun,
  BenchmarkTaskSummary,
  BenchmarkTrial,
  BenchmarkCompareResult,
  CaseCatalogResponse,
  CodexScoreHistory,
  CaseDetailResponse,
  CompareResponse,
  CreateExperimentRequest,
  DashboardResponse,
  EvalEventRecord,
  EvalEventsResponse,
  EvalSystemResponse,
  ExperimentDetailResponse,
  ExperimentRecord,
  ExperimentsResponse,
  HumanReviewRecord,
  ImportedEvaluation,
  ImportedEvaluationInput,
  ImportedBatchInput,
  ReviewQueueItem,
  RegressionReport,
  ReviewsResponse,
  RunArtifactView,
  RunDetailResponse,
  ScenarioBatchDetail,
  ScenarioBatchSummary,
  ScenarioSelfCheck,
  SubmitReviewRequest
} from "@hearth/eval-core/browser";

export interface FailureCandidateView {
  id: string;
  family: string;
  title: string;
  description: string;
  sourceFailureCode: string;
  sourceCases: string[];
  tags: string[];
}

export interface FailureCandidatesResponse {
  scannedRuns: number;
  signals: number;
  candidates: FailureCandidateView[];
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details: unknown = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init.headers ?? {})
    }
  });
  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) as unknown : null;
  } catch {
    payload = text;
  }
  if (!response.ok) {
    const record = asRecord(payload);
    throw new ApiError(
      response.status,
      typeof record?.error === "string" ? record.error : "REQUEST_FAILED",
      typeof record?.message === "string" ? record.message : `请求失败（HTTP ${response.status}）`,
      payload
    );
  }
  return payload as T;
}

export interface CaseFilters {
  family?: string;
  difficulty?: string;
  runMode?: string;
  search?: string;
}

export interface SubmitReviewResult {
  review: HumanReviewRecord;
  run: RunDetailResponse["run"] | null;
  experiment: ExperimentRecord | null;
}

export interface BenchmarkListResponse {
  runs: BenchmarkRun[];
}

export interface BenchmarkJobsResponse {
  root: string;
  jobs: BenchmarkJobCandidate[];
}

export interface BenchmarkDetailResponse {
  run: BenchmarkRun;
  tasks: BenchmarkTaskSummary[];
}

export interface BenchmarkTrialsResponse {
  trials: BenchmarkTrial[];
  total: number;
  limit: number;
  offset: number;
}

export interface BenchmarkTrialResponse {
  trial: BenchmarkTrial;
}

export interface BenchmarkCompareResponse {
  baselineRun: BenchmarkRun;
  candidateRun: BenchmarkRun;
  comparison: BenchmarkCompareResult;
}

export const api = {
  csvLabels: (id:string, artifact:{id:string;name:string}) => request<{title:string;headers:string[];idLabel:string;amountLabel:string;idColumn:string;amountColumn:string;warning?:string}>(`/api/acceptance/hearth/tasks/${encodeURIComponent(id)}/csv-labels`,{method:"POST",body:JSON.stringify({name:artifact.name,artifactId:artifact.id})}),
  cleanOrderCsv: (id:string, input:{name:string;artifactId:string;idColumn:string;amountColumn:string;repair:boolean;review?:{memoryKey:string;revision:number;requirements:string}}) => request<{repaired:boolean;review:string|null;retained:number;removed:Array<{record:number;id:string;reason:string}>;csv:string;sha256:string;directory:string}>(`/api/acceptance/hearth/tasks/${encodeURIComponent(id)}/orders`, { method:"POST",body:JSON.stringify(input) }),
  submitAccuracy: (entries:{id:string;correct:boolean}[]) => request<{correct:number;total:number}>("/api/acceptance/metrics/accuracy",{method:"POST",body:JSON.stringify(entries)}),
  verdictAccuracy: () => request<{correct:number;reviewed:number;total:number}>("/api/acceptance/metrics/accuracy"),
  setReference: (id:string,verdict:"passed"|"failed") => request<import("@hearth/eval-core/browser").AcceptanceJob>(`/api/acceptance/${encodeURIComponent(id)}/reference`,{method:"PUT",body:JSON.stringify({verdict})}),
  hearthTasks: () => request<Array<{id:string; title:string; status:string}>>("/api/acceptance/hearth/tasks"),
  hearthOutputs: (id:string) => request<{goal:string; artifacts:Array<{id:string;name:string}>}>(`/api/acceptance/hearth/tasks/${encodeURIComponent(id)}`),
  checkHearthOutput: (id:string,input:{name:string;artifactId:string;required:string;memoryKey:string}) => request<{passed:boolean;missing:string[];sha256:string;semantic:import("@hearth/eval-core/browser").AcceptanceSemanticReview|null;snapshot:import("@hearth/eval-core/browser").ContextSnapshot|null}>(`/api/acceptance/hearth/tasks/${encodeURIComponent(id)}/check`, {method:"POST",body:JSON.stringify(input)}),
  acceptanceDefaults: () => request<import("@hearth/eval-core/browser").AcceptanceDefaults>("/api/acceptance/defaults"),
  acceptanceMemory: (key: string) => request<import("@hearth/eval-core/browser").AcceptanceMemoryView>(`/api/acceptance/memory/${encodeURIComponent(key)}`),
  saveAcceptanceMemory: (key: string, content: string, expectedRevision: number) => request<import("@hearth/eval-core/browser").SharedMemory>(`/api/acceptance/memory/${encodeURIComponent(key)}`, { method: "PUT", body: JSON.stringify({ content, expectedRevision }) }),
  acceptances: () => request<import("@hearth/eval-core/browser").AcceptanceJob[]>("/api/acceptance"),
  acceptance: (id: string) => request<import("@hearth/eval-core/browser").AcceptanceJob>(`/api/acceptance/${encodeURIComponent(id)}`),
  startAcceptance: (input: import("@hearth/eval-core/browser").AcceptanceInput) => request<import("@hearth/eval-core/browser").AcceptanceJob>("/api/acceptance", { method: "POST", body: JSON.stringify(input) }),
  controlAcceptance: (id: string, action: "resume" | "stop") => request<import("@hearth/eval-core/browser").AcceptanceJob>(`/api/acceptance/${encodeURIComponent(id)}/${action}`, { method: "POST", body: "{}" }),
  diagnoses: () => request<Array<Omit<import("@hearth/eval-core/browser").DiagnosisJob, "evidence">>>("/api/diagnoses"),
  diagnosis: (id: string) => request<import("@hearth/eval-core/browser").DiagnosisJob>(`/api/diagnoses/${encodeURIComponent(id)}`),
  startDiagnosis: (experimentId: string, rerunBudget: number) => request<import("@hearth/eval-core/browser").DiagnosisJob>("/api/diagnoses", { method: "POST", body: JSON.stringify({ experimentId, rerunBudget }) }),
  controlDiagnosis: (id: string, action: "approve" | "resume" | "stop", approved?: boolean) => request<import("@hearth/eval-core/browser").DiagnosisJob>(`/api/diagnoses/${encodeURIComponent(id)}/${action}`, { method: "POST", body: JSON.stringify(action === "approve" ? { approved } : {}) }),
  calibration: () => request<import("@hearth/eval-core/browser").CalibrationReport>("/api/evaluation/calibration"),
  codexSetup: () => request<{ hook: string; rules: string }>("/api/codex/setup"),
  generateCodexRules: (description: string) => request<{ requiredText: string[]; unsupported: string[] }>(
    "/api/codex/generate-rules", { method: "POST", body: JSON.stringify({ description }) }
  ),
  codexScores: (before: number | null) => request<CodexScoreHistory>(
    before === null ? "/api/codex/scores" : `/api/codex/scores?before=${before}`
  ),
  importedEvaluations: () => request<Array<Pick<ImportedEvaluation, "id" | "title" | "createdAt">>>("/api/imported-evaluations"),
  importedEvaluation: (id: string) => request<ImportedEvaluation>(`/api/imported-evaluations/${encodeURIComponent(id)}`),
  createImportedEvaluation: (input: ImportedEvaluationInput) => request<ImportedEvaluation>("/api/imported-evaluations", {
    method: "POST", body: JSON.stringify(input)
  }),
  createImportedBatch: (input: ImportedBatchInput) => request<{ evaluation: ImportedEvaluation; token: string }>(
    "/api/imported-evaluations/batches", { method: "POST", body: JSON.stringify(input) }
  ),
  scenarioCatalog: () => request<Array<{ id: string; title: string }>>("/api/scenarios/catalog"),
  scenarioSelfCheck: () => request<ScenarioSelfCheck>("/api/scenarios/self-check"),
  startScenarioSelfCheck: (scenarioId?: string) => request<ScenarioSelfCheck>("/api/scenarios/self-check", {
    method: "POST", body: JSON.stringify(scenarioId ? { scenarioId } : {})
  }),
  scenarioBatches: () => request<ScenarioBatchSummary[]>("/api/scenarios"),
  scenarioBatch: (id: string) => request<ScenarioBatchDetail>(`/api/scenarios/${encodeURIComponent(id)}`),
  scenarioEvidence: (id: string, scenarioId: string, repetition: number) => request<unknown>(
    `/api/scenarios/${encodeURIComponent(id)}/${encodeURIComponent(scenarioId)}/${repetition}/evidence`
  ),
  dashboard: () => request<DashboardResponse>("/api/dashboard"),
  system: () => request<EvalSystemResponse>("/api/system"),
  judgeSettings: () => request<import("@hearth/eval-core/browser").JudgeSettingsResponse>("/api/system/judge"),
  saveJudgeSettings: (input: import("@hearth/eval-core/browser").JudgeSettingsInput) => request<import("@hearth/eval-core/browser").JudgeSettingsResponse>("/api/system/judge", { method: "PUT", body: JSON.stringify(input) }),
  testJudge: (input: import("@hearth/eval-core/browser").JudgeSettingsInput) => request<import("@hearth/eval-core/browser").JudgeTestResult>("/api/system/judge/test", { method: "POST", body: JSON.stringify(input) }),
  storageSettings: () => request<import("@hearth/eval-core/browser").StorageSettingsResponse>("/api/system/storage"),
  saveStorageSettings: (input: { dataDir: string; artifactRoot: string }) => request<import("@hearth/eval-core/browser").StorageSettingsResponse>("/api/system/storage", { method: "PUT", body: JSON.stringify(input) }),
  directories: (path?: string) => request<import("@hearth/eval-core/browser").DirectoryListing>(`/api/system/directories${path ? `?path=${encodeURIComponent(path)}` : ""}`),
  cases: (filters: CaseFilters = {}) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value) query.set(key, value);
    }
    return request<CaseCatalogResponse>(`/api/cases${query.size > 0 ? `?${query.toString()}` : ""}`);
  },
  caseDetail: (caseKey: string) => request<CaseDetailResponse>(`/api/cases/${encodeURIComponent(caseKey)}`),
  experiments: () => request<ExperimentsResponse>("/api/experiments"),
  experiment: (id: string) => request<ExperimentDetailResponse>(`/api/experiments/${encodeURIComponent(id)}`),
  variants: () => request<{ variants: Array<{ id: string; label: string; description?: string; overrides?: Record<string, unknown> }> }>("/api/evidence/variants"),
  variantMetrics: () => request<Record<string, unknown>>("/api/evidence/variants/metrics"),
  evidenceHealth: () => request<{ ok: boolean; os?: Record<string, unknown> }>("/api/evidence/health"),
  evidenceManifest: (runId: string) => request<Record<string, unknown>>(`/api/evidence/runs/${encodeURIComponent(runId)}/manifest`),
  evidenceBundle: (runId: string, taskId?: string) => request<Record<string, unknown>>(`/api/evidence/runs/${encodeURIComponent(runId)}/bundle${taskId ? `?taskId=${encodeURIComponent(taskId)}` : ""}`),
  evidenceCost: (taskId: string) => request<Record<string, unknown>>(`/api/evidence/cost/tasks/${encodeURIComponent(taskId)}`),
  evidenceProvenance: (taskId: string) => request<{ taskId: string; graph: Record<string, unknown>; chains: Array<Record<string, unknown>> }>(`/api/evidence/tasks/${encodeURIComponent(taskId)}/provenance`),
  evidencePolicy: (taskId: string) => request<Record<string, unknown>>(`/api/evidence/policy/${encodeURIComponent(taskId)}`),
  evidencePolicyPreflight: (body: { taskId: string; actions: Array<Record<string, unknown>>; policy?: Record<string, unknown> }) => request<Record<string, unknown>>("/api/evidence/policy/preflight", { method: "POST", body: JSON.stringify(body) }),
  evidenceReplay: (body: { runId: string; mode?: string; timeoutMs?: number }) => request<Record<string, unknown>>("/api/evidence/replay", { method: "POST", body: JSON.stringify(body) }),
  evidenceFork: (body: { runId: string; checkpointSeq?: number; label?: string; timeoutMs?: number }) => request<Record<string, unknown>>("/api/evidence/fork", { method: "POST", body: JSON.stringify(body) }),
  failureCases: () => request<{ cases: Array<Record<string, unknown>> }>("/api/evidence/failure-cases"),
  compileFailureFromRun: (body: { runId: string; taskId?: string; caseId?: string | null; family?: string; difficulty?: string; primaryCause?: string; force?: boolean }) => request<Record<string, unknown>>("/api/evidence/failure-cases/from-run", { method: "POST", body: JSON.stringify(body) }),
  evidenceExperimentManifest: (id: string) => request<Record<string, unknown>>(`/api/evidence/experiments/${encodeURIComponent(id)}/manifest`),
  evidenceExperimentCompare: (left: string, right: string) => request<Record<string, unknown>>(`/api/evidence/experiments/compare?left=${encodeURIComponent(left)}&right=${encodeURIComponent(right)}`),
  evidenceRegressionGate: (body: Record<string, unknown>) => request<Record<string, unknown>>("/api/evidence/regression-gate", { method: "POST", body: JSON.stringify(body) }),
  createExperiment: (body: CreateExperimentRequest) => request<ExperimentRecord>("/api/experiments", {
    method: "POST",
    body: JSON.stringify(body)
  }),
  cancelExperiment: (id: string) => request<ExperimentRecord>(`/api/experiments/${encodeURIComponent(id)}/cancel`, {
    method: "POST",
    body: "{}"
  }),
  run: (id: string) => request<RunDetailResponse>(`/api/runs/${encodeURIComponent(id)}?includeTask=false`),
  runTask: (id: string) => request<Record<string, unknown> | null>(`/api/runs/${encodeURIComponent(id)}/task`),
  reviews: () => request<ReviewsResponse>("/api/reviews"),
  submitReview: (id: string, body: SubmitReviewRequest) => request<SubmitReviewResult>(`/api/runs/${encodeURIComponent(id)}/review`, {
    method: "POST",
    body: JSON.stringify(body)
  }),
  compare: (left: string, right: string) => {
    const query = new URLSearchParams({ left, right });
    return request<CompareResponse>(`/api/compare?${query.toString()}`);
  },
  regression: (id: string) => request<RegressionReport>(`/api/experiments/${encodeURIComponent(id)}/regression`),
  events: (input: { after?: number; limit?: number; experimentId?: string; runId?: string } = {}) => {
    const query = new URLSearchParams();
    if (input.after !== undefined) query.set("after", String(input.after));
    if (input.limit !== undefined) query.set("limit", String(input.limit));
    if (input.experimentId) query.set("experimentId", input.experimentId);
    if (input.runId) query.set("runId", input.runId);
    return request<EvalEventsResponse>(`/api/events${query.size > 0 ? `?${query.toString()}` : ""}`);
  },
  artifact: (runId: string, path: string) => {
    const encodedPath = path.split("/").map(encodeURIComponent).join("/");
    return request<RunArtifactView>(`/api/runs/${encodeURIComponent(runId)}/artifacts/${encodedPath}`);
  },
  artifactRawUrl: (runId: string, path: string) => {
    const encodedPath = path.split("/").map(encodeURIComponent).join("/");
    return `/api/runs/${encodeURIComponent(runId)}/artifacts-raw/${encodedPath}`;
  },
  caseInputUrl: (caseKey: string, path: string) => `/api/cases/${encodeURIComponent(caseKey)}/input?path=${encodeURIComponent(path)}`,
  benchmarks: () => request<BenchmarkListResponse>("/api/benchmarks"),
  failureCandidates: () => request<FailureCandidatesResponse>("/api/benchmarks/failure-candidates"),
  benchmarkJobs: () => request<BenchmarkJobsResponse>("/api/benchmarks/jobs"),
  importBenchmark: (input: BenchmarkImportInput) => request<BenchmarkImportResult>("/api/benchmarks/import", {
    method: "POST",
    body: JSON.stringify(input)
  }),
  importHearthBenchmark: (input: { reportPath: string; datasetName?: string | undefined; datasetVersion?: string | undefined; dryRun?: boolean | undefined }) => request<BenchmarkImportResult>("/api/benchmarks/import-hearth", {
    method: "POST",
    body: JSON.stringify(input)
  }),
  startFixtureRun: () => request<{ id: string; status: string; log: string[] }>("/api/benchmarks/fixture-runs", {
    method: "POST",
    body: "{}"
  }),
  fixtureRun: (id: string) => request<{ id: string; status: string; log: string[]; reportPath: string | null; error: string | null; finishedAt: string | null }>(`/api/benchmarks/fixture-runs/${encodeURIComponent(id)}`),
  benchmark: (id: string) => request<BenchmarkDetailResponse>(`/api/benchmarks/${encodeURIComponent(id)}`),
  benchmarkTrials: (id: string, filters: { taskKey?: string; status?: string; limit?: number; offset?: number } = {}) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== "") query.set(key, String(value));
    }
    return request<BenchmarkTrialsResponse>(`/api/benchmarks/${encodeURIComponent(id)}/trials${query.size > 0 ? `?${query.toString()}` : ""}`);
  },
  benchmarkTrial: (id: string, trialId: string) => request<BenchmarkTrialResponse>(
    `/api/benchmarks/${encodeURIComponent(id)}/trials/${encodeURIComponent(trialId)}`
  ),
  reimportBenchmark: (id: string, jobDir?: string) => request<BenchmarkImportResult>(
    `/api/benchmarks/${encodeURIComponent(id)}/reimport`,
    { method: "POST", body: JSON.stringify(jobDir ? { jobDir } : {}) }
  ),
  benchmarkExportUrl: (id: string) => `/api/benchmarks/${encodeURIComponent(id)}/export?format=csv`,
  compareBenchmarks: (candidate: string, baseline: string) => {
    const query = new URLSearchParams({ baseline });
    return request<BenchmarkCompareResponse>(`/api/benchmarks/${encodeURIComponent(candidate)}/compare?${query.toString()}`);
  }
};

export function latestEventSeq(events: EvalEventRecord[]): number {
  return events.reduce((max, event) => Math.max(max, event.seq), 0);
}

export function reviewItemRunId(item: ReviewQueueItem): string {
  return item.run.id;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}
