import { formatIsoDate, getBillingPeriod } from "../core/pace";
import type { DailySpendPoint, ProviderConfig, ProviderSnapshot } from "../types";
import {
  type AdapterContext,
  type ProviderAdapter,
  buildErrorSnapshot,
  buildManualSnapshot,
  redactErrorMessage,
} from "./types";

interface OpenAICostBucket {
  start_time?: number;
  results?: Array<{
    amount?: {
      value?: number;
      currency?: string;
    };
  }>;
}

interface OpenAIUsageBucket {
  start_time?: number;
  results?: Array<{
    input_tokens?: number;
    output_tokens?: number;
    num_model_requests?: number;
  }>;
}

export const openaiAdapter: ProviderAdapter = {
  kind: "openai",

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
        "Add an OpenAI Admin API key (sk-admin-...) or switch to Manual mode.",
        "unconfigured"
      );
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
    };
    if (provider.organizationId?.trim()) {
      headers["OpenAI-Organization"] = provider.organizationId.trim();
    }

    const startTime = Math.floor(period.start.getTime() / 1000);
    const endTime = Math.floor(ctx.now.getTime() / 1000);

    const costsUrl = `https://api.openai.com/v1/organization/costs?start_time=${startTime}&end_time=${endTime}&bucket_width=1d&limit=31`;
    const usageUrl = `https://api.openai.com/v1/organization/usage/completions?start_time=${startTime}&end_time=${endTime}&bucket_width=1d&limit=31`;

    try {
      const [costsRes, usageRes] = await Promise.all([
        ctx.fetchFn(costsUrl, { headers }),
        ctx.fetchFn(usageUrl, { headers }).catch(() => null),
      ]);

      if (!costsRes.ok) {
        const detail = await safeReadStatus(costsRes);
        return buildErrorSnapshot(
          provider,
          period.startIso,
          period.endIso,
          ctx.now,
          `OpenAI costs API failed (${costsRes.status}): ${detail}`
        );
      }

      const costsJson = (await costsRes.json()) as { data?: OpenAICostBucket[] };
      const dailyMap = new Map<string, DailySpendPoint>();
      let totalSpendUsd = 0;

      for (const bucket of costsJson.data ?? []) {
        const day = bucket.start_time
          ? formatIsoDate(new Date(bucket.start_time * 1000))
          : period.startIso;
        let bucketSpend = 0;
        for (const row of bucket.results ?? []) {
          bucketSpend += Number(row.amount?.value) || 0;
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
      let requestsUsed = 0;

      if (usageRes && usageRes.ok) {
        const usageJson = (await usageRes.json()) as { data?: OpenAIUsageBucket[] };
        for (const bucket of usageJson.data ?? []) {
          const day = bucket.start_time
            ? formatIsoDate(new Date(bucket.start_time * 1000))
            : period.startIso;
          let bucketTokens = 0;
          for (const row of bucket.results ?? []) {
            const inp = row.input_tokens ?? 0;
            const out = row.output_tokens ?? 0;
            inputTokens += inp;
            outputTokens += out;
            requestsUsed += row.num_model_requests ?? 0;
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
        spendUsd: Math.round(totalSpendUsd * 10_000) / 10_000,
        tokensUsed: inputTokens + outputTokens,
        inputTokens,
        outputTokens,
        requestsUsed,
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

async function safeReadStatus(res: Response): Promise<string> {
  try {
    const text = await res.text();
    return text.slice(0, 160) || res.statusText;
  } catch {
    return res.statusText;
  }
}
