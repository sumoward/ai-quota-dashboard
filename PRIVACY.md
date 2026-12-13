# Privacy Policy — AI Quota & Spend Dashboard

AI Quota & Spend Dashboard is **local-first and privacy-respecting**: no developer-operated backend, no telemetry, no analytics, and no tracking.

## How Your Data & API Keys Are Handled

- **API keys & provider settings:** Stored locally in `chrome.storage.local` on your browser profile. Exporting JSON configuration strips API keys by default.
- **Provider API calls:** When you add a provider key or trigger a refresh (manually or via `chrome.alarms` background polling), the extension sends requests directly from your browser to the official billing/usage endpoints you enabled (`api.anthropic.com`, `api.openai.com`, `generativelanguage.googleapis.com`, `openrouter.ai`, `api.deepseek.com`, optional `cursor.com`, or your custom billing endpoint).
- **Zero tracking:** No third-party analytics, ads, accounts, or developer-operated relay servers exist.
