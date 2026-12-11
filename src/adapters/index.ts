import type { ProviderConfig, ProviderKind, ProviderSnapshot } from "../types";
import { anthropicAdapter } from "./anthropic";
import { cursorAdapter } from "./cursor";
import { customAdapter } from "./custom";
import { geminiAdapter } from "./gemini";
import { openaiAdapter } from "./openai";
import type { AdapterContext, ProviderAdapter } from "./types";

const ADAPTERS: Record<ProviderKind, ProviderAdapter> = {
  anthropic: anthropicAdapter,
  openai: openaiAdapter,
  gemini: geminiAdapter,
  cursor: cursorAdapter,
  custom: customAdapter,
};

export function getAdapter(kind: ProviderKind): ProviderAdapter {
  return ADAPTERS[kind] ?? customAdapter;
}

export async function refreshProvider(
  provider: ProviderConfig,
  ctx: Partial<AdapterContext> = {}
): Promise<ProviderSnapshot> {
  const fullCtx: AdapterContext = {
    fetchFn: ctx.fetchFn ?? globalThis.fetch.bind(globalThis),
    now: ctx.now ?? new Date(),
  };
  return getAdapter(provider.kind).fetchSnapshot(provider, fullCtx);
}

export async function refreshAllProviders(
  providers: ProviderConfig[],
  ctx: Partial<AdapterContext> = {}
): Promise<Record<string, ProviderSnapshot>> {
  const enabled = providers.filter((p) => p.enabled);
  const entries = await Promise.all(
    enabled.map(async (provider) => {
      const snapshot = await refreshProvider(provider, ctx);
      return [provider.id, snapshot] as const;
    })
  );
  return Object.fromEntries(entries);
}
