import { getBillingPeriod } from "../core/pace";
import type { ProviderConfig, ProviderSnapshot } from "../types";
import {
  type AdapterContext,
  type ProviderAdapter,
  buildErrorSnapshot,
  buildManualSnapshot,
  redactErrorMessage,
} from "./types";

interface CursorUsageResponse {
  "gpt-4"?: {
    numRequests?: number;
    numRequestsTotal?: number;
    maxRequestUsage?: number | null;
    numTokens?: number;
  };
  numRequests?: number;
  maxRequestUsage?: number;
  totalCostUsd?: number;
  onDemandSpendUsd?: number;
}

/**
 * Cursor adapter supporting:
 * - "session" mode: opt-in local session capture via cursor.com/api/usage (uses browser session cookies)
 * - "manual" mode: manual fast-request quota + on-demand spend pacing
 */
export const cursorAdapter: ProviderAdapter = {
  kind: "cursor",

  async fetchSnapshot(
    provider: ProviderConfig,
    ctx: AdapterContext
  ): Promise<ProviderSnapshot> {
    const period = getBillingPeriod(ctx.now, provider.billingCycleDay);

    if (provider.mode === "manual") {
      return buildManualSnapshot(provider, period.startIso, period.endIso, ctx.now);
    }

    const endpoint = provider.customEndpoint?.trim() || "https://cursor.com/api/usage";

    try {
      const res = await ctx.fetchFn(endpoint, {
        credentials: "include",
        headers: provider.apiKey?.trim()
          ? { Authorization: `Bearer ${provider.apiKey.trim()}` }
          : undefined,
      });

      if (!res.ok) {
        return buildErrorSnapshot(
          provider,
          period.startIso,
          period.endIso,
          ctx.now,
          `Cursor session fetch failed (${res.status}). Sign in to cursor.com or switch to Manual mode.`
        );
      }

      const data = (await res.json()) as CursorUsageResponse;
      const gpt4 = data["gpt-4"];
      const requestsUsed =
        gpt4?.numRequests ?? gpt4?.numRequestsTotal ?? data.numRequests ?? provider.manualRequestsUsed;
      const tokensUsed = gpt4?.numTokens ?? provider.manualTokensUsed;
      const spendUsd =
        data.totalCostUsd ??
        data.onDemandSpendUsd ??
        provider.manualSpendUsd;

      return {
        providerId: provider.id,
        fetchedAt: ctx.now.toISOString(),
        source: provider.mode,
        periodStart: period.startIso,
        periodEnd: period.endIso,
        spendUsd: Math.max(0, Number(spendUsd) || 0),
        tokensUsed: Math.max(0, Number(tokensUsed) || 0),
        requestsUsed: Math.max(0, Number(requestsUsed) || 0),
        prepaidRemainingUsd: provider.prepaidBalanceUsd,
        dailyHistory: [],
        status: "ok",
      };
    } catch (err) {
      return buildErrorSnapshot(
        provider,
        period.startIso,
        period.endIso,
        ctx.now,
        redactErrorMessage(err, provider.apiKey)
      );
    }
  },
};
