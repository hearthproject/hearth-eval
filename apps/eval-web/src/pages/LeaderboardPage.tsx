import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import type { BenchmarkRun } from "@hearth/eval-core/browser";
import { Link } from "react-router-dom";
import { api } from "../lib/api.ts";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "../components/ui.tsx";
import "./benchmark.css";

type ProvenanceFilter = "all" | "real" | "synthetic";

function provenanceKind(run: BenchmarkRun): "real" | "synthetic" | "unknown" {
  const value = run.provenance.toLowerCase();
  if (value.includes("synthetic") || value.includes("fixture")) return "synthetic";
  if (value.includes("real") || value.includes("live") || value.includes("harbor")) return "real";
  return "unknown";
}

function formatPercent(value: number | null): string {
  return value === null ? "—" : `${(value * 100).toFixed(1)}%`;
}

function formatCost(value: number | null): string {
  return value === null ? "—" : `$${value.toFixed(2)}`;
}

export function LeaderboardPage() {
  const [filter, setFilter] = useState<ProvenanceFilter>("all");
  const runsQuery = useQuery({ queryKey: ["benchmarks"], queryFn: api.benchmarks });

  const ranked = useMemo(() => {
    const runs = (runsQuery.data?.runs ?? [])
      .filter((run) => run.summary?.passRate !== null && run.summary?.passRate !== undefined)
      .filter((run) => filter === "all" || provenanceKind(run) === filter)
      .sort((left, right) => (right.summary?.passRate ?? 0) - (left.summary?.passRate ?? 0));
    return runs;
  }, [runsQuery.data, filter]);

  return (
    <div className="page">
      <PageHeader
        
        title="Leaderboard"
        description="本地榜单只展示已导入、带 provenance 的报告；合成 fixture 永不与真实跑分混排。"
      />
      {runsQuery.isLoading ? <LoadingState text="正在读取 benchmark runs" /> : null}
      {runsQuery.isError ? <ErrorState error={runsQuery.error} /> : null}

      <div className="benchmark-import-actions" role="tablist" aria-label="provenance 筛选">
        {(["all", "real", "synthetic"] as const).map((value) => (
          <button
            key={value}
            type="button"
            className={`button${filter === value ? " button-primary" : ""}`}
            onClick={() => setFilter(value)}
          >
            {value === "all" ? "全部" : value === "real" ? "真实跑分" : "合成 fixture"}
          </button>
        ))}
      </div>

      <section className="panel">
        {ranked.length === 0 && !runsQuery.isLoading ? (
          <EmptyState
            title="还没有可上榜的报告"
            description={filter === "real"
              ? "真实榜单为空：当前仓库没有带 real provenance 的导入报告。不要用 fixture 填充。"
              : "先在 Benchmark 页导入一份带 provenance 的报告。"}
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table benchmark-runs-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Dataset</th>
                  <th>Harness / Model</th>
                  <th>Provenance</th>
                  <th>Trials</th>
                  <th>passRate</th>
                  <th>pass@5</th>
                  <th>Cost</th>
                  <th>Run</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((run, index) => {
                  const kind = provenanceKind(run);
                  return (
                    <tr key={run.id}>
                      <td>{index + 1}</td>
                      <td>{run.datasetId.split("@")[0]}<small>{run.datasetId.split("@")[1]}</small></td>
                      <td>{run.harnessName}<small>{run.harnessVersion} · {run.model}</small></td>
                      <td>
                        <span className={`benchmark-status tone-${kind === "real" ? "success" : kind === "synthetic" ? "warning" : "muted"}`}>
                          {kind === "real" ? "real" : kind === "synthetic" ? "synthetic" : "unknown"}
                        </span>
                        <small>{run.provenance}</small>
                      </td>
                      <td>{run.summary?.totalTrials ?? "—"}</td>
                      <td>{formatPercent(run.summary?.passRate ?? null)}</td>
                      <td>{formatPercent(run.summary?.passAt5 ?? null)}</td>
                      <td>{formatCost(run.summary?.costUsd ?? null)}</td>
                      <td><Link to={`/benchmarks/${encodeURIComponent(run.id)}`}>{run.jobId}</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="benchmark-hint">
        提交格式见 <code>docs/guide/leaderboard-submission.md</code>：必须包含 dataset、harness、model、provenance 与原始报告路径；缺少 provenance 的条目不会上榜。
      </p>
    </div>
  );
}
