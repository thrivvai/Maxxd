# Detector Precision Rubric

## Ship gate

Detectors ship only if they satisfy all of:

1. Fixture set includes >=20 positives and >=20 negatives.
2. Precision target met by severity.
3. Recall measured and disclosed.
4. Every insight has at least one evidence link.
5. Rationale is human-readable.
6. Savings method is documented.
7. Dismissal path exists.

## Precision thresholds

- High severity: >=0.90
- Medium severity: >=0.80
- Low severity: >=0.70

## Monitoring

Track dismissals and compute effective precision per detector on local user data.
