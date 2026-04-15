import type { CostClass, CostResult } from "@maxxd/shared-types";

export interface ModelRates {
  input_per_mtok: number;
  output_per_mtok: number;
  cache_write_per_mtok?: number;
  cache_read_per_mtok?: number;
}

export interface PricingTable {
  vendor: string;
  effective_from: string;
  effective_to: string | null;
  source_url: string;
  retrieved_at: string;
  retrieved_by: string;
  sha256: string;
  rates: Record<string, ModelRates>;
  family_fallbacks: Record<string, Pick<ModelRates, "input_per_mtok" | "output_per_mtok">>;
}

export interface CostInput {
  pricing_version_id: string;
  model_name?: string;
  tokens_in?: number;
  tokens_out?: number;
  cache_read_tokens?: number;
  cache_write_tokens?: number;
}

// ratePerMtok is USD per 1,000,000 tokens.
// Multiply by tokens to obtain micro-USD directly.
function toMicros(ratePerMtok: number, tokens: number): number {
  return Math.round(ratePerMtok * tokens);
}

function familyFallback(modelName: string, table: PricingTable): Pick<ModelRates, "input_per_mtok" | "output_per_mtok"> | undefined {
  const entry = Object.entries(table.family_fallbacks).find(([pattern]) =>
    pattern.endsWith("*") ? modelName.startsWith(pattern.slice(0, -1)) : pattern === modelName,
  );

  return entry?.[1];
}

interface EffectiveRates {
  input_per_mtok: number;
  output_per_mtok: number;
  cache_read_per_mtok: number;
  cache_write_per_mtok: number;
  defaulted_cache_rates: boolean;
}

function buildEffectiveRates(baseRates: ModelRates): EffectiveRates {
  const cacheReadDefaulted = baseRates.cache_read_per_mtok === undefined;
  const cacheWriteDefaulted = baseRates.cache_write_per_mtok === undefined;

  return {
    input_per_mtok: baseRates.input_per_mtok,
    output_per_mtok: baseRates.output_per_mtok,
    cache_read_per_mtok: baseRates.cache_read_per_mtok ?? baseRates.input_per_mtok * 0.1,
    cache_write_per_mtok: baseRates.cache_write_per_mtok ?? baseRates.input_per_mtok * 1.25,
    defaulted_cache_rates: cacheReadDefaulted || cacheWriteDefaulted,
  };
}

export function priceEvent(table: PricingTable, input: CostInput): CostResult {
  const tokensIn = input.tokens_in ?? 0;
  const tokensOut = input.tokens_out ?? 0;
  const readTokens = input.cache_read_tokens ?? 0;
  const writeTokens = input.cache_write_tokens ?? 0;
  const modelName = input.model_name ?? "unknown";
  const usesCache = readTokens > 0 || writeTokens > 0;

  let classification: CostClass = "fallback";
  let rates: EffectiveRates = {
    input_per_mtok: 0,
    output_per_mtok: 0,
    cache_read_per_mtok: 0,
    cache_write_per_mtok: 0,
    defaulted_cache_rates: false,
  };
  let confidence = 0.2;
  let method = "global_average_v1";
  const notes: string[] = [`model=${modelName}`];

  if (input.model_name && table.rates[input.model_name]) {
    rates = buildEffectiveRates(table.rates[input.model_name]!);
    classification = "exact";
    confidence = 1;
    method = "vendor_reported_tokens_v1";

    if (usesCache && rates.defaulted_cache_rates) {
      classification = "estimated";
      confidence = 0.85;
      method = "vendor_reported_tokens_with_cache_defaults_v1";
      notes.push("cache rates defaulted (read=10% input, write=125% input)");
    }
  } else if (input.model_name) {
    const fallback = familyFallback(input.model_name, table);
    if (fallback) {
      rates = buildEffectiveRates(fallback);
      classification = "estimated";
      confidence = 0.8;
      method = "model_family_fallback_v1";
      notes.push("family fallback rates applied");
    } else {
      rates = buildEffectiveRates({
        input_per_mtok: 5,
        output_per_mtok: 15,
      });
      classification = "fallback";
      confidence = 0.3;
      method = "vendor_average_fallback_v1";
      notes.push("vendor-wide fallback rates applied");
    }
  }

  const usd_micros =
    toMicros(rates.input_per_mtok, tokensIn) +
    toMicros(rates.output_per_mtok, tokensOut) +
    toMicros(rates.cache_read_per_mtok, readTokens) +
    toMicros(rates.cache_write_per_mtok, writeTokens);

  return {
    usd_micros,
    class: classification,
    pricing_version_id: input.pricing_version_id,
    method,
    confidence,
    inputs: {
      tokens_in: tokensIn,
      tokens_out: tokensOut,
      cache_read_tokens: readTokens,
      cache_write_tokens: writeTokens,
    },
    rate_snapshot: {
      input_per_mtok: rates.input_per_mtok,
      output_per_mtok: rates.output_per_mtok,
      cache_read_per_mtok: rates.cache_read_per_mtok,
      cache_write_per_mtok: rates.cache_write_per_mtok,
    },
    notes: notes.join("; "),
  };
}
