import type { VendorAdapter } from "@maxxd/adapters-shared";
import type { AdapterSource, NormalizedEvent, ParseAnomaly } from "@maxxd/shared-types";

export interface IngestionWriter {
  writeEvent(event: NormalizedEvent): Promise<void>;
  writeAnomaly(anomaly: ParseAnomaly): Promise<void>;
}

export interface IngestionSummary {
  files_parsed: number;
  events_written: number;
  anomalies_written: number;
}

export class IngestionPipeline {
  constructor(private readonly adapters: VendorAdapter[]) {}

  private selectAdapter(source: AdapterSource): VendorAdapter {
    const adapter = this.adapters.find((candidate) => candidate.canParse(source));
    if (!adapter) {
      throw new Error(`No adapter registered for source ${source.file_path} (${source.vendor}).`);
    }

    return adapter;
  }

  async ingestSources(sources: AdapterSource[], writer: IngestionWriter): Promise<IngestionSummary> {
    let files_parsed = 0;
    let events_written = 0;
    let anomalies_written = 0;

    for (const source of sources) {
      const adapter = this.selectAdapter(source);
      await adapter.parseStream(source, {
        onEvent: async (event) => {
          events_written += 1;
          await writer.writeEvent(event);
        },
        onAnomaly: async (anomaly) => {
          anomalies_written += 1;
          await writer.writeAnomaly(anomaly);
        },
      });
      files_parsed += 1;
    }

    return {
      files_parsed,
      events_written,
      anomalies_written,
    };
  }
}
