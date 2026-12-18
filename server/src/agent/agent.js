import { config, AppError } from '../lib/config.js';
import { getDataset } from '../engine/store.js';
import { screenQuestion, SecurityError } from '../engine/guard.js';
import { validatePlan, buildSql, explainPlan, PlanError, buildOutlierSql, withDisplay } from '../engine/plan.js';
import { callGemini, GeminiError, geminiConfigured } from './gemini.js';
import { PLAN_SCHEMA, NARRATOR_SCHEMA, PLANNER_SYSTEM, NARRATOR_SYSTEM, plannerPrompt } from './prompts.js';
import { offlinePlan, primaryMeasure } from './offlinePlanner.js';
import { logAnalysis } from '../lib/supabase.js';
import {
  shapeResult, chooseChart, computeFacts, buildKpis, limitationsFor, evidenceFor, deterministicNarrative,
  flagSeries, collectAllowed, numbersVerified, prettyName, formatPeriod, fmt,
} from './insights.js';

const MAX_Q = 500;
const human = (c) => (c.label || c.name).toLowerCase().replace(/_/g, ' ');

/* ---------------- planning ---------------- */
async function getRawPlan(ds, question, history, errors = null) {
  if (geminiConfigured()) {
    try {
      const raw = await callGemini({ system: PLANNER_SYSTEM, prompt: plannerPrompt({ ds, question, history, errors }), schema: PLAN_SCHEMA });
      return { raw, planner: { engine: 'gemini', model: config.geminiModel(), notice: null } };
    } catch (e) {
      if (!(e instanceof GeminiError)) throw e;
      if (!config.offlineFallback()) throw new AppError('gemini_unavailable', `The AI planner is unavailable (${e.message}) and offline fallback is disabled.`, 503);
      return offline(ds, question, history, `Gemini unavailable (${e.message}). Used the offline rule-based planner instead.`);
    }
  }
  if (!config.offlineFallback()) throw new AppError('gemini_not_configured', 'No Gemini API key is configured and offline fallback is disabled.', 503);
  return offline(ds, question, history, 'No Gemini API key configured. Using the offline rule-based planner.');
}
function offline(ds, question, history, notice) {
  return { raw: offlinePlan(ds, question, history), planner: { engine: 'offline', model: null, notice } };
}

function unsupportedFor(ds, planner, err, question) {
  const cols = ds.columns.map((c) => c.name).join(', ');
  const msg = err.code === 'unknown_value' ? err.message : `This dataset has no "${err.column}" column. Available columns: ${cols}.`;
  return { status: 'unsupported', question, message: msg, planner };
}

/* ---------------- execution ---------------- */
async function execute(ds, plan, title) {
  const built = buildSql(plan);
  let r;
  try { r = await ds.engine.query(built.sql, built.params); }
  catch (e) { if (e instanceof SecurityError) throw new AppError('blocked_query', `Query blocked by the safety guard: ${e.message}`, 400); throw e; }
  return { title, sql: built.displaySql, explanation_steps: explainPlan(plan, ds), ms: r.ms, result: shapeResult(r), plan };
}
async function runRaw(ds, built, title, steps) {
  let r;
  try { r = await ds.engine.query(built.sql, built.params); }
  catch (e) { if (e instanceof SecurityError) throw new AppError('blocked_query', e.message, 400); throw e; }
  return { title, sql: built.displaySql, explanation_steps: steps, ms: r.ms, result: shapeResult(r) };
}

function followUps(ds, plan) {
  const P = primaryMeasure(ds);
  const dims = ds.columns.filter((c) => c.role === 'dimension');
  const time = ds.columns.find((c) => c.role === 'time');
  const used = new Set((plan.dimensions || []).map((d) => d.column));
  const out = [];
  const other = dims.find((d) => !used.has(d.name));
  if (other) out.push(`What about by ${human(other)}?`);
  if (time && !used.has(time.name) && P) out.push(`Compare monthly ${human(P)}`);
  out.push('Identify unusual sales patterns');
  if (P && dims[0] && !used.has(dims[0].name)) out.push(`Which ${human(dims[0])} generates the highest ${human(P)}?`);
  return [...new Set(out)].slice(0, 3);
}

/* ---------------- narration ---------------- */
async function narrate({ question, interpretation, plan, result, facts, ds, warnings }) {
  const det = deterministicNarrative(question, plan, result, facts);
  if (!geminiConfigured() || !result.rowCount) return { ...det, narrator: 'deterministic' };
  try {
    const rows = result.rows.slice(0, 30);
    const prompt = `QUESTION: ${question}\nINTERPRETATION: ${interpretation}\nFACTS: ${JSON.stringify(facts)}\nRESULT_COLUMNS: ${JSON.stringify(result.columns)}\nRESULT_ROWS: ${JSON.stringify(rows)}`;
    const out = await callGemini({ system: NARRATOR_SYSTEM, prompt, schema: NARRATOR_SCHEMA });
    const answer = String(out.answer || '').trim();
    const insights = (Array.isArray(out.insights) ? out.insights : []).map(String).filter(Boolean).slice(0, 4);
    const allowed = collectAllowed({ result, facts, question, extra: [ds.stats.rowCount] });
    if (!answer || !numbersVerified([answer, ...insights].join(' '), allowed)) {
      warnings.push('The AI explanation contained a number that could not be verified against the data, so a computed explanation is shown instead.');
      return { ...det, narrator: 'deterministic' };
    }
    return { answer, insights, narrator: 'gemini' };
  } catch {
    return { ...det, narrator: 'deterministic' };
  }
}

/* ---------------- special analyses ---------------- */
async function anomalyScan(ds) {
  const P = primaryMeasure(ds);
  const time = ds.columns.find((c) => c.role === 'time');
  if (!P) return { unsupported: 'Anomaly scan needs a numeric measure column, and this dataset has none.' };
  const queries = [], secondary = [];
  let main = null, plan = null, flagged = [];
  if (time) {
    plan = validatePlan({ analysis_type: 'query', dimensions: [{ column: time.name, date_granularity: 'month' }], metrics: [{ agg: 'SUM', column: P.name }], limit: 500 }, ds);
    main = await execute(ds, plan, 'Monthly trend');
    queries.push(main);
    const series = main.result.rows.map((r) => ({ period: r[0], value: r[1] })).filter((s) => typeof s.value === 'number');
    flagged = flagSeries(series);
  }
  // record-level IQR outliers
  const showCols = [...new Set([...ds.columns.filter((c) => c.role === 'identifier').map((c) => c.name).slice(0, 1), ...(time ? [time.name] : []), ...ds.columns.filter((c) => c.role === 'dimension').map((c) => c.name).slice(0, 4), P.name])];
  const o = buildOutlierSql(ds, P.name, showCols, null);
  const nRes = await runRaw(ds, o.count, 'Count of values', ['Count non-missing values to find quartile positions.']);
  const n = nRes.result.rows[0]?.[0] || 0;
  let outliers = null, bounds = null;
  if (n >= 8) {
    const at = async (p) => (await runRaw(ds, withDisplay(o.nth(Math.floor(p * (n - 1)))), `Quartile`, ['Read the value at the quartile position.'])).result.rows[0][0];
    const q1 = await at(0.25), q3 = await at(0.75);
    const iqr = q3 - q1;
    bounds = { lo: +(q1 - 1.5 * iqr).toFixed(2), hi: +(q3 + 1.5 * iqr).toFixed(2), q1, q3 };
    const ob = buildOutlierSql(ds, P.name, showCols, bounds);
    outliers = await runRaw(ds, ob.outliers, `Unusual individual records (${prettyName(P.name)} outside ${fmt(bounds.lo)} to ${fmt(bounds.hi)})`,
      [`Compute Q1 (${fmt(q1)}) and Q3 (${fmt(q3)}) of ${human(P)}.`, `Keep rows above Q3 + 1.5 x IQR (${fmt(bounds.hi)}) or below Q1 - 1.5 x IQR (${fmt(bounds.lo)}).`, 'Show the 10 most extreme.']);
    queries.push(outliers);
  }
  return { P, time, queries, main, plan, flagged, outliers, bounds, n };
}

async function overview(ds) {
  const P = primaryMeasure(ds);
  const time = ds.columns.find((c) => c.role === 'time');
  const dims = ds.columns.filter((c) => c.role === 'dimension').slice(0, 2);
  const sections = [];
  const head = validatePlan({ analysis_type: 'query', metrics: [{ agg: 'COUNT', column: '*' }, ...(P ? [{ agg: 'SUM', column: P.name }, { agg: 'AVG', column: P.name }] : [])], limit: 1 }, ds);
  sections.push(await execute(ds, head, 'Headline numbers'));
  if (P) for (const d of dims) {
    sections.push(await execute(ds, validatePlan({ analysis_type: 'query', dimensions: [{ column: d.name }], metrics: [{ agg: 'SUM', column: P.name }], limit: 20 }, ds), `${prettyName(P.name)} by ${human(d)}`));
  }
  if (P && time) sections.push(await execute(ds, validatePlan({ analysis_type: 'query', dimensions: [{ column: time.name, date_granularity: 'month' }], metrics: [{ agg: 'SUM', column: P.name }], limit: 500 }, ds), 'Monthly trend'));
  return { sections, P };
}

/* ---------------- main entry ---------------- */
export async function ask({ datasetId, question, history = [] }) {
  if (typeof question !== 'string' || !question.trim()) throw new AppError('invalid_question', 'Please type a question.');
  question = question.trim();
  if (question.length > MAX_Q) throw new AppError('question_too_long', `Questions are limited to ${MAX_Q} characters.`);
  const ds = getDataset(datasetId);

  const rejected = screenQuestion(question);
  if (rejected) { logAnalysis({ question, status: rejected.status, planner: 'screen', datasetName: ds.name }); return { ...rejected, question }; }

  const hist = (Array.isArray(history) ? history : []).slice(-5).filter((h) => h && typeof h.question === 'string');
  let { raw, planner } = await getRawPlan(ds, question, hist);

  if (raw.status === 'clarification_required') {
    const options = (raw.clarification_options || []).map(String).filter(Boolean).slice(0, 4);
    return { status: 'clarification_required', question, interpretation: raw.interpretation || question, clarification_question: raw.clarification_question || 'Could you clarify what you want to measure?', clarification_options: options, planner };
  }
  if (raw.status === 'unsupported') {
    return { status: 'unsupported', question, message: raw.unsupported_reason ? `${raw.unsupported_reason} Available columns: ${ds.columns.map((c) => c.name).join(', ')}.` : `I can't answer that from this dataset. Available columns: ${ds.columns.map((c) => c.name).join(', ')}.`, planner };
  }

  let plan;
  try { plan = validatePlan(raw, ds); }
  catch (e) {
    if (!(e instanceof PlanError)) throw e;
    if (e.code === 'unknown_column' || e.code === 'unknown_value') return unsupportedFor(ds, planner, e, question);
    let ok = false;
    if (planner.engine === 'gemini') {
      try {
        const retry = await getRawPlan(ds, question, hist, e.message);
        if (retry.planner.engine === 'gemini' && retry.raw.status === 'success') { plan = validatePlan(retry.raw, ds); raw = retry.raw; ok = true; }
      } catch (e2) { if (e2 instanceof PlanError && (e2.code === 'unknown_column' || e2.code === 'unknown_value')) return unsupportedFor(ds, planner, e2, question); }
    }
    if (!ok && planner.engine === 'gemini' && config.offlineFallback()) {
      try {
        const o = offline(ds, question, hist, 'The AI plan was invalid twice, so the offline rule-based planner was used.');
        if (o.raw.status === 'success') { plan = validatePlan(o.raw, ds); raw = o.raw; planner = o.planner; ok = true; }
      } catch { /* fall through */ }
    }
    if (!ok) return { status: 'unsupported', question, message: `I couldn't turn that into a safe query (${e.message}). Try rephrasing, for example: "total revenue by region".`, planner };
  }

  const warnings = [];
  const base = { question, planner, dataset: { name: ds.name, isDemo: ds.isDemo } };
  const interpretation = raw.interpretation || question;
  const suggestions = (Array.isArray(raw.follow_up_questions) ? raw.follow_up_questions.map(String).filter(Boolean) : []).slice(0, 3);

  /* ---- anomaly scan ---- */
  if (plan.analysis_type === 'anomaly_scan') {
    const a = await anomalyScan(ds);
    if (a.unsupported) return { status: 'unsupported', question, message: a.unsupported, planner };
    const { P, flagged, outliers, bounds } = a;
    const insights = [];
    for (const f of flagged) insights.push(`${formatPeriod(f.period)}: ${prettyName(P.name)} was ${fmt(f.value)} (${f.reasons.join('; ')}).`);
    if (outliers?.result.rowCount) {
      const mi = outliers.result.columns.indexOf(P.name);
      const top = outliers.result.rows[0];
      insights.push(`${outliers.result.rowCount} individual record(s) fall outside the normal range (${fmt(bounds.lo)} to ${fmt(bounds.hi)}); the largest has ${human(P)} of ${fmt(top[mi])}.`);
    }
    const answer = flagged.length || outliers?.result.rowCount
      ? `Found ${flagged.length} unusual month(s) and ${outliers?.result.rowCount || 0} unusual record(s) in ${human(P)}.${flagged[0] ? ` The most notable is ${formatPeriod(flagged[0].period)} at ${fmt(flagged[0].value)}.` : ''}`
      : `No unusual patterns were found in ${human(P)} using the z-score, month-over-month and IQR checks.`;
    const main = a.main || outliers;
    const chart = a.main ? { ...chooseChart(a.plan, main.result), title: `${prettyName(P.name)} by month`, highlight: flagged.map((f) => f.period) } : { type: 'table', x: null, y: [], title: 'Unusual records', xLabel: '', yLabel: '' };
    const kpis = [{ label: 'Unusual months', value: flagged.length, format: 'number' }, { label: 'Unusual records', value: outliers?.result.rowCount || 0, format: 'number' }];
    if (flagged[0]) kpis.push({ label: 'Most notable month', value: formatPeriod(flagged[0].period), format: 'text' });
    const resp = {
      status: 'success', ...base, interpretation, plan: a.plan || plan,
      queries: a.queries.map(({ title, sql, explanation_steps, ms }) => ({ title, sql, explanation_steps, ms })),
      result: main.result, chart, kpis, answer, insights,
      evidence: [...evidenceFor(ds, plan), 'Months are flagged when |z-score| ≥ 2 or the month-over-month change is ≥ ±50%; records use the IQR rule (beyond Q1 − 1.5·IQR or Q3 + 1.5·IQR).'],
      limitations: limitationsFor(ds, plan, main.result, [P.name]),
      follow_up_questions: suggestions.length ? suggestions : followUps(ds, plan),
      secondary: outliers && a.main ? [{ title: outliers.title, columns: outliers.result.columns, rows: outliers.result.rows, sql: outliers.sql }] : [],
      narrator: 'deterministic', warnings,
    };
    logAnalysis({ question, status: 'success', sql: resp.queries[0]?.sql, planner: planner.engine, datasetName: ds.name });
    return resp;
  }

  /* ---- overview ---- */
  if (plan.analysis_type === 'overview') {
    const { sections, P } = await overview(ds);
    const head = sections[0];
    const [cnt, sum, avg] = head.result.rows[0];
    const kpis = [{ label: 'Records', value: cnt, format: 'number' }];
    if (P) kpis.push({ label: `Total ${human(P)}`, value: sum, format: 'number' }, { label: `Average ${human(P)}`, value: avg, format: 'number' });
    const insights = [];
    for (const s of sections.slice(1)) {
      if (s.result.columns.length === 2 && s.result.rowCount > 1 && !/trend/i.test(s.title)) insights.push(`${s.title}: ${s.result.rows[0][0]} leads with ${fmt(s.result.rows[0][1])}; ${s.result.rows[s.result.rowCount - 1][0]} is lowest with ${fmt(s.result.rows[s.result.rowCount - 1][1])}.`);
      if (/trend/i.test(s.title) && s.result.rowCount > 1) {
        const f = computeFacts(s.plan, s.result, ds).metrics[0];
        insights.push(`Monthly trend: peak was ${fmt(f.max.value)} in ${formatPeriod(f.max.label)} and the lowest was ${fmt(f.min.value)} in ${formatPeriod(f.min.label)}.`);
      }
    }
    const mainSec = sections[1] || head;
    const chart = sections[1] ? chooseChart(mainSec.plan, mainSec.result) : { type: 'kpi', x: null, y: head.result.columns, title: 'Headline numbers', xLabel: '', yLabel: '' };
    const resp = {
      status: 'success', ...base, interpretation, plan,
      queries: sections.map(({ title, sql, explanation_steps, ms }) => ({ title, sql, explanation_steps, ms })),
      result: mainSec.result, chart, kpis,
      answer: `This dataset has ${fmt(cnt)} records${P ? `, with total ${human(P)} of ${fmt(sum)} (average ${fmt(avg)} per record)` : ''}.`,
      insights, evidence: evidenceFor(ds, plan), limitations: limitationsFor(ds, plan, mainSec.result, P ? [P.name] : []),
      follow_up_questions: suggestions.length ? suggestions : followUps(ds, plan),
      secondary: sections.slice(2).map((s) => ({ title: s.title, columns: s.result.columns, rows: s.result.rows, sql: s.sql })),
      narrator: 'deterministic', warnings,
    };
    logAnalysis({ question, status: 'success', sql: resp.queries[0]?.sql, planner: planner.engine, datasetName: ds.name });
    return resp;
  }

  /* ---- standard query ---- */
  const exec = await execute(ds, plan, 'Main query');
  const result = exec.result;
  const facts = computeFacts(plan, result, ds);
  const kpis = buildKpis(plan, result, facts);
  const chart = chooseChart(plan, result);
  const narr = await narrate({ question, interpretation, plan, result, facts, ds, warnings });
  const used = [...(plan.dimensions || []).map((d) => d.column), ...(plan.metrics || []).map((m) => m.column), ...(plan.filters || []).map((f) => f.column), ...(plan.columns || [])];
  const resp = {
    status: 'success', ...base, interpretation, plan,
    queries: [{ title: exec.title, sql: exec.sql, explanation_steps: exec.explanation_steps, ms: exec.ms }],
    result, chart, kpis, answer: narr.answer, insights: narr.insights,
    evidence: evidenceFor(ds, plan), limitations: limitationsFor(ds, plan, result, used),
    follow_up_questions: suggestions.length ? suggestions : followUps(ds, plan),
    secondary: [], narrator: narr.narrator, warnings,
  };
  logAnalysis({ question, status: 'success', sql: exec.sql, planner: planner.engine, datasetName: ds.name });
  return resp;
}
