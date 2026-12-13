# Chrome Web Store Privacy Practices — AI Quota & Spend Dashboard

## Single Purpose Statement
Track and forecast AI API spend, token usage, and prepaid balances across user-configured AI providers inside a unified Chrome Side Panel, popup, and threshold alert badge.

## Permission Justifications
- **`storage`**: Stores provider configurations, API keys, cached usage snapshots, and alert thresholds locally in `chrome.storage.local`.
- **`alarms`**: Schedules periodic background usage polling in Manifest V3 so spend totals and threshold badges stay up to date.
- **`notifications`**: Displays local Chrome notifications when a provider crosses the user's configured warning (e.g. 80%) or critical (e.g. 95%) budget threshold.
- **`sidePanel`**: Hosts the full multi-provider dashboard alongside the user's active browser tab.
- **Host permissions (`api.anthropic.com`, `api.openai.com`, `generativelanguage.googleapis.com`, `openrouter.ai`, `api.deepseek.com`) and optional host permissions (`cursor.com`, `https://*/*`)**: Used solely to fetch billing, credit, and usage data directly from the official provider APIs or custom billing proxy the user configures.

## Remote Code
No. All extension JavaScript is bundled locally in the submitted package.

## Data Usage Disclosures
- **User data collected by the developer**: None. No developer-operated backend, analytics, or telemetry exists.
- **Provider requests**: Only sent directly to the official provider endpoints (or custom endpoint) configured by the user.
- **Privacy Policy URL**: https://github.com/sumoward/ai-quota-dashboard/blob/main/PRIVACY.md
