import React, { useState } from "react";
import { formatPct, formatRelativeTime, formatTokens, formatUsd } from "../../core/format";
import type { PaceMetrics, ProviderConfig, ProviderSnapshot } from "../../types";

interface ProviderCardProps {
  provider: ProviderConfig;
  snapshot?: ProviderSnapshot;
  pace: PaceMetrics;
  warningThresholdPct: number;
  criticalThresholdPct: number;
  onRefresh: (providerId: string) => void;
  onEdit: (provider: ProviderConfig) => void;
  onQuickLog: (providerId: string, deltaSpendUsd: number, deltaTokens: number) => void;
  refreshing: boolean;
}

export const ProviderCard: React.FC<ProviderCardProps> = ({
  provider,
  snapshot,
  pace,
  warningThresholdPct,
  criticalThresholdPct,
  onRefresh,
  onEdit,
  onQuickLog,
  refreshing,
}) => {
  const [showQuickLog, setShowQuickLog] = useState(false);
  const [deltaSpend, setDeltaSpend] = useState("1.00");
  const [deltaTokens, setDeltaTokens] = useState("0");

  const spendUsd = snapshot?.spendUsd ?? provider.manualSpendUsd;
  const tokensUsed = snapshot?.tokensUsed ?? provider.manualTokensUsed;
  const requestsUsed = snapshot?.requestsUsed ?? provider.manualRequestsUsed;
  const prepaidRemaining =
    snapshot?.prepaidRemainingUsd !== undefined
      ? snapshot.prepaidRemainingUsd
      : provider.prepaidBalanceUsd;

  const warnAt = provider.warningThresholdPct ?? warningThresholdPct;
  const critAt = provider.criticalThresholdPct ?? criticalThresholdPct;
  const util = pace.utilizationPct ?? 0;

  const barTone =
    util >= critAt || pace.paceStatus === "exhausted"
      ? "danger"
      : util >= warnAt || pace.paceStatus === "over_pace"
        ? "warn"
        : "ok";

  const paceBadgeClass =
    pace.paceStatus === "exhausted" || pace.paceStatus === "over_pace"
      ? "badge-danger"
      : pace.paceStatus === "elevated"
        ? "badge-warn"
        : pace.paceStatus === "no_limit"
          ? "badge-neutral"
          : "badge-ok";

  const handleLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const s = Number(deltaSpend) || 0;
    const t = Number(deltaTokens) || 0;
    if (s !== 0 || t !== 0) {
      onQuickLog(provider.id, s, t);
    }
    setShowQuickLog(false);
  };

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <div className="provider-title-row">
            <span className="provider-name">{provider.name}</span>
            <span className="badge badge-neutral">{provider.mode.toUpperCase()}</span>
            <span className={`badge ${paceBadgeClass}`}>{pace.paceLabel}</span>
          </div>
        </div>
        <div className="btn-row">
          <button
            className="btn btn-sm"
            onClick={() => onRefresh(provider.id)}
            disabled={refreshing}
            title="Refresh provider"
          >
            {refreshing ? "..." : "Sync"}
          </button>
          <button className="btn btn-sm" onClick={() => onEdit(provider)}>
            Edit
          </button>
        </div>
      </div>

      {snapshot?.status === "error" || snapshot?.status === "unconfigured" ? (
        <div className={snapshot.status === "error" ? "error-banner" : "info-banner"}>
          {snapshot.errorMessage}
        </div>
      ) : null}

      <div className="spend-row">
        <div>
          <span className="spend-main mono">{formatUsd(spendUsd)}</span>
          {provider.monthlyBudgetUsd > 0 ? (
            <span className="spend-budget mono"> / {formatUsd(provider.monthlyBudgetUsd)}</span>
          ) : (
            <span className="spend-budget"> (no monthly cap)</span>
          )}
        </div>
        <span className="mono" style={{ fontWeight: 700, fontSize: 13 }}>
          {formatPct(pace.utilizationPct)}
        </span>
      </div>

      <div
        className="progress-wrap"
        title={`Usage: ${formatPct(pace.utilizationPct)} | Cycle elapsed: ${Math.round(
          pace.cycleElapsedPct
        )}%`}
      >
        <div
          className={`progress-fill ${barTone}`}
          style={{ width: `${Math.min(100, Math.max(0, util))}%` }}
        />
        <div
          className="pace-marker"
          style={{ left: `${Math.min(99, Math.max(1, pace.cycleElapsedPct))}%` }}
        />
      </div>

      <div className="metrics-row">
        <div className="metric-cell">
          <div className="metric-k">Daily Burn</div>
          <div className="metric-v mono">{formatUsd(pace.dailyBurnUsd)}/d</div>
        </div>
        <div className="metric-cell">
          <div className="metric-k">Projected</div>
          <div className="metric-v mono">{formatUsd(pace.projectedSpendUsd)}</div>
        </div>
        <div className="metric-cell">
          <div className="metric-k">
            {prepaidRemaining !== null
              ? "Prepaid Left"
              : provider.requestLimit
                ? "Requests"
                : "Tokens"}
          </div>
          <div className="metric-v mono">
            {prepaidRemaining !== null
              ? formatUsd(prepaidRemaining)
              : provider.requestLimit
                ? `${requestsUsed ?? 0}/${provider.requestLimit}`
                : provider.tokenLimit
                  ? `${formatTokens(tokensUsed)}/${formatTokens(provider.tokenLimit)}`
                  : formatTokens(tokensUsed)}
          </div>
        </div>
      </div>

      {showQuickLog ? (
        <form className="quick-log" onSubmit={handleLogSubmit}>
          <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>+$</span>
          <input
            type="number"
            step="0.01"
            value={deltaSpend}
            onChange={(e) => setDeltaSpend(e.target.value)}
            aria-label="Add spend USD"
          />
          <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>+tok</span>
          <input
            type="number"
            step="1000"
            value={deltaTokens}
            onChange={(e) => setDeltaTokens(e.target.value)}
            aria-label="Add tokens"
          />
          <button type="submit" className="btn btn-primary btn-sm">
            Add
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowQuickLog(false)}
          >
            Cancel
          </button>
        </form>
      ) : null}

      <div className="card-footer">
        <span>
          Cycle: {pace.daysElapsed}/{pace.totalDaysInCycle}d ({pace.daysRemaining}d left)
        </span>
        <div className="btn-row">
          {provider.mode === "manual" ? (
            <button
              className="btn btn-sm"
              onClick={() => setShowQuickLog((v) => !v)}
            >
              + Log
            </button>
          ) : null}
          <span>Updated {formatRelativeTime(snapshot?.fetchedAt)}</span>
        </div>
      </div>
    </div>
  );
};
