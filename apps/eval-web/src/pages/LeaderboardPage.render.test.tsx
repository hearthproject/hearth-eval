import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { api } from "../lib/api.ts";
import { LeaderboardPage } from "./LeaderboardPage.tsx";

const run = {
  id: "run-1",
  datasetId: "terminal-bench/terminal-bench-2-1",
  jobId: "job-1",
  harnessName: "hearth",
  harnessVersion: "0.9.0",
  model: "fake-model",
  status: "imported",
  startedAt: "2026-11-29T00:00:00.000Z",
  endedAt: "2026-11-29T00:10:00.000Z",
  provenance: "synthetic_fixture",
  config: {},
  rawDir: "/tmp/raw",
  summary: {
    totalTasks: 3,
    totalTrials: 3,
    validTrials: 3,
    passedTrials: 3,
    failedTrials: 0,
    partialTrials: 0,
    errorTrials: 0,
    timeoutTrials: 0,
    budgetExceededTrials: 0,
    skippedTrials: 0,
    meanReward: 1,
    passRate: 1,
    passAt5: 1,
    passAt5TaskCount: 3,
    resolvedTasks: 3,
    partialTasks: 0,
    inputTokens: 10,
    outputTokens: 10,
    cachedTokens: 0,
    totalTokens: 20,
    costUsd: 0.01,
    costKnownTrials: 3,
    costPerSolvedUsd: 0.0033
  },
  createdAt: "2026-11-29T00:00:00.000Z",
  updatedAt: "2026-11-29T00:00:00.000Z"
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <LeaderboardPage />
      </QueryClientProvider>
    </MemoryRouter>
  );
}

describe("LeaderboardPage", () => {
  it("labels synthetic runs and keeps them out of the real filter", async () => {
    vi.spyOn(api, "benchmarks").mockResolvedValue({ runs: [run] as never });
    renderPage();
    await waitFor(() => expect(screen.getByText("job-1")).toBeInTheDocument());
    expect(screen.getByText("synthetic")).toBeInTheDocument();
    expect(screen.getAllByText("100.0%").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText("真实跑分"));
    await waitFor(() => expect(screen.getByText(/真实榜单为空/)).toBeInTheDocument());
  });
});
