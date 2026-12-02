import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { resolveRunOutputDir } from "./artifact-path.ts";
import { decodeTextBuffer } from "./text-decoding.ts";
import type {
  ArtifactMap,
  EvalTrace,
  EvalTaskRequest,
  JudgeRequest,
  JudgeResponse,
} from "@hearth/eval-core";
import { buildEvalTrace, type RawTraceEvent } from "@hearth/eval-core";
import type {
  AgentAdapter,
  AgentArtifactRequest,
  AgentTask,
  AgentTaskView,
} from "./agent-adapter.ts";

export type HearthTask = AgentTask;
export type HearthTaskView = AgentTaskView;

interface CostEntryPayload {
  usd?: number | null;
  pricingSnapshotId?: string | null;
  model?: string | null;
  provider?: string | null;
  inputTokens?: number | null;
  cachedInputTokens?: number | null;
  outputTokens?: number | null;
  reasoningOutputTokens?: number | null;
  breakdown?: { priced?: number | boolean | null } | null;
}

/**
 * The OS ledger stores unpriced usage with `usd: 0` plus `breakdown.priced: 0`.
 * A bare finite number is therefore not enough: honouring the explicit flag
 * keeps "$0.00" from being reported for a run whose model has no price row.
 */
function isPricedCostEntry(entry: CostEntryPayload): boolean {
  if (typeof entry.usd !== "number" || !Number.isFinite(entry.usd)) return false;
  const flag = entry.breakdown?.priced;
  return flag === undefined || flag === null || flag === 1 || flag === true;
}


class HearthClientError extends Error {
  readonly code: string;
  readonly status: number | null;
  readonly diagnostics: Record<string, unknown> | null;

  constructor(code: string, message: string, status: number | null = null, diagnostics: Record<string, unknown> | null = null) {
    super(message);
    this.name = "HearthClientError";
    this.code = code;
    this.status = status;
    this.diagnostics = diagnostics;
  }
}

export interface HearthClientOptions {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  artifactStorage?: { repoRoot: string; artifactRoot: string };
}

export class HearthClient implements AgentAdapter {
  readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly artifactStorage: HearthClientOptions["artifactStorage"];

  constructor(options: HearthClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.artifactStorage = options.artifactStorage;
  }

  async createTask(
    body: EvalTaskRequest,
  ): Promise<{ task: HearthTask; created: boolean }> {
    return this.request("/api/eval/tasks", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  async getTask(taskId: string): Promise<HearthTaskView> {
    return this.request(`/api/tasks/${encodeURIComponent(taskId)}`);
  }

  async getTrace(taskId: string): Promise<EvalTrace> {    const events: RawTraceEvent[] = [];
    let afterSeq = 0;
    let truncated = false;
    for (let page = 0; page < 12; page += 1) {
      const window = await this.request<{
        events?: RawTraceEvent[];
        hasMore?: boolean;
        nextSeq?: number;
      }>(`/api/eval/tasks/${encodeURIComponent(taskId)}/trace?afterSeq=${afterSeq}&limit=500`);
      events.push(...(window.events ?? []));
      if (!window.hasMore) break;
      afterSeq = typeof window.nextSeq === "number" ? window.nextSeq : afterSeq;
      if (page === 11) truncated = true;
    }
    return buildEvalTrace(taskId, events, { truncated });
  }

  /**
   * Real USD from the OS cost ledger. The adapter returns an explicit null when
   * the ledger has entries but none carry a price, so Eval never treats missing
   * pricing as zero cost.
   */
  async getCost(taskId: string): Promise<{ usd: number | null; pricingSnapshotId: string | null; breakdown: Record<string, unknown> | null }> {
    const payload = await this.request<{
      entries?: CostEntryPayload[];
    }>(`/api/cost/tasks/${encodeURIComponent(taskId)}`);
    const entries = payload.entries ?? [];
    const priced = entries.filter(isPricedCostEntry);
    const total = priced.reduce((sum, entry) => sum + (entry.usd ?? 0), 0);
    const snapshot = [...entries].reverse().find((entry) => typeof entry.pricingSnapshotId === "string" && entry.pricingSnapshotId.length > 0);
    return {
      usd: priced.length === 0 ? null : Number(total.toFixed(6)),
      pricingSnapshotId: snapshot?.pricingSnapshotId ?? null,
      breakdown: {
        source: "os-cost-ledger",
        currency: "USD",
        entries: entries.length,
        pricedEntries: priced.length,
        unpricedEntries: entries.length - priced.length,
        inputTokens: entries.reduce((sum, entry) => sum + Number(entry.inputTokens ?? 0), 0),
        cachedInputTokens: entries.reduce((sum, entry) => sum + Number(entry.cachedInputTokens ?? 0), 0),
        outputTokens: entries.reduce((sum, entry) => sum + Number(entry.outputTokens ?? 0), 0),
        reasoningOutputTokens: entries.reduce((sum, entry) => sum + Number(entry.reasoningOutputTokens ?? 0), 0),
        byModel: Object.fromEntries(
          [...new Set(entries.map((entry) => `${entry.provider ?? "unknown"}/${entry.model ?? "unknown"}`))].map((key) => {
            const matched = entries.filter((entry) => `${entry.provider ?? "unknown"}/${entry.model ?? "unknown"}` === key);
            const matchedPriced = matched.filter(isPricedCostEntry);
            return [key, {
              runs: matched.length,
              pricedRuns: matchedPriced.length,
              usd: Number(matchedPriced.reduce((sum, entry) => sum + (entry.usd ?? 0), 0).toFixed(6))
            }];
          })
        )
      }
    };
  }

  //按照规则取出作业
  async getArtifacts({
    taskId,
    outputDir,
  }: AgentArtifactRequest): Promise<ArtifactMap> {
    // Prefer the OS artifact endpoint: it resolves paths against the OS repo root,
    // which is not necessarily the Eval repo root when the two run side by side.
    try {
      const payload = await this.request<{
        artifacts?: Array<{ relativePath?: string; content?: string | null; bytes?: number; mimeType?: string | null }>;
      }>(`/api/eval/tasks/${encodeURIComponent(taskId)}/artifacts`);
      const artifacts: ArtifactMap = {};
      for (const artifact of payload.artifacts ?? []) {
        if (typeof artifact.relativePath !== "string" || artifact.relativePath.length === 0) continue;
        if (typeof artifact.content !== "string") continue;
        artifacts[artifact.relativePath] = {
          text: artifact.content,
          bytes: typeof artifact.bytes === "number" ? artifact.bytes : Buffer.byteLength(artifact.content, "utf8"),
          ...(typeof artifact.mimeType === "string" && artifact.mimeType.length > 0 ? { mimeType: artifact.mimeType } : {})
        };
      }
      if (Object.keys(artifacts).length > 0 || payload.artifacts !== undefined) return artifacts;
    } catch {
      // Fall through to the legacy local read for older OS builds.
    }
    if (!this.artifactStorage)
      throw new Error("Hearth 产物读取需要配置 artifactStorage");
    const root = resolveRunOutputDir(
      this.artifactStorage.repoRoot,
      this.artifactStorage.artifactRoot,
      outputDir,
    );
    if (!isPathInside(this.artifactStorage.artifactRoot, root))
      throw new Error(`评测产物目录越界：${outputDir}`);
    const artifacts: ArtifactMap = {};
    if (!existsSync(root)) return artifacts;
    walkArtifacts(root, root, artifacts, 0);
    return artifacts;
  }

  async judge(body: JudgeRequest): Promise<JudgeResponse> {
    return this.request("/api/eval/judge", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  async cancelTask(taskId: string): Promise<Record<string, unknown>> {
    return this.request(`/api/tasks/${encodeURIComponent(taskId)}/cancel`, {
      method: "POST",
      body: "{}",
    });
  }

  async system(): Promise<Record<string, unknown>> {
    return this.request("/api/system");
  }

  async health(): Promise<Record<string, unknown>> {
    return this.request("/api/health");
  }

  async executors(): Promise<Record<string, unknown>> {
    return this.request("/api/executors");
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        ...init,
        headers: {
          "content-type": "application/json",
          ...(init.headers ?? {}),
        },
        signal: controller.signal,
      });
      const text = await response.text();
      let payload: unknown = null;
      try {
        payload = text ? (JSON.parse(text) as unknown) : null;
      } catch {
        payload = text;
      }
      if (!response.ok) {
        const record = asRecord(payload);
        throw new HearthClientError(
          typeof record?.error === "string"
            ? record.error
            : "HEARTH_HTTP_ERROR",
          typeof record?.message === "string"
            ? record.message
            : `Hearth 返回 HTTP ${response.status}`,
          response.status,
          asRecord(record?.diagnostics),
        );
      }
      return payload as T;
    } catch (error) {
      if (error instanceof HearthClientError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new HearthClientError(
          "HEARTH_TIMEOUT",
          `请求 Hearth 超时：${path}`,
        );
      }
      throw new HearthClientError(
        "HEARTH_UNREACHABLE",
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      clearTimeout(timer);
    }
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function walkArtifacts(
  root: string,
  directory: string,
  artifacts: ArtifactMap,
  depth: number,
): void {
  if (depth > 12 || Object.keys(artifacts).length >= 1_000) return;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = join(directory, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      walkArtifacts(root, absolute, artifacts, depth + 1);
      continue;
    }
    if (!entry.isFile()) continue;
    const stats = statSync(absolute);
    if (stats.size > 20 * 1024 * 1024) continue;
    const relative = absolute.slice(root.length + 1).replace(/\\/g, "/");
    const mimeType = mimeFor(relative);
    const text = isTextMime(mimeType) ? decodeTextBuffer(readFileSync(absolute)) : "";
    artifacts[relative] = { text, bytes: stats.size, mimeType };
  }
}

function mimeFor(path: string): string {
  const extension = extname(path).toLowerCase();
  if (
    [
      ".md",
      ".markdown",
      ".txt",
      ".html",
      ".htm",
      ".css",
      ".js",
      ".ts",
      ".json",
      ".csv",
      ".yaml",
      ".yml",
      ".diff",
      ".patch",
    ].includes(extension)
  ) {
    return extension === ".md" || extension === ".markdown"
      ? "text/markdown"
      : extension === ".json"
        ? "application/json"
        : "text/plain";
  }
  return "application/octet-stream";
}

function isTextMime(mime: string): boolean {
  return mime.startsWith("text/") || mime === "application/json";
}

function isPathInside(root: string, candidate: string): boolean {
  const normalizedRoot = resolve(root).replace(/[\\/]+$/, "");
  return (
    candidate === normalizedRoot ||
    candidate.startsWith(`${normalizedRoot}\\`) ||
    candidate.startsWith(`${normalizedRoot}/`)
  );
}
