CREATE TABLE IF NOT EXISTS schema_migrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  migration_name TEXT NOT NULL UNIQUE,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS detector_metrics (
  detector_id TEXT PRIMARY KEY REFERENCES detectors(id),
  fires_total INTEGER NOT NULL DEFAULT 0,
  dismissed_total INTEGER NOT NULL DEFAULT 0,
  last_updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS detector_dismissal_metrics (
  id TEXT PRIMARY KEY,
  detector_id TEXT NOT NULL REFERENCES detectors(id),
  dismissal_reason TEXT NOT NULL,
  dismissed_count INTEGER NOT NULL DEFAULT 0,
  last_updated_at TEXT NOT NULL,
  UNIQUE(detector_id, dismissal_reason)
);

CREATE TABLE IF NOT EXISTS redaction_rules (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  field_name TEXT NOT NULL,
  pattern TEXT NOT NULL,
  replacement TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
