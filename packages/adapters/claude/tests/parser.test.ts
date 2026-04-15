import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { ClaudeCodeAdapter } from "../src/index";

describe("ClaudeCodeAdapter stream parser", () => {
  it("soft-fails malformed JSON lines while continuing stream", async () => {
    const adapter = new ClaudeCodeAdapter();
    const events: unknown[] = [];
    const anomalies: Array<{ anomaly_type: string }> = [];

    await adapter.parseStream(
      {
        source_id: "src-1",
        vendor: "claude-code",
        file_path: join(process.cwd(), "../../test-fixtures/claude/malformed.jsonl"),
      },
      {
        onEvent: (event) => events.push(event),
        onAnomaly: (anomaly) => anomalies.push(anomaly),
      },
    );

    expect(events).toHaveLength(2);
    expect(anomalies).toHaveLength(1);
    expect(anomalies[0]?.anomaly_type).toBe("malformed_json");
  });

  it("captures unknown record types as parse anomalies", async () => {
    const adapter = new ClaudeCodeAdapter();
    const events: unknown[] = [];
    const anomalies: Array<{ anomaly_type: string; message: string }> = [];

    await adapter.parseStream(
      {
        source_id: "src-2",
        vendor: "claude-code",
        file_path: join(process.cwd(), "../../test-fixtures/claude/unknown-record-type.jsonl"),
      },
      {
        onEvent: (event) => events.push(event),
        onAnomaly: (anomaly) => anomalies.push(anomaly),
      },
    );

    expect(events).toHaveLength(1);
    expect(anomalies).toHaveLength(1);
    expect(anomalies[0]?.anomaly_type).toBe("unknown_record_type");
    expect(anomalies[0]?.message).toContain("Unsupported Claude record type");
  });
});
