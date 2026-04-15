import { describe, expect, it } from "vitest";
import { priceEvent, type PricingTable } from "../src/index";

const baseTable: PricingTable = {
  vendor: "anthropic",
  effective_from: "2026-03-01T00:00:00Z",
  effective_to: null,
  source_url: "https://example.com",
  retrieved_at: "2026-03-02T00:00:00Z",
  retrieved_by: "manual",
  sha256: "abc",
  rates: {
    "claude-sonnet-4-5-20250929": {
      input_per_mtok: 3,
      output_per_mtok: 15,
      cache_read_per_mtok: 0.3,
      cache_write_per_mtok: 3.75,
    },
  },
  family_fallbacks: {
    "claude-sonnet-*": {
      input_per_mtok: 3,
      output_per_mtok: 15,
    },
  },
};

describe("priceEvent", () => {
  it("returns exact when full rates are present", () => {
    const result = priceEvent(baseTable, {
      pricing_version_id: "anthropic-2026-03-01",
      model_name: "claude-sonnet-4-5-20250929",
      tokens_in: 1_000_000,
      tokens_out: 200_000,
      cache_read_tokens: 100_000,
      cache_write_tokens: 100_000,
    });

    expect(result.class).toBe("exact");
    expect(result.method).toBe("vendor_reported_tokens_v1");
    expect(result.usd_micros).toBe(6_675_000);
  });

  it("downgrades to estimated when cache defaults are used on known model", () => {
    const withoutCacheRates: PricingTable = {
      ...baseTable,
      rates: {
        "claude-sonnet-4-5-20250929": {
          input_per_mtok: 3,
          output_per_mtok: 15,
        },
      },
    };

    const result = priceEvent(withoutCacheRates, {
      pricing_version_id: "anthropic-2026-03-01",
      model_name: "claude-sonnet-4-5-20250929",
      tokens_in: 1_000_000,
      tokens_out: 200_000,
      cache_read_tokens: 100_000,
      cache_write_tokens: 100_000,
    });

    expect(result.class).toBe("estimated");
    expect(result.method).toBe("vendor_reported_tokens_with_cache_defaults_v1");
    expect(result.notes).toContain("cache rates defaulted");
    expect(result.usd_micros).toBe(6_705_000);
  });

  it("keeps micro-dollar math stable for a hand-calculated fixture", () => {
    const result = priceEvent(baseTable, {
      pricing_version_id: "anthropic-2026-03-01",
      model_name: "claude-sonnet-4-5-20250929",
      tokens_in: 123_456,
      tokens_out: 7_000,
    });

    // input: 3 * 123,456 = 370,368 micros
    // output: 15 * 7,000 = 105,000 micros
    expect(result.usd_micros).toBe(475_368);
  });
});
