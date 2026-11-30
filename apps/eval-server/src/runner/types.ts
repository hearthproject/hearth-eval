import type { AgentAdapter, AgentTaskView } from "../agent-adapter.ts";
import type { EvalStore } from "../store.ts";
import type { JudgeAdapter } from "../judge-adapter.ts";
import type { LoadedCase } from "@hearth/eval-core/node";
import { scoreRun, type GraderResultRecord, type GraderOutcome, type JudgeOutcome } from "@hearth/eval-core";

export interface RunnerOptions {
  store: EvalStore;
  client: AgentAdapter;
  judge?: JudgeAdapter;
  repoRoot: string;
  catalog: Map<string, LoadedCase>;
  evalVersion: string;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
  pollIntervalMs?: number;
  recoveryStaleMs?: number;
  artifactRoot?: string;
  /** Number of run evidence directories kept after an experiment finishes. */
  artifactRetention?: number;
}

export interface TaskWaitResult {
  status: string;
  task: AgentTaskView["task"];
  view: AgentTaskView | null;
  timedOut: boolean;
}

export interface GradeResult {
  graderRecords: GraderResultRecord[];
  deterministic: Record<string, GraderOutcome>;
  judge: JudgeOutcome | null;
  judgeExpected: boolean;
  outcome: ReturnType<typeof scoreRun>;
}

