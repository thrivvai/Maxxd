import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { createHash } from "node:crypto";
import type { VendorAdapter } from "@maxxd/adapters-shared";
import type {
  AdapterSource,
  NormalizedEvent,
  NormalizedEventType,
  ParseAnomaly,
} from "@maxxd/shared-types";

interface ClaudeRecord {
  type?: string;
  session_id?: string;
  timestamp?: string;
  model?: string;
  tool?: string;
  bytes_in?: number;
  bytes_out?: number;
  tokens_in?: number;
  tokens_out?: number;
  cache_read_tokens?: number;
  cache_write_tokens?: number;
}

const CLAUDE_RECORD_TYPE_TO_EVENT: Record<string, NormalizedEventType> = {
  session_started: "session_started",
  session_ended: "session_ended",
  assistant_turn: "assistant_turn",
  user_turn: "user_turn",
  tool_called: "tool_called",
  tool_result: "tool_result",
  api_error: "api_error",
  retry_event: "retry_event",
  model_usage: "model_usage",
  cache_write: "cache_write",
  cache_read: "cache_read",
};

function stableId(parts: Array<string | number>): string {
  return createHash("sha1").update(parts.join("|"), "utf8").digest("hex");
}

function buildAnomaly(source: AdapterSource, offset: number, line: string, type: ParseAnomaly["anomaly_type"], message: string): ParseAnomaly {
  return {
    id: stableId([source.source_id, source.file_path, offset, type]),
    source_id: source.source_id,
    anomaly_type: type,
    message,
    sample_redacted: line.slice(0, 180),
    raw_file_path: source.file_path,
    raw_byte_offset: offset,
    raw_byte_length: Buffer.byteLength(line),
  };
}

export function mapClaudeRecordToEvent(source: AdapterSource, record: ClaudeRecord, sequence: number, offset: number, line: string): NormalizedEvent | ParseAnomaly {
  if (!record.type || !(record.type in CLAUDE_RECORD_TYPE_TO_EVENT)) {
    return buildAnomaly(source, offset, line, "unknown_record_type", `Unsupported Claude record type: ${String(record.type)}`);
  }

  if (!record.session_id || !record.timestamp) {
    return buildAnomaly(source, offset, line, "missing_required_field", "Required fields session_id and timestamp were not both present.");
  }

  return {
    id: stableId([source.source_id, source.file_path, offset, record.type, sequence]),
    session_id: record.session_id,
    event_type: CLAUDE_RECORD_TYPE_TO_EVENT[record.type],
    timestamp: record.timestamp,
    sequence,
    model_name: record.model,
    tool_name: record.tool,
    bytes_in: record.bytes_in,
    bytes_out: record.bytes_out,
    tokens_in: record.tokens_in,
    tokens_out: record.tokens_out,
    cache_read_tokens: record.cache_read_tokens,
    cache_write_tokens: record.cache_write_tokens,
    raw_file_path: source.file_path,
    raw_byte_offset: offset,
    raw_byte_length: Buffer.byteLength(line),
  };
}

export class ClaudeCodeAdapter implements VendorAdapter {
  public readonly vendor = "claude-code";

  canParse(source: AdapterSource): boolean {
    return source.vendor === this.vendor && source.file_path.endsWith(".jsonl");
  }

  async parseStream(source: AdapterSource, handlers: { onEvent: (event: NormalizedEvent) => Promise<void> | void; onAnomaly: (anomaly: ParseAnomaly) => Promise<void> | void; }): Promise<void> {
    let byteOffset = 0;
    let sequence = 0;
    const reader = createInterface({ input: createReadStream(source.file_path, { encoding: "utf8" }), crlfDelay: Infinity });

    for await (const line of reader) {
      const currentOffset = byteOffset;
      byteOffset += Buffer.byteLength(line) + 1;

      if (line.trim().length === 0) {
        continue;
      }

      let parsed: ClaudeRecord;
      try {
        parsed = JSON.parse(line) as ClaudeRecord;
      } catch {
        await handlers.onAnomaly(buildAnomaly(source, currentOffset, line, "malformed_json", "Line is not valid JSON."));
        continue;
      }

      sequence += 1;
      const mapped = mapClaudeRecordToEvent(source, parsed, sequence, currentOffset, line);
      if ("anomaly_type" in mapped) {
        await handlers.onAnomaly(mapped);
      } else {
        await handlers.onEvent(mapped);
      }
    }
  }
}
