import React, { useEffect, useState } from "react";
import { formatPct, formatUsd } from "../../core/format";
import { calculatePaceMetrics } from "../../core/pace";
import { loadDashboardState, subscribeDashboardState } from "../../core/storage";
import type { DashboardState } from "../../types";

export const PopupApp: React.FC = () => {
  const [state, setState] = useState<DashboardState | null>(null);
  const [refreshing, setRefreshing] = useState(false);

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

  const handleOpenSidePanel = async () => {
    if (typeof chrome !== "undefined" && chrome.sidePanel?.open && chrome.tabs?.query) {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.windowId !== undefined) {
        await chrome.sidePanel.open({ windowId: tab.windowId });
        window.close();
      }
    }
  };

  const handleRefresh = () => {
    if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
      setRefreshing(true);
      chrome.runtime.sendMessage({ type: "REFRESH_ALL" }, (resp) => {
        setRefreshing(false);
        if (resp?.ok && resp.state) {
          setState(resp.state as DashboardState);
        }
      });
    }
  };

  if (!state) {
    return <div className="content">Loading...</div>;
  }

  const enabled = state.providers.filter((p) => p.enabled);
  const now = new Date();
  const totalSpend = enabled.reduce(
    (sum, p) => sum + (state.snapshots[p.id]?.spendUsd ?? p.manualSpendUsd),
    0
  );
  const totalBudget = enabled.reduce((sum, p) => sum + p.monthlyBudgetUsd, 0);

  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-dot" />
          <div>
            <div className="brand-title">AI Quota &amp; Spend</div>
            <div className="brand-sub mono">
              {formatUsd(totalSpend)} / {formatUsd(totalBudget)}
            </div>
          </div>
        </div>
        <div className="btn-row">
          <button
            className="btn btn-sm"
            onClick={handleRefresh}
            disabled={refreshing}
          >
            {refreshing ? "..." : "Sync"}
          </button>
          <button className="btn btn-primary btn-sm" onClick={handleOpenSidePanel}>
            Side Panel
          </button>
        </div>
      </header>

      <div className="content" style={{ gap: 8 }}>
        {enabled.map((provider) => {
          const snap = state.snapshots[provider.id];
          const pace = calculatePaceMetrics(provider, snap, now);
          const spend = snap?.spendUsd ?? provider.manualSpendUsd;
          const util = pace.utilizationPct ?? 0;
          const warnAt =
            provider.warningThresholdPct ?? state.settings.warningThresholdPct;
          const critAt =
            provider.criticalThresholdPct ?? state.settings.criticalThresholdPct;
          const tone =
            util >= critAt || pace.paceStatus === "exhausted"
              ? "danger"
              : util >= warnAt || pace.paceStatus === "over_pace"
                ? "warn"
                : "ok";

          return (
            <div key={provider.id} className="popup-row">
              <div className="popup-row-top">
                <strong style={{ fontSize: 12 }}>{provider.name}</strong>
                <span className="mono" style={{ fontSize: 12 }}>
                  {formatUsd(spend)}{" "}
                  <span style={{ color: "var(--text-muted)" }}>
                    ({formatPct(pace.utilizationPct)})
                  </span>
                </span>
              </div>
              <div className="progress-wrap" style={{ height: 6 }}>
                <div
                  className={`progress-fill ${tone}`}
                  style={{ width: `${Math.min(100, Math.max(0, util))}%` }}
                />
                <div
                  className="pace-marker"
                  style={{ left: `${Math.min(99, Math.max(1, pace.cycleElapsedPct))}%` }}
                />
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: 10,
                  color: "var(--text-secondary)",
                }}
              >
                <span>{pace.paceLabel}</span>
                <span className="mono">{formatUsd(pace.dailyBurnUsd)}/d</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
