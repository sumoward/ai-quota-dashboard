import { describe, expect, it, vi } from "vitest";
import { anthropicAdapter } from "../src/adapters/anthropic";
import { cursorAdapter } from "../src/adapters/cursor";
import { customAdapter } from "../src/adapters/custom";
import { geminiAdapter } from "../src/adapters/gemini";
import { openaiAdapter } from "../src/adapters/openai";
import type { ProviderConfig } from "../src/types";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function baseProvider(overrides: Partial<ProviderConfig>): ProviderConfig {
  return {
    id: "test-1",
    kind: "anthropic",
    name: "Test Provider",
    enabled: true,
    mode: "api",
    monthlyBudgetUsd: 100,
    prepaidBalanceUsd: null,
    tokenLimit: null,
    requestLimit: null,
    billingCycleDay: 1,
    manualSpendUsd: 0,
    manualTokensUsed: 0,
    manualRequestsUsed: 0,
    ...overrides,
  };
}

const NOW = new Date("2026-06-15T12:00:00Z");

describe("anthropicAdapter", () => {
  it("parses cost_report cents and usage_report tokens", async () => {
    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("cost_report")) {
        return jsonResponse({
          data: [
            {
              starting_at: "2026-06-10T00:00:00Z",
              results: [{ amount: "1250", currency: "USD" }],
            },
            {
              starting_at: "2026-06-11T00:00:00Z",
              results: [{ amount: "750", currency: "USD" }],
            },
          ],
        });
      }
      return jsonResponse({
        data: [
          {
            starting_at: "2026-06-10T00:00:00Z",
            results: [
              {
                uncached_input_tokens: 100_000,
                cache_read_input_tokens: 50_000,
                output_tokens: 25_000,
              },
            ],
          },
        ],
      });
    });

    const snap = await anthropicAdapter.fetchSnapshot(
      baseProvider({ kind: "anthropic", apiKey: "sk-ant-admin-secret", prepaidBalanceUsd: 50 }),
      { fetchFn: fetchFn as unknown as typeof fetch, now: NOW }
    );

    expect(snap.status).toBe("ok");
    expect(snap.spendUsd).toBeCloseTo(20, 4);
    expect(snap.tokensUsed).toBe(175_000);
    expect(snap.prepaidRemainingUsd).toBeCloseTo(30, 4);
    expect(snap.dailyHistory).toHaveLength(2);
  });

  it("redacts API key from network errors", async () => {
    const secret = "sk-ant-admin-super-secret-key";
    const fetchFn = vi.fn(async () => {
      throw new Error(`Request failed with key ${secret}`);
    });

    const snap = await anthropicAdapter.fetchSnapshot(
      baseProvider({ kind: "anthropic", apiKey: secret }),
      { fetchFn: fetchFn as unknown as typeof fetch, now: NOW }
    );

    expect(snap.status).toBe("error");
    expect(snap.errorMessage).not.toContain(secret);
    expect(snap.errorMessage).toContain("[REDACTED]");
  });
});

describe("openaiAdapter", () => {
  it("parses organization costs and completion usage", async () => {
    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/organization/costs")) {
        return jsonResponse({
          data: [
            {
              start_time: 1781049600,
              results: [{ amount: { value: 14.5, currency: "usd" } }],
            },
          ],
        });
      }
      return jsonResponse({
        data: [
          {
            start_time: 1781049600,
            results: [
              { input_tokens: 200_000, output_tokens: 40_000, num_model_requests: 88 },
            ],
          },
        ],
      });
    });

    const snap = await openaiAdapter.fetchSnapshot(
      baseProvider({ kind: "openai", apiKey: "sk-admin-test", organizationId: "org-123" }),
      { fetchFn: fetchFn as unknown as typeof fetch, now: NOW }
    );

    expect(snap.status).toBe("ok");
    expect(snap.spendUsd).toBeCloseTo(14.5, 4);
    expect(snap.tokensUsed).toBe(240_000);
    expect(snap.requestsUsed).toBe(88);
  });
});

describe("geminiAdapter", () => {
  it("verifies API key and preserves local budget tracking", async () => {
    const fetchFn = vi.fn(async () => jsonResponse({ models: [{ name: "models/gemini-2.5-pro" }] }));

    const snap = await geminiAdapter.fetchSnapshot(
      baseProvider({
        kind: "gemini",
        apiKey: "AIza-test",
        manualSpendUsd: 12.25,
        manualTokensUsed: 3_000_000,
      }),
      { fetchFn: fetchFn as unknown as typeof fetch, now: NOW }
    );

    expect(snap.status).toBe("ok");
    expect(snap.spendUsd).toBe(12.25);
    expect(snap.tokensUsed).toBe(3_000_000);
  });
});

describe("cursorAdapter", () => {
  it("parses local session usage response", async () => {
    const fetchFn = vi.fn(async () =>
      jsonResponse({
        "gpt-4": { numRequests: 312, maxRequestUsage: 500, numTokens: 0 },
        onDemandSpendUsd: 8.4,
      })
    );

    const snap = await cursorAdapter.fetchSnapshot(
      baseProvider({ kind: "cursor", mode: "session", requestLimit: 500 }),
      { fetchFn: fetchFn as unknown as typeof fetch, now: NOW }
    );

    expect(snap.status).toBe("ok");
    expect(snap.requestsUsed).toBe(312);
    expect(snap.spendUsd).toBeCloseTo(8.4, 2);
  });
});

describe("customAdapter", () => {
  it("fetches OpenRouter credits and computes remaining prepaid balance", async () => {
    const fetchFn = vi.fn(async () =>
      jsonResponse({
        data: { total_credits: 50, total_usage: 18.75 },
      })
    );

    const snap = await customAdapter.fetchSnapshot(
      baseProvider({
        kind: "custom",
        customPreset: "openrouter",
        apiKey: "sk-or-test",
      }),
      { fetchFn: fetchFn as unknown as typeof fetch, now: NOW }
    );

    expect(snap.status).toBe("ok");
    expect(snap.spendUsd).toBeCloseTo(18.75, 4);
    expect(snap.prepaidRemainingUsd).toBeCloseTo(31.25, 4);
  });

  it("fetches DeepSeek USD balance", async () => {
    const fetchFn = vi.fn(async () =>
      jsonResponse({
        is_available: true,
        balance_infos: [{ currency: "USD", total_balance: "24.80" }],
      })
    );

    const snap = await customAdapter.fetchSnapshot(
      baseProvider({
        kind: "custom",
        customPreset: "deepseek",
        apiKey: "sk-ds-test",
      }),
      { fetchFn: fetchFn as unknown as typeof fetch, now: NOW }
    );

    expect(snap.status).toBe("ok");
    expect(snap.prepaidRemainingUsd).toBeCloseTo(24.8, 4);
  });
});
