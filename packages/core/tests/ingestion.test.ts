import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import type { VendorAdapter } from "@maxxd/adapters-shared";
import type { AdapterSource, NormalizedEvent, ParseAnomaly } from "@maxxd/shared-types";
import { IngestionPipeline } from "../src/index";
import { ClaudeCodeAdapter } from "@maxxd/adapter-claude";

class DummyAdapter implements VendorAdapter {
  vendor = "dummy-vendor";

  canParse(source: AdapterSource): boolean {
    return source.vendor === this.vendor;
  }

  async parseStream(source: AdapterSource, handlers: { onEvent: (event: NormalizedEvent) => Promise<void> | void; onAnomaly: (anomaly: ParseAnomaly) => Promise<void> | void; }): Promise<void> {
    await handlers.onEvent({
      id: `dummy-${source.source_id}-1`,
      session_id: "dummy-session",
      event_type: "session_started",
      timestamp: "2026-04-13T00:00:00Z",
      sequence: 1,
      raw_file_path: source.file_path,
      raw_byte_offset: 0,
      raw_byte_length: 0,
    });
    await handlers.onEvent({
      id: `dummy-${source.source_id}-2`,
      session_id: "dummy-session",
      event_type: "session_ended",
      timestamp: "2026-04-13T00:00:01Z",
      sequence: 2,
      raw_file_path: source.file_path,
      raw_byte_offset: 0,
      raw_byte_length: 0,
    });
  }
}

class MemoryWriter {
  public readonly events = new Map<string, NormalizedEvent>();
  public readonly anomalies = new Map<string, ParseAnomaly>();

  async writeEvent(event: NormalizedEvent): Promise<void> {
    this.events.set(event.id, event);
  }

  async writeAnomaly(anomaly: ParseAnomaly): Promise<void> {
    this.anomalies.set(anomaly.id, anomaly);
  }
}

describe("IngestionPipeline", () => {
  it("accepts non-claude adapters without pipeline changes", async () => {
    const pipeline = new IngestionPipeline([new DummyAdapter()]);
    const writer = new MemoryWriter();

    const summary = await pipeline.ingestSources(
      [{ source_id: "dummy-source", vendor: "dummy-vendor", file_path: "dummy://source" }],
      writer,
    );

    expect(summary.events_written).toBe(2);
    expect(writer.events.size).toBe(2);
  });

  it("is idempotent for duplicate scans of the same claude file", async () => {
    const pipeline = new IngestionPipeline([new ClaudeCodeAdapter()]);
    const writer = new MemoryWriter();
    const source = {
      source_id: "claude-source",
      vendor: "claude-code",
      file_path: join(process.cwd(), "../../test-fixtures/claude/unknown-record-type.jsonl"),
    };

    await pipeline.ingestSources([source], writer);
    const firstRunEvents = writer.events.size;
    const firstRunAnomalies = writer.anomalies.size;

    await pipeline.ingestSources([source], writer);

    expect(writer.events.size).toBe(firstRunEvents);
    expect(writer.anomalies.size).toBe(firstRunAnomalies);
  });

  it("supports provenance roundtrip back to raw JSON line bytes", async () => {
    const adapter = new ClaudeCodeAdapter();
    const events: NormalizedEvent[] = [];

    const filePath = join(process.cwd(), "../../test-fixtures/claude/unknown-record-type.jsonl");
    await adapter.parseStream(
      { source_id: "src-provenance", vendor: "claude-code", file_path: filePath },
      {
        onEvent: (event) => events.push(event),
        onAnomaly: () => undefined,
      },
    );

    expect(events.length).toBeGreaterThan(0);

    const firstEvent = events[0]!;
    const fileContent = readFileSync(filePath, "utf8");
    const lineBytes = Buffer.from(fileContent, "utf8").subarray(
      firstEvent.raw_byte_offset,
      firstEvent.raw_byte_offset + firstEvent.raw_byte_length,
    );

    expect(lineBytes.toString("utf8")).toBe(
      '{"type":"session_started","session_id":"s-2","timestamp":"2026-04-13T11:00:00Z"}',
    );
  });
});
