import React, { useState } from "react";
import { exportConfig, importConfig } from "../../core/config";
import type { AppSettings, DashboardState, ProviderConfig } from "../../types";

interface SettingsPanelProps {
  state: DashboardState;
  onUpdateSettings: (settings: AppSettings) => void;
  onImportConfig: (settings: AppSettings, providers: ProviderConfig[]) => void;
  onLoadDemo: () => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  state,
  onUpdateSettings,
  onImportConfig,
  onLoadDemo,
}) => {
  const [refreshInterval, setRefreshInterval] = useState(
    String(state.settings.refreshIntervalMinutes)
  );
  const [warningPct, setWarningPct] = useState(
    String(state.settings.warningThresholdPct)
  );
  const [criticalPct, setCriticalPct] = useState(
    String(state.settings.criticalThresholdPct)
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    state.settings.notificationsEnabled
  );
  const [badgeMetric, setBadgeMetric] = useState(state.settings.badgeMetric);
  const [includeSecrets, setIncludeSecrets] = useState(false);
  const [importText, setImportText] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const warn = Math.min(99, Math.max(1, Number(warningPct) || 80));
    const crit = Math.min(100, Math.max(warn + 1, Number(criticalPct) || 95));
    onUpdateSettings({
      refreshIntervalMinutes: Math.max(1, Math.min(1440, Number(refreshInterval) || 15)),
      warningThresholdPct: warn,
      criticalThresholdPct: crit,
      notificationsEnabled,
      badgeMetric,
    });
    setStatusMessage("Settings saved and background alarm updated.");
    setErrorMessage(null);
  };

  const handleExportDownload = () => {
    const payload = exportConfig(state, { includeSecrets });
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = includeSecrets
      ? "ai-quota-config-with-secrets.json"
      : "ai-quota-config.json";
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage(
      includeSecrets
        ? "Exported config WITH API keys. Store securely."
        : "Exported config (API keys excluded)."
    );
    setErrorMessage(null);
  };

  const handleImportSubmit = () => {
    try {
      const result = importConfig(importText, state.providers);
      onImportConfig(result.settings, result.providers);
      setImportText("");
      setStatusMessage(`Imported ${result.providers.length} providers.`);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
      setStatusMessage(null);
    }
  };

  return (
    <div className="form-grid">
      {statusMessage ? <div className="info-banner">{statusMessage}</div> : null}
      {errorMessage ? <div className="error-banner">{errorMessage}</div> : null}

      <form className="card form-grid" onSubmit={handleSaveSettings}>
        <span className="section-heading">Polling &amp; Alerts</span>

        <div className="field-row">
          <div className="field">
            <label>Refresh Interval (minutes)</label>
            <input
              type="number"
              min="1"
              max="1440"
              value={refreshInterval}
              onChange={(e) => setRefreshInterval(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Toolbar Badge Metric</label>
            <select
              value={badgeMetric}
              onChange={(e) =>
                setBadgeMetric(e.target.value as AppSettings["badgeMetric"])
              }
            >
              <option value="max_utilization">Peak Utilization %</option>
              <option value="total_spend">Total Spend ($)</option>
            </select>
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label>Warning Threshold (%)</label>
            <input
              type="number"
              min="1"
              max="99"
              value={warningPct}
              onChange={(e) => setWarningPct(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Critical Threshold (%)</label>
            <input
              type="number"
              min="2"
              max="100"
              value={criticalPct}
              onChange={(e) => setCriticalPct(e.target.value)}
            />
          </div>
        </div>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={notificationsEnabled}
            onChange={(e) => setNotificationsEnabled(e.target.checked)}
          />
          Send Chrome notifications when providers cross thresholds
        </label>

        <button type="submit" className="btn btn-primary">
          Save Settings
        </button>
      </form>

      <div className="card form-grid">
        <span className="section-heading">Privacy &amp; Config Export / Import</span>
        <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
          All API keys stay in <code>chrome.storage.local</code> and are only sent to
          their official provider endpoints. Exports strip secrets by default.
        </div>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={includeSecrets}
            onChange={(e) => setIncludeSecrets(e.target.checked)}
          />
          Include API keys in export (not recommended)
        </label>

        <div className="btn-row">
          <button type="button" className="btn" onClick={handleExportDownload}>
            Export JSON
          </button>
          <button type="button" className="btn" onClick={onLoadDemo}>
            Load Demo Data
          </button>
        </div>

        <div className="field">
          <label>Import Config JSON</label>
          <textarea
            rows={4}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder='Paste exported JSON here... Existing local API keys are preserved if omitted.'
          />
        </div>
        <button
          type="button"
          className="btn"
          disabled={!importText.trim()}
          onClick={handleImportSubmit}
        >
          Import JSON
        </button>
      </div>
    </div>
  );
};
