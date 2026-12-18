import { config } from './config.js';

// Optional metadata-only logging. Never throws; the app works without it.
export function logAnalysis({ question, status, sql, planner, datasetName }) {
  const url = config.supabaseUrl();
  const key = config.supabaseKey();
  if (!url || !key) return;
  fetch(`${url.replace(/\/$/, '')}/rest/v1/analyses`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ question, status, sql, planner, dataset_name: datasetName }),
    signal: AbortSignal.timeout(4000),
  }).catch(() => {});
}
