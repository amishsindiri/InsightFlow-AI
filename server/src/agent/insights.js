// Deterministic numbers: everything shown to the user is computed here from executed query results.

export const fmt = (n) => {
  if (typeof n !== 'number' || !Number.isFinite(n)) return String(n ?? '');
  return n.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });
};
export const prettyName = (s) => { const t = String(s).replace(/_/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
const lower = (s) => prettyName(s).toLowerCase();
const pct = (a, b) => (b ? +(((a - b) / Math.abs(b)) * 100).toFixed(1) : null);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

export function formatPeriod(p) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(p));
  if (m) return `${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m[2] - 1]} ${m[1]}`;
  return String(p);
}

export function shapeResult(r) { return { columns: r.columns, rows: r.rows, rowCount: r.rows.length, truncated: !!r.truncated }; }

export function chooseChart(plan, result) {
  const cols = result.columns;
  const dims = plan.dimensions || [], mets = plan.metrics || [];
  if (plan.columns?.length || !mets.length) return { type: 'table', x: null, y: [], title: 'Matching rows', xLabel: '', yLabel: '' };
  const yCols = mets.map((m) => m.alias).filter((a) => cols.includes(a));
  const yLabel = yCols.length === 1 ? prettyName(yCols[0]) : 'Value';
  if (!dims.length) return { type: result.rowCount === 1 ? 'kpi' : 'table', x: null, y: yCols, title: yCols.map(prettyName).join(' and '), xLabel: '', yLabel };
  const timeIdx = dims.findIndex((d) => d.granularity);
  const x = dims[timeIdx >= 0 ? timeIdx : 0].alias;
  const series = dims.length === 2 ? dims[timeIdx === 0 ? 1 : 0].alias : undefined;
  let type = timeIdx >= 0 ? 'line' : 'bar';
  if (plan.chart_type && ['bar', 'line', 'area', 'pie', 'table'].includes(plan.chart_type)) {
    if (!(plan.chart_type === 'pie' && (timeIdx >= 0 || series))) type = plan.chart_type;
  }
  if (dims.length === 2 && timeIdx < 0) type = 'table';
  if (result.rowCount === 0) type = 'table';
  const dimLabel = prettyName(x);
  return { type, x, y: series ? [yCols[0]] : yCols, ...(series ? { series } : {}), title: `${yCols.map(prettyName).join(' and ')} by ${lower(x)}${series ? ` and ${lower(series)}` : ''}`, xLabel: dimLabel, yLabel };
}

function col(result, name) { const i = result.columns.indexOf(name); return i < 0 ? [] : result.rows.map((r) => r[i]); }

export function computeFacts(plan, result, ds) {
  const f = { rowCount: result.rowCount, truncated: result.truncated, datasetRows: ds.stats.rowCount, metrics: [] };
  const dims = plan.dimensions || [];
  const labelCol = dims.length ? dims[0].alias : null;
  f.labelColumn = labelCol;
  f.isTimeSeries = dims.some((d) => d.granularity);
  const labels = labelCol ? col(result, labelCol).map((v) => (v === null || v === undefined ? '(missing)' : v)) : [];
  for (const m of plan.metrics || []) {
    const vals = col(result, m.alias);
    const nums = vals.filter(isNum);
    if (!nums.length) continue;
    const total = +nums.reduce((a, b) => a + b, 0).toFixed(2);
    let mx = 0, mn = 0;
    nums.forEach((v, i) => { if (v > nums[mx]) mx = i; if (v < nums[mn]) mn = i; });
    const entry = { name: m.alias, agg: m.agg, additive: m.agg === 'SUM' || m.agg === 'COUNT', total, mean: +(total / nums.length).toFixed(2),
      max: { label: labels[vals.indexOf(nums[mx])] ?? null, value: nums[mx] }, min: { label: labels[vals.indexOf(nums[mn])] ?? null, value: nums[mn] },
      first: { label: labels[0] ?? null, value: vals[0] }, last: { label: labels[vals.length - 1] ?? null, value: vals[vals.length - 1] } };
    if (entry.additive && total) { entry.topSharePct = +((nums[mx] / total) * 100).toFixed(1); entry.firstSharePct = isNum(vals[0]) ? +((vals[0] / total) * 100).toFixed(1) : null; }
    if (f.isTimeSeries && dims.length === 1 && nums.length >= 2) {
      entry.changePct = pct(vals[vals.length - 1], vals[0]);
      let big = null;
      for (let i = 1; i < vals.length; i++) { const c = pct(vals[i], vals[i - 1]); if (c !== null && (!big || Math.abs(c) > Math.abs(big.pct))) big = { from: labels[i - 1], to: labels[i], pct: c }; }
      entry.biggestMove = big;
    }
    f.metrics.push(entry);
  }
  return f;
}

export function buildKpis(plan, result, facts) {
  const kpis = [];
  const dims = plan.dimensions || [];
  const m0 = facts.metrics[0];
  if (!m0) return kpis;
  const nameOf = (m) => prettyName(m.name);
  if (!dims.length) {
    for (const m of facts.metrics) kpis.push({ label: nameOf(m), value: m.first.value, format: 'number' });
    return kpis;
  }
  if (facts.isTimeSeries && dims.length === 1) {
    kpis.push({ label: 'Peak period', value: formatPeriod(m0.max.label), format: 'text' });
    kpis.push({ label: `${nameOf(m0)} at peak`, value: m0.max.value, format: 'number' });
    if (m0.changePct !== null && m0.changePct !== undefined) kpis.push({ label: `Change ${formatPeriod(m0.first.label)} → ${formatPeriod(m0.last.label)}`, value: m0.changePct, format: 'percent' });
    return kpis;
  }
  const topLabel = m0.first.label ?? m0.max.label;
  const ordered = plan.order_by?.[0]?.target === 'metric' && plan.order_by[0].direction === 'ASC' ? 'Lowest' : 'Top';
  kpis.push({ label: `${ordered} ${lower(dims[0].column)}`, value: String(topLabel), format: 'text' });
  kpis.push({ label: `${nameOf(m0)} · ${topLabel}`, value: m0.first.value, format: 'number' });
  if (facts.rowCount > 1 && m0.additive && !facts.truncated && facts.rowCount < plan.limit) kpis.push({ label: `Total ${lower(m0.name).replace(/^total /, '')}`, value: m0.total, format: 'number' });
  if (facts.rowCount > 1) kpis.push({ label: `${prettyName(dims[0].column)} shown`, value: facts.rowCount, format: 'number' });
  return kpis;
}

export function limitationsFor(ds, plan, result, usedColumns = []) {
  const out = [];
  if (ds.isDemo) out.push('This is DEMO DATA (synthetic); the numbers are not real business results.');
  if (ds.stats.duplicateRows) out.push(`${ds.stats.duplicateRows} duplicate row(s) exist in the dataset and are included in the totals.`);
  const miss = ds.columns.filter((c) => usedColumns.includes(c.name) && c.missing > 0);
  for (const c of miss) out.push(`"${c.label || c.name}" has ${c.missing} missing value(s); they are ignored in calculations.`);
  if (result.truncated) out.push(`Results were truncated to the first ${result.rowCount} rows.`);
  if (plan.limit && result.rowCount >= plan.limit && plan.dimensions?.length && plan.limit < 500) out.push(`Only the top ${plan.limit} row(s) are shown.`);
  if (plan.filters?.length) out.push('A filter was applied, so numbers describe only the matching rows.');
  out.push('Results show patterns in the data only; they do not explain causes.');
  return out;
}

export function evidenceFor(ds, plan) {
  const src = ds.isDemo ? 'DEMO DATA (synthetic)' : `"${ds.name}"`;
  return [`Calculated by an executed read-only SQL query over ${fmt(ds.stats.rowCount)} rows of ${src}.`];
}

export function deterministicNarrative(question, plan, result, facts) {
  const ins = [];
  const dims = plan.dimensions || [];
  const m0 = facts.metrics[0];
  if (!result.rowCount) return { answer: 'No rows matched this question. Try removing a filter or checking the spelling of a value.', insights: [] };
  if (!m0) {
    return { answer: `Showing ${fmt(result.rowCount)} matching row(s).`, insights: [] };
  }
  const n = prettyName(m0.name).toLowerCase();
  let answer;
  if (!dims.length) {
    answer = facts.metrics.map((m) => `The ${prettyName(m.name).toLowerCase()} is ${fmt(m.first.value)}`).join(', and ') + '.';
  } else if (facts.isTimeSeries && dims.length === 1) {
    answer = `${prettyName(m0.name)} went from ${fmt(m0.first.value)} in ${formatPeriod(m0.first.label)} to ${fmt(m0.last.value)} in ${formatPeriod(m0.last.label)}${m0.changePct !== null && m0.changePct !== undefined ? ` (${m0.changePct > 0 ? '+' : ''}${m0.changePct}%)` : ''}.`;
    ins.push(`The highest ${n} was ${fmt(m0.max.value)} in ${formatPeriod(m0.max.label)}.`);
    ins.push(`The lowest ${n} was ${fmt(m0.min.value)} in ${formatPeriod(m0.min.label)}.`);
    if (m0.biggestMove) ins.push(`The largest period-to-period move was ${m0.biggestMove.pct > 0 ? '+' : ''}${m0.biggestMove.pct}% from ${formatPeriod(m0.biggestMove.from)} to ${formatPeriod(m0.biggestMove.to)}.`);
  } else {
    const asc = plan.order_by?.[0]?.target === 'metric' && plan.order_by[0].direction === 'ASC';
    const lead = m0.first;
    answer = `${lead.label} ${asc ? 'has the lowest' : 'has the highest'} ${n} at ${fmt(lead.value)}${m0.firstSharePct && facts.rowCount > 1 && m0.additive ? `, ${m0.firstSharePct}% of the total across the ${facts.rowCount} rows shown` : ''}.`;
    if (facts.rowCount > 1) {
      ins.push(`${m0.max.label} is highest at ${fmt(m0.max.value)}; ${m0.min.label} is lowest at ${fmt(m0.min.value)}.`);
      if (m0.additive) ins.push(`Together the ${facts.rowCount} rows shown add up to ${fmt(m0.total)}.`);
      if (m0.min.value > 0) ins.push(`The top row is ${+(m0.max.value / m0.min.value).toFixed(1)}x the lowest row.`);
    }
  }
  return { answer, insights: ins };
}

/* ---------- anomaly helpers ---------- */
export function flagSeries(series) {
  if (series.length < 3) return [];
  const vals = series.map((s) => s.value);
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length) || 0;
  const out = [];
  series.forEach((s, i) => {
    const z = sd ? (s.value - mean) / sd : 0;
    const mom = i > 0 && series[i - 1].value ? pct(s.value, series[i - 1].value) : null;
    const reasons = [];
    if (Math.abs(z) >= 2) reasons.push(`z-score ${z.toFixed(1)}`);
    if (mom !== null && Math.abs(mom) >= 50) reasons.push(`${mom > 0 ? '+' : ''}${mom}% vs previous month`);
    if (reasons.length) out.push({ period: s.period, value: s.value, z: +z.toFixed(2), mom, direction: s.value >= mean ? 'high' : 'low', reasons });
  });
  // strongest signal first: z-score flags before pure month-over-month flags
  return out.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
}

/* ---------- number verification ---------- */
export function extractNumbers(text) {
  const out = [];
  const re = /(\d[\d,]*\.?\d*)\s*(%|[kKmMbB]\b)?/g;
  let m;
  while ((m = re.exec(String(text)))) {
    let raw = m[1].replace(/,$/, '');
    const v = Number(raw.replace(/,/g, ''));
    if (!Number.isFinite(v)) continue;
    const suf = (m[2] || '').toLowerCase();
    out.push({ value: suf === 'k' ? v * 1e3 : suf === 'm' ? v * 1e6 : suf === 'b' ? v * 1e9 : v, abbreviated: ['k', 'm', 'b'].includes(suf), raw: v });
  }
  return out;
}

export function collectAllowed({ result, facts, question, extra = [] }) {
  const set = new Set();
  const add = (n) => { if (typeof n === 'number' && Number.isFinite(n)) { set.add(n); set.add(Math.abs(n)); } };
  const walk = (o) => { if (typeof o === 'number') add(o); else if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') Object.values(o).forEach(walk); else if (typeof o === 'string') extractNumbers(o).forEach((x) => add(x.raw)); };
  walk(facts); walk(result.rows); walk(extra); extractNumbers(question || '').forEach((x) => add(x.raw));
  add(result.rowCount);
  return set;
}

export function numbersVerified(text, allowed) {
  for (const { value, abbreviated, raw } of extractNumbers(text)) {
    if (Number.isInteger(raw) && raw >= 0 && raw <= 10) continue;
    if (Number.isInteger(raw) && raw >= 1900 && raw <= 2100) continue;
    let ok = false;
    for (const a of allowed) {
      const tol = abbreviated ? Math.abs(a) * 0.06 + 1 : Math.max(0.011, Math.abs(a) * 0.002);
      if (Math.abs(a - value) <= tol || Math.abs(a - raw) <= Math.max(0.011, Math.abs(a) * 0.002)) { ok = true; break; }
    }
    if (!ok) return false;
  }
  return true;
}
