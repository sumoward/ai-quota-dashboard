import type { DashboardState } from "../types";
import { createInitialState } from "./config";

const STORAGE_KEY = "ai_quota_dashboard_state_v1";

let memoryFallbackState: DashboardState | null = null;

function hasChromeStorage(): boolean {
  return (
    typeof chrome !== "undefined" &&
    Boolean(chrome.storage) &&
    Boolean(chrome.storage.local)
  );
}

export async function loadDashboardState(): Promise<DashboardState> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(STORAGE_KEY);
    const saved = result[STORAGE_KEY] as DashboardState | undefined;
    if (saved && Array.isArray(saved.providers)) {
      return saved;
    }
    const initial = createInitialState();
    await chrome.storage.local.set({ [STORAGE_KEY]: initial });
    return initial;
  }

  if (!memoryFallbackState) {
    memoryFallbackState = createInitialState();
  }
  return memoryFallbackState;
}

export async function saveDashboardState(state: DashboardState): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [STORAGE_KEY]: state });
    return;
  }
  memoryFallbackState = state;
}

export function subscribeDashboardState(
  callback: (state: DashboardState) => void
): () => void {
  if (!hasChromeStorage()) {
    return () => {};
  }

  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string
  ) => {
    if (areaName !== "local") return;
    const change = changes[STORAGE_KEY];
    if (change?.newValue) {
      callback(change.newValue as DashboardState);
    }
  };

  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
