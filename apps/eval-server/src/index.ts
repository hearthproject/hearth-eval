import { join } from "node:path";
import { loadCaseCatalog } from "@hearth/eval-core/node";
import { buildEvalApp } from "./app.ts";
import {
  ARTIFACT_ROOT,
  CASES_DIR,
  DATA_DIR,
  DB_PATH,
  EVAL_VERSION,
  HARBOR_JOBS_ROOT,
  HEARTH_URL,
  HEARTH_TIMEOUT_MS,
  HOST,
  PORT,
  RECOVERY_STALE_MS,
  REPO_ROOT,
  WEB_DIST
} from "./config.ts";
import { HearthClient } from "./hearth-client.ts";
import { LocalJudge } from "./local-judge.ts";
import { EvalRunner } from "./runner.ts";
import { EvalStore } from "./store.ts";
import { NativeAgentClient } from "./native-client.ts";
import { ProviderStore } from "./provider-store.ts";
import { CompositeAgentAdapter } from "./composite-adapter.ts";
import { HearthOsAgentAdapter } from "./hearth-os-agent-adapter.ts";
import { EvidenceClient } from "./evidence-client.ts";

async function main(): Promise<void> {
  const loaded = loadCaseCatalog(REPO_ROOT, CASES_DIR);
  if (loaded.issues.length > 0) {
    for (const issue of loaded.issues) {
      console.error(`[eval] catalog ${issue.caseId || "catalog"}: ${issue.path}: ${issue.message}`);
    }
    throw new Error(`Case catalog validation failed with ${loaded.issues.length} issue(s)`);
  }
  if (loaded.cases.length === 0) throw new Error(`No evaluation cases found in ${CASES_DIR}`);

  const store = new EvalStore(DB_PATH);
  store.syncCases(loaded.cases);
  const recovered = store.recoverInterrupted({ staleAfterMs: RECOVERY_STALE_MS });

  const catalog = new Map(loaded.cases.map((loadedCase) => [loadedCase.manifest.id, loadedCase]));

  // Native engine: user-supplied LLM API keys + the in-repo agent loop.
  const providers = new ProviderStore({ file: join(DATA_DIR, "providers.json") });
  const localJudge = new LocalJudge(new ProviderStore({ file: join(REPO_ROOT, ".hearth", "judge-providers.json") }));
  const nativeClient = new NativeAgentClient({ repoRoot: REPO_ROOT, artifactRoot: ARTIFACT_ROOT, providers });
  const evidence = new EvidenceClient({ baseUrl: HEARTH_URL });

  const hearthClient = new HearthClient({
    baseUrl: HEARTH_URL,
    timeoutMs: HEARTH_TIMEOUT_MS,
    artifactStorage: { repoRoot: REPO_ROOT, artifactRoot: ARTIFACT_ROOT }
  });
  // Optional third engine: the Hearth OS checkout's own run-agent harness.
  let hearthOsClient: HearthOsAgentAdapter | null = null;
  if (process.env.HEARTH_OS_ROOT && process.env.HEARTH_OS_BASE_URL && process.env.HEARTH_OS_MODEL && process.env.HEARTH_OS_API_KEY) {
    try {
      hearthOsClient = new HearthOsAgentAdapter({
        hearthRoot: process.env.HEARTH_OS_ROOT,
        model: process.env.HEARTH_OS_MODEL,
        baseUrl: process.env.HEARTH_OS_BASE_URL,
        apiKey: process.env.HEARTH_OS_API_KEY,
        protocol: process.env.HEARTH_OS_PROTOCOL ?? "openai-chat",
        ...(process.env.HEARTH_OS_VARIANT ? { variant: process.env.HEARTH_OS_VARIANT } : {}),
        repoRoot: REPO_ROOT,
        ...(process.env.HEARTH_OS_SANDBOX ? { sandbox: process.env.HEARTH_OS_SANDBOX } : {}),
        ...(process.env.HEARTH_OS_CONTEXT_WINDOW ? { contextWindowTokens: Number(process.env.HEARTH_OS_CONTEXT_WINDOW) } : {}),
        ...(process.env.HEARTH_OS_MAX_OUTPUT ? { maxOutputTokens: Number(process.env.HEARTH_OS_MAX_OUTPUT) } : {}),
        ...(process.env.HEARTH_OS_CONTEXT_RESERVE ? { contextReserveTokens: Number(process.env.HEARTH_OS_CONTEXT_RESERVE) } : {})
      });
    } catch (error) {
      console.warn(`[eval] hearth-os executor disabled: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  // Hearth stays the default engine; provider-backed executors are routed to the native loop.
  const client = new CompositeAgentAdapter({ primary: hearthClient, native: nativeClient, ...(hearthOsClient ? { hearthOs: hearthOsClient } : {}) });

  const runner = new EvalRunner({
    store,
    client,
    judge: localJudge,
    catalog,
    repoRoot: REPO_ROOT,
    evalVersion: EVAL_VERSION,
    recoveryStaleMs: RECOVERY_STALE_MS,
    artifactRoot: ARTIFACT_ROOT
  });

  const app = await buildEvalApp({
    localJudge,
    store,
    runner,
    client,
    providers,
    nativeClient,
    catalog,
    catalogIssues: loaded.issues.length,
    repoRoot: REPO_ROOT,
    artifactRoot: ARTIFACT_ROOT,
    dataDir: DATA_DIR,
    evalVersion: EVAL_VERSION,
    webDist: WEB_DIST,
    harborJobsRoot: HARBOR_JOBS_ROOT,
    evidence,
    logger: true
  });

  let closing = false;
  const shutdown = async (signal: string) => {
    if (closing) return;
    closing = true;
    app.log.info({ signal }, "shutting down hearth eval");
    await nativeClient.idle().catch(() => undefined);
    await app.close();
    store.close();
  };
  process.once("SIGINT", () => void shutdown("SIGINT"));
  process.once("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ host: HOST, port: PORT });
  void runner.resumeInterruptedRuns().catch((error) => {
    app.log.error({ error }, "failed to resume interrupted eval runs");
  });
  app.log.info({
    url: `http://${HOST}:${PORT}/`,
    nativeConsole: `http://${HOST}:${PORT}/native.html`,
    hearthUrl: HEARTH_URL,
    cases: loaded.cases.length,
    providers: providers.list().length,
    recoveredRuns: recovered.interrupted,
    dataDir: DATA_DIR,
    artifactRoot: ARTIFACT_ROOT,
    web: WEB_DIST
  }, "hearth eval ready");
}

main().catch((error) => {
  console.error("[eval] failed to start", error);
  process.exitCode = 1;
});
