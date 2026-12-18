import { toIsoDate } from './csv.js';

export class PlanError extends Error {
  constructor(code, message, extra = {}) { super(message); this.code = code; this.name = 'PlanError'; Object.assign(this, extra); }
}

const IDENT = /^[a-z_][a-z0-9_]{0,63}$/;
const AGGS = ['COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'COUNT_DISTINCT'];
const OPS = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'not_in', 'contains', 'between', 'is_null', 'not_null'];
const GRANS = ['day', 'week', 'month', 'quarter', 'year'];
const CHARTS = ['bar', 'line', 'area', 'pie', 'table', 'kpi'];
const MAX = { dims: 2, metrics: 4, filters: 6, inValues: 50, limit: 500 };
const q = (id) => `"${id}"`;

function colOf(schema, name) {
  if (typeof name !== 'string' || !IDENT.test(name)) throw new PlanError('unknown_column', `"${name}" is not a valid column name.`, { column: String(name) });
  const c = schema.columns.find((x) => x.name === name);
  if (!c) throw new PlanError('unknown_column', `Unknown column "${name}".`, { column: name });
  return c;
}

function coerce(col, v) {
  if (v === null || v === undefined || v === '') throw new PlanError('bad_value', `Missing value for column "${col.name}".`);
  if (col.type === 'numeric') {
    const n = typeof v === 'number' ? v : Number(String(v).replace(/[,$₹€£%\s]/g, ''));
    if (!Number.isFinite(n)) throw new PlanError('bad_value', `"${v}" is not a number (column "${col.name}").`);
    return n;
  }
  if (col.type === 'date') {
    const s = String(v).trim();
    if (/^\d{4}$/.test(s)) return `${s}-01-01`;
    if (/^\d{4}-\d{2}$/.test(s)) return `${s}-01`;
    const iso = toIsoDate(s, 'MDY');
    if (!iso) throw new PlanError('bad_value', `"${v}" is not a valid date (column "${col.name}").`);
    return iso;
  }
  const s = String(v).trim();
  if (s.length > 200) throw new PlanError('bad_value', 'Text value too long (max 200 characters).');
  if (col.categories) {
    const hit = col.categories.find((c) => c.toLowerCase() === s.toLowerCase());
    if (!hit) throw new PlanError('unknown_value', `"${s}" is not a value in "${col.name}". Available: ${col.categories.slice(0, 12).join(', ')}.`, { column: col.name, value: s });
    return hit;
  }
  return s;
}

/** Validate an untrusted plan against the dataset schema. Returns a normalised plan or throws PlanError. */
export function validatePlan(raw, schema) {
  if (!raw || typeof raw !== 'object') throw new PlanError('invalid_plan', 'Plan must be an object.');
  const type = raw.analysis_type || 'query';
  if (!['query', 'anomaly_scan', 'overview'].includes(type)) throw new PlanError('invalid_plan', `Unsupported analysis_type "${type}".`);
  const plan = { analysis_type: type, dimensions: [], metrics: [], filters: [], columns: [], order_by: [], limit: null };
  if (type !== 'query') return plan;

  const dims = Array.isArray(raw.dimensions) ? raw.dimensions : [];
  const mets = Array.isArray(raw.metrics) ? raw.metrics : [];
  const fils = Array.isArray(raw.filters) ? raw.filters : [];
  const cols = Array.isArray(raw.columns) ? raw.columns : [];
  if (dims.length > MAX.dims) throw new PlanError('too_complex', `At most ${MAX.dims} dimensions are allowed.`);
  if (mets.length > MAX.metrics) throw new PlanError('too_complex', `At most ${MAX.metrics} metrics are allowed.`);
  if (fils.length > MAX.filters) throw new PlanError('too_complex', `At most ${MAX.filters} filters are allowed.`);

  const taken = new Set(schema.columns.map((c) => c.name));
  const alias = (base) => { let a = base.replace(/[^a-z0-9_]/g, '_').slice(0, 60), n = a, i = 2; while (taken.has(n)) n = `${a}_${i++}`; taken.add(n); return n; };

  for (const d of dims) {
    const c = colOf(schema, d?.column);
    let gran = d.date_granularity ?? d.granularity ?? null;
    if (gran === 'none' || gran === '') gran = null;
    if (gran !== null) {
      if (!GRANS.includes(gran)) throw new PlanError('invalid_plan', `Unsupported date granularity "${gran}".`);
      if (c.type !== 'date') throw new PlanError('invalid_plan', `Date granularity can only be used on date columns, not "${c.name}".`);
    }
    if (c.type === 'date' && !gran) gran = 'month';
    plan.dimensions.push({ column: c.name, granularity: gran, alias: gran ? alias(`${c.name}_${gran}`) : (taken.delete(c.name), alias(c.name)) });
  }
  for (const m of mets) {
    const agg = String(m?.agg || '').toUpperCase();
    if (!AGGS.includes(agg)) throw new PlanError('invalid_plan', `Unsupported aggregation "${m?.agg}".`);
    if (m.column === '*' || m.column === undefined || m.column === null) {
      if (agg !== 'COUNT') throw new PlanError('invalid_plan', `${agg} requires a column.`);
      plan.metrics.push({ agg, column: '*', alias: alias('row_count') });
      continue;
    }
    const c = colOf(schema, m.column);
    if ((agg === 'SUM' || agg === 'AVG') && (c.type !== 'numeric' || c.role === 'identifier')) throw new PlanError('invalid_plan', `${agg} needs a numeric measure column, but "${c.name}" is ${c.role === 'identifier' ? 'an identifier' : c.type}.`);
    if ((agg === 'MIN' || agg === 'MAX') && !['numeric', 'date'].includes(c.type)) throw new PlanError('invalid_plan', `${agg} needs a numeric or date column, but "${c.name}" is ${c.type}.`);
    const prefix = { SUM: 'total_', AVG: 'avg_', MIN: 'min_', MAX: 'max_', COUNT: 'count_', COUNT_DISTINCT: 'distinct_' }[agg];
    plan.metrics.push({ agg, column: c.name, alias: alias(prefix + c.name) });
  }
  for (const f of fils) {
    const c = colOf(schema, f?.column);
    const op = f.operator;
    if (!OPS.includes(op)) throw new PlanError('invalid_plan', `Unsupported filter operator "${op}".`);
    const flt = { column: c.name, operator: op };
    const vals = Array.isArray(f.values) ? f.values.filter((v) => v !== null && v !== '') : [];
    if (op === 'is_null' || op === 'not_null') { /* no value */ }
    else if (op === 'in' || op === 'not_in') {
      const list = vals.length ? vals : (f.value !== undefined && f.value !== null && f.value !== '' ? [f.value] : []);
      if (!list.length) throw new PlanError('bad_value', `Filter on "${c.name}" needs values.`);
      if (list.length > MAX.inValues) throw new PlanError('too_complex', `At most ${MAX.inValues} IN values.`);
      flt.values = list.map((v) => coerce(c, v));
    } else if (op === 'between') {
      const list = vals.length >= 2 ? vals : null;
      if (!list) throw new PlanError('bad_value', `BETWEEN on "${c.name}" needs two values.`);
      flt.values = [coerce(c, list[0]), coerce(c, list[1])];
    } else {
      if (op === 'contains' && c.type === 'numeric') throw new PlanError('invalid_plan', `"contains" cannot be used on numeric column "${c.name}".`);
      const v = f.value !== undefined && f.value !== null && f.value !== '' ? f.value : vals[0];
      flt.value = op === 'contains' ? String(v ?? '').slice(0, 200) : coerce(c, v);
      if (op === 'contains' && !flt.value) throw new PlanError('bad_value', 'Empty search text.');
    }
    plan.filters.push(flt);
  }
  for (const name of cols) plan.columns.push(colOf(schema, name).name);
  if (plan.columns.length > 12) throw new PlanError('too_complex', 'At most 12 columns can be listed.');

  if (!plan.metrics.length && plan.dimensions.length) plan.metrics.push({ agg: 'COUNT', column: '*', alias: alias('row_count') });
  if (!plan.metrics.length && !plan.columns.length) throw new PlanError('invalid_plan', 'The plan has no metric, dimension or column to show.');
  if (plan.columns.length && plan.metrics.length) plan.columns = []; // aggregation wins over raw listing

  const isTime = plan.dimensions.some((d) => d.granularity);
  const ob = Array.isArray(raw.order_by) ? raw.order_by : [];
  for (const o of ob) {
    const dir = String(o?.direction || 'DESC').toUpperCase();
    if (!['ASC', 'DESC'].includes(dir)) throw new PlanError('invalid_plan', `Unsupported sort direction "${o?.direction}".`);
    const idx = Number.isInteger(o.index) ? o.index : 0;
    const pools = { metric: plan.metrics, dimension: plan.dimensions, column: plan.columns };
    const pool = pools[o.target];
    if (!pool) throw new PlanError('invalid_plan', `Unsupported order_by target "${o?.target}".`);
    if (idx < 0 || idx >= pool.length) throw new PlanError('invalid_plan', 'order_by index out of range.');
    plan.order_by.push({ target: o.target, index: idx, direction: dir });
  }
  if (!plan.order_by.length) {
    if (isTime) plan.order_by.push({ target: 'dimension', index: plan.dimensions.findIndex((d) => d.granularity), direction: 'ASC' });
    else if (plan.metrics.length && plan.dimensions.length) plan.order_by.push({ target: 'metric', index: 0, direction: 'DESC' });
  }
  let limit = raw.limit;
  if (limit === null || limit === undefined) limit = isTime ? MAX.limit : plan.dimensions.length ? 50 : plan.columns.length ? 25 : 1;
  limit = Math.floor(Number(limit));
  if (!Number.isFinite(limit) || limit < 1) throw new PlanError('invalid_plan', 'limit must be at least 1.');
  plan.limit = Math.min(limit, MAX.limit);
  if (raw.chart_type && CHARTS.includes(raw.chart_type)) plan.chart_type = raw.chart_type;
  return plan;
}

const DATE_FMT = {
  day: { fmt: ['%Y-%m-%d'], expr: (c) => [`strftime(?, ${c})`] },
  week: { fmt: ['%Y-W%W'], expr: (c) => [`strftime(?, ${c})`] },
  month: { fmt: ['%Y-%m'], expr: (c) => [`strftime(?, ${c})`] },
  year: { fmt: ['%Y'], expr: (c) => [`strftime(?, ${c})`] },
};
function dimExpr(d) {
  const c = q(d.column);
  if (d.granularity === 'quarter') return { sql: `strftime(?, ${c}) || ? || ((CAST(strftime(?, ${c}) AS INTEGER) + 2) / 3)`, params: ['%Y', '-Q', '%m'] };
  if (d.granularity) return { sql: DATE_FMT[d.granularity].expr(c)[0], params: DATE_FMT[d.granularity].fmt };
  return { sql: c, params: [] };
}
function metricExpr(m) {
  const c = m.column === '*' ? '*' : q(m.column);
  switch (m.agg) {
    case 'COUNT': return `COUNT(${c})`;
    case 'COUNT_DISTINCT': return `COUNT(DISTINCT ${c})`;
    case 'SUM': case 'AVG': return `ROUND(${m.agg}(${c}), 2)`;
    default: return `${m.agg}(${c})`;
  }
}
function whereClause(filters) {
  const parts = [], params = [];
  for (const f of filters) {
    const c = q(f.column);
    switch (f.operator) {
      case 'eq': parts.push(`${c} = ?`); params.push(f.value); break;
      case 'neq': parts.push(`${c} <> ?`); params.push(f.value); break;
      case 'gt': parts.push(`${c} > ?`); params.push(f.value); break;
      case 'gte': parts.push(`${c} >= ?`); params.push(f.value); break;
      case 'lt': parts.push(`${c} < ?`); params.push(f.value); break;
      case 'lte': parts.push(`${c} <= ?`); params.push(f.value); break;
      case 'in': case 'not_in': parts.push(`${c} ${f.operator === 'in' ? 'IN' : 'NOT IN'} (${f.values.map(() => '?').join(', ')})`); params.push(...f.values); break;
      case 'contains': parts.push(`instr(lower(CAST(${c} AS TEXT)), lower(?)) > 0`); params.push(f.value); break;
      case 'between': parts.push(`${c} BETWEEN ? AND ?`); params.push(...f.values); break;
      case 'is_null': parts.push(`${c} IS NULL`); break;
      case 'not_null': parts.push(`${c} IS NOT NULL`); break;
    }
  }
  return { sql: parts.length ? `WHERE ${parts.join(' AND ')}` : '', params };
}

/** Inline bound values for display only. Never executed. */
export function inlineParams(sql, params) {
  let i = 0;
  return sql.replace(/\?/g, () => {
    const v = params[i++];
    if (typeof v === 'number') return String(v);
    return `'${String(v).replace(/'/g, "''")}'`;
  });
}

/** Build trusted SQL from a validated plan. */
export function buildSql(plan) {
  const params = [];
  const select = [];
  const group = [];
  for (const d of plan.dimensions) {
    const e = dimExpr(d);
    select.push(`${e.sql} AS ${q(d.alias)}`); params.push(...e.params); group.push(q(d.alias));
  }
  for (const m of plan.metrics) select.push(`${metricExpr(m)} AS ${q(m.alias)}`);
  for (const c of plan.columns) select.push(q(c));
  const w = whereClause(plan.filters);
  const names = { metric: plan.metrics.map((m) => m.alias), dimension: plan.dimensions.map((d) => d.alias), column: plan.columns };
  const order = plan.order_by.map((o) => `${q(names[o.target][o.index])} ${o.direction}`);
  const lines = [`SELECT ${select.join(', ')}`, 'FROM dataset'];
  if (w.sql) lines.push(w.sql);
  params.push(...w.params);
  if (group.length) lines.push(`GROUP BY ${group.join(', ')}`);
  if (order.length) lines.push(`ORDER BY ${order.join(', ')}`);
  lines.push('LIMIT ?');
  params.push(plan.limit);
  const sql = lines.join('\n');
  const displaySql = inlineParams(sql, params) + ';';
  return { sql, params, displaySql };
}

/** SQL for IQR outlier detection pieces (trusted code, validated column names). */
export function buildOutlierSql(schema, measure, showCols, bounds) {
  const m = q(colOf(schema, measure).name);
  const cols = showCols.map((c) => q(colOf(schema, c).name));
  const count = { sql: `SELECT COUNT(${m}) AS n FROM dataset WHERE ${m} IS NOT NULL`, params: [] };
  const nth = (off) => ({ sql: `SELECT ${m} AS v FROM dataset WHERE ${m} IS NOT NULL ORDER BY ${m} ASC LIMIT 1 OFFSET ?`, params: [off] });
  let outliers = null;
  if (bounds) {
    outliers = {
      sql: `SELECT ${cols.join(', ')}\nFROM dataset\nWHERE ${m} > ? OR ${m} < ?\nORDER BY ${m} DESC\nLIMIT ?`,
      params: [bounds.hi, bounds.lo, 10],
    };
  }
  for (const x of [count, outliers].filter(Boolean)) x.displaySql = inlineParams(x.sql, x.params) + ';';
  return { count, nth, outliers };
}
export function withDisplay(x) { x.displaySql = inlineParams(x.sql, x.params) + ';'; return x; }

const AGG_WORDS = { SUM: 'Add up', AVG: 'Average', COUNT: 'Count', COUNT_DISTINCT: 'Count distinct values of', MIN: 'Find the smallest', MAX: 'Find the largest' };
const OP_WORDS = { eq: 'equals', neq: 'is not', gt: 'is greater than', gte: 'is at least', lt: 'is less than', lte: 'is at most', in: 'is one of', not_in: 'is not one of', contains: 'contains', between: 'is between', is_null: 'is empty', not_null: 'is not empty' };
export function explainPlan(plan, schema) {
  const lbl = (n) => schema?.columns.find((c) => c.name === n)?.label?.toLowerCase() || n;
  const steps = ['Read every row of the dataset (read-only).'];
  for (const f of plan.filters) {
    const v = f.values ? f.values.join(' and ') : f.value ?? '';
    steps.push(`Keep only rows where ${lbl(f.column)} ${OP_WORDS[f.operator]} ${v}`.trim() + '.');
  }
  for (const d of plan.dimensions) steps.push(d.granularity ? `Group rows by ${lbl(d.column)} ${d.granularity}.` : `Group rows by ${lbl(d.column)}.`);
  for (const m of plan.metrics) steps.push(m.column === '*' ? 'Count the rows in each group.' : `${AGG_WORDS[m.agg]} ${lbl(m.column)}${m.agg === 'SUM' || m.agg === 'AVG' ? ' (rounded to 2 decimals)' : ''}.`);
  if (plan.columns.length) steps.push(`Show the columns: ${plan.columns.map(lbl).join(', ')}.`);
  for (const o of plan.order_by) {
    const n = o.target === 'metric' ? plan.metrics[o.index].alias : o.target === 'dimension' ? plan.dimensions[o.index].alias : plan.columns[o.index];
    steps.push(`Sort by ${n.replace(/_/g, ' ')}, ${o.direction === 'DESC' ? 'highest first' : 'lowest first'}.`);
  }
  steps.push(`Return at most ${plan.limit} row(s).`);
  return steps;
}
