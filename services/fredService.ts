import { StaticSeriesFile } from '../types';

export type Region = 'US' | 'CA';

// The dashboard reads pre-fetched FRED data that scripts/fetch-fred-data.mjs
// writes to public/data/{us,ca}.json at build time (see the deploy workflow).
// FRED's API has no CORS headers, and the public CORS proxies the app used to
// rely on have shut down or gone paid, so nothing is fetched from FRED here.
export const fetchAllIndicators = async (region: Region = 'US'): Promise<StaticSeriesFile> => {
  const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
  // Cache-bust so the manual "refresh" button and daily republishes show up
  // without fighting GitHub Pages' edge cache.
  const url = `${base}data/${region.toLowerCase()}.json?t=${Date.now()}`;
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Data file for ${region} is missing (HTTP ${response.status}). Run \`npm run fetch-data\`.`);
  }
  const file: StaticSeriesFile = await response.json();
  if (!Array.isArray(file.series) || file.series.length === 0) {
    throw new Error(`Data file for ${region} contains no series`);
  }
  return file;
};
