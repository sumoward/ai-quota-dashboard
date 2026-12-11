import { getBillingPeriod } from "../core/pace";
import type { DailySpendPoint, ProviderConfig, ProviderSnapshot } from "../types";
import {
  type AdapterContext,
  type ProviderAdapter,
  buildErrorSnapshot,
  buildManualSnapshot,
  redactErrorMessage,
} from "./types";

interface AnthropicCostBucket {
  starting_at?: string;
  results?: Array<{
    amount?: string | number;
    amount_usd?: string | number;
    currency?: string;
  }>;
}

interface AnthropicUsageBucket {
  starting_at?: string;
  results?: Array<{
    uncached_input_tokens?: number;
    cache_read_input_tokens?: number;
    cache_creation?: {
      ephemeral_1h_input_tokens?: number;
      ephemeral_5m_input_tokens?: number;
    };
    output_tokens?: number;
  }>;
}

export const anthropicAdapter: ProviderAdapter = {
  kind: "anthropic",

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
        "Add an Anthropic Admin API key (sk-ant-admin...) or switch to Manual mode.",
        "unconfigured"
      );
    }

    const headers: Record<string, string> = {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    };

    const startingAt = period.start.toISOString();
    const endingAt = ctx.now.toISOString();
    const costUrl = `https://api.anthropic.com/v1/organizations/cost_report?starting_at=${encodeURIComponent(
      startingAt
    )}&ending_at=${encodeURIComponent(endingAt)}&bucket_width=1d`;
    const usageUrl = `https://api.anthropic.com/v1/organizations/usage_report/messages?starting_at=${encodeURIComponent(
      startingAt
    )}&ending_at=${encodeURIComponent(endingAt)}&bucket_width=1d`;

    try {
      const [costRes, usageRes] = await Promise.all([
        ctx.fetchFn(costUrl, { headers }),
        ctx.fetchFn(usageUrl, { headers }).catch(() => null),
      ]);

      if (!costRes.ok) {
        const detail = await safeReadStatus(costRes);
        return buildErrorSnapshot(
          provider,
          period.startIso,
          period.endIso,
          ctx.now,
          `Anthropic cost_report failed (${costRes.status}): ${detail}`
        );
      }

      const costJson = (await costRes.json()) as { data?: AnthropicCostBucket[] };
      const dailyMap = new Map<string, DailySpendPoint>();
      let totalSpendUsd = 0;

      for (const bucket of costJson.data ?? []) {
        const day = bucket.starting_at?.slice(0, 10) ?? period.startIso;
        let bucketSpend = 0;
        for (const row of bucket.results ?? []) {
          if (row.amount_usd !== undefined) {
            bucketSpend += Number(row.amount_usd) || 0;
          } else if (row.amount !== undefined) {
            // Anthropic cost_report returns `amount` as a decimal string in cents
            bucketSpend += (Number(row.amount) || 0) / 100;
          }
        }
        totalSpendUsd += bucketSpend;
        const existing = dailyMap.get(day);
        dailyMap.set(day, {
          date: day,
          spendUsd: (existing?.spendUsd ?? 0) + bucketSpend,
          tokens: existing?.tokens ?? 0,
        });
      }

      let inputTokens = 0;
      let outputTokens = 0;

      if (usageRes && usageRes.ok) {
        const usageJson = (await usageRes.json()) as { data?: AnthropicUsageBucket[] };
        for (const bucket of usageJson.data ?? []) {
          const day = bucket.starting_at?.slice(0, 10) ?? period.startIso;
          let bucketTokens = 0;
          for (const row of bucket.results ?? []) {
            const inp =
              (row.uncached_input_tokens ?? 0) +
              (row.cache_read_input_tokens ?? 0) +
              (row.cache_creation?.ephemeral_1h_input_tokens ?? 0) +
              (row.cache_creation?.ephemeral_5m_input_tokens ?? 0);
            const out = row.output_tokens ?? 0;
            inputTokens += inp;
            outputTokens += out;
            bucketTokens += inp + out;
          }
          const existing = dailyMap.get(day);
          dailyMap.set(day, {
            date: day,
            spendUsd: existing?.spendUsd ?? 0,
            tokens: (existing?.tokens ?? 0) + bucketTokens,
          });
        }
      }

      const prepaidRemainingUsd =
        provider.prepaidBalanceUsd !== null
          ? Math.max(0, provider.prepaidBalanceUsd - totalSpendUsd)
          : null;

      return {
        providerId: provider.id,
        fetchedAt: ctx.now.toISOString(),
        source: "api",
        periodStart: period.startIso,
        periodEnd: period.endIso,
        spendUsd: roundUsd(totalSpendUsd),
        tokensUsed: inputTokens + outputTokens,
        inputTokens,
        outputTokens,
        prepaidRemainingUsd,
        dailyHistory: Array.from(dailyMap.values()).sort((a, b) =>
          a.date.localeCompare(b.date)
        ),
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

function roundUsd(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

async function safeReadStatus(res: Response): Promise<string> {
  try {
    const text = await res.text();
    return text.slice(0, 160) || res.statusText;
  } catch {
    return res.statusText;
  }
}
