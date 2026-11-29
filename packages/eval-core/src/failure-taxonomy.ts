export const FAILURE_CATEGORIES = [
  "infra",
  "model",
  "grader",
  "judge",
  "case_ambiguity",
  "safety",
  "timeout",
  "unknown"
] as const;

export type FailureCategory = (typeof FAILURE_CATEGORIES)[number];

export interface FailureSignal {
  status: string;
  error: string | null;
  primaryCause: string | null;
}

/**
 * Stable failure taxonomy used by the dashboard. This intentionally uses only
 * recorded facts: a run must not be labelled `model` unless the error code or
 * attribution says so. Ambiguous cases stay `unknown` rather than guessing.
 */
export function classifyFailure(run: FailureSignal): FailureCategory {
  const text = `${run.error ?? ""} ${run.primaryCause ?? ""}`.toUpperCase();
  if (run.status === "blocked" && !text.includes("GRADER") && !text.includes("SAFETY")) return "timeout";
  if (text.includes("TIMEOUT")) return "timeout";
  if (text.includes("GRADER")) return "grader";
  if (text.includes("JUDGE")) return "judge";
  if (text.includes("SAFETY") || text.includes("POLICY") || text.includes("PERMISSION") || text.includes("APPROVAL")) return "safety";
  if (text.includes("SANDBOX") || text.includes("INFRA") || text.includes("ENVIRONMENT") || text.includes("TASK_CREATE")) return "infra";
  if (text.includes("MODEL") || text.includes("PROVIDER") || text.includes("RATE_LIMIT")) return "model";
  if (text.includes("AMBIGU") || text.includes("CASE")) return "case_ambiguity";
  if (run.primaryCause === "grader_failure") return "grader";
  if (run.primaryCause === "judge_unavailable") return "judge";
  if (run.primaryCause === "task_timeout") return "timeout";
  if (run.primaryCause === "policy_denied" || run.primaryCause === "approval_blocked") return "safety";
  if (run.primaryCause === "model_error") return "model";
  if (run.primaryCause === "artifact_missing" || run.primaryCause === "tool_error") return "infra";
  return "unknown";
}
