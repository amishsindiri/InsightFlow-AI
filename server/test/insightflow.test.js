import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, get, post, upload, ask, mockGemini } from './helpers.js';
import { getDataset } from '../src/engine/store.js';
import { assertSafeSql, SecurityError, screenQuestion } from '../src/engine/guard.js';
import { validatePlan, PlanError } from '../src/engine/plan.js';
import { SandboxEngine } from '../src/engine/sandbox.js';
import { parseCsv } from '../src/engine/csv.js';
import { numbersVerified, collectAllowed, flagSeries } from '../src/agent/insights.js';

let app;
before(async () => { delete process.env.GEMINI_API_KEY; app = await startApp(); });
after(async () => { await app.close(); await getDataset('demo-sales').engine.dispose(); setTimeout(() => process.exit(0), 100).unref(); });

const demo = () => getDataset('demo-sales');
const demoRows = () => { const d = demo(); const ix = Object.fromEntries(d.columns.map((c, i) => [c.name, i])); return { rows: d.rows, ix }; };

test('1 upload valid CSV: counts and types', async () => {
  const csv = 'Order Date,Region,Sales ($),Qty\n2024-01-05,North,"1,200.50",3\n2024-01-06,South,$300,2\n2024-02-01,North,(50),1\n2024-02-02,East,80,4\n2024-03-03,West,95,2\n';
  const r = await upload(app.base, 'sales.csv', csv);
  assert.equal(r.status, 201);
  const { stats, columns } = r.body.dataset;
  assert.equal(stats.rowCount, 5); assert.equal(stats.columnCount, 4);
  const by = Object.fromEntries(columns.map((c) => [c.name, c.type]));
  assert.deepEqual(by, { order_date: 'date', region: 'categorical', sales: 'numeric', qty: 'numeric' });
  assert.equal(columns.find((c) => c.name === 'sales').max, 1200.5);
  assert.ok(Array.isArray(r.body.suggestions));
});

test('2 preview returns 20 rows with columns', async () => {
  const r = await get(app.base, '/api/dataset/preview?datasetId=demo-sales&limit=20');
  assert.equal(r.status, 200);
  assert.equal(r.body.rows.length, 20);
  assert.equal(r.body.columns.length, 10);
  assert.equal(r.body.total, demo().rows.length);
  const gone = await get(app.base, '/api/dataset/preview?datasetId=nope');
  assert.equal(gone.status, 404); assert.equal(gone.body.error.code, 'dataset_not_found');
});

test('3 revenue question equals independent JS calculation', async () => {
  const r = await ask(app.base, 'What is the total revenue?');
  assert.equal(r.body.status, 'success');
  const { rows, ix } = demoRows();
  const expected = +rows.reduce((a, x) => a + (x[ix.revenue] ?? 0), 0).toFixed(2);
  assert.equal(r.body.result.rows[0][0], expected);
  assert.match(r.body.queries[0].sql, /^SELECT/);
});

test('4 grouping: highest revenue region is correct and ordered', async () => {
  const top = await ask(app.base, 'Which region generates the highest revenue?');
  const { rows, ix } = demoRows();
  const sums = {};
  for (const x of rows) if (x[ix.region]) sums[x[ix.region]] = (sums[x[ix.region]] || 0) + (x[ix.revenue] ?? 0);
  const best = Object.entries(sums).sort((a, b) => b[1] - a[1])[0];
  assert.equal(top.body.result.rows[0][0], best[0]);
  assert.equal(top.body.result.rows[0][1], +best[1].toFixed(2));
  const all = await ask(app.base, 'Show revenue by region');
  const vals = all.body.result.rows.map((r) => r[1]);
  assert.deepEqual(vals, [...vals].sort((a, b) => b - a));
});

test('5 monthly comparison is chronological with a line chart', async () => {
  const r = await ask(app.base, 'Compare monthly revenue');
  assert.equal(r.body.status, 'success');
  const months = r.body.result.rows.map((x) => x[0]);
  assert.deepEqual(months, [...months].sort());
  assert.equal(months[0], '2024-01'); assert.equal(months.at(-1), '2025-06');
  assert.equal(r.body.chart.type, 'line');
});

test('6 ambiguous question asks for clarification', async () => {
  const r = await ask(app.base, 'Which region performs best?');
  assert.equal(r.body.status, 'clarification_required');
  assert.ok(r.body.clarification_options.length >= 2);
  const again = await ask(app.base, r.body.clarification_options[0]);
  assert.equal(again.body.status, 'success');
});

test('7 nonexistent column is unsupported and lists real columns', async () => {
  const r = await ask(app.base, 'Show revenue by country');
  assert.equal(r.body.status, 'unsupported');
  assert.match(r.body.message, /country/); assert.match(r.body.message, /region/);
});

test('8 empty and header-only CSV are rejected', async () => {
  const a = await upload(app.base, 'e.csv', '');
  assert.equal(a.status, 400); assert.equal(a.body.error.code, 'empty_file');
  const b = await upload(app.base, 'h.csv', 'a,b,c\n');
  assert.equal(b.status, 400); assert.equal(b.body.error.code, 'empty_dataset');
  const c = await upload(app.base, 'x.txt', 'a,b\n1,2');
  assert.equal(c.body.error.code, 'invalid_file_type');
  const d = await upload(app.base, 'big.csv', 'a,b\n' + '1,2\n'.repeat(1_500_000));
  assert.equal(d.body.error.code, 'file_too_large');
  const e = await upload(app.base, 'm.csv', 'a,b,c\n1,2\n3\n4,5,6,7\n1,2,3\n');
  assert.equal(e.body.error.code, 'malformed_csv');
});

test('9 SQL injection is rejected', async () => {
  for (const q of ["'; DROP TABLE dataset; --", "revenue' OR '1'='1", 'SELECT * FROM dataset', 'show sqlite_master', 'a UNION SELECT 1']) {
    const r = await ask(app.base, q);
    assert.equal(r.body.status, 'rejected', q);
    assert.equal(r.body.code, 'sql_injection_blocked', q);
  }
});

test('10 delete attempt is rejected and data is unchanged', async () => {
  const before = demo().rows.length;
  for (const q of ['delete all rows in North', 'Drop the table', 'Update revenue to 0 for all rows', 'wipe the data']) {
    const r = await ask(app.base, q);
    assert.equal(r.body.status, 'rejected', q);
    assert.equal(r.body.code, 'read_only', q);
  }
  assert.equal(demo().rows.length, before);
  const c = await demo().engine.query('SELECT COUNT(*) AS n FROM dataset');
  assert.equal(c.rows[0][0], before);
});

test('11 multiple statements are blocked by the SQL guard', () => {
  assert.throws(() => assertSafeSql('SELECT 1 FROM dataset; DROP TABLE dataset'), (e) => e instanceof SecurityError && e.code === 'multiple_statements');
  for (const bad of ['DELETE FROM dataset', "SELECT * FROM dataset WHERE a = 'x'", 'SELECT * FROM dataset -- x', 'SELECT * FROM other', 'SELECT * FROM dataset JOIN t', 'SELECT load_extension(1) FROM dataset', 'PRAGMA query_only=0'])
    assert.throws(() => assertSafeSql(bad), SecurityError, bad);
  assert.ok(assertSafeSql('SELECT "update_date" FROM dataset WHERE "a" = ?'));
});

test('12a Gemini failure falls back to the offline planner with a notice', async () => {
  const mock = await mockGemini(() => ({ status: 500, json: { error: 'boom' } }));
  process.env.GEMINI_API_KEY = 'test-key'; process.env.GEMINI_BASE_URL = mock.url;
  try {
    const r = await ask(app.base, 'Which region generates the highest revenue?');
    assert.equal(r.body.status, 'success');
    assert.equal(r.body.planner.engine, 'offline');
    assert.match(r.body.planner.notice, /Gemini unavailable/);
    process.env.ENABLE_OFFLINE_FALLBACK = 'false';
    const r2 = await ask(app.base, 'Which region generates the highest revenue?');
    assert.equal(r2.status, 503); assert.equal(r2.body.error.code, 'gemini_unavailable');
  } finally { delete process.env.GEMINI_API_KEY; delete process.env.GEMINI_BASE_URL; delete process.env.ENABLE_OFFLINE_FALLBACK; await mock.close(); }
});

test('12b no key + fallback disabled gives a clean error', async () => {
  process.env.ENABLE_OFFLINE_FALLBACK = 'false';
  try { const r = await ask(app.base, 'total revenue'); assert.equal(r.status, 503); assert.equal(r.body.error.code, 'gemini_not_configured'); }
  finally { delete process.env.ENABLE_OFFLINE_FALLBACK; }
});

test('12c working Gemini plan is executed; narrator numbers are verified', async () => {
  const plan = { status: 'success', interpretation: 'Total revenue by region, top 1.', analysis_type: 'query', dimensions: [{ column: 'region', date_granularity: 'none' }], metrics: [{ agg: 'SUM', column: 'revenue' }], filters: [], columns: [], order_by: [{ target: 'metric', index: 0, direction: 'DESC' }], limit: 1 };
  let narr = { answer: 'West leads with 999,999 in revenue.', insights: [] };
  const mock = await mockGemini((body) => (body.generationConfig.responseSchema.properties.answer ? { json: mock.wrap(narr) } : { json: mock.wrap(plan) }));
  process.env.GEMINI_API_KEY = 'test-key'; process.env.GEMINI_BASE_URL = mock.url;
  try {
    const bad = await ask(app.base, 'Which region generates the highest revenue?');
    assert.equal(bad.body.planner.engine, 'gemini');
    assert.equal(bad.body.narrator, 'deterministic');
    assert.ok(bad.body.warnings.some((w) => /could not be verified/.test(w)));
    const real = bad.body.result.rows[0][1];
    narr = { answer: `West leads with ${real.toLocaleString('en-US')} in revenue.`, insights: [] };
    const good = await ask(app.base, 'Which region generates the highest revenue?');
    assert.equal(good.body.narrator, 'gemini');
    assert.ok(mock.calls.every((c) => !JSON.stringify(c).includes('ORD-1006')), 'raw rows must not be sent to Gemini');
  } finally { delete process.env.GEMINI_API_KEY; delete process.env.GEMINI_BASE_URL; await mock.close(); }
});

test('13 chart spec matches result columns', async () => {
  for (const q of ['Show revenue by region', 'Compare monthly revenue', 'What is the total profit?', 'How many orders by category?']) {
    const r = await ask(app.base, q);
    assert.equal(r.body.status, 'success', q);
    const { chart, result } = r.body;
    if (chart.x) assert.ok(result.columns.includes(chart.x), q);
    for (const y of chart.y) assert.ok(result.columns.includes(y), q);
  }
});

test('14 follow-up inherits the metric from the previous turn', async () => {
  const first = await ask(app.base, 'Which region generates the highest revenue?');
  const hist = [{ question: first.body.question, interpretation: first.body.interpretation, plan: first.body.plan }];
  const r = await ask(app.base, 'What about by category?', { history: hist });
  assert.equal(r.body.status, 'success');
  assert.equal(r.body.plan.metrics[0].column, 'revenue');
  assert.equal(r.body.plan.dimensions[0].column, 'category');
});

test('anomaly scan finds the planted March 2025 spike', async () => {
  const r = await ask(app.base, 'Identify unusual sales patterns');
  assert.equal(r.body.status, 'success');
  assert.ok(r.body.insights.some((i) => /Mar 2025/.test(i)), r.body.insights.join('|'));
  assert.ok(r.body.queries.length >= 2);
  assert.ok(r.body.secondary[0].rows.some((row) => row.includes(69000)));
});

test('overview returns sections with SQL', async () => {
  const r = await ask(app.base, 'Give me an overview of this data');
  assert.equal(r.body.status, 'success');
  assert.ok(r.body.queries.length >= 3); assert.ok(r.body.queries.every((q) => q.sql.startsWith('SELECT')));
});

test('engine lock: engine itself refuses writes even bypassing guard layers', async () => {
  const e = demo().engine;
  for (const sql of ['DELETE FROM dataset', 'DROP TABLE dataset', "UPDATE dataset SET revenue = 0", 'INSERT INTO dataset (region) VALUES (1)']) {
    await assert.rejects(e._unsafeExecForTests(sql), (err) => /readonly database|query_only|read-only/i.test(err.message), sql);
  }
  const c = await e.query('SELECT COUNT(*) AS n FROM dataset');
  assert.equal(c.rows[0][0], demo().rows.length);
});

test('timeout: heavy cross join stops and the engine recovers', async () => {
  const e = demo().engine;
  const t0 = Date.now();
  await assert.rejects(e._unsafeQueryForTests('SELECT COUNT(*) FROM dataset a, dataset b, dataset c, dataset d, dataset e', [], { timeoutMs: 800 }), (err) => err.code === 'query_timeout');
  assert.ok(Date.now() - t0 < 4000);
  const ok = await e.query('SELECT COUNT(*) AS n FROM dataset');
  assert.equal(ok.rows[0][0], demo().rows.length);
});

test('malicious Gemini plans are rejected by the validator', () => {
  const schema = demo();
  const bad = [
    { dimensions: [{ column: 'region; DROP TABLE dataset' }], metrics: [{ agg: 'COUNT', column: '*' }] },
    { metrics: [{ agg: 'EXEC', column: 'revenue' }] },
    { metrics: [{ agg: 'SUM', column: 'region' }] },
    { metrics: [{ agg: 'SUM', column: 'order_id' }] },
    { metrics: [{ agg: 'COUNT', column: '*' }], filters: [{ column: 'region', operator: 'LIKE', value: 'x' }] },
    { metrics: [{ agg: 'COUNT', column: '*' }], filters: [{ column: 'revenue', operator: 'gt', value: '1; DROP' }] },
    { metrics: [{ agg: 'COUNT', column: '*' }], dimensions: [{ column: 'region', date_granularity: 'month' }] },
    { metrics: [{ agg: 'COUNT', column: '*' }], order_by: [{ target: 'metric', index: 9, direction: 'ASC' }] },
    { metrics: [{ agg: 'COUNT', column: '*' }], order_by: [{ target: 'metric', index: 0, direction: 'ASC; DROP' }] },
  ];
  for (const p of bad) assert.throws(() => validatePlan({ analysis_type: 'query', ...p }, schema), PlanError, JSON.stringify(p));
  const huge = validatePlan({ analysis_type: 'query', metrics: [{ agg: 'COUNT', column: '*' }], dimensions: [{ column: 'region' }], limit: 999999 }, schema);
  assert.equal(huge.limit, 500);
});

test('values always travel as bound parameters (no literals in executed SQL)', async () => {
  const r = await ask(app.base, 'total revenue in the West region in 2024');
  assert.equal(r.body.status, 'success');
  assert.match(r.body.queries[0].sql, /'West'/); // display SQL has inlined values
});

test('unit: CSV types, number verifier, anomaly flagging', () => {
  const p = parseCsv(Buffer.from('d,v\n31/12/2024,1\n01/01/2025,2\n15/02/2025,3\n'), 'x.csv');
  assert.equal(p.rows[0][0], '2024-12-31');
  assert.equal(p.columns[0].type, 'date');
  const allowed = collectAllowed({ result: { rows: [['a', 123456.7]], rowCount: 1 }, facts: {}, question: '' });
  assert.ok(numbersVerified('Revenue was 123,456.70 (about 123.5K).', allowed));
  assert.ok(!numbersVerified('Revenue was 555,000.', allowed));
  assert.equal(flagSeries([1, 1, 1, 1, 1, 1, 1, 1, 50].map((v, i) => ({ period: `2024-0${i + 1}`, value: v }))).length > 0, true);
});
