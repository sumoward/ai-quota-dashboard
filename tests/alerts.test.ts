import { describe, expect, it } from "vitest";
import { evaluateAlerts } from "../src/core/alerts";
import { DEFAULT_SETTINGS } from "../src/core/config";
import { calculatePaceMetrics } from "../src/core/pace";
import type { ProviderConfig, ProviderSnapshot } from "../src/types";

function makeProvider(overrides: Partial<ProviderConfig> = {}): ProviderConfig {
  return {
    id: "openai-1",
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
    ...overrides,
  };
}

function makeSnapshot(spendUsd: number, periodStart = "2026-06-01"): ProviderSnapshot {
  return {
    providerId: "openai-1",
    fetchedAt: "2026-06-15T12:00:00Z",
    source: "api",
    periodStart,
    periodEnd: "2026-06-30",
    spendUsd,
    tokensUsed: 0,
    prepaidRemainingUsd: null,
    dailyHistory: [],
    status: "ok",
  };
}

describe("evaluateAlerts", () => {
  const now = new Date("2026-06-15T12:00:00Z");

  it("fires warning at 80% and deduplicates on subsequent checks", () => {
    const provider = makeProvider();
    const snap = makeSnapshot(82);
    const pace = calculatePaceMetrics(provider, snap, now);

    const first = evaluateAlerts({
      providers: [provider],
      snapshots: { [provider.id]: snap },
      paceByProvider: { [provider.id]: pace },
      settings: DEFAULT_SETTINGS,
      sentAlerts: {},
      now,
    });

    expect(first.newAlerts).toHaveLength(1);
    expect(first.newAlerts[0].level).toBe("warning");

    // Second check in same period should NOT fire again
    const second = evaluateAlerts({
      providers: [provider],
      snapshots: { [provider.id]: snap },
      paceByProvider: { [provider.id]: pace },
      settings: DEFAULT_SETTINGS,
      sentAlerts: first.nextSentAlerts,
      now,
    });

    expect(second.newAlerts).toHaveLength(0);
  });

  it("escalates to critical at 95% even after warning was sent", () => {
    const provider = makeProvider();
    const warnSnap = makeSnapshot(85);
    const warnPace = calculatePaceMetrics(provider, warnSnap, now);

    const first = evaluateAlerts({
      providers: [provider],
      snapshots: { [provider.id]: warnSnap },
      paceByProvider: { [provider.id]: warnPace },
      settings: DEFAULT_SETTINGS,
      sentAlerts: {},
      now,
    });

    const critSnap = makeSnapshot(96);
    const critPace = calculatePaceMetrics(provider, critSnap, now);

    const second = evaluateAlerts({
      providers: [provider],
      snapshots: { [provider.id]: critSnap },
      paceByProvider: { [provider.id]: critPace },
      settings: DEFAULT_SETTINGS,
      sentAlerts: first.nextSentAlerts,
      now,
    });

    expect(second.newAlerts).toHaveLength(1);
    expect(second.newAlerts[0].level).toBe("critical");
  });

  it("respects per-provider threshold overrides and skips disabled providers", () => {
    const customProvider = makeProvider({
      id: "custom-1",
      warningThresholdPct: 60,
      criticalThresholdPct: 90,
    });
    const disabledProvider = makeProvider({
      id: "disabled-1",
      enabled: false,
    });

    const snap1 = { ...makeSnapshot(65), providerId: "custom-1" };
    const snap2 = { ...makeSnapshot(99), providerId: "disabled-1" };

    const res = evaluateAlerts({
      providers: [customProvider, disabledProvider],
      snapshots: { "custom-1": snap1, "disabled-1": snap2 },
      paceByProvider: {
        "custom-1": calculatePaceMetrics(customProvider, snap1, now),
        "disabled-1": calculatePaceMetrics(disabledProvider, snap2, now),
      },
      settings: DEFAULT_SETTINGS,
      sentAlerts: {},
      now,
    });

    expect(res.newAlerts).toHaveLength(1);
    expect(res.newAlerts[0].providerId).toBe("custom-1");
    expect(res.newAlerts[0].thresholdPct).toBe(60);
  });

  it("fires again in a new billing period", () => {
    const provider = makeProvider();
    const juneSnap = makeSnapshot(85, "2026-06-01");
    const julySnap = makeSnapshot(85, "2026-07-01");

    const june = evaluateAlerts({
      providers: [provider],
      snapshots: { [provider.id]: juneSnap },
      paceByProvider: { [provider.id]: calculatePaceMetrics(provider, juneSnap, now) },
      settings: DEFAULT_SETTINGS,
      sentAlerts: {},
      now,
    });

    const july = evaluateAlerts({
      providers: [provider],
      snapshots: { [provider.id]: julySnap },
      paceByProvider: { [provider.id]: calculatePaceMetrics(provider, julySnap, now) },
      settings: DEFAULT_SETTINGS,
      sentAlerts: june.nextSentAlerts,
      now: new Date("2026-07-15T12:00:00Z"),
    });

    expect(july.newAlerts).toHaveLength(1);
    expect(july.newAlerts[0].periodKey).toBe("2026-07-01");
  });
});
