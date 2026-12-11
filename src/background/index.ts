import { refreshAllProviders, refreshProvider } from "../adapters";
import { evaluateAlerts } from "../core/alerts";
import { calculatePaceMetrics } from "../core/pace";
import { loadDashboardState, saveDashboardState } from "../core/storage";
import type { DashboardState, PaceMetrics } from "../types";

const REFRESH_ALARM_NAME = "ai_quota_periodic_refresh";

interface RuntimeMessage {
  type: "REFRESH_ALL" | "REFRESH_PROVIDER" | "UPDATE_ALARM" | "UPDATE_BADGE";
  providerId?: string;
}

export async function syncAlarm(intervalMinutes: number): Promise<void> {
  const periodInMinutes = Math.max(1, Math.min(1440, Math.floor(intervalMinutes || 15)));
  await chrome.alarms.clear(REFRESH_ALARM_NAME);
  await chrome.alarms.create(REFRESH_ALARM_NAME, {
    delayInMinutes: periodInMinutes,
    periodInMinutes,
  });
}

export async function updateBadge(state: DashboardState): Promise<void> {
  const now = new Date();
  const enabled = state.providers.filter((p) => p.enabled);

  let maxUtilization = 0;
  let hasUtilization = false;
  let totalSpend = 0;

  for (const provider of enabled) {
    const snap = state.snapshots[provider.id];
    const pace = calculatePaceMetrics(provider, snap, now);
    totalSpend += snap?.spendUsd ?? provider.manualSpendUsd;
    if (pace.utilizationPct !== null) {
      hasUtilization = true;
      maxUtilization = Math.max(maxUtilization, pace.utilizationPct);
    }
  }

  let badgeText = "";
  if (state.settings.badgeMetric === "total_spend") {
    badgeText = totalSpend >= 1000 ? `$${Math.round(totalSpend / 100) / 10}k` : `$${Math.round(totalSpend)}`;
  } else if (hasUtilization) {
    badgeText = `${Math.min(999, Math.round(maxUtilization))}%`;
  }

  let color = "#10b981"; // emerald
  if (maxUtilization >= state.settings.criticalThresholdPct) {
    color = "#ef4444"; // red
  } else if (maxUtilization >= state.settings.warningThresholdPct) {
    color = "#f59e0b"; // amber
  } else if (!hasUtilization) {
    color = "#38bdf8"; // sky
  }

  await chrome.action.setBadgeText({ text: badgeText });
  await chrome.action.setBadgeBackgroundColor({ color });
}

export async function runRefreshCycle(providerId?: string): Promise<DashboardState> {
  const state = await loadDashboardState();
  const now = new Date();

  const updatedSnapshots = { ...state.snapshots };
  if (providerId) {
    const target = state.providers.find((p) => p.id === providerId);
    if (target) {
      updatedSnapshots[target.id] = await refreshProvider(target, { now });
    }
  } else {
    const fresh = await refreshAllProviders(state.providers, { now });
    Object.assign(updatedSnapshots, fresh);
  }

  const paceByProvider: Record<string, PaceMetrics> = {};
  for (const provider of state.providers) {
    paceByProvider[provider.id] = calculatePaceMetrics(
      provider,
      updatedSnapshots[provider.id],
      now
    );
  }

  const { newAlerts, nextSentAlerts } = evaluateAlerts({
    providers: state.providers,
    snapshots: updatedSnapshots,
    paceByProvider,
    settings: state.settings,
    sentAlerts: state.sentAlerts,
    now,
  });

  if (state.settings.notificationsEnabled && newAlerts.length > 0) {
    for (const alert of newAlerts) {
      chrome.notifications.create(alert.id, {
        type: "basic",
        iconUrl: chrome.runtime.getURL("icons/icon-128.png"),
        title:
          alert.level === "critical"
            ? `Critical AI Quota Alert: ${alert.providerName}`
            : `AI Quota Warning: ${alert.providerName}`,
        message: alert.message,
        priority: alert.level === "critical" ? 2 : 1,
      });
    }
  }

  const nextState: DashboardState = {
    ...state,
    snapshots: updatedSnapshots,
    sentAlerts: nextSentAlerts,
    alertHistory: [...newAlerts, ...state.alertHistory].slice(0, 50),
    lastGlobalRefreshAt: now.toISOString(),
  };

  await saveDashboardState(nextState);
  await updateBadge(nextState);
  return nextState;
}

chrome.runtime.onInstalled.addListener(async () => {
  const state = await loadDashboardState();
  await syncAlarm(state.settings.refreshIntervalMinutes);
  await updateBadge(state);
});

chrome.runtime.onStartup.addListener(async () => {
  const state = await loadDashboardState();
  await syncAlarm(state.settings.refreshIntervalMinutes);
  await updateBadge(state);
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === REFRESH_ALARM_NAME) {
    await runRefreshCycle();
  }
});

chrome.runtime.onMessage.addListener(
  (message: RuntimeMessage, _sender, sendResponse) => {
    if (!message || typeof message !== "object") return false;

    (async () => {
      try {
        if (message.type === "REFRESH_ALL") {
          const state = await runRefreshCycle();
          sendResponse({ ok: true, state });
        } else if (message.type === "REFRESH_PROVIDER" && message.providerId) {
          const state = await runRefreshCycle(message.providerId);
          sendResponse({ ok: true, state });
        } else if (message.type === "UPDATE_ALARM") {
          const state = await loadDashboardState();
          await syncAlarm(state.settings.refreshIntervalMinutes);
          sendResponse({ ok: true });
        } else if (message.type === "UPDATE_BADGE") {
          const state = await loadDashboardState();
          await updateBadge(state);
          sendResponse({ ok: true });
        } else {
          sendResponse({ ok: false, error: "Unknown message type" });
        }
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();

    return true; // keep channel open for async response
  }
);
