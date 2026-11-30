import { describe, expect, it } from "vitest";
import { resolve } from "node:path";
import { runFixture, summarizeReport, validateCatalog } from "./index.ts";

const repoRoot = resolve(import.meta.dirname, "../../..");

describe("hearth-eval CLI", () => {
  it("validates the v2 catalog", () => {
    const result = validateCatalog(repoRoot);
    expect(result.ok).toBe(true);
    expect(result.cases).toBeGreaterThan(40);
    expect(result.families.memory).toBe(5);
  });

  it("summarizes a report and refuses provenance-less reports", () => {
    const good = summarizeReport({
      dataset: { name: "hearth-eval", version: "v2" },
      summary: { trials: 20, passRate: 0.75 },
      provenance: { label: "synthetic" }
    });
    expect(good.ok).toBe(true);
    expect(good.passRate).toBe(0.75);
    const missing = summarizeReport({ dataset: { name: "x" }, summary: { trials: 1 } });
    expect(missing.ok).toBe(false);
    expect(missing.issues.join(" ")).toContain("provenance");
  });

  it("polls a fixture run through its terminal state", async () => {
    const calls: string[] = [];
    let polls = 0;
    const fakeFetch = (async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (init?.method === "POST") {
        return new Response(JSON.stringify({ id: "fx-1", status: "queued", log: [] }), { status: 202 });
      }
      polls += 1;
      return new Response(JSON.stringify({
        id: "fx-1",
        status: polls >= 2 ? "completed" : "running",
        reportPath: polls >= 2 ? "/tmp/report.json" : null,
        log: []
      }), { status: 200 });
    }) as typeof fetch;
    const run = await runFixture("http://127.0.0.1:8788", { fetchImpl: fakeFetch, pollMs: 0 });
    expect(run.status).toBe("completed");
    expect(calls[0]).toContain("POST");
    expect(calls.some((call) => call.includes("/api/benchmarks/fixture-runs/fx-1"))).toBe(true);
  });
});
