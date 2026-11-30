import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { api } from "../lib/api.ts";
import { FailureMiningPage } from "./FailureMiningPage.tsx";

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <FailureMiningPage />
      </QueryClientProvider>
    </MemoryRouter>
  );
}

describe("FailureMiningPage", () => {
  it("shows mined candidates as proposals, never as catalog entries", async () => {
    vi.spyOn(api, "failureCandidates").mockResolvedValue({
      scannedRuns: 2,
      signals: 6,
      candidates: [{
        id: "MINE-abc123",
        family: "terminal",
        title: "修复权限失败",
        description: "重复出现 3 次",
        sourceFailureCode: "VERIFIER_FAILED",
        sourceCases: ["fix-permissions", "fix-ownership"],
        tags: ["mined"]
      }]
    });
    renderPage();
    await waitFor(() => expect(screen.getByText("MINE-abc123")).toBeInTheDocument());
    expect(screen.getByText("candidate")).toBeInTheDocument();
    expect(screen.getByText(/不会自动进入 catalog/)).toBeInTheDocument();
    expect(screen.getByText(/6 条失败信号/)).toBeInTheDocument();
  });
});
