import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { config, AppError } from '../lib/config.js';
import { parseCsv } from './csv.js';
import { SandboxEngine } from './sandbox.js';

const datasets = new Map();
const DEMO_PATH = fileURLToPath(new URL('../data/demo_sales.csv', import.meta.url));

function evict() {
  const now = Date.now();
  for (const [id, d] of datasets) if (!d.isDemo && now - d.lastUsed > config.datasetTtlMs) { d.engine.dispose(); datasets.delete(id); }
  while (datasets.size > config.maxDatasets) {
    const oldest = [...datasets.values()].filter((d) => !d.isDemo).sort((a, b) => a.lastUsed - b.lastUsed)[0];
    if (!oldest) break;
    oldest.engine.dispose(); datasets.delete(oldest.datasetId);
  }
}

export function registerDataset(parsed, { name, isDemo = false, id, source }) {
  evict();
  const datasetId = id || randomUUID();
  const d = {
    datasetId, name, isDemo, source: source || (isDemo ? 'DEMO DATA (synthetic)' : 'User upload'),
    createdAt: new Date().toISOString(), lastUsed: Date.now(),
    columns: parsed.columns, rows: parsed.rows, stats: parsed.stats, warnings: parsed.warnings,
    engine: new SandboxEngine(parsed.columns, parsed.rows),
  };
  datasets.set(datasetId, d);
  return d;
}

export function loadDemo() {
  const parsed = parseCsv(fs.readFileSync(DEMO_PATH), 'demo_sales.csv');
  return registerDataset(parsed, { name: 'demo_sales.csv (DEMO DATA)', isDemo: true, id: config.demoId });
}

export function getDataset(id) {
  let d = datasets.get(id);
  if (!d && id === config.demoId) d = loadDemo();
  if (!d) throw new AppError('dataset_not_found', 'This dataset is no longer available (the server may have restarted). Reload the demo or upload your file again.', 404);
  d.lastUsed = Date.now();
  return d;
}

export function publicDataset(d) {
  return {
    datasetId: d.datasetId, name: d.name, isDemo: d.isDemo, source: d.source, createdAt: d.createdAt,
    stats: d.stats, warnings: d.warnings,
    columns: d.columns.map(({ categories, ...c }) => c),
  };
}

export function preview(d, limit = 20) {
  const n = Math.max(1, Math.min(100, Number(limit) || 20));
  return {
    columns: d.columns.map((c) => c.name),
    rows: d.rows.slice(0, n).map((r) => Object.fromEntries(d.columns.map((c, i) => [c.name, r[i]]))),
    total: d.rows.length,
  };
}
