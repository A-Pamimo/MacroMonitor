# MacroMonitor

**Live:** https://a-pamimo.github.io/MacroMonitor/

A real-time macroeconomic dashboard for the US and Canada. Pulls live indicators — inflation, employment, GDP, yield curves, policy rates — from FRED and surfaces them in a single readable interface.

## Why

Official economic data in Canada is published with a 3–6 month lag. By the time the headline numbers land, the picture has already moved. MacroMonitor pulls from live sources so the dashboard reflects the most recent observations available, not last quarter's snapshot.

## What's in it

- **Dual-region view** — toggle between US and Canadian indicators
- **US indicators** — yield curve (10Y–2Y), CPI YoY, unemployment, GDP growth, Fed funds rate, retail sales, housing starts
- **Canada indicators** — 10Y bond yield, CPI YoY, unemployment, BoC policy rate
- **Recession signal** — visual warning when the US 10Y–2Y curve inverts
- **AI Macro Analyst** — Gemini-generated executive summary of the current cycle
- **Macro Dictionary** — plain-language explanations of each indicator

## Stack

- Vite + React 19 + TypeScript
- Recharts for visualization
- FRED API for economic series, pulled at build time into static JSON (`scripts/fetch-fred-data.mjs`)
- Google Gemini for the AI analyst panel
- GitHub Actions → GitHub Pages for deployment

## Run locally

Prerequisites: Node.js 18+

```bash
npm install
npm run fetch-data
```

`fetch-data` pulls the FRED series into `public/data/` (git-ignored). Re-run it whenever you want fresher numbers. It uses the project's FRED key by default; set `FRED_API_KEY` to use your own.

Create a `.env.local` with your Gemini key (optional — the dashboard works without it, but the AI Analyst panel won't):

```
GEMINI_API_KEY=your_key_here
```

Then:

```bash
npm run dev
```

The app runs on http://localhost:3000.

## Build

```bash
npm run build
npm run preview
```

## Deployment

Pushes to `main` trigger `.github/workflows/deploy.yml`, which fetches the FRED snapshot, builds, and publishes to GitHub Pages. The same workflow also runs on a daily schedule so the published data stays current. If any series fails to download the build fails and the previous deployment stays live.

Repository secrets used at build time: `GEMINI_API_KEY` (AI analyst panel) and, optionally, `FRED_API_KEY` (defaults to the project's key when unset).

## Known limitations

- Canada is currently shown with 4 indicators instead of 7 — FRED has deprecated the OECD-MEI series previously used for Canadian GDP, retail sales, and housing starts. The Statistics Canada API is the next step for full parity.
- Data is a daily snapshot rather than a live feed. FRED doesn't send CORS headers, and the public CORS proxies the app previously used have gone paid or offline, so the series are fetched in CI and served as static JSON. The "Updated" chip shows when the snapshot was pulled.
