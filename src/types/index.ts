export type ProviderKind = "anthropic" | "openai" | "gemini" | "cursor" | "custom";

export type DataSourceMode = "api" | "session" | "manual";

export type CustomApiPreset = "openrouter" | "deepseek" | "generic";

export interface ProviderConfig {
  id: string;
  kind: ProviderKind;
  name: string;
  enabled: boolean;
  mode: DataSourceMode;
  apiKey?: string;
  organizationId?: string;
  customEndpoint?: string;
  customPreset?: CustomApiPreset;
  monthlyBudgetUsd: number;
  prepaidBalanceUsd: number | null;
  tokenLimit: number | null;
  requestLimit: number | null;
  warningThresholdPct?: number;
  criticalThresholdPct?: number;
  billingCycleDay: number;
  manualSpendUsd: number;
  manualTokensUsed: number;
  manualRequestsUsed: number;
}

export interface DailySpendPoint {
  date: string; // YYYY-MM-DD
  spendUsd: number;
  tokens?: number;
}

export type SnapshotStatus = "ok" | "error" | "stale" | "unconfigured";

export interface ProviderSnapshot {
  providerId: string;
  fetchedAt: string;
  source: DataSourceMode;
  periodStart: string; // YYYY-MM-DD
  periodEnd: string; // YYYY-MM-DD
  spendUsd: number;
  tokensUsed: number;
  inputTokens?: number;
  outputTokens?: number;
  requestsUsed?: number;
  prepaidRemainingUsd: number | null;
  dailyHistory: DailySpendPoint[];
  status: SnapshotStatus;
  errorMessage?: string;
}

export type PaceStatus =
  | "under"
  | "on_track"
  | "elevated"
  | "over_pace"
  | "exhausted"
  | "no_limit";

export interface PaceMetrics {
  utilizationPct: number | null;
  tokenUtilizationPct: number | null;
  requestUtilizationPct: number | null;
  cycleElapsedPct: number;
  daysElapsed: number;
  daysRemaining: number;
  totalDaysInCycle: number;
  dailyBurnUsd: number;
  projectedSpendUsd: number;
  daysUntilBudgetExhausted: number | null;
  daysUntilPrepaidExhausted: number | null;
  paceStatus: PaceStatus;
  paceLabel: string;
}

export type AlertLevel = "warning" | "critical";

export interface AlertEvent {
  id: string;
  providerId: string;
  providerName: string;
  level: AlertLevel;
  utilizationPct: number;
  thresholdPct: number;
  periodKey: string;
  spendUsd: number;
  budgetUsd: number;
  message: string;
  createdAt: string;
}

export type AlertSentRecord = Record<string, string>;

export interface AppSettings {
  refreshIntervalMinutes: number;
  warningThresholdPct: number;
  criticalThresholdPct: number;
  notificationsEnabled: boolean;
  badgeMetric: "max_utilization" | "total_spend";
}

export interface DashboardState {
  providers: ProviderConfig[];
  snapshots: Record<string, ProviderSnapshot>;
  settings: AppSettings;
  alertHistory: AlertEvent[];
  sentAlerts: AlertSentRecord;
  lastGlobalRefreshAt: string | null;
}

export interface ExportPayload {
  schemaVersion: 1;
  exportedAt: string;
  includesSecrets: boolean;
  settings: AppSettings;
  providers: ProviderConfig[];
}
