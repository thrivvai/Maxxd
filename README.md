# Maxxd

**Maxxd** is a local-first AI coding spend intelligence platform focused on forensic visibility and evidence-based recommendations.

## v1 scope

- Ingest local AI coding session logs (Claude Code first) into a normalized event model.
- Persist analytic data in SQLite with durable scan and anomaly audit trails.
- Compute costs with explicit classes: `exact`, `estimated`, and `fallback`.
- Run evidence-linked detector logic to surface likely spend waste.
- Expose local API endpoints and a technical dashboard.

## Monorepo layout

```txt
apps/
  api/
  cli/
  web/
packages/
  adapters/
    claude/
    shared/
  core/
  pricing/
  detectors/
  store/
  shared-types/
  test-fixtures/
docs/
  architecture/
  pricing/
  detectors/
  privacy/
```

## Principles

- **Local-first:** no raw source upload in v1.
- **Evidence-based:** every detector insight must link to supporting events.
- **Pricing integrity:** every computed cost references a pricing version and method.
- **Reproducibility:** immutable pricing tables and auditable scan runs.

## Quick start

```bash
pnpm install
pnpm test
```

## Current milestone

Milestone 1 foundation: monorepo scaffold, shared contracts, hardened pricing/detector/schema specs, and SQLite migration baseline.
