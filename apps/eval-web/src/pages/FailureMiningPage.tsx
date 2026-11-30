import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../lib/api.ts";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "../components/ui.tsx";
import "./benchmark.css";

/**
 * Read-only view over failure mining. Candidates are proposals only and are
 * never written into `eval/catalog` by this page or its API.
 */
export function FailureMiningPage() {
  const query = useQuery({ queryKey: ["failure-candidates"], queryFn: api.failureCandidates });

  return (
    <div className="page">
      <PageHeader
        title="失败挖掘"
        description="从已导入的 benchmark trials 中聚类重复失败，生成候选用例。候选不会自动进入 catalog，必须人工确认。"
      />
      {query.isLoading ? <LoadingState text="正在聚类失败 trial" /> : null}
      {query.isError ? <ErrorState error={query.error} /> : null}

      {query.data ? (
        <p className="benchmark-hint">
          扫描 {query.data.scannedRuns} 个 run、{query.data.signals} 条失败信号，得到 {query.data.candidates.length} 个候选。
          候选只在本页展示，写入 catalog 需走 `packages/eval-cli` 与人工复核。
        </p>
      ) : null}

      <section className="panel">
        {(query.data?.candidates.length ?? 0) === 0 && !query.isLoading ? (
          <EmptyState
            title="没有达到阈值的失败簇"
            description="导入更多失败 trial，或先用骨架 fixture 跑一轮。单个偶发失败不会生成候选。"
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>候选 ID</th>
                  <th>Family</th>
                  <th>失败码</th>
                  <th>标题</th>
                  <th>来源 case</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                {(query.data?.candidates ?? []).map((candidate) => (
                  <tr key={candidate.id}>
                    <td><code>{candidate.id}</code></td>
                    <td>{candidate.family}</td>
                    <td>{candidate.sourceFailureCode}</td>
                    <td>{candidate.title}<small>{candidate.description}</small></td>
                    <td>{candidate.sourceCases.join(", ")}</td>
                    <td><span className="benchmark-status tone-warning">candidate</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="benchmark-hint">
        规则见 <code>docs/reports/eval-statistics.md</code> 与 <code>docs/guide/leaderboard-submission.md</code>；
        也可以 <Link to="/benchmarks">回到 Benchmark</Link> 导入原始报告。
      </p>
    </div>
  );
}
