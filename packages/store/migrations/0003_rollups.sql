CREATE TABLE IF NOT EXISTS project_rollups (
  project_key TEXT PRIMARY KEY,
  project_name TEXT,
  session_count INTEGER NOT NULL DEFAULT 0,
  total_cost_micros INTEGER NOT NULL DEFAULT 0,
  exact_cost_micros INTEGER NOT NULL DEFAULT 0,
  estimated_cost_micros INTEGER NOT NULL DEFAULT 0,
  fallback_cost_micros INTEGER NOT NULL DEFAULT 0,
  primary_pricing_version_id TEXT REFERENCES pricing_versions(id),
  computed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_rollups (
  day_utc TEXT NOT NULL,
  project_key TEXT,
  total_cost_micros INTEGER NOT NULL DEFAULT 0,
  exact_cost_micros INTEGER NOT NULL DEFAULT 0,
  estimated_cost_micros INTEGER NOT NULL DEFAULT 0,
  fallback_cost_micros INTEGER NOT NULL DEFAULT 0,
  session_count INTEGER NOT NULL DEFAULT 0,
  insight_count INTEGER NOT NULL DEFAULT 0,
  computed_at TEXT NOT NULL,
  PRIMARY KEY (day_utc, project_key)
);
