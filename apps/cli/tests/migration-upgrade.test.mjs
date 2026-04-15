import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const repoRoot = resolve(process.cwd());
const cliPath = join(repoRoot, 'apps/cli/bin/maxxd.mjs');
const fixtureDir = join(repoRoot, 'packages/test-fixtures/claude');
const migration1 = join(repoRoot, 'packages/store/migrations/0001_initial.sql');

test('upgrade path applies migrations 0002 and 0003 and records schema_migrations', () => {
  const workDir = mkdtempSync(join(tmpdir(), 'maxxd-migrate-'));
  const dbPath = join(workDir, 'upgrade.sqlite');

  execFileSync('sqlite3', [dbPath, `.read ${migration1}`], { encoding: 'utf8' });

  execFileSync('node', [cliPath, 'scan', fixtureDir, '--db', dbPath], { encoding: 'utf8', cwd: repoRoot });

  const migrations = execFileSync('sqlite3', [dbPath, "select group_concat(migration_name, ',') from (select migration_name from schema_migrations order by migration_name);"], { encoding: 'utf8' }).trim();
  assert.equal(migrations, 'packages/store/migrations/0001_initial.sql,packages/store/migrations/0002_missing_infra.sql,packages/store/migrations/0003_rollups.sql');

  const upgradedTables = execFileSync('sqlite3', [dbPath, "select count(*) from sqlite_master where type='table' and name in ('detector_metrics','redaction_rules','settings','project_rollups','daily_rollups');"], { encoding: 'utf8' }).trim();
  assert.equal(upgradedTables, '5');
});
