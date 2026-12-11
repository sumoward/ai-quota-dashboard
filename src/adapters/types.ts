import type { ProviderConfig, ProviderSnapshot } from "../types";

export interface AdapterContext {
  fetchFn: typeof fetch;
  now: Date;
}

export interface ProviderAdapter {
  readonly kind: ProviderConfig["kind"];
  fetchSnapshot(
    provider: ProviderConfig,
    ctx: AdapterContext
  ): Promise<ProviderSnapshot>;
}

export function buildManualSnapshot(
  provider: ProviderConfig,
  periodStart: string,
  periodEnd: string,
  now: Date
): ProviderSnapshot {
  const spendUsd = Math.max(0, provider.manualSpendUsd);
  const prepaidRemainingUsd =
    provider.prepaidBalanceUsd !== null
      ? Math.max(0, provider.prepaidBalanceUsd)
      : null;

  return {
    providerId: provider.id,
    fetchedAt: now.toISOString(),
    source: "manual",
    periodStart,
    periodEnd,
    spendUsd,
    tokensUsed: Math.max(0, provider.manualTokensUsed),
    requestsUsed: Math.max(0, provider.manualRequestsUsed),
    prepaidRemainingUsd,
    dailyHistory: [],
    status: "ok",
  };
}

export function buildErrorSnapshot(
  provider: ProviderConfig,
  periodStart: string,
  periodEnd: string,
  now: Date,
  errorMessage: string,
  status: ProviderSnapshot["status"] = "error"
): ProviderSnapshot {
  return {
    providerId: provider.id,
    fetchedAt: now.toISOString(),
    source: provider.mode,
    periodStart,
    periodEnd,
    spendUsd: Math.max(0, provider.manualSpendUsd),
    tokensUsed: Math.max(0, provider.manualTokensUsed),
    requestsUsed: Math.max(0, provider.manualRequestsUsed),
    prepaidRemainingUsd: provider.prepaidBalanceUsd,
    dailyHistory: [],
    status,
    errorMessage,
  };
}

export function redactErrorMessage(err: unknown, secret?: string): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (secret && secret.length > 4) {
    return raw.split(secret).join("[REDACTED]");
  }
  return raw;
}
