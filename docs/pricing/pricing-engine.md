# Pricing Engine Spec (Hardened)

## Cost contract

Every cost-bearing computation returns a traceable result containing:

- amount in micro-dollars
- class (`exact`, `estimated`, `fallback`)
- pricing version ID
- computation method
- inputs and rate snapshot
- confidence and notes

No bare cost numbers should exist in storage or API responses.

## Pricing versioning

- Pricing table files are immutable once committed.
- Corrections create a new dated file.
- Computed rows must reference `pricing_version_id`.
- Mixed-version totals must be explicitly flagged.

## Runtime constraints

- No network calls from runtime pricing logic.
- No date interpolation for rates.
- USD only in v1.
