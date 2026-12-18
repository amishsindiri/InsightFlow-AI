// Offline rule-based planner: used ONLY when Gemini is unavailable. Same plan shape, same validator.

const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const TIME_WORDS = /\b(month|monthly|months|week|weekly|weeks|year|yearly|annual|annually|quarter|quarterly|quarters|day|daily|days|date|dates|time|trend|trends|over time)\b/;
const PERF = /\b(perform|performs|performing|performance|performed|best|worst|better|doing|good|bad|well)\b/;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const human = (c) => (c.label || c.name).toLowerCase().replace(/_/g, ' ');
const singular = (w) => w.replace(/ies$/, 'y').replace(/(ss)$/, '$1').replace(/s$/, '');

export function primaryMeasure(ds) {
  const ms = ds.columns.filter((c) => c.role === 'measure');
  return ms.find((c) => /revenue|sales|amount|total|income|value/.test(c.name)) || ms[0] || null;
}

export function suggestQuestions(ds) {
  const P = primaryMeasure(ds);
  const dims = ds.columns.filter((c) => c.role === 'dimension');
  const time = ds.columns.find((c) => c.role === 'time');
  const out = [];
  if (P && dims[0]) out.push(`Which ${human(dims[0])} generates the highest ${human(P)}?`);
  if (P && dims[1]) out.push(`What about by ${human(dims[1])}?`.replace('What about by', `Show ${human(P)} by`).replace('?', ''));
  if (P && time) out.push(`Compare monthly ${human(P)}`);
  if (P) out.push(`What is the total ${human(P)}?`);
  if (P && dims[0]) out.push(`Identify unusual sales patterns`);
  out.push('Give me an overview of this data');
  return out.slice(0, 6);
}

function matchCols(q, cols) {
  const hits = [];
  for (const c of cols) {
    const names = new Set([c.name.replace(/_/g, ' '), (c.label || '').toLowerCase()].filter(Boolean));
    let pos = -1;
    for (const n of names) {
      const base = esc(singular(n));
      const m = new RegExp(`\\b${base}(s|es)?\\b`).exec(q);
      if (m && (pos < 0 || m.index < pos)) pos = m.index;
    }
    if (pos >= 0) hits.push({ col: c, pos });
  }
  return hits.sort((a, b) => a.pos - b.pos).map((h) => h.col);
}

function synonymMeasure(q, ds) {
  const ms = ds.columns.filter((c) => c.role === 'measure');
  const find = (re) => ms.find((c) => re.test(c.name));
  const rules = [
    [/\b(revenue|revenues|sales|income|turnover|earned|earnings)\b/, /revenue|sales|income|amount|total/],
    [/\b(profit|profits|margin|margins|loss|losses|losing)\b/, /profit|margin/],
    [/\b(units|quantity|quantities|volume|sold|selling|sells|qty)\b/, /quantity|units|qty|volume/],
    [/\b(price|prices|cost|costs|priced)\b/, /price|cost/],
  ];
  const out = [];
  for (const [qr, cr] of rules) { const m = qr.exec(q); const c = m && find(cr); if (c && !out.find((x) => x.col === c)) out.push({ col: c, pos: m.index }); }
  return out.sort((a, b) => a.pos - b.pos).map((x) => x.col);
}

const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const p2 = (n) => String(n).padStart(2, '0');

export function offlinePlan(ds, question, history = []) {
  const q = ' ' + question.toLowerCase().replace(/\s+/g, ' ').trim() + ' ';
  const cols = ds.columns;
  const timeCol = cols.find((c) => c.role === 'time');
  const catCols = cols.filter((c) => (c.role === 'dimension' || c.role === 'attribute') && c.type !== 'numeric');
  const plan = { status: 'success', interpretation: '', analysis_type: 'query', dimensions: [], metrics: [], filters: [], columns: [], order_by: [], limit: null, chart_type: undefined, follow_up_questions: [] };
  const P = primaryMeasure(ds);

  if (/\b(unusual|anomal\w*|outliers?|spikes?|abnormal|strange|irregular|odd|suspicious|unexpected)\b/.test(q)) {
    return { ...plan, analysis_type: 'anomaly_scan', interpretation: `Scan ${P ? human(P) : 'the data'} for unusual months and unusual individual records.` };
  }
  if (/\b(overview|summar(y|ize|ise)|describe (the |this )?(data|dataset)|tell me about|what('s| is) in (the|this)|key (metrics|insights)|insights?)\b/.test(q)) {
    return { ...plan, analysis_type: 'overview', interpretation: 'Give a high-level overview of the dataset: headline numbers, breakdowns and trend.' };
  }

  // measures
  let measures = [...synonymMeasure(q, ds), ...matchCols(q, cols.filter((c) => c.role === 'measure'))];
  measures = measures.filter((c, i) => measures.indexOf(c) === i);
  // dims (explicit)
  let dimCols = matchCols(q, catCols.filter((c) => !measures.includes(c)));

  // unknown "by X"
  const by = /\b(?:by|per|across|for each|in each|each)\s+(?:the\s+)?([a-z][a-z_]*)/.exec(q);
  if (by) {
    const w = by[1];
    const known = TIME_WORDS.test(` ${w} `) || cols.some((c) => [c.name, (c.label || '').toLowerCase().replace(/ /g, '_')].some((n) => n === w || singular(n) === singular(w) || n.split('_').includes(w) || n.split('_').map(singular).includes(singular(w))));
    const skip = new Set(['the', 'a', 'an', 'all', 'my', 'our', 'this', 'that', 'it', 'one', 'both', 'highest', 'lowest', 'top', 'best']);
    if (!known && !skip.has(w) && !synonymMeasure(` ${w} `, ds).length) {
      return { ...plan, status: 'unsupported', interpretation: question, unsupported_reason: `This dataset has no "${w}" column.` };
    }
  }

  const wantsTime = TIME_WORDS.test(q) && timeCol;
  const hasPerf = PERF.test(q);
  const isCount = /\b(how many|number of|count of|count|counts)\b/.test(q);
  const isAvg = /\b(average|avg|mean)\b/.test(q);
  const FOLLOW = /^\s*(what|how) about\b|^\s*and\b|^\s*now\b|^\s*same\b|^\s*also\b|^\s*instead\b|^\s*only\b|^\s*what if\b|^\s*by\b/.test(q);
  const prev = [...history].reverse().find((h) => h?.plan?.metrics?.length);
  const inherit = prev && !measures.length && !isCount && (FOLLOW || (!hasPerf && q.trim().split(' ').length <= 6));

  if (!measures.length && !isCount && !inherit && hasPerf) {
    const dim = dimCols[0] || catCols.find((c) => c.role === 'dimension');
    if (dim) {
      const ms = cols.filter((c) => c.role === 'measure').slice(0, 3);
      return { ...plan, status: 'clarification_required', interpretation: question,
        clarification_question: `How should I measure which ${human(dim)} performs best?`,
        clarification_options: ms.map((m) => `Which ${human(dim)} has the highest total ${human(m)}?`).concat(`Which ${human(dim)} has the most records?`).slice(0, 4) };
    }
  }

  // metrics
  if (isCount && !measures.length) plan.metrics.push({ agg: 'COUNT', column: '*' });
  else if (measures.length) {
    for (const m of measures.slice(0, 3)) plan.metrics.push({ agg: isAvg ? 'AVG' : 'SUM', column: m.name });
  } else if (inherit) {
    plan.metrics = prev.plan.metrics.map((m) => ({ agg: m.agg, column: m.column }));
    plan.filters = (prev.plan.filters || []).map((f) => ({ ...f }));
  } else if (P && (dimCols.length || wantsTime || /\b(total|sum|overall|how much|all)\b/.test(q))) {
    plan.metrics.push({ agg: isAvg ? 'AVG' : 'SUM', column: P.name });
  }

  // dimensions
  for (const d of dimCols.slice(0, 2)) plan.dimensions.push({ column: d.name, date_granularity: 'none' });
  let gran = null;
  if (wantsTime) {
    gran = /\b(daily|day|days)\b/.test(q) ? 'day' : /\b(weekly|week|weeks)\b/.test(q) ? 'week' : /\b(quarterly|quarter|quarters)\b/.test(q) ? 'quarter' : /\b(yearly|annual|annually|year|years)\b/.test(q) && !/\b(in|during|for) (19|20)\d{2}\b/.test(q) ? 'year' : 'month';
    if (/\bover time|trend\b/.test(q) && !/(daily|weekly|quarterly|yearly)/.test(q)) gran = 'month';
    plan.dimensions.unshift({ column: timeCol.name, date_granularity: gran });
    plan.dimensions = plan.dimensions.slice(0, 2);
  }
  if (inherit && !plan.dimensions.length) plan.dimensions = (prev.plan.dimensions || []).map((d) => ({ column: d.column, date_granularity: d.granularity || 'none' }));

  // nothing understood
  if (!plan.metrics.length && !plan.dimensions.length) {
    return { ...plan, status: 'clarification_required', interpretation: question,
      clarification_question: 'I could not tell what you want to measure. Which of these did you mean?',
      clarification_options: suggestQuestions(ds).slice(0, 4) };
  }
  if (!plan.metrics.length) plan.metrics.push({ agg: 'COUNT', column: '*' });

  // filters from category values mentioned
  const dimNames = new Set(plan.dimensions.map((d) => d.column));
  for (const c of cols.filter((x) => x.categories)) {
    const found = c.categories.filter((v) => new RegExp(`(^|[^a-z0-9])${esc(v.toLowerCase())}([^a-z0-9]|$)`).test(q) && v.length > 1);
    if (!found.length) continue;
    if (plan.filters.some((f) => f.column === c.name)) continue;
    plan.filters.push(found.length === 1 ? { column: c.name, operator: 'eq', value: found[0] } : { column: c.name, operator: 'in', values: found });
    void dimNames;
  }
  // time filters
  if (timeCol && !plan.filters.some((f) => f.column === timeCol.name)) {
    const mon = MONTHS.findIndex((m) => new RegExp(`\\b${m}\\b`).test(q));
    const yr = /\b(19\d{2}|20\d{2})\b/.exec(q);
    if (yr) {
      const y = +yr[1];
      if (mon >= 0) plan.filters.push({ column: timeCol.name, operator: 'between', values: [`${y}-${p2(mon + 1)}-01`, `${y}-${p2(mon + 1)}-${lastDay(y, mon + 1)}`] });
      else plan.filters.push({ column: timeCol.name, operator: 'between', values: [`${y}-01-01`, `${y}-12-31`] });
    }
  }
  // numeric threshold
  const th = /\b(more than|greater than|above|over|at least|under|below|less than|fewer than)\s+\$?(\d[\d,]*\.?\d*)/.exec(q);
  if (th && (measures[0] || P)) {
    const op = /more|greater|above|over/.test(th[1]) ? 'gt' : /at least/.test(th[1]) ? 'gte' : 'lt';
    plan.filters.push({ column: (measures[0] || P).name, operator: op, value: th[2].replace(/,/g, '') });
  }

  // ordering and limit
  const low = /\b(lowest|least|worst|bottom|smallest|fewest|minimum|min)\b/.test(q);
  const high = /\b(highest|most|best|top|largest|biggest|maximum|max|greatest)\b/.test(q);
  const topN = /\b(?:top|bottom|first|best|worst)\s+(\d+)\b/.exec(q) || /\b(\d+)\s+(?:highest|lowest|best|worst|top|bottom)\b/.exec(q);
  const timeDim = plan.dimensions.findIndex((d) => d.date_granularity && d.date_granularity !== 'none');
  if (timeDim < 0 && plan.dimensions.length && (low || high)) {
    plan.order_by.push({ target: 'metric', index: 0, direction: low ? 'ASC' : 'DESC' });
    if (topN) plan.limit = Math.min(+topN[1], 500);
    else if (/^\s*(which|what is the|what's the|who)\b/.test(q) && plan.dimensions.length === 1) plan.limit = 1;
    else plan.limit = 5;
  }
  if (!plan.dimensions.length && plan.metrics.length) plan.limit = 1;
  if (isCount && plan.metrics[0].column === '*' && !plan.dimensions.length) plan.limit = 1;

  const mDesc = plan.metrics.map((m) => (m.column === '*' ? 'number of records' : `${m.agg === 'AVG' ? 'average' : 'total'} ${human(cols.find((c) => c.name === m.column) || { name: m.column })}`)).join(' and ');
  const dDesc = plan.dimensions.map((d) => (d.date_granularity && d.date_granularity !== 'none' ? d.date_granularity : human(cols.find((c) => c.name === d.column)))).join(' and ');
  plan.interpretation = `${mDesc.charAt(0).toUpperCase() + mDesc.slice(1)}${dDesc ? ` by ${dDesc}` : ''}${plan.filters.length ? ' (filtered)' : ''}${plan.order_by.length ? `, ${low ? 'lowest' : 'highest'} first` : ''}${plan.limit && plan.dimensions.length ? `, top ${plan.limit}` : ''}.`;
  if (timeDim >= 0) plan.chart_type = 'line';
  return plan;
}
