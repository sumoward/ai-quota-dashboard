import { describe, expect, it } from "vitest";
import {
  calculateDailyBurnRate,
  calculatePaceMetrics,
  getBillingPeriod,
} from "../src/core/pace";
import type { ProviderConfig, ProviderSnapshot } from "../src/types";

function makeProvider(overrides: Partial<ProviderConfig> = {}): ProviderConfig {
  return {
    id: "p1",
    kind: "anthropic",
    name: "Claude",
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
    ...overrides,
  };
}

function makeSnapshot(overrides: Partial<ProviderSnapshot> = {}): ProviderSnapshot {
  return {
    providerId: "p1",
    fetchedAt: "2026-06-15T12:00:00Z",
    source: "api",
    periodStart: "2026-06-01",
    periodEnd: "2026-06-30",
    spendUsd: 50,
    tokensUsed: 1_000_000,
    prepaidRemainingUsd: null,
    dailyHistory: [],
    status: "ok",
    ...overrides,
  };
}

describe("getBillingPeriod", () => {
  it("computes standard calendar month period", () => {
    const period = getBillingPeriod(new Date("2026-06-15T12:00:00Z"), 1);
    expect(period.startIso).toBe("2026-06-01");
    expect(period.endIso).toBe("2026-06-30");
    expect(period.totalDays).toBe(30);
    expect(period.daysElapsed).toBe(15);
    expect(period.daysRemaining).toBe(15);
    expect(period.cycleElapsedPct).toBeCloseTo(50, 1);
  });

  it("rolls back to previous month when before custom billingCycleDay", () => {
    const period = getBillingPeriod(new Date("2026-06-05T12:00:00Z"), 15);
    expect(period.startIso).toBe("2026-05-15");
    expect(period.endIso).toBe("2026-06-14");
    expect(period.totalDays).toBe(31);
  });
});

describe("calculateDailyBurnRate", () => {
  it("uses trailing 7 days when at least 3 daily points exist", () => {
    const history = [
      { date: "2026-06-01", spendUsd: 1 },
      { date: "2026-06-02", spendUsd: 1 },
      { date: "2026-06-03", spendUsd: 10 },
      { date: "2026-06-04", spendUsd: 10 },
      { date: "2026-06-05", spendUsd: 10 },
      { date: "2026-06-06", spendUsd: 10 },
      { date: "2026-06-07", spendUsd: 10 },
      { date: "2026-06-08", spendUsd: 10 },
      { date: "2026-06-09", spendUsd: 10 },
    ];
    expect(calculateDailyBurnRate(72, 9, history)).toBeCloseTo(10, 5);
  });

  it("falls back to spend / daysElapsed with sparse history", () => {
    expect(calculateDailyBurnRate(30, 10, [])).toBeCloseTo(3, 5);
    expect(calculateDailyBurnRate(0, 10, [])).toBe(0);
  });
});

describe("calculatePaceMetrics", () => {
  const midMonth = new Date("2026-06-15T12:00:00Z");

  it("classifies on_track when spend matches elapsed cycle", () => {
    const metrics = calculatePaceMetrics(
      makeProvider({ monthlyBudgetUsd: 100 }),
      makeSnapshot({ spendUsd: 50 }),
      midMonth
    );
    expect(metrics.utilizationPct).toBeCloseTo(50, 1);
    expect(metrics.paceStatus).toBe("on_track");
    expect(metrics.paceLabel).toBe("On track");
    expect(metrics.projectedSpendUsd).toBeCloseTo(100, 1);
  });

  it("predicts exhaustion days when burning over pace", () => {
    const metrics = calculatePaceMetrics(
      makeProvider({ monthlyBudgetUsd: 100 }),
      makeSnapshot({ spendUsd: 75 }),
      midMonth
    );
    // $75 in 15 days = $5/day; $25 remaining => 5 days until exhausted (< 15 days left)
    expect(metrics.dailyBurnUsd).toBeCloseTo(5, 2);
    expect(metrics.daysUntilBudgetExhausted).toBe(5);
    expect(metrics.paceStatus).toBe("over_pace");
    expect(metrics.paceLabel).toBe("Will exhaust in 5 days");
  });

  it("marks exhausted when budget is 100% or higher", () => {
    const metrics = calculatePaceMetrics(
      makeProvider({ monthlyBudgetUsd: 100 }),
      makeSnapshot({ spendUsd: 105 }),
      midMonth
    );
    expect(metrics.paceStatus).toBe("exhausted");
    expect(metrics.paceLabel).toBe("Budget exceeded");
    expect(metrics.daysUntilBudgetExhausted).toBe(0);
  });

  it("tracks prepaid exhaustion runway", () => {
    const metrics = calculatePaceMetrics(
      makeProvider({ monthlyBudgetUsd: 0, prepaidBalanceUsd: 10 }),
      makeSnapshot({ spendUsd: 45, prepaidRemainingUsd: 9 }),
      midMonth
    );
    // $45 / 15 days = $3/day; $9 prepaid left => 3 days
    expect(metrics.daysUntilPrepaidExhausted).toBe(3);
    expect(metrics.paceStatus).toBe("over_pace");
    expect(metrics.paceLabel).toBe("Prepaid exhausts in 3d");
  });

  it("falls back to request or token limit when monthlyBudgetUsd is 0", () => {
    const metrics = calculatePaceMetrics(
      makeProvider({ monthlyBudgetUsd: 0, requestLimit: 500 }),
      makeSnapshot({ spendUsd: 0, requestsUsed: 250 }),
      midMonth
    );
    expect(metrics.utilizationPct).toBeCloseTo(50, 1);
    expect(metrics.requestUtilizationPct).toBeCloseTo(50, 1);
    expect(metrics.paceStatus).toBe("on_track");
  });
});
