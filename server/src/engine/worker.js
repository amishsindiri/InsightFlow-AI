// Runs inside a worker_thread. One SQLite (sql.js/WASM) database per dataset.
import { parentPort } from 'node:worker_threads';
import initSqlJs from 'sql.js';

const SQL = await initSqlJs();
let db = null;
const q = (id) => `"${id}"`;

function load({ columns, rows }) {
  db = new SQL.Database();
  const defs = columns.map((c) => `${q(c.name)} ${c.type === 'numeric' ? 'REAL' : 'TEXT'}`).join(', ');
  db.run(`CREATE TABLE dataset (${defs})`);
  db.run('BEGIN');
  const stmt = db.prepare(`INSERT INTO dataset VALUES (${columns.map(() => '?').join(',')})`);
  for (const r of rows) { stmt.run(r); }
  stmt.free();
  db.run('COMMIT');
  db.run('PRAGMA query_only = 1'); // engine-level read-only lock
}

function select(sql, params, maxRows) {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const cols = stmt.getColumnNames();
    const out = [];
    let truncated = false;
    while (stmt.step()) {
      if (out.length >= maxRows) { truncated = true; break; }
      out.push(stmt.get());
    }
    return { columns: cols, rows: out, truncated };
  } finally { stmt.free(); }
}

parentPort.on('message', (m) => {
  try {
    if (m.type === 'load') { load(m); parentPort.postMessage({ id: m.id, ok: true }); }
    else if (m.type === 'query') parentPort.postMessage({ id: m.id, ok: true, ...select(m.sql, m.params || [], m.maxRows) });
    else if (m.type === 'unsafe') { db.exec(m.sql); parentPort.postMessage({ id: m.id, ok: true, columns: [], rows: [], truncated: false }); }
  } catch (e) {
    parentPort.postMessage({ id: m.id, ok: false, error: String(e?.message || e) });
  }
});
parentPort.postMessage({ ready: true });
