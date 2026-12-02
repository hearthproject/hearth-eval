import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock3,
  Cpu,
  ExternalLink,
  FileText,
  Gauge,
  Info,
  RotateCcw,
  ShieldCheck,
  TerminalSquare,
  X,
  XCircle
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import type { CaseManifest, EvalTrace, GraderResultRecord, RunArtifactView } from "@hearth/eval-core/browser";
import { api } from "../lib/api.ts";
import { useLiveClock } from "../lib/useLiveClock.ts";
import {
  ATTRIBUTION_LABELS,
  EVENT_LABELS,
  GATE_LAYER_LABELS,
  REASON_LABELS,
  executorLabel,
  formatBytes,
  formatDateTime,
  formatDuration,
  isActiveRun,
  shortId
} from "../lib/labels.ts";
import {
  EmptyState,
  ErrorState,
  KeyValue,
  LifecycleRail,
  LoadingState,
  MetricCard,
  PageHeader,
  SectionHeader,
  StatusPill
} from "../components/ui.tsx";

export function RunDetailPage() {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const [reviewer, setReviewer] = useState("local");
  const [note, setNote] = useState("");
  const [previewArtifact, setPreviewArtifact] = useState<RunArtifactView | null>(null);
  const runQuery = useQuery({
    queryKey: ["run", id],
    queryFn: () => api.run(id),
    enabled: Boolean(id),
    refetchIntervalInBackground: true,
    refetchInterval: (query) => {
      const status = query.state.data?.run.status;
      return !status || isActiveRun(status) ? 1_000 : false;
    }
  });
  const active = Boolean(runQuery.data && isActiveRun(runQuery.data.run.status));
  const now = useLiveClock(active);
  const taskQuery = useQuery({
    queryKey: ["run-task", id, runQuery.data?.run.status],
    queryFn: () => api.runTask(id),
    enabled: Boolean(runQuery.data?.run.hearthTaskId),
    refetchInterval: active ? 1_000 : false,
    refetchIntervalInBackground: true
  });
  const reviewMutation = useMutation({
    mutationFn: (decision: "pass" | "fail" | "unknown") => api.submitReview(id, {
      decision,
      ...(reviewer.trim() ? { reviewer: reviewer.trim() } : {}),
      ...(note.trim() ? { note: note.trim() } : {})
    }),
    onSuccess: () => {
      setNote("");
      void queryClient.invalidateQueries({ queryKey: ["run", id] });
      void queryClient.invalidateQueries({ queryKey: ["experiment"] });
      void queryClient.invalidateQueries({ queryKey: ["reviews"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    }
  });

  if (runQuery.isLoading) return <LoadingState text="正在加载运行轨迹" />;
  if (runQuery.error) return <ErrorState error={runQuery.error} onRetry={() => void runQuery.refetch()} />;
  const data = runQuery.data!;
  const { run } = data;
  const taskView = asRecord(taskQuery.data);
  const task = asRecord(taskView?.task) ?? taskView;
  const reviewPending = Boolean(data.review) === false && (run.reviewReasons.length > 0 || ["failed", "blocked", "error", "needs_review", "unknown"].includes(run.status));
  const evidenceCount = data.graders.reduce((sum, grader) => sum + grader.evidence.length, 0);

  return (
    <div className="page-stack run-detail-page">
      <Link className="back-link" to={`/experiments/${run.experimentId}`}><ArrowLeft size={14} /> 返回实验</Link>
      <PageHeader
        title={data.case?.title ?? run.caseKey}
        description={<span className="header-meta-line"><code>{run.id}</code><span>·</span><span>重复 #{run.repetition}</span></span>}
        actions={active ? <span className="live-refresh"><RotateCcw className="spin" size={13} /> 每秒同步 · {formatDateTime(new Date(runQuery.dataUpdatedAt).toISOString())}</span> : undefined}
      />

      <section className="experiment-status-banner run-status-banner">
        <div className="status-banner-main">
          <StatusPill status={run.status} />
          <span>{run.error ?? (reviewPending ? "自动评分已请求人工复核，请确认最终结论。" : active ? "运行进行中，Hearth 任务状态会持续同步。" : "运行已结束，可检查评分、产物与人工复核记录。")}</span>
        </div>
        <LifecycleRail status={run.status} />
      </section>

      <section className="metric-grid run-metric-grid">
        <MetricCard label="分数" value={run.score === null ? "—" : run.score.toFixed(1)} detail={`${data.graders.length} 项评分证据`} icon={<Gauge size={16} />} />
        <MetricCard label="执行耗时" value={formatDuration(run.startedAt, run.finishedAt, now)} detail={formatDateTime(run.startedAt)} icon={<Clock3 size={16} />} />
        <MetricCard label="执行器" value={executorLabel(run.executorId)} detail={`尝试 ${run.attempt} 次`} icon={<Cpu size={16} />} />
        <MetricCard label="Hearth 任务" value={<code className="full-task-id">{run.hearthTaskId ?? "—"}</code>} detail={taskQuery.error ? "任务详情暂不可用，运行状态继续同步" : task ? `状态：${String(task.status ?? "unknown")}` : run.hearthTaskId ? "正在同步任务详情" : "尚未创建"} icon={<ExternalLink size={16} />} />
      </section>

      <GateMatrix manifest={data.manifest} graders={data.graders} />

      <div className="run-layout">
        <div className="run-main">
          <section className="panel">
            <SectionHeader title="执行事件" detail={`${data.events.length} 条 · 完整任务生命周期`} action={<TerminalSquare size={17} />} />
            {data.events.length === 0 ? <EmptyState title="暂无事件" description="运行创建后会自动记录每个关键阶段。" /> : (
              <div className="trace-timeline">
                {data.events.map((event, index) => (
                  <div className="trace-event" key={event.seq}>
                    <div className="trace-rail"><span /><i /></div>
                    <div className="trace-body">
                      <div className="trace-head"><strong>{EVENT_LABELS[event.type] ?? event.type}</strong><time>{formatDateTime(event.createdAt)}</time></div>
                      <code>{event.type}</code>
                      {payloadRows(event.payload).length > 0 && (
                        <div className="trace-payload">
                          {payloadRows(event.payload).map(([key, value]) => <span key={key}><b>{key}</b>{value}</span>)}
                        </div>
                      )}
                    </div>
                    {index === data.events.length - 1 && <span className={`trace-terminal tone-${run.status}`} />}
                  </div>
                ))}
              </div>
            )}
          </section>

          <TraceSummary trace={data.trace} />

          <section className="panel">
            <SectionHeader title="评分明细" detail={`${data.graders.length} 项 · ${evidenceCount} 条证据`} action={<CheckCircle2 size={17} />} />
            {data.graders.length === 0 ? <EmptyState title="尚未评分" description="任务结束后会运行确定性 grader 与模型评委。" /> : (
              <div className="grader-results">
                {data.graders.map((grader) => <GraderRow key={grader.id} grader={grader} />)}
              </div>
            )}
            {run.reviewReasons.length > 0 && (
              <div className="review-reason-bar"><Info size={15} /><span>复核触发：</span>{run.reviewReasons.map((reason) => <em key={reason}>{REASON_LABELS[reason]}</em>)}</div>
            )}
          </section>

          <section className="panel">
            <SectionHeader title="八项指标" detail={`${data.metrics.length} 个评测维度`} />
            <div className="evidence-metric-grid">
              {data.metrics.map((metric) => (
                <div className="evidence-metric-card" key={metric.key}>
                  <span>{metric.label}</span>
                  <strong className={metric.score === null ? "metric-empty" : metric.score >= 80 ? "metric-good" : "metric-bad"}>
                    {metric.score === null ? "—" : metric.score.toFixed(1)}
                  </strong>
                  <small>{metric.detail}</small>
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <SectionHeader title="产物" detail={`${data.artifacts.length} 个文件 · ${run.outputDir}`} action={<FileText size={17} />} />
            {data.artifacts.length === 0 ? <EmptyState title="没有产物" description="任务可能尚未输出文件，或产物目录为空。" /> : (
              <div className="artifact-list">
                {data.artifacts.map((artifact) => (
                  <button className="artifact-row" key={artifact.path} onClick={() => setPreviewArtifact(artifact)}>
                    <span className="artifact-icon"><FileText size={15} /></span>
                    <span className="artifact-copy"><strong>{artifact.path}</strong><small>{artifact.mimeType} · {formatBytes(artifact.bytes)}</small></span>
                    <span className="artifact-preview-tag">{artifact.preview === null ? (artifact.mimeType.startsWith("image/") ? "图片" : "二进制") : "预览"}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="run-side">
          <section className={`panel review-panel ${reviewPending ? "needs-attention" : ""}`}>
            <SectionHeader title="人工复核" detail={data.review ? "已提交结论" : reviewPending ? "等待你的判断" : "可选"} action={<ClipboardCheck size={17} />} />
            {data.review && (
              <div className={`review-outcome decision-${data.review.decision}`}>
                <span className="review-outcome-icon">{data.review.decision === "pass" ? <Check size={16} /> : data.review.decision === "fail" ? <X size={16} /> : "?"}</span>
                <div><strong>{data.review.decision === "pass" ? "复核通过" : data.review.decision === "fail" ? "复核未通过" : "保留待定"}</strong><small>{data.review.reviewer} · {formatDateTime(data.review.updatedAt)}</small></div>
              </div>
            )}
            {data.review?.note && <p className="review-note">{data.review.note}</p>}
            <div className="review-form">
              <label className="field-label">复核人<input value={reviewer} onChange={(event) => setReviewer(event.target.value)} placeholder="local" maxLength={80} /></label>
              <label className="field-label">备注<textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="说明判断依据、证据或缺省原因…" rows={4} maxLength={4000} /></label>
              {reviewMutation.error && <div className="inline-error">{reviewMutation.error.message}</div>}
              <div className="review-actions">
                <button className="button button-pass" disabled={reviewMutation.isPending} onClick={() => reviewMutation.mutate("pass")}><Check size={15} /> 通过</button>
                <button className="button button-fail" disabled={reviewMutation.isPending} onClick={() => reviewMutation.mutate("fail")}><X size={15} /> 未通过</button>
              </div>
              <button className="text-button" disabled={reviewMutation.isPending} onClick={() => reviewMutation.mutate("unknown")}>仅记录待定</button>
            </div>
          </section>

          <section className="panel">
            <SectionHeader title="运行元数据" detail="固定与实时字段" />
            <div className="kv-stack compact">
              <KeyValue label="任务" mono>{run.caseKey}</KeyValue>
              <KeyValue label="任务版本">v{run.caseVersion}</KeyValue>
              <KeyValue label="外部引用" mono>{run.externalRef}</KeyValue>
              <KeyValue label="任务 ID" mono>{run.hearthTaskId ?? "—"}</KeyValue>
              <KeyValue label="产出目录" mono>{run.outputDir}</KeyValue>
              <KeyValue label="更新于">{formatDateTime(run.updatedAt)}</KeyValue>
            </div>
          </section>

          <section className="panel">
            <SectionHeader title="Hearth 任务" detail={task ? String(task.status ?? "unknown") : "未连接"} action={<ExternalLink size={17} />} />
            {task ? (
              <div className="task-view">
                <KeyValue label="状态"><StatusPill status={run.status} /></KeyValue>
                {typeof task.nextAction === "string" && <KeyValue label="下一步">{task.nextAction}</KeyValue>}
                {typeof asRecord(task.error)?.message === "string" && <div className="inline-error">{String(asRecord(task.error)?.message)}</div>}
                <div className="task-counts">
                  <span><strong>{arrayLength(taskView?.runs ?? task.runs)}</strong> 执行记录</span>
                  <span><strong>{arrayLength(taskView?.approvals ?? task.approvals)}</strong> 审批</span>
                  <span><strong>{arrayLength(taskView?.artifacts ?? task.artifacts)}</strong> 产物</span>
                </div>
                <details className="raw-details"><summary><ChevronDown size={14} /> Hearth 原始响应</summary><pre>{JSON.stringify(taskView, null, 2)}</pre></details>
              </div>
            ) : <EmptyState title="暂无 Hearth 任务" description="运行排队或创建失败时可能还没有任务 ID。" />}
          </section>
        </aside>
      </div>

      {previewArtifact && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="产物预览" onClick={() => setPreviewArtifact(null)}>
          <div className="modal-card artifact-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head"><div><h2>{previewArtifact.path}</h2><small>{previewArtifact.mimeType} · {formatBytes(previewArtifact.bytes)}</small></div><button className="icon-button" onClick={() => setPreviewArtifact(null)} aria-label="关闭"><X size={18} /></button></div>
            {previewArtifact.preview === null
              ? previewArtifact.mimeType.startsWith("image/")
                ? <img className="artifact-image-preview" src={api.artifactRawUrl(run.id, previewArtifact.path)} alt={previewArtifact.path} />
                : <div className="binary-notice"><FileText size={24} /><p>该产物为二进制文件，无法在控制台中预览。</p></div>
              : <pre className="artifact-preview">{previewArtifact.preview}</pre>}
          </div>
        </div>
      )}
    </div>
  );
}

function GateMatrix({ manifest, graders }: { manifest: CaseManifest | null; graders: GraderResultRecord[] }) {
  if (!manifest) return null;
  const layers = ["result", "trajectory", "action", "knowledge", "system", "safety"] as const;
  const grouped = layers
    .map((layer) => ({
      layer,
      criteria: manifest.criteria.filter((criterion) => (criterion.layer ?? "result") === layer)
    }))
    .filter((group) => group.criteria.length > 0);
  return (
    <section className="panel gate-panel">
      <SectionHeader title="门禁矩阵" detail="结果评分与独立门禁分层展示" action={<ShieldCheck size={17} />} />
      <div className="gate-matrix">
        {grouped.map((group) => {
          const weighted = group.layer === "result";
          return (
            <article className={`gate-column ${weighted ? "gate-weighted" : "gate-blocking"}`} key={group.layer}>
              <header>
                <strong>{GATE_LAYER_LABELS[group.layer]}</strong>
                <span>{weighted ? "加权 100" : "独立 · 0 分"}</span>
              </header>
              <div className="gate-rows">
                {group.criteria.map((criterion) => {
                  const grader = graders.find((item) => item.criterionId === criterion.id);
                  const state = grader?.passed === true ? "passed" : grader?.passed === false ? "failed" : grader ? "unknown" : "missing";
                  return (
                    <div className={`gate-row gate-${state}`} key={criterion.id}>
                      <span className="gate-dot" />
                      <div><strong>{criterion.label}</strong><small>{criterion.source} · {criterion.severity === "blocker" ? "阻断" : "计分"} · {criterion.points} 分</small></div>
                      <span className="gate-state">{state === "passed" ? "通过" : state === "failed" ? "失败" : state === "unknown" ? "待定" : "未执行"}</span>
                    </div>
                  );
                })}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function TraceSummary({ trace }: { trace: EvalTrace | null }) {
  if (!trace) {
    return (
      <section className="panel">
        <SectionHeader title="轨迹归因" detail="暂无轨迹" />
        <EmptyState title="尚未取得 Hearth 轨迹" description="任务运行后会自动拉取并持久化 trace。" />
      </section>
    );
  }
  const stats = [
    ["步骤", trace.steps],
    ["工具调用", trace.toolCalls],
    ["审批", trace.approvals],
    ["效果", trace.effects],
    ["产物", trace.artifacts],
    ["错误", trace.errors.length]
  ] as const;
  return (
    <section className="panel">
      <SectionHeader title="轨迹归因" detail={trace.truncated ? "轨迹已截断" : `任务 ${shortId(trace.taskId, 18)}`} action={<Activity size={17} />} />
      <div className={`attribution-bar ${trace.primaryCause === "none" ? "attribution-ok" : "attribution-bad"}`}>
        <strong>{ATTRIBUTION_LABELS[trace.primaryCause] ?? trace.primaryCause}</strong>
        <span>{trace.primaryCause === "none" ? "未发现主因异常" : "主因来自轨迹归因，请结合证据复核"}</span>
      </div>
      <div className="trace-stat-grid">
        {stats.map(([label, value]) => (
          <div key={label}><span>{label}</span><strong>{value}</strong></div>
        ))}
      </div>
      {trace.errors.length > 0 && (
        <div className="trace-error-list">
          {trace.errors.map((error) => <code key={`${error.seq}-${error.message}`}>#{error.seq} {error.message}</code>)}
        </div>
      )}
    </section>
  );
}

function GraderRow({ grader }: { grader: GraderResultRecord }) {
  return (
    <article className={`grader-result ${grader.passed === true ? "passed" : grader.passed === false ? "failed" : "unknown"}`}>
      <span className="grader-status">{grader.passed === true ? <CheckCircle2 size={17} /> : grader.passed === false ? <XCircle size={17} /> : "?"}</span>
      <div className="grader-result-main">
        <div className="grader-result-head"><strong>{grader.criterionId}</strong><span className={`source-badge source-${grader.source}`}>{grader.source}</span>{grader.confidence !== null && <span className="confidence">置信度 {(grader.confidence * 100).toFixed(0)}%</span>}</div>
        <p>{grader.reason}</p>
        {grader.evidence.length > 0 && <div className="evidence-list">{grader.evidence.map((evidence, index) => <code key={`${index}-${evidence.slice(0, 20)}`}>{evidence}</code>)}</div>}
        {grader.model && <small className="grader-model">{grader.model}{grader.promptHash ? ` · ${shortId(grader.promptHash, 12)}` : ""}</small>}
      </div>
    </article>
  );
}

function payloadRows(payload: Record<string, unknown>): Array<[string, string]> {
  const allowed = ["status", "taskId", "score", "decision", "reviewer", "error", "attempt", "interruptedRuns", "cases", "executors", "runs", "repetitions", "diagnostics", "model", "maxTokens", "responseFormat", "reasoningEffort", "requestId", "finishReason", "reasoningCharacters", "contentCharacters", "usage"];
  return allowed.flatMap((key) => {
    const value = payload[key];
    if (value === undefined || value === null || value === "") return [];
    return [[key, typeof value === "string" ? value : JSON.stringify(value)]];
  });
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function arrayLength(value: unknown): number {
  return Array.isArray(value) ? value.length : 0;
}
