# cli

Milestone 1 proof CLI.

## Command

```bash
node apps/cli/bin/maxxd.mjs scan <fixture-dir> [--db <sqlite-path>]
```

The scan command applies migrations, ingests Claude JSONL fixtures, writes scan/session/event/anomaly rows, updates rollups, and prints a proof report.
