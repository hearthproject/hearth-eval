import { randomUUID } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, extname, join, relative } from "node:path";
import type { ArtifactMap, EvalTaskRequest, EvalTrace } from "@hearth/eval-core";
import type { AgentAdapter, AgentArtifactRequest, AgentTask, AgentTaskView } from "./agent-adapter.ts";
import { HearthOsAdapter, type HearthOsRunResult } from "./hearth-os-adapter.ts";

type InternalTask = AgentTask & { outputDir: string; workspace: string; result: HearthOsRunResult | null; startedAt: string; finishedAt: string | null };

const TEXT_EXTENSIONS = new Set([".txt", ".md", ".json", ".jsonl", ".csv", ".yaml", ".yml", ".html", ".xml", ".log"]);

/**
 * Turn the one-shot `run-agent` bridge into an AgentAdapter so the executor
 * selector can choose Hearth OS exactly like Hearth or a native provider.
 */
export class HearthOsAgentAdapter implements AgentAdapter {
  readonly baseUrl = "hearth-os://local";
  private readonly engine: HearthOsAdapter;
  private readonly outputRoot: string;
  private readonly tasks = new Map<string, InternalTask>();

  constructor(options: { engine: HearthOsAdapter; outputRoot: string });
  constructor(options: { hearthRoot: string; model: string; baseUrl: string; apiKey: string; outputRoot: string; sandbox?: string; timeoutMs?: number });
  constructor(options: {
    engine?: HearthOsAdapter;
    hearthRoot?: string;
    model?: string;
    baseUrl?: string;
    apiKey?: string;
    outputRoot: string;
    sandbox?: string;
    timeoutMs?: number;
  }) {
    this.engine = options.engine ?? new HearthOsAdapter({
      hearthRoot: options.hearthRoot ?? "",
      model: options.model ?? "",
      baseUrl: options.baseUrl ?? "",
      apiKey: options.apiKey ?? "",
      ...(options.sandbox ? { sandbox: options.sandbox } : {}),
      ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {})
    });
    this.outputRoot = options.outputRoot;
    mkdirSync(this.outputRoot, { recursive: true });
  }

  async createTask(body: EvalTaskRequest): Promise<{ task: AgentTask; created: boolean }> {
    const id = `hearth-os-${randomUUID()}`;
    const outputDir = join(this.outputRoot, id);
    const workspace = join(outputDir, "workspace");
    mkdirSync(workspace, { recursive: true });
    for (const input of body.inputs) {
      if (input.kind === "file" && existsSync(input.value)) {
        cpSync(input.value, join(workspace, basename(input.value)), { recursive: true });
      }
    }
    const task: InternalTask = {
      id,
      status: "queued",
      externalRef: body.externalRef,
      outputDir,
      workspace,
      result: null,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      artifacts: [],
      runs: [{ attempt: 1, status: "queued" }],
      approvals: []
    };
    this.tasks.set(id, task);
    const instruction = buildInstruction(body, workspace);
    void this.engine.run({
      instruction,
      workspace,
      outDir: outputDir,
      ...(body.timeoutMs ? { maxDurationSeconds: Math.max(1, Math.floor(body.timeoutMs / 1000)) } : {})
    }).then((result) => {
      task.result = result;
      task.status = result.status === "completed" ? "completed" : result.status;
      task.finishedAt = new Date().toISOString();
      task.runs = [{ attempt: 1, status: task.status, ...(result.usage ? { usage: result.usage as { inputTokens?: number; outputTokens?: number } } : {}) }];
      task.artifacts = listArtifacts(workspace);
    }).catch((error) => {
      task.status = "failed";
      task.error = { message: error instanceof Error ? error.message : String(error) };
      task.finishedAt = new Date().toISOString();
      task.runs = [{ attempt: 1, status: "failed" }];
    });
    return { task: publicTask(task), created: true };
  }

  async getTask(taskId: string): Promise<AgentTaskView> {
    const task = this.requireTask(taskId);
    return {
      task: publicTask(task),
      ...(task.artifacts ? { artifacts: task.artifacts.map((artifact) => ({ ...artifact, absolutePath: join(task.workspace, artifact.relativePath) })) } : {}),
      runs: task.runs ?? [],
      approvals: task.approvals ?? [],
      events: task.result ? [{ type: "hearth-os.result", at: task.finishedAt, payload: task.result.raw }] : []
    };
  }

  async getArtifacts(request: AgentArtifactRequest): Promise<ArtifactMap> {
    const task = this.requireTask(request.taskId);
    return readArtifacts(task.workspace);
  }

  async getTrace(taskId: string): Promise<EvalTrace> {
    const task = this.requireTask(taskId);
    const result = task.result;
    return {
      taskId,
      fetchedAt: new Date().toISOString(),
      events: [{
        seq: 1,
        type: "hearth-os.result",
        runId: taskId,
        step: result?.turns ?? 0,
        phase: "other",
        payload: { status: task.status, summary: result?.summary ?? null, toolCalls: result?.toolCalls ?? 0 },
        createdAt: task.finishedAt ?? task.startedAt
      }],
      truncated: false,
      steps: result?.turns ?? 0,
      toolCalls: result?.toolCalls ?? 0,
      approvals: 0,
      effects: 0,
      sideEffectCalls: 0,
      duplicateEffects: 0,
      compactions: 0,
      artifacts: task.artifacts?.length ?? 0,
      errors: [],
      primaryCause: "none"
    };
  }

  async getCost(): Promise<{ usd: number | null; pricingSnapshotId: string | null }> {
    return { usd: null, pricingSnapshotId: null };
  }

  async cancelTask(taskId: string): Promise<Record<string, unknown>> {
    const task = this.requireTask(taskId);
    if (["completed", "failed", "cancelled"].includes(task.status)) return { status: task.status };
    task.status = "cancelled";
    task.finishedAt = new Date().toISOString();
    return { status: "cancelled" };
  }

  async health(): Promise<Record<string, unknown>> {
    return { ok: true, engine: "hearth-os", baseUrl: this.baseUrl };
  }

  async executors(): Promise<Record<string, unknown>> {
    return { executors: [{ id: "hearth-os", label: "Hearth OS run-agent", kind: "hearth-os", status: "available" }] };
  }

  private requireTask(taskId: string): InternalTask {
    const task = this.tasks.get(taskId);
    if (!task) throw new Error(`hearth-os task not found: ${taskId}`);
    return task;
  }
}

function publicTask(task: InternalTask): AgentTask {
  return {
    id: task.id,
    status: task.status,
    externalRef: task.externalRef ?? null,
    ...(task.error ? { error: task.error } : {}),
    artifacts: task.artifacts ?? [],
    runs: task.runs ?? [],
    approvals: task.approvals ?? []
  };
}

function buildInstruction(body: EvalTaskRequest, workspace: string): string {
  const inputs = body.inputs.map((input) => `- ${input.label}: ${input.kind === "file" ? join(workspace, basename(input.value)) : input.value}`).join("\n");
  return [
    body.title,
    "",
    body.goal,
    "",
    "输入材料（已复制到工作区，可直接读取）：",
    inputs,
    "",
    `工作区：${workspace}`,
    `必须产出：${body.expectedOutputs.join(", ")}`,
    "所有产物写到工作区根目录；不要修改输入文件。"
  ].join("\n");
}

function listArtifacts(workspace: string): Array<{ relativePath: string; mimeType: string; bytes: number }> {
  const artifacts: Array<{ relativePath: string; mimeType: string; bytes: number }> = [];
  walk(workspace, (absolute) => {
    const relativePath = relative(workspace, absolute).replaceAll("\\", "/");
    if (relativePath.startsWith("inputs/")) return;
    const stats = statSync(absolute);
    artifacts.push({ relativePath, mimeType: mimeForArtifact(absolute), bytes: stats.size });
  });
  return artifacts;
}

function readArtifacts(workspace: string): ArtifactMap {
  const artifacts: ArtifactMap = {};
  walk(workspace, (absolute) => {
    const relativePath = relative(workspace, absolute).replaceAll("\\", "/");
    if (relativePath.startsWith("inputs/")) return;
    const stats = statSync(absolute);
    const text = TEXT_EXTENSIONS.has(extname(absolute).toLowerCase())
      ? readFileSync(absolute, "utf8")
      : Buffer.from(`[binary ${mimeForArtifact(absolute)} ${stats.size} bytes]`).toString("utf8");
    artifacts[relativePath] = { text, bytes: stats.size, mimeType: mimeForArtifact(absolute) };
  });
  return artifacts;
}

function walk(directory: string, visit: (file: string) => void): void {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) walk(path, visit);
    else if (entry.isFile()) visit(path);
  }
}

function mimeForArtifact(path: string): string {
  const extension = extname(path).toLowerCase();
  if (extension === ".json") return "application/json";
  if (extension === ".csv") return "text/csv";
  if (extension === ".md") return "text/markdown";
  if (extension === ".png") return "image/png";
  if ([".jpg", ".jpeg"].includes(extension)) return "image/jpeg";
  return "text/plain";
}
