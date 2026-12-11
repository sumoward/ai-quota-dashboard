import type {
  DailySpendPoint,
  PaceMetrics,
  PaceStatus,
  ProviderConfig,
  ProviderSnapshot,
} from "../types";

export interface BillingPeriod {
  start: Date;
  end: Date;
  startIso: string;
  endIso: string;
  totalDays: number;
  daysElapsed: number;
  daysRemaining: number;
  cycleElapsedPct: number;
}

export function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Computes the active billing cycle window anchored to `billingCycleDay` (1..28).
 */
export function getBillingPeriod(now: Date, billingCycleDay = 1): BillingPeriod {
  const cycleDay = Math.min(28, Math.max(1, Math.floor(billingCycleDay || 1)));
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const dayOfMonth = now.getUTCDate();

  let start: Date;
  let end: Date;

  if (dayOfMonth >= cycleDay) {
    start = new Date(Date.UTC(year, month, cycleDay, 0, 0, 0));
    end = new Date(Date.UTC(year, month + 1, cycleDay, 0, 0, 0));
  } else {
    start = new Date(Date.UTC(year, month - 1, cycleDay, 0, 0, 0));
    end = new Date(Date.UTC(year, month, cycleDay, 0, 0, 0));
  }

  const msPerDay = 86_400_000;
  const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / msPerDay));
  const rawElapsed = (now.getTime() - start.getTime()) / msPerDay;
  // Minimum 1 fractional day elapsed so day-1 burn rate doesn't divide by ~0.
  const daysElapsed = Math.min(totalDays, Math.max(1, Math.ceil(rawElapsed)));
  const daysRemaining = Math.max(0, totalDays - daysElapsed);
  const cycleElapsedPct = Math.min(100, Math.max(0, (daysElapsed / totalDays) * 100));

  const inclusiveEnd = new Date(end.getTime() - msPerDay);

  return {
    start,
    end,
    startIso: formatIsoDate(start),
    endIso: formatIsoDate(inclusiveEnd),
    totalDays,
    daysElapsed,
    daysRemaining,
    cycleElapsedPct,
  };
}

/**
 * Computes daily burn rate in USD.
 * Uses trailing 7 days from dailyHistory when at least 3 days of history exist;
 * otherwise falls back to period spend divided by elapsed days.
 */
export function calculateDailyBurnRate(
  spendUsd: number,
  daysElapsed: number,
  dailyHistory: DailySpendPoint[] = []
): number {
  if (dailyHistory.length >= 3) {
    const sorted = [...dailyHistory].sort((a, b) => a.date.localeCompare(b.date));
    const recent = sorted.slice(-7);
    const recentSum = recent.reduce((acc, p) => acc + Math.max(0, p.spendUsd), 0);
    return recentSum / recent.length;
  }
  if (spendUsd <= 0) return 0;
  return spendUsd / Math.max(1, daysElapsed);
}

export function calculatePaceMetrics(
  provider: ProviderConfig,
  snapshot: ProviderSnapshot | undefined,
  now: Date = new Date()
): PaceMetrics {
  const period = getBillingPeriod(now, provider.billingCycleDay);
  const spendUsd = snapshot ? Math.max(0, snapshot.spendUsd) : Math.max(0, provider.manualSpendUsd);
  const tokensUsed = snapshot ? Math.max(0, snapshot.tokensUsed) : Math.max(0, provider.manualTokensUsed);
  const requestsUsed = snapshot?.requestsUsed ?? provider.manualRequestsUsed;

  const prepaidRemaining =
    snapshot?.prepaidRemainingUsd !== undefined
      ? snapshot.prepaidRemainingUsd
      : provider.prepaidBalanceUsd !== null
        ? Math.max(0, provider.prepaidBalanceUsd - spendUsd)
        : null;

  const budgetUsd = Math.max(0, provider.monthlyBudgetUsd);
  const spendUtilizationPct = budgetUsd > 0 ? (spendUsd / budgetUsd) * 100 : null;
  const tokenUtilizationPct =
    provider.tokenLimit && provider.tokenLimit > 0
      ? (tokensUsed / provider.tokenLimit) * 100
      : null;
  const requestUtilizationPct =
    provider.requestLimit && provider.requestLimit > 0 && requestsUsed !== undefined
      ? (requestsUsed / provider.requestLimit) * 100
      : null;

  const utilizationPct = spendUtilizationPct ?? tokenUtilizationPct ?? requestUtilizationPct;

  const dailyBurnUsd = calculateDailyBurnRate(
    spendUsd,
    period.daysElapsed,
    snapshot?.dailyHistory ?? []
  );

  const projectedSpendUsd = spendUsd + dailyBurnUsd * period.daysRemaining;

  let daysUntilBudgetExhausted: number | null = null;
  if (budgetUsd > 0) {
    const remainingBudget = budgetUsd - spendUsd;
    if (remainingBudget <= 0) {
      daysUntilBudgetExhausted = 0;
    } else if (dailyBurnUsd > 0) {
      daysUntilBudgetExhausted = Math.ceil(remainingBudget / dailyBurnUsd);
    }
  }

  let daysUntilPrepaidExhausted: number | null = null;
  if (prepaidRemaining !== null) {
    if (prepaidRemaining <= 0) {
      daysUntilPrepaidExhausted = 0;
    } else if (dailyBurnUsd > 0) {
      daysUntilPrepaidExhausted = Math.ceil(prepaidRemaining / dailyBurnUsd);
    }
  }

  const { paceStatus, paceLabel } = classifyPace({
    utilizationPct,
    cycleElapsedPct: period.cycleElapsedPct,
    daysRemaining: period.daysRemaining,
    budgetUsd,
    projectedSpendUsd,
    daysUntilBudgetExhausted,
    prepaidRemaining,
    daysUntilPrepaidExhausted,
  });

  return {
    utilizationPct,
    tokenUtilizationPct,
    requestUtilizationPct,
    cycleElapsedPct: period.cycleElapsedPct,
    daysElapsed: period.daysElapsed,
    daysRemaining: period.daysRemaining,
    totalDaysInCycle: period.totalDays,
    dailyBurnUsd,
    projectedSpendUsd,
    daysUntilBudgetExhausted,
    daysUntilPrepaidExhausted,
    paceStatus,
    paceLabel,
  };
}

function classifyPace(input: {
  utilizationPct: number | null;
  cycleElapsedPct: number;
  daysRemaining: number;
  budgetUsd: number;
  projectedSpendUsd: number;
  daysUntilBudgetExhausted: number | null;
  prepaidRemaining: number | null;
  daysUntilPrepaidExhausted: number | null;
}): { paceStatus: PaceStatus; paceLabel: string } {
  const {
    utilizationPct,
    cycleElapsedPct,
    daysRemaining,
    budgetUsd,
    projectedSpendUsd,
    daysUntilBudgetExhausted,
    prepaidRemaining,
    daysUntilPrepaidExhausted,
  } = input;

  if (utilizationPct === null) {
    if (prepaidRemaining !== null) {
      if (prepaidRemaining <= 0) {
        return { paceStatus: "exhausted", paceLabel: "Prepaid depleted" };
      }
      if (daysUntilPrepaidExhausted !== null && daysUntilPrepaidExhausted <= 7) {
        return {
          paceStatus: "over_pace",
          paceLabel: `Prepaid exhausts in ${daysUntilPrepaidExhausted}d`,
        };
      }
      return { paceStatus: "on_track", paceLabel: "Prepaid healthy" };
    }
    return { paceStatus: "no_limit", paceLabel: "No limit set" };
  }

  if (utilizationPct >= 100) {
    return { paceStatus: "exhausted", paceLabel: "Budget exceeded" };
  }

  if (
    daysUntilBudgetExhausted !== null &&
    daysRemaining > 0 &&
    daysUntilBudgetExhausted < daysRemaining
  ) {
    const dayWord = daysUntilBudgetExhausted === 1 ? "day" : "days";
    return {
      paceStatus: "over_pace",
      paceLabel: `Will exhaust in ${daysUntilBudgetExhausted} ${dayWord}`,
    };
  }

  if (budgetUsd > 0 && projectedSpendUsd > budgetUsd * 1.05) {
    return { paceStatus: "over_pace", paceLabel: "Over pace" };
  }

  if (
    daysUntilPrepaidExhausted !== null &&
    daysUntilPrepaidExhausted <= 5 &&
    daysUntilPrepaidExhausted < daysRemaining
  ) {
    const dayWord = daysUntilPrepaidExhausted === 1 ? "day" : "days";
    return {
      paceStatus: "elevated",
      paceLabel: `Prepaid low (${daysUntilPrepaidExhausted} ${dayWord} left)`,
    };
  }

  if (utilizationPct > cycleElapsedPct + 12) {
    return { paceStatus: "elevated", paceLabel: "Slightly ahead of pace" };
  }

  if (utilizationPct < Math.max(0, cycleElapsedPct - 15)) {
    return { paceStatus: "under", paceLabel: "Under budget pace" };
  }

  return { paceStatus: "on_track", paceLabel: "On track" };
}
