import type { AdapterSource, NormalizedEvent, ParseAnomaly } from "@maxxd/shared-types";

export interface AdapterStreamHandlers {
  onEvent(event: NormalizedEvent): Promise<void> | void;
  onAnomaly(anomaly: ParseAnomaly): Promise<void> | void;
}

export interface VendorAdapter {
  vendor: string;
  canParse(source: AdapterSource): boolean;
  parseStream(source: AdapterSource, handlers: AdapterStreamHandlers): Promise<void>;
}
