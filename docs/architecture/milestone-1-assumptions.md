# Milestone 1 Assumptions and Fault-Line Audit

## Explicit assumptions

1. Claude Code input logs are newline-delimited JSON (`.jsonl`) and can be parsed as a stream one line at a time.
2. Each valid log line contains `type`, `session_id`, and `timestamp` for minimal normalization.
3. Unknown record types are retained as parse anomalies rather than discarded.
4. Cost labeling happens at ingestion/pricing boundaries only (`exact`, `estimated`, `fallback`), with no detector-dependent cost mutation.
5. Pricing lookup is local-only from versioned table files under `packages/pricing/tables`.
6. Idempotency in Milestone 1 is based on stable event/anomaly IDs derived from source + byte offsets.

## Fault-line audit

### 1) Adapter extensibility

Status: **Pass (real abstraction)**.

- Adapters implement a `VendorAdapter` interface with `canParse` and `parseStream` methods.
- Ingestion pipeline selects adapter by source metadata rather than hardcoding Claude.
- A dummy non-Claude adapter test proves plug-in behavior without changing core pipeline code.

### 2) Store normalization for evidence-linked detectors

Status: **Pass (M1 schema ready)**.

- `events` table is normalized and session-scoped with sequence ordering and provenance.
- `insights` and `evidence_links` tables exist for detector-to-event references.
- `parse_anomalies` table captures malformed/unknown inputs for trust/audit.
- `detector_metrics` and dismissal-reason metrics tables are present for precision tracking.

### 3) Pricing versioning and confidence labels

Status: **Pass (contract + schema)**.

- Pricing contract returns class, confidence, pricing version id, method, inputs, and rate snapshot.
- Exact class now downgrades to estimated when cache rates must be defaulted.
- Event/session schema includes per-event and rollup pricing version fields.

### 4) Parser streaming behavior

Status: **Pass (line-stream parser)**.

- Claude parser uses `createReadStream` + `readline` async iteration.
- Parser handles malformed JSON line-by-line with soft-failure anomalies.
- Provenance offsets/length support raw line roundtrip checks.

### 5) Detector leakage into ingestion

Status: **Pass (none present)**.

- Ingestion only emits normalized events and parse anomalies.
- No detector thresholds or heuristics are applied in adapter/core ingestion.
