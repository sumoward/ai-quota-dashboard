# AI Quota & Spend Dashboard

[![CI](https://github.com/sumoward/ai-quota-dashboard/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/sumoward/ai-quota-dashboard/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4.svg)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)

Manifest V3 Chrome extension tracking AI token limits, spend, burn pace, and prepaid balances across Claude, OpenAI, Gemini, Cursor, and custom providers.

> **Branch / status note:** This `master` branch is the initial placeholder (originally just a one-line README). The full extension implementation — source, tests, CI, store assets, `PRIVACY.md`, and `LICENSE` — lives on the [`main`](https://github.com/sumoward/ai-quota-dashboard/tree/main) branch. Documentation below summarises that implementation from the project wiki; check out `main` to build or run it.

![AI Quota & Spend Dashboard side panel](https://raw.githubusercontent.com/sumoward/ai-quota-dashboard/main/store/assets/02-sidepanel.png)

_Screenshot from `store/assets/` on the `main` branch._

## About

A Manifest V3 Chrome extension (React 19, TypeScript, and Vite) that tracks token limits, spend, burn pace, and prepaid balances across **Anthropic / Claude**, **OpenAI**, **Google Gemini**, **Cursor**, and **custom OpenAI-compatible** providers in a unified Side Panel and compact toolbar popup.

Part of Brian Ward's open learning lab at [sumoward.github.io](https://sumoward.github.io).

## Features

- Real spend, trailing 7-day burn rate, and cycle-end projections across multiple AI subscriptions and pay-as-you-go APIs.
- Official organisation cost APIs (Anthropic Admin, OpenAI Org Costs), prepaid balance endpoints (OpenRouter, DeepSeek), opt-in Cursor session usage, and manual budget trackers.
- Side Panel + compact popup + colour-coded toolbar badge (green/amber/red), with configurable warning (default 80%) and critical (default 95%) notifications and `chrome.alarms` background polling.

## Install / build (from `main`)

Prerequisites: Node.js, npm, and Google Chrome (Manifest V3).

```bash
git checkout main
npm install
npm test
npm run typecheck
npm run build
```

Then load unpacked in Chrome:

1. Run `npm run build` to generate `dist/`.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the `dist/` directory.

## Usage

Click the toolbar icon for the compact popup, or open the Side Panel for the full dashboard. **Settings → Load Demo Data** previews burn-rate charts and alerts before you configure any API keys.

## Privacy

API keys remain in `chrome.storage.local` and JSON config exports strip secrets by default. Optional host permissions (`https://cursor.com/*`, `https://*/*`) are requested only if you enable Cursor session capture or custom endpoints (see `PRIVACY.md` on the `main` branch).

## Documentation

- [Wiki](https://github.com/sumoward/ai-quota-dashboard/wiki) — [Home](https://github.com/sumoward/ai-quota-dashboard/wiki/Home), [Setup and Build](https://github.com/sumoward/ai-quota-dashboard/wiki/Setup-and-Build), [Architecture](https://github.com/sumoward/ai-quota-dashboard/wiki/Architecture), [Usage and FAQ](https://github.com/sumoward/ai-quota-dashboard/wiki/Usage-and-FAQ)
- [AI & Agent Lessons Learned](https://github.com/sumoward/ai-quota-dashboard/wiki/AI-Lessons-Learned)
- [Contributing](CONTRIBUTING.md) · [Security policy](SECURITY.md) · [Code of Conduct](CODE_OF_CONDUCT.md)

## Licence

[MIT](LICENSE) © Brian Ward.
