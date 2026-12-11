# AI Quota & Spend Dashboard

A Manifest V3 Chrome extension (inspired by Omarchy's `omarchy.agents` and AI Usage plugins) to track token limits, burn pace, and prepaid balances across **Anthropic / Claude**, **OpenAI**, **Google Gemini**, **Cursor**, and **custom OpenAI-compatible** providers in one unified Side Panel and compact toolbar popup.

## Features

- **Unified Side Panel + Compact Popup & Badge**: At-a-glance spend, projected end-of-cycle spend, prepaid remaining balance, and color-coded toolbar badge (green / amber / red).
- **Multi-Provider Support**:
  - **Anthropic / Claude**: Official Admin API (`/v1/organizations/cost_report` & `/v1/organizations/usage_report/messages`) or manual budget pacing.
  - **OpenAI**: Official Organization Costs & Usage API (`/v1/organization/costs` & `/v1/organization/usage/completions`) or manual budget pacing.
  - **Google Gemini**: API key connectivity verification + optional custom billing proxy or manual budget/token pacing.
  - **Cursor**: Opt-in local browser session usage capture (`cursor.com/api/usage`) or manual fast-request quota + on-demand spend pacing.
  - **Custom / OpenAI-Compatible**: Built-in presets for **OpenRouter** (`/api/v1/credits`) and **DeepSeek** (`/user/balance`), generic JSON billing endpoints, or manual budget trackers.
- **Burn-Rate & Pace Forecasting**: Visual progress bars with a billing-cycle pace marker, daily burn rate (trailing 7-day average when daily history is available), projected end-of-cycle spend, and days until budget/prepaid exhaustion.
- **Threshold Alerts**: Configurable warning (default 80%) and critical (default 95%) Chrome notifications with per-period deduplication and MV3 `chrome.alarms` background polling.
- **Local-First & Privacy-Respecting**: API keys stay in `chrome.storage.local` and are only sent to their official provider endpoints. JSON config export strips secrets by default.

## Development & Build

```bash
npm install
npm test
npm run build
```

The production unpacked extension is output to `dist/`.

## Loading in Chrome

1. Run `npm run build`.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the `dist/` directory.
5. Click the extension toolbar icon for the compact popup, or click **Side Panel** to open the full dashboard. You can click **Settings → Load Demo Data** to preview immediately before adding API keys.
