import { describe, expect, it } from "vitest";
import {
  createInitialState,
  exportConfig,
  importConfig,
} from "../src/core/config";

describe("exportConfig & importConfig", () => {
  it("strips API keys by default on export", () => {
    const state = createInitialState();
    state.providers[0].apiKey = "sk-ant-admin-secret";
    state.providers[1].apiKey = "sk-openai-secret";

    const exported = exportConfig(state);
    expect(exported.includesSecrets).toBe(false);
    expect(exported.providers[0].apiKey).toBeUndefined();
    expect(exported.providers[1].apiKey).toBeUndefined();
  });

  it("includes API keys only when explicitly requested", () => {
    const state = createInitialState();
    state.providers[0].apiKey = "sk-ant-admin-secret";

    const exported = exportConfig(state, { includeSecrets: true });
    expect(exported.includesSecrets).toBe(true);
    expect(exported.providers[0].apiKey).toBe("sk-ant-admin-secret");
  });

  it("preserves existing local API keys when importing a secret-free config", () => {
    const state = createInitialState();
    state.providers[0].apiKey = "sk-ant-local-preserved";

    const exportedJson = JSON.stringify(exportConfig(state));
    const imported = importConfig(exportedJson, state.providers);

    expect(imported.providers[0].apiKey).toBe("sk-ant-local-preserved");
    expect(imported.settings.warningThresholdPct).toBe(80);
  });

  it("rejects invalid JSON or unsupported schemaVersion", () => {
    expect(() => importConfig("not json")).toThrow("Invalid JSON");
    expect(() =>
      importConfig(JSON.stringify({ schemaVersion: 99, providers: [] }))
    ).toThrow("Unsupported config schemaVersion");
  });
});
