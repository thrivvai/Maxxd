# Maxxd Architecture (v1)

## Layers

1. **Adapters** (`packages/adapters/*`): ingest vendor session logs and emit normalized events.
2. **Normalized event model** (`@maxxd/shared-types`): vendor-neutral event contracts.
3. **Local store** (`@maxxd/store`): SQLite with durable scan runs and anomalies.
4. **Pricing engine** (`@maxxd/pricing`): deterministic, versioned cost computation.
5. **Detector engine** (`@maxxd/detectors`): evidence-linked waste pattern detection.
6. **Local API** (`apps/api`): query and orchestration endpoints.
7. **Dashboard** (`apps/web`): forensic operator interface.

## Non-negotiables

- Local-first operation.
- No raw source upload in v1.
- Costs are classed (`exact`/`estimated`/`fallback`) and versioned.
- Detector claims require evidence links.
