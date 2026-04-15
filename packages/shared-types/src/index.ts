export type CostClass = "exact" | "estimated" | "fallback";

export interface CostResult {
  usd_micros: number;
  class: CostClass;
  pricing_version_id: string;
  method: string;
  inputs: Record<string, number>;
  rate_snapshot: Record<string, number>;
  confidence: number;
  notes?: string;
}

export interface DetectorSpec {
  id: string;
  version: string;
  severity: "high" | "medium" | "low";
  target_precision: number;
  measured_precision: number;
  measured_recall: number;
  fixture_set_id: string;
  savings_method: string;
  dismissal_reasons: string[];
  enabled_by_default: boolean;
  kill_switch_key: string;
}

export type NormalizedEventType =
  | "session_started"
  | "session_ended"
  | "assistant_turn"
  | "user_turn"
  | "tool_called"
  | "tool_result"
  | "api_error"
  | "retry_event"
  | "model_usage"
  | "cache_write"
  | "cache_read";

export interface RawReference {
  raw_file_path: string;
  raw_byte_offset: number;
  raw_byte_length: number;
}

export interface NormalizedEvent extends RawReference {
  id: string;
  session_id: string;
  event_type: NormalizedEventType;
  timestamp: string;
  sequence: number;
  model_name?: string;
  tool_name?: string;
  resource_key?: string;
  bytes_in?: number;
  bytes_out?: number;
  tokens_in?: number;
  tokens_out?: number;
  cache_read_tokens?: number;
  cache_write_tokens?: number;
  pricing_version_id?: string;
  cost_class?: CostClass;
  cost_confidence?: number;
  usd_micros?: number;
}

export interface ParseAnomaly extends RawReference {
  id: string;
  source_id: string;
  anomaly_type: "malformed_json" | "unknown_record_type" | "missing_required_field";
  message: string;
  field_name?: string;
  sample_redacted?: string;
}

export interface AdapterSource {
  source_id: string;
  vendor: string;
  file_path: string;
}

export interface AdapterParseResult {
  events: NormalizedEvent[];
  anomalies: ParseAnomaly[];
}
