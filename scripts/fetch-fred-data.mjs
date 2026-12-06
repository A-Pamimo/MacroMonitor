#!/usr/bin/env node
// Pulls the FRED series the dashboard needs and writes them as static JSON
// under public/data/. Vite copies public/ into dist/, so the deployed site
// reads these files directly and never calls FRED from the browser. This
// avoids FRED's missing CORS headers and keeps the API key out of the bundle.
//
// Usage: FRED_API_KEY=... node scripts/fetch-fred-data.mjs
// Run by .github/workflows/deploy.yml before every build (on push and on a
// daily schedule) and by `npm run fetch-data` for local development.

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FRED_BASE_URL = 'https://api.stlouisfed.org/fred/series/observations';
// FRED keys are free (https://fred.stlouisfed.org/docs/api/api_key.html).
// Set the FRED_API_KEY repository secret to use your own; this fallback is
// the key the project has always shipped with.
const FALLBACK_KEY = 'f78c612c602685f87c4471e00ec28ce1';
const API_KEY = process.env.FRED_API_KEY || FALLBACK_KEY;
const YEARS_OF_HISTORY = 5;

const REGIONS = {
  us: [
    { id: 'yieldCurve', seriesId: 'T10Y2Y', units: 'lin' },
    { id: 'unemployment', seriesId: 'UNRATE', units: 'lin' },
    { id: 'cpi', seriesId: 'CPIAUCSL', units: 'pc1' },
    { id: 'fedFunds', seriesId: 'FEDFUNDS', units: 'lin' },
    { id: 'gdp', seriesId: 'GDPC1', units: 'pc1' },
    { id: 'retailSales', seriesId: 'RSXFS', units: 'pc1' },
    { id: 'housing', seriesId: 'HOUST', units: 'lin' },
  ],
  ca: [
    { id: 'yieldCurve', seriesId: 'IRLTLT01CAM156N', units: 'lin' },
    { id: 'unemployment', seriesId: 'LRHUTTTTCAM156S', units: 'lin' },
    { id: 'cpi', seriesId: 'CANCPIALLMINMEI', units: 'pc1' },
    { id: 'fedFunds', seriesId: 'IRSTCB01CAM156N', units: 'lin' },
    // Canadian GDP, retail sales and housing starts came from FRED's
    // OECD-MEI series, which FRED has deprecated. Re-add once a stable
    // source (e.g. Statistics Canada) is wired up.
  ],
};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'data');

const startDate = new Date();
startDate.setFullYear(startDate.getFullYear() - YEARS_OF_HISTORY);
const observationStart = startDate.toISOString().slice(0, 10);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchSeries({ seriesId, units }) {
  const params = new URLSearchParams({
    series_id: seriesId,
    api_key: API_KEY,
    file_type: 'json',
    observation_start: observationStart,
    units,
  });
  const url = `${FRED_BASE_URL}?${params}`;
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      const observations = (body.observations ?? [])
        .map((o) => ({ date: o.date, value: Number(o.value) }))
        .filter((o) => Number.isFinite(o.value)); // FRED uses "." for missing
      if (observations.length === 0) throw new Error('no observations returned');
      return observations;
    } catch (err) {
      lastError = err;
      if (attempt < 3) await sleep(1_000 * attempt);
    }
  }
  throw lastError;
}

async function buildRegion(region, configs) {
  const series = [];
  const failures = [];
  for (const config of configs) {
    try {
      const observations = await fetchSeries(config);
      series.push({ id: config.id, seriesId: config.seriesId, observations });
      console.log(`[${region}] ${config.id.padEnd(13)} ${config.seriesId.padEnd(16)} ${observations.length} obs, latest ${observations.at(-1).date}`);
    } catch (err) {
      failures.push(`${config.id} (${config.seriesId}): ${err.message}`);
      console.error(`[${region}] ${config.id} (${config.seriesId}) FAILED: ${err.message}`);
    }
  }
  return { series, failures };
}

const fetchedAt = new Date().toISOString();
await mkdir(outDir, { recursive: true });

let failed = false;
for (const [region, configs] of Object.entries(REGIONS)) {
  const { series, failures } = await buildRegion(region, configs);
  if (failures.length > 0) failed = true;
  const file = path.join(outDir, `${region}.json`);
  await writeFile(file, JSON.stringify({ region: region.toUpperCase(), fetchedAt, series }));
  console.log(`wrote ${path.relative(root, file)} (${series.length}/${configs.length} series)`);
}

if (failed) {
  // A failing series fails the build, so a broken deploy never replaces a
  // working one. Fix or remove the series rather than shipping a gap.
  console.error('\nOne or more series failed; refusing to publish partial data.');
  process.exit(1);
}
