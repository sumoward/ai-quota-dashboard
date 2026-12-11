import React, { useEffect, useMemo, useState } from "react";
import { refreshAllProviders, refreshProvider } from "../../adapters";
import { createDemoState } from "../../core/config";
import { formatRelativeTime, formatUsd } from "../../core/format";
import { calculatePaceMetrics } from "../../core/pace";
import {
  loadDashboardState,
  saveDashboardState,
  subscribeDashboardState,
} from "../../core/storage";
import type { AppSettings, DashboardState, ProviderConfig } from "../../types";
import { ProviderCard } from "../components/ProviderCard";
import { ProviderForm } from "../components/ProviderForm";
import { SettingsPanel } from "../components/SettingsPanel";

type TabId = "dashboard" | "providers" | "settings";

function sendBgMessage(payload: Record<string, unknown>): Promise<unknown> {
  if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(payload, (resp) => resolve(resp));
    });
  }
  return Promise.resolve(null);
}

export const SidePanelApp: React.FC = () => {
  const [state, setState] = useState<DashboardState | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const [editingProvider, setEditingProvider] = useState<ProviderConfig | null>(null);
  const [addingProvider, setAddingProvider] = useState(false);
  const [refreshingIds, setRefreshingIds] = useState<Record<string, boolean>>({});
  const [refreshingAll, setRefreshingAll] = useState(false);

  useEffect(() => {
    let mounted = true;
    loadDashboardState().then((loaded) => {
      if (mounted) setState(loaded);
    });
    const unsubscribe = subscribeDashboardState((updated) => {
      if (mounted) setState(updated);
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const enabledProviders = useMemo(
    () => (state ? state.providers.filter((p) => p.enabled) : []),
    [state]
  );

  const summary = useMemo(() => {
    if (!state) {
      return { totalSpend: 0, totalBudget: 0, totalPrepaid: 0, totalProjected: 0, hasPrepaid: false };
    }
    const now = new Date();
    let totalSpend = 0;
    let totalBudget = 0;
    let totalPrepaid = 0;
    let totalProjected = 0;
    let hasPrepaid = false;

    for (const p of enabledProviders) {
      const snap = state.snapshots[p.id];
      const pace = calculatePaceMetrics(p, snap, now);
      totalSpend += snap?.spendUsd ?? p.manualSpendUsd;
      totalBudget += p.monthlyBudgetUsd;
      totalProjected += pace.projectedSpendUsd;
      const prepaid =
        snap?.prepaidRemainingUsd !== undefined
          ? snap.prepaidRemainingUsd
          : p.prepaidBalanceUsd;
      if (prepaid !== null) {
        hasPrepaid = true;
        totalPrepaid += prepaid;
      }
    }
    return { totalSpend, totalBudget, totalPrepaid, totalProjected, hasPrepaid };
  }, [state, enabledProviders]);

  if (!state) {
    return <div className="content">Loading dashboard...</div>;
  }

  const persist = async (next: DashboardState) => {
    setState(next);
    await saveDashboardState(next);
    await sendBgMessage({ type: "UPDATE_BADGE" });
  };

  const handleRefreshAll = async () => {
    setRefreshingAll(true);
    try {
      const resp = (await sendBgMessage({ type: "REFRESH_ALL" })) as {
        ok?: boolean;
        state?: DashboardState;
      } | null;
      if (resp?.ok && resp.state) {
        setState(resp.state);
      } else {
        const fresh = await refreshAllProviders(state.providers);
        await persist({
          ...state,
          snapshots: { ...state.snapshots, ...fresh },
          lastGlobalRefreshAt: new Date().toISOString(),
        });
      }
    } finally {
      setRefreshingAll(false);
    }
  };

  const handleRefreshOne = async (providerId: string) => {
    setRefreshingIds((prev) => ({ ...prev, [providerId]: true }));
    try {
      const resp = (await sendBgMessage({
        type: "REFRESH_PROVIDER",
        providerId,
      })) as { ok?: boolean; state?: DashboardState } | null;
      if (resp?.ok && resp.state) {
        setState(resp.state);
      } else {
        const target = state.providers.find((p) => p.id === providerId);
        if (target) {
          const snap = await refreshProvider(target);
          await persist({
            ...state,
            snapshots: { ...state.snapshots, [providerId]: snap },
          });
        }
      }
    } finally {
      setRefreshingIds((prev) => ({ ...prev, [providerId]: false }));
    }
  };

  const handleSaveProvider = async (updated: ProviderConfig) => {
    const exists = state.providers.some((p) => p.id === updated.id);
    const providers = exists
      ? state.providers.map((p) => (p.id === updated.id ? updated : p))
      : [...state.providers, updated];

    const snap = await refreshProvider(updated);
    await persist({
      ...state,
      providers,
      snapshots: { ...state.snapshots, [updated.id]: snap },
    });
    setEditingProvider(null);
    setAddingProvider(false);
  };

  const handleDeleteProvider = async (providerId: string) => {
    const providers = state.providers.filter((p) => p.id !== providerId);
    const snapshots = { ...state.snapshots };
    delete snapshots[providerId];
    await persist({ ...state, providers, snapshots });
    setEditingProvider(null);
  };

  const handleQuickLog = async (
    providerId: string,
    deltaSpendUsd: number,
    deltaTokens: number
  ) => {
    const providers = state.providers.map((p) => {
      if (p.id !== providerId) return p;
      const nextSpend = Math.max(0, p.manualSpendUsd + deltaSpendUsd);
      const nextPrepaid =
        p.prepaidBalanceUsd !== null
          ? Math.max(0, p.prepaidBalanceUsd - deltaSpendUsd)
          : null;
      return {
        ...p,
        manualSpendUsd: Math.round(nextSpend * 100) / 100,
        manualTokensUsed: Math.max(0, p.manualTokensUsed + deltaTokens),
        prepaidBalanceUsd:
          nextPrepaid !== null ? Math.round(nextPrepaid * 100) / 100 : null,
      };
    });
    const target = providers.find((p) => p.id === providerId);
    const snap = target ? await refreshProvider(target) : undefined;
    await persist({
      ...state,
      providers,
      snapshots: snap
        ? { ...state.snapshots, [providerId]: snap }
        : state.snapshots,
    });
  };

  const handleUpdateSettings = async (settings: AppSettings) => {
    await persist({ ...state, settings });
    await sendBgMessage({ type: "UPDATE_ALARM" });
  };

  const handleImportConfig = async (
    settings: AppSettings,
    providers: ProviderConfig[]
  ) => {
    await persist({
      ...state,
      settings,
      providers,
    });
    await sendBgMessage({ type: "UPDATE_ALARM" });
  };

  const handleLoadDemo = async () => {
    const demo = createDemoState();
    await persist(demo);
    setActiveTab("dashboard");
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-dot" />
          <div>
            <div className="brand-title">AI Quota &amp; Spend</div>
            <div className="brand-sub">
              Synced {formatRelativeTime(state.lastGlobalRefreshAt)}
            </div>
          </div>
        </div>
        <button
          className="btn btn-primary btn-sm"
          onClick={handleRefreshAll}
          disabled={refreshingAll}
        >
          {refreshingAll ? "Syncing..." : "Refresh All"}
        </button>
      </header>

      <nav className="tabs">
        <button
          className={`tab-btn ${activeTab === "dashboard" ? "active" : ""}`}
          onClick={() => {
            setActiveTab("dashboard");
            setEditingProvider(null);
            setAddingProvider(false);
          }}
        >
          Dashboard
        </button>
        <button
          className={`tab-btn ${activeTab === "providers" ? "active" : ""}`}
          onClick={() => setActiveTab("providers")}
        >
          Providers ({state.providers.length})
        </button>
        <button
          className={`tab-btn ${activeTab === "settings" ? "active" : ""}`}
          onClick={() => {
            setActiveTab("settings");
            setEditingProvider(null);
            setAddingProvider(false);
          }}
        >
          Settings
        </button>
      </nav>

      <main className="content">
        {editingProvider || addingProvider ? (
          <ProviderForm
            initial={editingProvider}
            onSave={handleSaveProvider}
            onCancel={() => {
              setEditingProvider(null);
              setAddingProvider(false);
            }}
            onDelete={editingProvider ? handleDeleteProvider : undefined}
          />
        ) : activeTab === "dashboard" ? (
          <>
            <div className="summary-grid">
              <div className="stat-card">
                <div className="stat-label">Cycle Spend</div>
                <div className="stat-value mono">{formatUsd(summary.totalSpend)}</div>
                <div className="stat-sub mono">
                  of {formatUsd(summary.totalBudget)}
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Projected</div>
                <div className="stat-value mono">
                  {formatUsd(summary.totalProjected)}
                </div>
                <div className="stat-sub">end of cycle</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Prepaid</div>
                <div className="stat-value mono">
                  {summary.hasPrepaid ? formatUsd(summary.totalPrepaid) : "—"}
                </div>
                <div className="stat-sub">remaining</div>
              </div>
            </div>

            {enabledProviders.length === 0 ? (
              <div className="empty-state">
                <div>No active providers.</div>
                <div style={{ marginTop: 10 }} className="btn-row">
                  <button
                    className="btn btn-primary"
                    onClick={() => setAddingProvider(true)}
                  >
                    + Add Provider
                  </button>
                  <button className="btn" onClick={handleLoadDemo}>
                    Load Demo Data
                  </button>
                </div>
              </div>
            ) : (
              enabledProviders.map((provider) => {
                const snapshot = state.snapshots[provider.id];
                const pace = calculatePaceMetrics(provider, snapshot);
                return (
                  <ProviderCard
                    key={provider.id}
                    provider={provider}
                    snapshot={snapshot}
                    pace={pace}
                    warningThresholdPct={state.settings.warningThresholdPct}
                    criticalThresholdPct={state.settings.criticalThresholdPct}
                    onRefresh={handleRefreshOne}
                    onEdit={(p) => setEditingProvider(p)}
                    onQuickLog={handleQuickLog}
                    refreshing={Boolean(refreshingIds[provider.id])}
                  />
                );
              })
            )}

            {state.alertHistory.length > 0 ? (
              <div className="card">
                <span className="section-heading">Recent Alerts</span>
                {state.alertHistory.slice(0, 5).map((alert) => (
                  <div
                    key={alert.id}
                    className={
                      alert.level === "critical" ? "error-banner" : "info-banner"
                    }
                  >
                    <strong>{alert.providerName}:</strong> {alert.message}
                  </div>
                ))}
              </div>
            ) : null}
          </>
        ) : activeTab === "providers" ? (
          <>
            <div className="btn-row" style={{ justifyContent: "space-between" }}>
              <span className="section-heading">Configured Providers</span>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => setAddingProvider(true)}
              >
                + Add Provider
              </button>
            </div>
            {state.providers.map((p) => (
              <div key={p.id} className="card">
                <div className="card-header">
                  <div>
                    <div className="provider-title-row">
                      <span className="provider-name">{p.name}</span>
                      <span className="badge badge-neutral">{p.kind}</span>
                      <span className="badge badge-info">{p.mode}</span>
                      {!p.enabled ? (
                        <span className="badge badge-warn">Paused</span>
                      ) : null}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 4 }}>
                      Budget: {formatUsd(p.monthlyBudgetUsd)} · Cycle day {p.billingCycleDay}
                      {p.apiKey ? " · Key stored locally" : ""}
                    </div>
                  </div>
                  <button
                    className="btn btn-sm"
                    onClick={() => setEditingProvider(p)}
                  >
                    Configure
                  </button>
                </div>
              </div>
            ))}
          </>
        ) : (
          <SettingsPanel
            state={state}
            onUpdateSettings={handleUpdateSettings}
            onImportConfig={handleImportConfig}
            onLoadDemo={handleLoadDemo}
          />
        )}
      </main>
    </div>
  );
};
