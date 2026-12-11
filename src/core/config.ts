import type {
  AppSettings,
  DashboardState,
  ExportPayload,
  ProviderConfig,
  ProviderKind,
  ProviderSnapshot,
} from "../types";
import { getBillingPeriod } from "./pace";

export const DEFAULT_SETTINGS: AppSettings = {
  refreshIntervalMinutes: 15,
  warningThresholdPct: 80,
  criticalThresholdPct: 95,
  notificationsEnabled: true,
  badgeMetric: "max_utilization",
};

export function createDefaultProviders(): ProviderConfig[] {
  return [
    {
      id: "anthropic-default",
      kind: "anthropic",
      name: "Anthropic / Claude",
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
    },
    {
      id: "openai-default",
      kind: "openai",
      name: "OpenAI",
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
    },
    {
      id: "gemini-default",
      kind: "gemini",
      name: "Google Gemini",
      enabled: true,
      mode: "manual",
      monthlyBudgetUsd: 50,
      prepaidBalanceUsd: null,
      tokenLimit: 20_000_000,
      requestLimit: null,
      billingCycleDay: 1,
      manualSpendUsd: 0,
      manualTokensUsed: 0,
      manualRequestsUsed: 0,
    },
    {
      id: "cursor-default",
      kind: "cursor",
      name: "Cursor",
      enabled: true,
      mode: "manual",
      monthlyBudgetUsd: 40,
      prepaidBalanceUsd: null,
      tokenLimit: null,
      requestLimit: 500,
      billingCycleDay: 1,
      manualSpendUsd: 20,
      manualTokensUsed: 0,
      manualRequestsUsed: 0,
    },
  ];
}

export function createInitialState(): DashboardState {
  return {
    providers: createDefaultProviders(),
    snapshots: {},
    settings: { ...DEFAULT_SETTINGS },
    alertHistory: [],
    sentAlerts: {},
    lastGlobalRefreshAt: null,
  };
}

/**
 * Generates realistic sample data so users can immediately preview the dashboard
 * before adding their own API keys.
 */
export function createDemoState(now: Date = new Date()): DashboardState {
  const period = getBillingPeriod(now, 1);
  const providers: ProviderConfig[] = [
    {
      id: "anthropic-default",
      kind: "anthropic",
      name: "Anthropic / Claude",
      enabled: true,
      mode: "manual",
      monthlyBudgetUsd: 150,
      prepaidBalanceUsd: 62.4,
      tokenLimit: 25_000_000,
      requestLimit: null,
      billingCycleDay: 1,
      manualSpendUsd: 112.6,
      manualTokensUsed: 18_400_000,
      manualRequestsUsed: 1420,
    },
    {
      id: "openai-default",
      kind: "openai",
      name: "OpenAI",
      enabled: true,
      mode: "manual",
      monthlyBudgetUsd: 100,
      prepaidBalanceUsd: 48.0,
      tokenLimit: 30_000_000,
      requestLimit: null,
      billingCycleDay: 1,
      manualSpendUsd: 41.2,
      manualTokensUsed: 11_200_000,
      manualRequestsUsed: 980,
    },
    {
      id: "gemini-default",
      kind: "gemini",
      name: "Google Gemini",
      enabled: true,
      mode: "manual",
      monthlyBudgetUsd: 50,
      prepaidBalanceUsd: null,
      tokenLimit: 40_000_000,
      requestLimit: null,
      billingCycleDay: 1,
      manualSpendUsd: 14.8,
      manualTokensUsed: 9_650_000,
      manualRequestsUsed: 640,
    },
    {
      id: "cursor-default",
      kind: "cursor",
      name: "Cursor Pro",
      enabled: true,
      mode: "manual",
      monthlyBudgetUsd: 60,
      prepaidBalanceUsd: null,
      tokenLimit: null,
      requestLimit: 500,
      billingCycleDay: 1,
      manualSpendUsd: 51.0,
      manualTokensUsed: 0,
      manualRequestsUsed: 438,
    },
    {
      id: "openrouter-demo",
      kind: "custom",
      name: "OpenRouter",
      enabled: true,
      mode: "manual",
      customPreset: "openrouter",
      monthlyBudgetUsd: 40,
      prepaidBalanceUsd: 12.5,
      tokenLimit: null,
      requestLimit: null,
      billingCycleDay: 1,
      manualSpendUsd: 27.5,
      manualTokensUsed: 6_100_000,
      manualRequestsUsed: 510,
    },
  ];

  const snapshots: Record<string, ProviderSnapshot> = {};
  const nowIso = now.toISOString();
  for (const p of providers) {
    snapshots[p.id] = {
      providerId: p.id,
      fetchedAt: nowIso,
      source: "manual",
      periodStart: period.startIso,
      periodEnd: period.endIso,
      spendUsd: p.manualSpendUsd,
      tokensUsed: p.manualTokensUsed,
      requestsUsed: p.manualRequestsUsed,
      prepaidRemainingUsd: p.prepaidBalanceUsd,
      dailyHistory: [],
      status: "ok",
    };
  }

  return {
    providers,
    snapshots,
    settings: { ...DEFAULT_SETTINGS },
    alertHistory: [],
    sentAlerts: {},
    lastGlobalRefreshAt: nowIso,
  };
}

/**
 * Exports dashboard configuration as JSON.
 * Strips API keys/secrets by default unless `includeSecrets: true` is explicitly passed.
 */
export function exportConfig(
  state: Pick<DashboardState, "providers" | "settings">,
  options: { includeSecrets?: boolean; now?: Date } = {}
): ExportPayload {
  const includeSecrets = Boolean(options.includeSecrets);
  const providers = state.providers.map((provider) => {
    const copy: ProviderConfig = { ...provider };
    if (!includeSecrets) {
      delete copy.apiKey;
    }
    return copy;
  });

  return {
    schemaVersion: 1,
    exportedAt: (options.now ?? new Date()).toISOString(),
    includesSecrets: includeSecrets,
    settings: { ...state.settings },
    providers,
  };
}

const VALID_KINDS = new Set<ProviderKind>([
  "anthropic",
  "openai",
  "gemini",
  "cursor",
  "custom",
]);

/**
 * Parses and validates an imported config JSON string.
 * Preserves existing local API keys for matching provider IDs if the import omits them.
 */
export function importConfig(
  jsonText: string,
  existingProviders: ProviderConfig[] = []
): { settings: AppSettings; providers: ProviderConfig[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error("Invalid JSON file.");
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("Config must be a JSON object.");
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.schemaVersion !== 1) {
    throw new Error("Unsupported config schemaVersion.");
  }
  if (!Array.isArray(obj.providers)) {
    throw new Error("Config is missing a valid providers array.");
  }

  const existingById = new Map(existingProviders.map((p) => [p.id, p]));

  const providers: ProviderConfig[] = obj.providers.map((item, idx) => {
    if (!item || typeof item !== "object") {
      throw new Error(`Provider at index ${idx} is invalid.`);
    }
    const raw = item as Record<string, unknown>;
    const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `provider-${idx + 1}`;
    const kind = VALID_KINDS.has(raw.kind as ProviderKind)
      ? (raw.kind as ProviderKind)
      : "custom";
    const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : `Provider ${idx + 1}`;
    const mode =
      raw.mode === "api" || raw.mode === "session" || raw.mode === "manual"
        ? raw.mode
        : "manual";

    const importedKey = typeof raw.apiKey === "string" && raw.apiKey.trim() ? raw.apiKey.trim() : undefined;
    const preservedKey = existingById.get(id)?.apiKey;

    return {
      id,
      kind,
      name,
      enabled: raw.enabled !== false,
      mode,
      apiKey: importedKey ?? preservedKey,
      organizationId:
        typeof raw.organizationId === "string" ? raw.organizationId : undefined,
      customEndpoint:
        typeof raw.customEndpoint === "string" ? raw.customEndpoint : undefined,
      customPreset:
        raw.customPreset === "openrouter" ||
        raw.customPreset === "deepseek" ||
        raw.customPreset === "generic"
          ? raw.customPreset
          : undefined,
      monthlyBudgetUsd: Number.isFinite(Number(raw.monthlyBudgetUsd))
        ? Math.max(0, Number(raw.monthlyBudgetUsd))
        : 0,
      prepaidBalanceUsd:
        raw.prepaidBalanceUsd === null || raw.prepaidBalanceUsd === undefined
          ? null
          : Math.max(0, Number(raw.prepaidBalanceUsd)),
      tokenLimit:
        raw.tokenLimit === null || raw.tokenLimit === undefined
          ? null
          : Math.max(0, Number(raw.tokenLimit)),
      requestLimit:
        raw.requestLimit === null || raw.requestLimit === undefined
          ? null
          : Math.max(0, Number(raw.requestLimit)),
      warningThresholdPct:
        raw.warningThresholdPct !== undefined
          ? clampPct(Number(raw.warningThresholdPct))
          : undefined,
      criticalThresholdPct:
        raw.criticalThresholdPct !== undefined
          ? clampPct(Number(raw.criticalThresholdPct))
          : undefined,
      billingCycleDay: Math.min(28, Math.max(1, Math.floor(Number(raw.billingCycleDay) || 1))),
      manualSpendUsd: Math.max(0, Number(raw.manualSpendUsd) || 0),
      manualTokensUsed: Math.max(0, Number(raw.manualTokensUsed) || 0),
      manualRequestsUsed: Math.max(0, Number(raw.manualRequestsUsed) || 0),
    };
  });

  const rawSettings =
    obj.settings && typeof obj.settings === "object"
      ? (obj.settings as Record<string, unknown>)
      : {};

  const settings: AppSettings = {
    refreshIntervalMinutes: Math.max(
      1,
      Math.min(1440, Math.floor(Number(rawSettings.refreshIntervalMinutes) || DEFAULT_SETTINGS.refreshIntervalMinutes))
    ),
    warningThresholdPct: clampPct(
      Number(rawSettings.warningThresholdPct) || DEFAULT_SETTINGS.warningThresholdPct
    ),
    criticalThresholdPct: clampPct(
      Number(rawSettings.criticalThresholdPct) || DEFAULT_SETTINGS.criticalThresholdPct
    ),
    notificationsEnabled:
      typeof rawSettings.notificationsEnabled === "boolean"
        ? rawSettings.notificationsEnabled
        : DEFAULT_SETTINGS.notificationsEnabled,
    badgeMetric:
      rawSettings.badgeMetric === "total_spend" ? "total_spend" : "max_utilization",
  };

  return { settings, providers };
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 80;
  return Math.min(100, Math.max(1, Math.round(value)));
}
