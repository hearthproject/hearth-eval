// Eval store DDL. Kept separate so migrations and repository code can evolve independently.
export const EVAL_SCHEMA = `
CREATE TABLE IF NOT EXISTS shared_acceptance_memory (
  key TEXT PRIMARY KEY,
  revision INTEGER NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS acceptance_jobs (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS diagnosis_jobs (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS codex_scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  score INTEGER NOT NULL,
  checks_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS imported_evaluations (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  token_hash TEXT
);
CREATE TABLE IF NOT EXISTS case_versions (
  case_key TEXT PRIMARY KEY,
  version INTEGER NOT NULL,
  title TEXT NOT NULL,
  family TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  run_modes_json TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  manifest_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS regression_cases (
  id TEXT PRIMARY KEY,
  source_run_id TEXT NOT NULL,
  source_task_id TEXT NOT NULL,
  state TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS experiment_manifests (
  experiment_id TEXT PRIMARY KEY,
  fingerprint TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS experiments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  status TEXT NOT NULL,
  config_json TEXT NOT NULL,
  environment_json TEXT NOT NULL,
  summary_json TEXT,
  created_at TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT
);
CREATE TABLE IF NOT EXISTS experiment_runs (
  id TEXT PRIMARY KEY,
  experiment_id TEXT NOT NULL,
  case_key TEXT NOT NULL,
  case_version INTEGER NOT NULL,
  case_content_hash TEXT NOT NULL,
  executor_id TEXT NOT NULL,
  repetition INTEGER NOT NULL,
  status TEXT NOT NULL,
  hearth_task_id TEXT,
  output_dir TEXT NOT NULL,
  external_ref TEXT NOT NULL UNIQUE,
  attempt INTEGER NOT NULL,
  started_at TEXT,
  finished_at TEXT,
  score REAL,
  error TEXT,
  primary_cause TEXT,
  review_reasons_json TEXT NOT NULL,
  usage_json TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  approval_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  queued_at TEXT,
  task_started_at TEXT,
  task_finished_at TEXT,
  graded_at TEXT
);
CREATE TABLE IF NOT EXISTS grader_results (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  criterion_id TEXT NOT NULL,
  source TEXT NOT NULL,
  passed INTEGER,
  score REAL,
  confidence REAL,
  reason TEXT NOT NULL,
  evidence_json TEXT NOT NULL,
  model TEXT,
  prompt_hash TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS human_reviews (
  run_id TEXT NOT NULL,
  reviewer TEXT NOT NULL,
  id TEXT NOT NULL,
  decision TEXT NOT NULL,
  score REAL,
  note TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (run_id, reviewer)
);
CREATE TABLE IF NOT EXISTS eval_events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  experiment_id TEXT,
  run_id TEXT,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS run_traces (
  run_id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  trace_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS experiment_runs_experiment_idx ON experiment_runs(experiment_id, status);
CREATE INDEX IF NOT EXISTS experiment_runs_review_idx ON experiment_runs(status, updated_at);
CREATE INDEX IF NOT EXISTS grader_results_run_idx ON grader_results(run_id);
CREATE INDEX IF NOT EXISTS eval_events_experiment_idx ON eval_events(experiment_id, seq);
CREATE INDEX IF NOT EXISTS eval_events_run_idx ON eval_events(run_id, seq);
`;
