import Papa from 'papaparse';
import { config, AppError } from '../lib/config.js';

const MISSING = new Set(['', 'na', 'n/a', 'null', 'nan', '-', 'none']);
export const isMissing = (v) => v === null || v === undefined || MISSING.has(String(v).trim().toLowerCase());

export function normalizeHeader(h) {
  let n = String(h ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (!n) n = 'column';
  if (/^[0-9]/.test(n)) n = 'c_' + n;
  return n.slice(0, 64);
}

export function parseNumber(v) {
  let s = String(v).trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1).trim(); }
  s = s.replace(/^[-+]?\s*[$₹€£]\s*/, (m) => (m.trim().startsWith('-') ? '-' : '')).replace(/%$/, '').trim();
  if (s.includes(',')) {
    if (!/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return null;
    s = s.replace(/,/g, '');
  }
  if (!/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return neg ? -n : n;
}

const pad = (n) => String(n).padStart(2, '0');
const validYmd = (y, m, d) => {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
};

// returns {kind:'ymd',iso} | {kind:'ambig', a, b, y} | null
function parseDateRaw(v) {
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/);
  if (m) return validYmd(+m[1], +m[2], +m[3]) ? { kind: 'ymd', iso: `${m[1]}-${pad(m[2])}-${pad(m[3])}` } : null;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?$/);
  if (m) return { kind: 'ambig', a: +m[1], b: +m[2], y: +m[3] };
  return null;
}
export function toIsoDate(v, order = 'MDY') {
  const r = parseDateRaw(v);
  if (!r) return null;
  if (r.kind === 'ymd') return r.iso;
  const [d, mo] = order === 'DMY' ? [r.a, r.b] : [r.b, r.a];
  return validYmd(r.y, mo, d) ? `${r.y}-${pad(mo)}-${pad(d)}` : null;
}

function detectColumn(name, raw, rowCount) {
  const nonMissing = raw.filter((v) => !isMissing(v)).map((v) => String(v).trim());
  const n = nonMissing.length;
  const distinctSet = new Set(nonMissing);
  const meta = { name, type: 'text', role: 'attribute' };
  const idLike = /(^|_)(id|code|uuid|sku)$/.test(name);
  const ratio = n ? (n >= 5 ? 0.95 : 1) : 1;
  const nums = nonMissing.map(parseNumber);
  const numOk = n > 0 && nums.filter((x) => x !== null).length / n >= ratio;
  let dateOrder = 'MDY';
  if (numOk) {
    meta.type = 'numeric';
    meta.role = idLike && distinctSet.size / Math.max(n, 1) > 0.9 ? 'identifier' : 'measure';
    return { meta, dateOrder };
  }
  const parsed = nonMissing.map(parseDateRaw);
  if (n > 0 && parsed.filter(Boolean).length / n >= ratio) {
    const amb = parsed.filter((p) => p && p.kind === 'ambig');
    if (amb.some((p) => p.a > 12)) dateOrder = 'DMY';
    else if (amb.some((p) => p.b > 12)) dateOrder = 'MDY';
    const ok = nonMissing.filter((v) => toIsoDate(v, dateOrder)).length / n;
    if (ok >= ratio) { meta.type = 'date'; meta.role = 'time'; return { meta, dateOrder }; }
  }
  if (idLike && distinctSet.size / Math.max(n, 1) > 0.9) { meta.type = distinctSet.size <= 50 ? 'categorical' : 'text'; meta.role = 'identifier'; return { meta, dateOrder }; }
  if (distinctSet.size <= 50 && n > 0) { meta.type = 'categorical'; meta.role = 'dimension'; }
  else { meta.type = 'text'; meta.role = 'attribute'; }
  return { meta, dateOrder };
}

export function parseCsv(buffer, filename = 'upload.csv') {
  if (!buffer || buffer.length === 0) throw new AppError('empty_file', 'The file is empty.');
  if (buffer.subarray(0, Math.min(buffer.length, 4096)).includes(0)) throw new AppError('invalid_csv', 'This file looks binary, not a CSV text file.');
  let text = buffer.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  if (!text.trim()) throw new AppError('empty_file', 'The file is empty.');

  const parsed = Papa.parse(text, { skipEmptyLines: 'greedy', delimiter: '' });
  const all = parsed.data;
  if (!all.length) throw new AppError('empty_file', 'The file is empty.');
  const headerRow = all[0].map((h) => String(h ?? '').trim());
  if (headerRow.length < 1 || headerRow.every((h) => !h)) throw new AppError('invalid_csv', 'Could not find a header row.');
  if (headerRow.length > config.limits.maxColumns) throw new AppError('too_many_columns', `Too many columns (${headerRow.length}). The limit is ${config.limits.maxColumns}.`);
  const body = all.slice(1);
  if (!body.length) throw new AppError('empty_dataset', 'The file only contains a header row and no data.');
  if (body.length > config.limits.maxRows) throw new AppError('too_many_rows', `Too many rows (${body.length}). The limit is ${config.limits.maxRows}.`);

  const width = headerRow.length;
  const good = body.filter((r) => r.length === width);
  const bad = body.length - good.length;
  if (bad / body.length > 0.1) throw new AppError('malformed_csv', `${bad} of ${body.length} rows have the wrong number of fields. The file looks malformed.`);
  if (!good.length) throw new AppError('empty_dataset', 'No valid data rows found.');

  const used = new Set();
  const names = headerRow.map((h) => {
    let base = normalizeHeader(h), n = base, i = 2;
    while (used.has(n)) n = `${base.slice(0, 60)}_${i++}`;
    used.add(n);
    return n;
  });

  const columns = [];
  const rows = good.map(() => new Array(width));
  names.forEach((name, c) => {
    const raw = good.map((r) => r[c]);
    const { meta, dateOrder } = detectColumn(name, raw, good.length);
    meta.label = headerRow[c] || name;
    const vals = raw.map((v) => {
      if (isMissing(v)) return null;
      const t = String(v).trim();
      if (meta.type === 'numeric') return parseNumber(t);
      if (meta.type === 'date') return toIsoDate(t, dateOrder);
      return t;
    });
    vals.forEach((v, r) => { rows[r][c] = v; });
    const present = vals.filter((v) => v !== null);
    meta.missing = vals.length - present.length;
    meta.missingPct = +((meta.missing / vals.length) * 100).toFixed(1);
    const counts = new Map();
    for (const v of present) counts.set(v, (counts.get(v) || 0) + 1);
    meta.distinct = counts.size;
    meta.sample = [...counts.keys()].slice(0, 5);
    if (meta.type === 'numeric' && present.length) {
      let mn = Infinity, mx = -Infinity, sum = 0;
      for (const v of present) { if (v < mn) mn = v; if (v > mx) mx = v; sum += v; }
      meta.min = mn; meta.max = mx; meta.mean = +(sum / present.length).toFixed(2);
    } else if (meta.type === 'date' && present.length) {
      meta.min = present.reduce((a, b) => (a < b ? a : b));
      meta.max = present.reduce((a, b) => (a > b ? a : b));
    }
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    meta.topValues = sorted.slice(0, 5).map(([value, count]) => ({ value, count }));
    if (meta.type === 'categorical') meta.categories = sorted.map(([v]) => v); // internal: real spellings
    columns.push(meta);
  });

  const seen = new Set();
  let duplicateRows = 0;
  for (const r of rows) { const k = JSON.stringify(r); if (seen.has(k)) duplicateRows++; else seen.add(k); }
  const totalMissing = rows.reduce((a, r) => a + r.filter((v) => v === null).length, 0);

  const stats = {
    rowCount: rows.length, columnCount: width, duplicateRows, malformedRowsSkipped: bad,
    missingCells: totalMissing, totalCells: rows.length * width,
  };
  const warnings = [];
  if (duplicateRows) warnings.push(`${duplicateRows} duplicate row(s) detected. They are kept and will be counted in totals.`);
  if (bad) warnings.push(`${bad} malformed row(s) were skipped.`);
  if (totalMissing) warnings.push(`${totalMissing} missing cell(s) found. Aggregations ignore missing values.`);

  return { name: filename, columns, rows, stats, warnings };
}
