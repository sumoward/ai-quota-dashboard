import React, { useState } from "react";
import type {
  CustomApiPreset,
  DataSourceMode,
  ProviderConfig,
  ProviderKind,
} from "../../types";

interface ProviderFormProps {
  initial?: ProviderConfig | null;
  onSave: (provider: ProviderConfig) => void;
  onCancel: () => void;
  onDelete?: (providerId: string) => void;
}

const KIND_LABELS: Record<ProviderKind, string> = {
  anthropic: "Anthropic / Claude",
  openai: "OpenAI",
  gemini: "Google Gemini",
  cursor: "Cursor",
  custom: "Custom / OpenAI-Compatible",
};

export const ProviderForm: React.FC<ProviderFormProps> = ({
  initial,
  onSave,
  onCancel,
  onDelete,
}) => {
  const [kind, setKind] = useState<ProviderKind>(initial?.kind ?? "custom");
  const [name, setName] = useState(initial?.name ?? "");
  const [enabled, setEnabled] = useState(initial?.enabled ?? true);
  const [mode, setMode] = useState<DataSourceMode>(initial?.mode ?? "manual");
  const [apiKey, setApiKey] = useState(initial?.apiKey ?? "");
  const [organizationId, setOrganizationId] = useState(initial?.organizationId ?? "");
  const [customPreset, setCustomPreset] = useState<CustomApiPreset>(
    initial?.customPreset ?? "openrouter"
  );
  const [customEndpoint, setCustomEndpoint] = useState(initial?.customEndpoint ?? "");
  const [monthlyBudgetUsd, setMonthlyBudgetUsd] = useState(
    String(initial?.monthlyBudgetUsd ?? 50)
  );
  const [prepaidBalanceUsd, setPrepaidBalanceUsd] = useState(
    initial?.prepaidBalanceUsd !== null && initial?.prepaidBalanceUsd !== undefined
      ? String(initial.prepaidBalanceUsd)
      : ""
  );
  const [tokenLimit, setTokenLimit] = useState(
    initial?.tokenLimit !== null && initial?.tokenLimit !== undefined
      ? String(initial.tokenLimit)
      : ""
  );
  const [requestLimit, setRequestLimit] = useState(
    initial?.requestLimit !== null && initial?.requestLimit !== undefined
      ? String(initial.requestLimit)
      : ""
  );
  const [billingCycleDay, setBillingCycleDay] = useState(
    String(initial?.billingCycleDay ?? 1)
  );
  const [manualSpendUsd, setManualSpendUsd] = useState(
    String(initial?.manualSpendUsd ?? 0)
  );
  const [manualTokensUsed, setManualTokensUsed] = useState(
    String(initial?.manualTokensUsed ?? 0)
  );
  const [manualRequestsUsed, setManualRequestsUsed] = useState(
    String(initial?.manualRequestsUsed ?? 0)
  );
  const [warningThresholdPct, setWarningThresholdPct] = useState(
    initial?.warningThresholdPct !== undefined ? String(initial.warningThresholdPct) : ""
  );
  const [criticalThresholdPct, setCriticalThresholdPct] = useState(
    initial?.criticalThresholdPct !== undefined ? String(initial.criticalThresholdPct) : ""
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const provider: ProviderConfig = {
      id: initial?.id ?? `${kind}-${Date.now()}`,
      kind,
      name: name.trim() || KIND_LABELS[kind],
      enabled,
      mode,
      apiKey: apiKey.trim() || undefined,
      organizationId: organizationId.trim() || undefined,
      customPreset: kind === "custom" ? customPreset : undefined,
      customEndpoint: customEndpoint.trim() || undefined,
      monthlyBudgetUsd: Math.max(0, Number(monthlyBudgetUsd) || 0),
      prepaidBalanceUsd:
        prepaidBalanceUsd.trim() === "" ? null : Math.max(0, Number(prepaidBalanceUsd) || 0),
      tokenLimit: tokenLimit.trim() === "" ? null : Math.max(0, Number(tokenLimit) || 0),
      requestLimit:
        requestLimit.trim() === "" ? null : Math.max(0, Number(requestLimit) || 0),
      warningThresholdPct:
        warningThresholdPct.trim() === ""
          ? undefined
          : Math.min(100, Math.max(1, Number(warningThresholdPct) || 80)),
      criticalThresholdPct:
        criticalThresholdPct.trim() === ""
          ? undefined
          : Math.min(100, Math.max(1, Number(criticalThresholdPct) || 95)),
      billingCycleDay: Math.min(28, Math.max(1, Math.floor(Number(billingCycleDay) || 1))),
      manualSpendUsd: Math.max(0, Number(manualSpendUsd) || 0),
      manualTokensUsed: Math.max(0, Number(manualTokensUsed) || 0),
      manualRequestsUsed: Math.max(0, Number(manualRequestsUsed) || 0),
    };
    onSave(provider);
  };

  return (
    <form className="card form-grid" onSubmit={handleSubmit}>
      <div className="card-header">
        <span className="provider-name">
          {initial ? `Edit ${initial.name}` : "Add Provider"}
        </span>
        <button type="button" className="btn btn-sm" onClick={onCancel}>
          Close
        </button>
      </div>

      <div className="field-row">
        <div className="field">
          <label>Provider Type</label>
          <select
            value={kind}
            onChange={(e) => {
              const nextKind = e.target.value as ProviderKind;
              setKind(nextKind);
              if (!initial && !name) setName(KIND_LABELS[nextKind]);
            }}
            disabled={Boolean(initial)}
          >
            {(Object.keys(KIND_LABELS) as ProviderKind[]).map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label>Data Source</label>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as DataSourceMode)}
          >
            <option value="api">Official / Billing API</option>
            {kind === "cursor" ? (
              <option value="session">Local Browser Session</option>
            ) : null}
            <option value="manual">Manual / Budget Pacing</option>
          </select>
        </div>
      </div>

      <div className="field">
        <label>Display Name</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={KIND_LABELS[kind]}
        />
      </div>

      {kind === "custom" && mode === "api" ? (
        <div className="field">
          <label>API Preset</label>
          <select
            value={customPreset}
            onChange={(e) => setCustomPreset(e.target.value as CustomApiPreset)}
          >
            <option value="openrouter">OpenRouter (/api/v1/credits)</option>
            <option value="deepseek">DeepSeek (/user/balance)</option>
            <option value="generic">Generic JSON Billing Endpoint</option>
          </select>
        </div>
      ) : null}

      {mode !== "manual" ? (
        <div className="field">
          <label>
            {kind === "anthropic"
              ? "Anthropic Admin API Key (stored locally)"
              : kind === "openai"
                ? "OpenAI Admin API Key (stored locally)"
                : kind === "cursor"
                  ? "Optional Bearer Token (leave blank for browser session)"
                  : "API Key (stored locally)"}
          </label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="sk-..."
            autoComplete="off"
          />
        </div>
      ) : null}

      {kind === "openai" && mode === "api" ? (
        <div className="field">
          <label>OpenAI Organization ID (optional)</label>
          <input
            value={organizationId}
            onChange={(e) => setOrganizationId(e.target.value)}
            placeholder="org-..."
          />
        </div>
      ) : null}

      {((kind === "custom" && customPreset === "generic") ||
        kind === "gemini" ||
        kind === "cursor") &&
      mode !== "manual" ? (
        <div className="field">
          <label>Custom Usage / Billing Endpoint URL (optional)</label>
          <input
            value={customEndpoint}
            onChange={(e) => setCustomEndpoint(e.target.value)}
            placeholder="https://..."
          />
        </div>
      ) : null}

      <div className="field-row">
        <div className="field">
          <label>Monthly Budget (USD)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={monthlyBudgetUsd}
            onChange={(e) => setMonthlyBudgetUsd(e.target.value)}
          />
        </div>
        <div className="field">
          <label>Prepaid Balance (USD)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={prepaidBalanceUsd}
            onChange={(e) => setPrepaidBalanceUsd(e.target.value)}
            placeholder="Optional"
          />
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label>Monthly Token Limit</label>
          <input
            type="number"
            min="0"
            value={tokenLimit}
            onChange={(e) => setTokenLimit(e.target.value)}
            placeholder="Optional"
          />
        </div>
        <div className="field">
          <label>Monthly Request Limit</label>
          <input
            type="number"
            min="0"
            value={requestLimit}
            onChange={(e) => setRequestLimit(e.target.value)}
            placeholder="e.g. 500"
          />
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label>Billing Cycle Start Day (1-28)</label>
          <input
            type="number"
            min="1"
            max="28"
            value={billingCycleDay}
            onChange={(e) => setBillingCycleDay(e.target.value)}
          />
        </div>
        <div className="field">
          <label>Current Manual Spend (USD)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={manualSpendUsd}
            onChange={(e) => setManualSpendUsd(e.target.value)}
          />
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label>Manual Tokens Used</label>
          <input
            type="number"
            min="0"
            value={manualTokensUsed}
            onChange={(e) => setManualTokensUsed(e.target.value)}
          />
        </div>
        <div className="field">
          <label>Manual Requests Used</label>
          <input
            type="number"
            min="0"
            value={manualRequestsUsed}
            onChange={(e) => setManualRequestsUsed(e.target.value)}
          />
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label>Warning Alert % (override)</label>
          <input
            type="number"
            min="1"
            max="100"
            value={warningThresholdPct}
            onChange={(e) => setWarningThresholdPct(e.target.value)}
            placeholder="Global default"
          />
        </div>
        <div className="field">
          <label>Critical Alert % (override)</label>
          <input
            type="number"
            min="1"
            max="100"
            value={criticalThresholdPct}
            onChange={(e) => setCriticalThresholdPct(e.target.value)}
            placeholder="Global default"
          />
        </div>
      </div>

      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
        />
        Enabled in dashboard &amp; background polling
      </label>

      <div className="btn-row" style={{ justifyContent: "space-between" }}>
        <div className="btn-row">
          <button type="submit" className="btn btn-primary">
            Save Provider
          </button>
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        </div>
        {initial && onDelete ? (
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => onDelete(initial.id)}
          >
            Delete
          </button>
        ) : null}
      </div>
    </form>
  );
};
