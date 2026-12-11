import { getBillingPeriod } from "../core/pace";
import type { ProviderConfig, ProviderSnapshot } from "../types";
import {
  type AdapterContext,
  type ProviderAdapter,
  buildErrorSnapshot,
  buildManualSnapshot,
  redactErrorMessage,
} from "./types";

interface OpenRouterCreditsResponse {
  data?: {
    total_credits?: number;
    total_usage?: number;
  };
}

interface DeepSeekBalanceResponse {
  is_available?: boolean;
  balance_infos?: Array<{
    currency?: string;
    total_balance?: string | number;
    granted_balance?: string | number;
    topped_up_balance?: string | number;
  }>;
}

/**
 * Custom & OpenAI-compatible provider adapter.
 * Supports:
 * - OpenRouter (/api/v1/credits)
 * - DeepSeek (/user/balance)
 * - Generic JSON billing endpoint
 * - Pure manual budget & prepaid balance tracker
 */
export const customAdapter: ProviderAdapter = {
  kind: "custom",

  async fetchSnapshot(
    provider: ProviderConfig,
    ctx: AdapterContext
  ): Promise<ProviderSnapshot> {
    const period = getBillingPeriod(ctx.now, provider.billingCycleDay);

    if (provider.mode === "manual") {
      return buildManualSnapshot(provider, period.startIso, period.endIso, ctx.now);
    }

    const preset = provider.customPreset ?? "generic";
    const apiKey = provider.apiKey?.trim();

    if (preset === "openrouter") {
      if (!apiKey) {
        return buildErrorSnapshot(
          provider,
          period.startIso,
          period.endIso,
          ctx.now,
          "Add an OpenRouter API key or switch to Manual mode.",
          "unconfigured"
        );
      }
      try {
        const res = await ctx.fetchFn("https://openrouter.ai/api/v1/credits", {
          headers: { Authorization: `Bearer ${apiKey}` },
        });
        if (!res.ok) {
          return buildErrorSnapshot(
            provider,
            period.startIso,
            period.endIso,
            ctx.now,
            `OpenRouter credits API failed (${res.status}).`
          );
        }
        const json = (await res.json()) as OpenRouterCreditsResponse;
        const totalCredits = Number(json.data?.total_credits) || 0;
        const totalUsage = Number(json.data?.total_usage) || 0;
        const remaining = Math.max(0, totalCredits - totalUsage);

        return {
          providerId: provider.id,
          fetchedAt: ctx.now.toISOString(),
          source: "api",
          periodStart: period.startIso,
          periodEnd: period.endIso,
          spendUsd: Math.round(totalUsage * 10_000) / 10_000,
          tokensUsed: provider.manualTokensUsed,
          requestsUsed: provider.manualRequestsUsed,
          prepaidRemainingUsd: Math.round(remaining * 10_000) / 10_000,
          dailyHistory: [],
          status: "ok",
        };
      } catch (err) {
        return buildErrorSnapshot(
          provider,
          period.startIso,
          period.endIso,
          ctx.now,
          redactErrorMessage(err, apiKey)
        );
      }
    }

    if (preset === "deepseek") {
      if (!apiKey) {
        return buildErrorSnapshot(
          provider,
          period.startIso,
          period.endIso,
          ctx.now,
          "Add a DeepSeek API key or switch to Manual mode.",
          "unconfigured"
        );
      }
      try {
        const res = await ctx.fetchFn("https://api.deepseek.com/user/balance", {
          headers: { Authorization: `Bearer ${apiKey}` },
        });
        if (!res.ok) {
          return buildErrorSnapshot(
            provider,
            period.startIso,
            period.endIso,
            ctx.now,
            `DeepSeek balance API failed (${res.status}).`
          );
        }
        const json = (await res.json()) as DeepSeekBalanceResponse;
        const usdEntry =
          json.balance_infos?.find((b) => b.currency === "USD") ??
          json.balance_infos?.[0];
        const remaining = Math.max(0, Number(usdEntry?.total_balance) || 0);

        return {
          providerId: provider.id,
          fetchedAt: ctx.now.toISOString(),
          source: "api",
          periodStart: period.startIso,
          periodEnd: period.endIso,
          spendUsd: provider.manualSpendUsd,
          tokensUsed: provider.manualTokensUsed,
          requestsUsed: provider.manualRequestsUsed,
          prepaidRemainingUsd: Math.round(remaining * 10_000) / 10_000,
          dailyHistory: [],
          status: "ok",
        };
      } catch (err) {
        return buildErrorSnapshot(
          provider,
          period.startIso,
          period.endIso,
          ctx.now,
          redactErrorMessage(err, apiKey)
        );
      }
    }

    // Generic custom JSON endpoint
    const endpoint = provider.customEndpoint?.trim();
    if (!endpoint) {
      return buildErrorSnapshot(
        provider,
        period.startIso,
        period.endIso,
        ctx.now,
        "Provide a Custom Endpoint URL or switch to Manual mode.",
        "unconfigured"
      );
    }

    try {
      const headers: Record<string, string> = {};
      if (apiKey) {
        headers.Authorization = `Bearer ${apiKey}`;
      }
      const res = await ctx.fetchFn(endpoint, { headers });
      if (!res.ok) {
        return buildErrorSnapshot(
          provider,
          period.startIso,
          period.endIso,
          ctx.now,
          `Custom endpoint failed (${res.status}).`
        );
      }
      const data = (await res.json()) as Record<string, unknown>;
      const spendUsd = Math.max(
        0,
        Number(data.spendUsd ?? data.spend_usd ?? data.spend ?? provider.manualSpendUsd) || 0
      );
      const tokensUsed = Math.max(
        0,
        Number(data.tokensUsed ?? data.tokens_used ?? data.tokens ?? provider.manualTokensUsed) || 0
      );
      const requestsUsed = Math.max(
        0,
        Number(
          data.requestsUsed ?? data.requests_used ?? data.requests ?? provider.manualRequestsUsed
        ) || 0
      );
      const rawPrepaid =
        data.prepaidRemainingUsd ?? data.prepaid_remaining_usd ?? data.balance_usd;
      const prepaidRemainingUsd =
        rawPrepaid !== undefined && rawPrepaid !== null
          ? Math.max(0, Number(rawPrepaid) || 0)
          : provider.prepaidBalanceUsd;

      return {
        providerId: provider.id,
        fetchedAt: ctx.now.toISOString(),
        source: "api",
        periodStart: period.startIso,
        periodEnd: period.endIso,
        spendUsd,
        tokensUsed,
        requestsUsed,
        prepaidRemainingUsd,
        dailyHistory: [],
        status: "ok",
      };
    } catch (err) {
      return buildErrorSnapshot(
        provider,
        period.startIso,
        period.endIso,
        ctx.now,
        redactErrorMessage(err, apiKey)
      );
    }
  },
};
