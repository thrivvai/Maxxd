PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS pricing_versions (
  id TEXT PRIMARY KEY,
  vendor TEXT NOT NULL,
  effective_from TEXT NOT NULL,
  effective_to TEXT,
  source_url TEXT,
  retrieved_at TEXT NOT NULL,
  retrieved_by TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  file_path TEXT NOT NULL,
  registered_at TEXT NOT NULL,
  UNIQUE(vendor, effective_from)
);

CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  vendor TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_hash TEXT NOT NULL,
  file_bytes INTEGER NOT NULL,
  first_seen_at TEXT NOT NULL,
  last_scanned_at TEXT NOT NULL,
  format_version TEXT,
  UNIQUE(file_path, file_hash)
);

CREATE TABLE IF NOT EXISTS scan_runs (
  id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  status TEXT NOT NULL,
  maxxd_version TEXT NOT NULL,
  files_discovered INTEGER NOT NULL DEFAULT 0,
  files_parsed INTEGER NOT NULL DEFAULT 0,
  files_skipped INTEGER NOT NULL DEFAULT 0,
  records_parsed INTEGER NOT NULL DEFAULT 0,
  records_anomalous INTEGER NOT NULL DEFAULT 0,
  pricing_version_ids TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS parse_anomalies (
  id TEXT PRIMARY KEY,
  scan_run_id TEXT NOT NULL REFERENCES scan_runs(id),
  source_id TEXT NOT NULL REFERENCES sources(id),
  raw_file_path TEXT NOT NULL,
  raw_byte_offset INTEGER NOT NULL,
  raw_byte_length INTEGER NOT NULL,
  anomaly_type TEXT NOT NULL,
  field_name TEXT,
  message TEXT NOT NULL,
  sample_redacted TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES sources(id),
  source_vendor TEXT NOT NULL,
  project_key TEXT,
  project_name TEXT,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  parent_session_id TEXT REFERENCES sessions(id),
  subagent_depth INTEGER NOT NULL DEFAULT 0,
  assistant_turns INTEGER NOT NULL DEFAULT 0,
  user_turns INTEGER NOT NULL DEFAULT 0,
  total_cost_micros INTEGER NOT NULL DEFAULT 0,
  exact_cost_micros INTEGER NOT NULL DEFAULT 0,
  estimated_cost_micros INTEGER NOT NULL DEFAULT 0,
  fallback_cost_micros INTEGER NOT NULL DEFAULT 0,
  primary_pricing_version_id TEXT REFERENCES pricing_versions(id),
  mixed_pricing_versions INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_sessions_project ON sessions(project_key, started_at);
CREATE INDEX IF NOT EXISTS idx_sessions_parent ON sessions(parent_session_id);
CREATE INDEX IF NOT EXISTS idx_sessions_started ON sessions(started_at);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  event_type TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  sequence INTEGER NOT NULL,
  model_name TEXT,
  tool_name TEXT,
  resource_key TEXT,
  bytes_in INTEGER,
  bytes_out INTEGER,
  tokens_in INTEGER,
  tokens_out INTEGER,
  cache_read_tokens INTEGER,
  cache_write_tokens INTEGER,
  usd_micros INTEGER NOT NULL DEFAULT 0,
  cost_class TEXT,
  cost_confidence REAL,
  pricing_version_id TEXT REFERENCES pricing_versions(id),
  cost_method TEXT,
  cost_notes TEXT,
  raw_file_path TEXT NOT NULL,
  raw_byte_offset INTEGER NOT NULL,
  raw_byte_length INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_session_seq ON events(session_id, sequence);
CREATE INDEX IF NOT EXISTS idx_events_session_time ON events(session_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_events_resource ON events(resource_key);
CREATE INDEX IF NOT EXISTS idx_events_type ON events(event_type);
CREATE INDEX IF NOT EXISTS idx_events_model ON events(model_name);
CREATE INDEX IF NOT EXISTS idx_events_tool ON events(tool_name);

CREATE TABLE IF NOT EXISTS tools (
  name TEXT PRIMARY KEY,
  vendor TEXT NOT NULL,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  call_count INTEGER NOT NULL DEFAULT 0,
  error_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS models (
  name TEXT PRIMARY KEY,
  vendor TEXT NOT NULL,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  has_exact_pricing INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS detectors (
  id TEXT PRIMARY KEY,
  version TEXT NOT NULL,
  severity TEXT NOT NULL,
  target_precision REAL NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  savings_method TEXT NOT NULL,
  last_fixture_precision REAL,
  last_fixture_recall REAL,
  last_fixture_run_at TEXT
);

CREATE TABLE IF NOT EXISTS detector_runs (
  id TEXT PRIMARY KEY,
  detector_id TEXT NOT NULL REFERENCES detectors(id),
  detector_version TEXT NOT NULL,
  scan_run_id TEXT NOT NULL REFERENCES scan_runs(id),
  scope_type TEXT NOT NULL,
  scope_id TEXT,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  insights_created INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS insights (
  id TEXT PRIMARY KEY,
  detector_id TEXT NOT NULL REFERENCES detectors(id),
  detector_version TEXT NOT NULL,
  detector_run_id TEXT NOT NULL REFERENCES detector_runs(id),
  session_id TEXT REFERENCES sessions(id),
  project_key TEXT,
  severity TEXT NOT NULL,
  confidence REAL NOT NULL,
  savings_estimate_micros INTEGER NOT NULL DEFAULT 0,
  savings_pricing_version_id TEXT REFERENCES pricing_versions(id),
  title TEXT NOT NULL,
  rationale TEXT NOT NULL,
  created_at TEXT NOT NULL,
  dismissed_at TEXT,
  dismissal_reason TEXT,
  dedup_group TEXT
);

CREATE INDEX IF NOT EXISTS idx_insights_session ON insights(session_id);
CREATE INDEX IF NOT EXISTS idx_insights_project ON insights(project_key);
CREATE INDEX IF NOT EXISTS idx_insights_detector ON insights(detector_id, created_at);
CREATE INDEX IF NOT EXISTS idx_insights_dedup ON insights(dedup_group);

CREATE TABLE IF NOT EXISTS evidence_links (
  id TEXT PRIMARY KEY,
  insight_id TEXT NOT NULL REFERENCES insights(id),
  event_id TEXT NOT NULL REFERENCES events(id),
  evidence_type TEXT NOT NULL,
  snippet_redacted TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_evidence_insight ON evidence_links(insight_id);
CREATE INDEX IF NOT EXISTS idx_evidence_event ON evidence_links(event_id);
