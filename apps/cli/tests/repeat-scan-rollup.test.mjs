import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const repoRoot = resolve(process.cwd());
const cliPath = join(repoRoot, 'apps/cli/bin/maxxd.mjs');
const fixtureDir = join(repoRoot, 'packages/test-fixtures/claude');

test('repeat scan keeps rollup totals stable while adding a new scan_run', () => {
  const workDir = mkdtempSync(join(tmpdir(), 'maxxd-rollup-'));
  const dbPath = join(workDir, 'proof.sqlite');

  execFileSync('node', [cliPath, 'scan', fixtureDir, '--db', dbPath], { encoding: 'utf8', cwd: repoRoot });
  execFileSync('node', [cliPath, 'scan', fixtureDir, '--db', dbPath], { encoding: 'utf8', cwd: repoRoot });

  const counts = execFileSync('sqlite3', [dbPath, "select (select count(*) from scan_runs),(select count(*) from events),(select count(*) from sessions);"], { encoding: 'utf8' }).trim();
  assert.equal(counts, '2|6|3');

  const rollupTotals = execFileSync('sqlite3', [dbPath, "select COALESCE(sum(total_cost_micros),0), COALESCE(sum(exact_cost_micros),0), COALESCE(sum(estimated_cost_micros),0), COALESCE(sum(fallback_cost_micros),0) from project_rollups;"], { encoding: 'utf8' }).trim();
  assert.equal(rollupTotals, '7900000|4500000|2250000|1150000');
});
