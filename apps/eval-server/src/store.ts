import type { SQLInputValue } from "node:sqlite";
import type { CaseManifest, CaseVersionSummary } from "@hearth/eval-core";

type DbRow = Record<string, SQLInputValue>;

export interface StoredCase {
  summary: CaseVersionSummary;
  manifest: CaseManifest;
  updatedAt: string;
}

export interface RunMetrics {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
  cacheWriteInputTokens?: number;
  reasoningTokens?: number;
  retryCount: number;
  approvalCount: number;
  /** Real USD from the OS pricing snapshot; null when unpriced. */
  costUsd?: number | null;
  pricingSnapshotId?: string | null;
  costBreakdown?: Record<string, unknown> | null;
}


import { ExperimentStore } from "./store/experiment-store.ts";

export class EvalStore extends ExperimentStore {}

export interface RecoverySummary {
  requeued: number;
  resumed: number;
  needsReview: number;
  interrupted: number;
}


