import { getBillingPeriod } from "../core/pace";
import type { ProviderConfig, ProviderSnapshot } from "../types";
import {
  type AdapterContext,
  type ProviderAdapter,
  buildErrorSnapshot,
  buildManualSnapshot,
  redactErrorMessage,
} from "./types";

/**
 * Google Gemini does not expose a direct public spend endpoint for AI Studio API keys.
 * In "api" mode, this adapter validates key connectivity against the Gemini models endpoint
 * (or queries an optional user-configured billing proxy endpoint) and merges with local
 * budget/token tracking.
 */
export const geminiAdapter: ProviderAdapter = {
  kind: "gemini",

  async fetchSnapshot(
    provider: ProviderConfig,
    ctx: AdapterContext
  ): Promise<ProviderSnapshot> {
    const period = getBillingPeriod(ctx.now, provider.billingCycleDay);

    if (provider.mode === "manual") {
      return buildManualSnapshot(provider, period.startIso, period.endIso, ctx.now);
    }

    const apiKey = provider.apiKey?.trim();
    if (!apiKey) {
      return buildErrorSnapshot(
        provider,
        period.startIso,
        period.endIso,
        ctx.now,
        "Add a Gemini API key to verify connectivity, or switch to Manual mode.",
        "unconfigured"
      );
    }

    try {
      const checkUrl = `https://generativelanguage.googleapis.com/v1beta/models?pageSize=1&key=${encodeURIComponent(
        apiKey
      )}`;
      const res = await ctx.fetchFn(checkUrl);
      if (!res.ok) {
        return buildErrorSnapshot(
          provider,
          period.startIso,
          period.endIso,
          ctx.now,
          `Gemini API key check failed (${res.status}).`
        );
      }

      // If user supplied a custom Cloud Billing proxy endpoint, pull spend/tokens from it.
      if (provider.customEndpoint?.trim()) {
        const billingRes = await ctx.fetchFn(provider.customEndpoint.trim(), {
          headers: { Authorization: `Bearer ${apiKey}` },
        });
        if (billingRes.ok) {
          const data = (await billingRes.json()) as Record<string, unknown>;
          const spendUsd = Number(data.spendUsd ?? data.spend_usd ?? provider.manualSpendUsd) || 0;
          const tokensUsed =
            Number(data.tokensUsed ?? data.tokens_used ?? provider.manualTokensUsed) || 0;
          return {
            providerId: provider.id,
            fetchedAt: ctx.now.toISOString(),
            source: "api",
            periodStart: period.startIso,
            periodEnd: period.endIso,
            spendUsd,
            tokensUsed,
            requestsUsed: provider.manualRequestsUsed,
            prepaidRemainingUsd:
              provider.prepaidBalanceUsd !== null
                ? Math.max(0, provider.prepaidBalanceUsd - spendUsd)
                : null,
            dailyHistory: [],
            status: "ok",
          };
        }
      }

      // Key verified; use locally logged spend & tokens for budget pacing.
      return {
        ...buildManualSnapshot(provider, period.startIso, period.endIso, ctx.now),
        source: "api",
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
