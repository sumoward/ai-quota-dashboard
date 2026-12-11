import type {
  AlertEvent,
  AlertLevel,
  AlertSentRecord,
  AppSettings,
  PaceMetrics,
  ProviderConfig,
  ProviderSnapshot,
} from "../types";

export interface AlertEvaluationResult {
  newAlerts: AlertEvent[];
  nextSentAlerts: AlertSentRecord;
}

export function getAlertKey(
  providerId: string,
  periodKey: string,
  level: AlertLevel
): string {
  return `${providerId}:${periodKey}:${level}`;
}

/**
 * Evaluates all enabled providers against configured warning/critical thresholds.
 * Deduplicates alerts per (providerId, periodStart, level) so each threshold fires
 * at most once per billing period. Clears sent flags if spend drops back below threshold.
 */
export function evaluateAlerts(params: {
  providers: ProviderConfig[];
  snapshots: Record<string, ProviderSnapshot>;
  paceByProvider: Record<string, PaceMetrics>;
  settings: AppSettings;
  sentAlerts: AlertSentRecord;
  now?: Date;
}): AlertEvaluationResult {
  const { providers, snapshots, paceByProvider, settings, sentAlerts } = params;
  const nowIso = (params.now ?? new Date()).toISOString();

  const nextSentAlerts: AlertSentRecord = { ...sentAlerts };
  const newAlerts: AlertEvent[] = [];

  for (const provider of providers) {
    if (!provider.enabled) continue;
    const pace = paceByProvider[provider.id];
    const snapshot = snapshots[provider.id];
    if (!pace || pace.utilizationPct === null) continue;

    const warningPct = provider.warningThresholdPct ?? settings.warningThresholdPct;
    const criticalPct = provider.criticalThresholdPct ?? settings.criticalThresholdPct;
    const periodKey = snapshot?.periodStart ?? nowIso.slice(0, 7);
    const utilization = pace.utilizationPct;
    const spendUsd = snapshot?.spendUsd ?? provider.manualSpendUsd;

    const warnKey = getAlertKey(provider.id, periodKey, "warning");
    const critKey = getAlertKey(provider.id, periodKey, "critical");

    if (utilization < warningPct) {
      delete nextSentAlerts[warnKey];
      delete nextSentAlerts[critKey];
      continue;
    }

    if (utilization >= criticalPct) {
      if (!nextSentAlerts[critKey]) {
        nextSentAlerts[critKey] = nowIso;
        // Also mark warning as sent so it doesn't fire redundantly if spend dips slightly
        nextSentAlerts[warnKey] = nextSentAlerts[warnKey] ?? nowIso;
        newAlerts.push({
          id: `${critKey}:${nowIso}`,
          providerId: provider.id,
          providerName: provider.name,
          level: "critical",
          utilizationPct: utilization,
          thresholdPct: criticalPct,
          periodKey,
          spendUsd,
          budgetUsd: provider.monthlyBudgetUsd,
          message: `${provider.name} reached ${Math.round(utilization)}% of quota (critical threshold ${criticalPct}%).`,
          createdAt: nowIso,
        });
      }
      continue;
    }

    // Between warningPct and criticalPct
    delete nextSentAlerts[critKey];
    if (!nextSentAlerts[warnKey]) {
      nextSentAlerts[warnKey] = nowIso;
      newAlerts.push({
        id: `${warnKey}:${nowIso}`,
        providerId: provider.id,
        providerName: provider.name,
        level: "warning",
        utilizationPct: utilization,
        thresholdPct: warningPct,
        periodKey,
        spendUsd,
        budgetUsd: provider.monthlyBudgetUsd,
        message: `${provider.name} reached ${Math.round(utilization)}% of quota (warning threshold ${warningPct}%).`,
        createdAt: nowIso,
      });
    }
  }

  return { newAlerts, nextSentAlerts };
}
