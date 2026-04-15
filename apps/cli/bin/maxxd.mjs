#!/usr/bin/env node
import { createHash } from "node:crypto";
import { createReadStream, readdirSync, statSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { execSync } from "node:child_process";

const pricingVersionId = "anthropic-2026-03-01";

function hash(input) {
  return createHash("sha1").update(input, "utf8").digest("hex");
}

function sqlEscape(value) {
  if (value === null || value === undefined) return "NULL";
  return `'${String(value).replace(/'/g, "''")}'`;
}

function runSql(dbPath, sql) {
  const compactSql = sql.replace(/\s+/g, " ").trim();
  const cmd = `sqlite3 ${JSON.stringify(dbPath)} ${JSON.stringify(compactSql)}`;
  return execSync(cmd, { encoding: "utf8" }).trim();
}

function ensureSchema(dbPath) {
  runSql(dbPath, `CREATE TABLE IF NOT EXISTS schema_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, migration_name TEXT NOT NULL UNIQUE, applied_at TEXT NOT NULL);`);
  const root = resolve(process.cwd());
  const migrations = [
    "packages/store/migrations/0001_initial.sql",
    "packages/store/migrations/0002_missing_infra.sql",
    "packages/store/migrations/0003_rollups.sql",
  ];

  for (const migration of migrations) {
    const migrationPath = resolve(root, migration);
    execSync(`sqlite3 ${JSON.stringify(dbPath)} '.read ${migrationPath}'`, { stdio: "inherit" });
    runSql(dbPath, `INSERT OR IGNORE INTO schema_migrations (migration_name, applied_at) VALUES (${sqlEscape(migration)}, ${sqlEscape(new Date().toISOString())});`);
  }
}

function listJsonlFiles(dir) {
  const out = [];
  const entries = readdirSync(dir);
  for (const entry of entries) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...listJsonlFiles(full));
    } else if (st.isFile() && extname(full) === ".jsonl") {
      out.push(full);
    }
  }
  return out;
}

function classifyCost(record) {
  const tokensIn = Number(record.tokens_in ?? 0);
  const tokensOut = Number(record.tokens_out ?? 0);
  const model = record.model ? String(record.model) : undefined;

  if (!model) {
    return { usdMicros: 0, costClass: "fallback", confidence: 0.2, method: "global_average_v1" };
  }

  const knownModel = model === "claude-sonnet-4-5-20250929";
  if (knownModel) {
    return {
      usdMicros: Math.round(3 * tokensIn) + Math.round(15 * tokensOut),
      costClass: "exact",
      confidence: 1,
      method: "vendor_reported_tokens_v1",
    };
  }

  const familyEstimated = model.startsWith("claude-sonnet-");
  if (familyEstimated) {
    return {
      usdMicros: Math.round(3 * tokensIn) + Math.round(15 * tokensOut),
      costClass: "estimated",
      confidence: 0.8,
      method: "model_family_fallback_v1",
    };
  }

  return {
    usdMicros: Math.round(5 * tokensIn) + Math.round(15 * tokensOut),
    costClass: "fallback",
    confidence: 0.3,
    method: "vendor_average_fallback_v1",
  };
}

async function scanFixtureDir(fixtureDir, dbPath) {
  ensureSchema(dbPath);
  const files = listJsonlFiles(resolve(fixtureDir));
  const startedAt = new Date().toISOString();
  const scanRunId = hash(`${startedAt}|${fixtureDir}`);

  runSql(
    dbPath,
    `INSERT INTO scan_runs (id, started_at, status, maxxd_version, files_discovered, pricing_version_ids)
     VALUES (${sqlEscape(scanRunId)}, ${sqlEscape(startedAt)}, 'running', '0.1.0', ${files.length}, ${sqlEscape(JSON.stringify([pricingVersionId]))});`,
  );

  let filesParsed = 0;
  let recordsParsed = 0;
  let anomalies = 0;
  let eventsWritten = 0;

  for (const file of files) {
    const sourceId = hash(`source|${file}`);
    const sourceStat = statSync(file);

    runSql(
      dbPath,
      `INSERT OR IGNORE INTO sources (id, vendor, file_path, file_hash, file_bytes, first_seen_at, last_scanned_at, format_version)
       VALUES (${sqlEscape(sourceId)}, 'claude-code', ${sqlEscape(file)}, ${sqlEscape(hash(`file|${file}`))}, ${sourceStat.size}, ${sqlEscape(startedAt)}, ${sqlEscape(startedAt)}, 'jsonl-v1');`,
    );
    runSql(dbPath, `UPDATE sources SET last_scanned_at=${sqlEscape(startedAt)} WHERE id=${sqlEscape(sourceId)};`);

    filesParsed += 1;
    let byteOffset = 0;
    let sequence = 0;

    const reader = createInterface({ input: createReadStream(file, { encoding: "utf8" }), crlfDelay: Infinity });
    for await (const line of reader) {
      const currentOffset = byteOffset;
      byteOffset += Buffer.byteLength(line) + 1;

      if (!line.trim()) continue;

      let record;
      try {
        record = JSON.parse(line);
      } catch {
        anomalies += 1;
        const anomalyId = hash(`anomaly|${file}|${currentOffset}|malformed_json`);
        runSql(
          dbPath,
          `INSERT OR IGNORE INTO parse_anomalies (id, scan_run_id, source_id, raw_file_path, raw_byte_offset, raw_byte_length, anomaly_type, message, sample_redacted)
           VALUES (${sqlEscape(anomalyId)}, ${sqlEscape(scanRunId)}, ${sqlEscape(sourceId)}, ${sqlEscape(file)}, ${currentOffset}, ${Buffer.byteLength(line)}, 'malformed_json', 'Line is not valid JSON.', ${sqlEscape(line.slice(0, 180))});`,
        );
        continue;
      }

      const validTypes = new Set(["session_started", "session_ended", "assistant_turn", "user_turn", "tool_called", "tool_result", "api_error", "retry_event", "model_usage", "cache_write", "cache_read"]);
      if (!validTypes.has(record.type)) {
        anomalies += 1;
        const anomalyId = hash(`anomaly|${file}|${currentOffset}|unknown_record_type`);
        runSql(
          dbPath,
          `INSERT OR IGNORE INTO parse_anomalies (id, scan_run_id, source_id, raw_file_path, raw_byte_offset, raw_byte_length, anomaly_type, message, sample_redacted)
           VALUES (${sqlEscape(anomalyId)}, ${sqlEscape(scanRunId)}, ${sqlEscape(sourceId)}, ${sqlEscape(file)}, ${currentOffset}, ${Buffer.byteLength(line)}, 'unknown_record_type', ${sqlEscape(`Unsupported Claude record type: ${record.type}`)}, ${sqlEscape(line.slice(0, 180))});`,
        );
        continue;
      }

      recordsParsed += 1;
      sequence += 1;
      const sessionId = String(record.session_id ?? `missing-${sourceId}`);
      const ts = String(record.timestamp ?? startedAt);
      const projectKey = hash(`project|${basename(file)}`);

      runSql(
        dbPath,
        `INSERT OR IGNORE INTO sessions (id, source_id, source_vendor, project_key, project_name, started_at, primary_pricing_version_id)
         VALUES (${sqlEscape(sessionId)}, ${sqlEscape(sourceId)}, 'claude-code', ${sqlEscape(projectKey)}, ${sqlEscape(basename(file))}, ${sqlEscape(ts)}, ${sqlEscape(pricingVersionId)});`,
      );

      const cost = classifyCost(record);
      const eventId = hash(`event|${sourceId}|${file}|${currentOffset}|${record.type}|${sequence}`);
      const before = Number(runSql(dbPath, `SELECT COUNT(*) FROM events WHERE id=${sqlEscape(eventId)};`) || "0");
      runSql(
        dbPath,
        `INSERT OR IGNORE INTO events (
          id, session_id, event_type, timestamp, sequence, model_name, tool_name, bytes_in, bytes_out,
          tokens_in, tokens_out, cache_read_tokens, cache_write_tokens, usd_micros, cost_class, cost_confidence,
          pricing_version_id, cost_method, cost_notes, raw_file_path, raw_byte_offset, raw_byte_length
        ) VALUES (
          ${sqlEscape(eventId)}, ${sqlEscape(sessionId)}, ${sqlEscape(record.type)}, ${sqlEscape(ts)}, ${sequence},
          ${sqlEscape(record.model ?? null)}, ${sqlEscape(record.tool ?? null)}, ${Number(record.bytes_in ?? 0)}, ${Number(record.bytes_out ?? 0)},
          ${Number(record.tokens_in ?? 0)}, ${Number(record.tokens_out ?? 0)}, ${Number(record.cache_read_tokens ?? 0)}, ${Number(record.cache_write_tokens ?? 0)},
          ${cost.usdMicros}, ${sqlEscape(cost.costClass)}, ${cost.confidence}, ${sqlEscape(pricingVersionId)}, ${sqlEscape(cost.method)},
          ${sqlEscape('scan-cli-v1')}, ${sqlEscape(file)}, ${currentOffset}, ${Buffer.byteLength(line)}
        );`,
      );
      const after = Number(runSql(dbPath, `SELECT COUNT(*) FROM events WHERE id=${sqlEscape(eventId)};`) || "0");
      if (before === 0 && after === 1) {
        eventsWritten += 1;
      }
    }
  }

  const sessionCount = Number(runSql(dbPath, "SELECT COUNT(*) FROM sessions;") || "0");
  const totalsRaw = runSql(
    dbPath,
    `SELECT
      COALESCE(SUM(CASE WHEN cost_class='exact' THEN usd_micros ELSE 0 END),0),
      COALESCE(SUM(CASE WHEN cost_class='estimated' THEN usd_micros ELSE 0 END),0),
      COALESCE(SUM(CASE WHEN cost_class='fallback' THEN usd_micros ELSE 0 END),0)
     FROM events;`,
  ).split("|").map((v) => Number(v || "0"));

  const [exactMicros, estimatedMicros, fallbackMicros] = totalsRaw;

  runSql(
    dbPath,
    `UPDATE sessions
       SET total_cost_micros = (SELECT COALESCE(SUM(e.usd_micros),0) FROM events e WHERE e.session_id=sessions.id),
           exact_cost_micros = (SELECT COALESCE(SUM(e.usd_micros),0) FROM events e WHERE e.session_id=sessions.id AND e.cost_class='exact'),
           estimated_cost_micros = (SELECT COALESCE(SUM(e.usd_micros),0) FROM events e WHERE e.session_id=sessions.id AND e.cost_class='estimated'),
           fallback_cost_micros = (SELECT COALESCE(SUM(e.usd_micros),0) FROM events e WHERE e.session_id=sessions.id AND e.cost_class='fallback');`,
  );

  runSql(dbPath, "DELETE FROM project_rollups;");
  runSql(
    dbPath,
    `INSERT INTO project_rollups (project_key, project_name, session_count, total_cost_micros, exact_cost_micros, estimated_cost_micros, fallback_cost_micros, primary_pricing_version_id, computed_at)
     SELECT project_key, MAX(project_name), COUNT(*), SUM(total_cost_micros), SUM(exact_cost_micros), SUM(estimated_cost_micros), SUM(fallback_cost_micros), ${sqlEscape(pricingVersionId)}, ${sqlEscape(startedAt)}
     FROM sessions GROUP BY project_key;`,
  );

  runSql(dbPath, "DELETE FROM daily_rollups;");
  runSql(
    dbPath,
    `INSERT INTO daily_rollups (day_utc, project_key, total_cost_micros, exact_cost_micros, estimated_cost_micros, fallback_cost_micros, session_count, insight_count, computed_at)
     SELECT substr(started_at,1,10), project_key, SUM(total_cost_micros), SUM(exact_cost_micros), SUM(estimated_cost_micros), SUM(fallback_cost_micros), COUNT(*), 0, ${sqlEscape(startedAt)}
     FROM sessions GROUP BY substr(started_at,1,10), project_key;`,
  );

  const endedAt = new Date().toISOString();
  runSql(
    dbPath,
    `UPDATE scan_runs
       SET ended_at=${sqlEscape(endedAt)},
           status='complete',
           files_parsed=${filesParsed},
           records_parsed=${recordsParsed},
           records_anomalous=${anomalies}
     WHERE id=${sqlEscape(scanRunId)};`,
  );

  console.log(`scan_run_id=${scanRunId}`);
  console.log(`files_discovered=${files.length}`);
  console.log(`files_parsed=${filesParsed}`);
  console.log(`records_parsed=${recordsParsed}`);
  console.log(`anomalies_logged=${anomalies}`);
  console.log(`sessions_created=${sessionCount}`);
  console.log(`events_written=${eventsWritten}`);
  console.log(`exact_cost_micros=${exactMicros}`);
  console.log(`estimated_cost_micros=${estimatedMicros}`);
  console.log(`fallback_cost_micros=${fallbackMicros}`);
  console.log(`pricing_version_id=${pricingVersionId}`);
}

async function main() {
  const [cmd, fixtureDir, ...rest] = process.argv.slice(2);
  if (cmd !== "scan" || !fixtureDir) {
    console.error("Usage: maxxd scan <fixture-dir> [--db <path>]");
    process.exit(1);
  }

  const dbIndex = rest.indexOf("--db");
  const dbPath = dbIndex >= 0 ? resolve(rest[dbIndex + 1]) : resolve(process.cwd(), "maxxd.sqlite");
  await scanFixtureDir(resolve(fixtureDir), dbPath);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
