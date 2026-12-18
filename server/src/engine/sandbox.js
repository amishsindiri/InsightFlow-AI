import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { config, AppError } from '../lib/config.js';
import { assertSafeSql } from './guard.js';

const WORKER_PATH = fileURLToPath(new URL('./worker.js', import.meta.url));

/** Isolated, read-only SQL engine for one dataset. Hard timeout = terminate worker (respawned lazily). */
export class SandboxEngine {
  constructor(columns, rows) {
    this.columns = columns.map((c) => ({ name: c.name, type: c.type }));
    this.rows = rows;
    this.worker = null;
    this.ready = null;
    this.seq = 0;
    this.pending = new Map();
    this.chain = Promise.resolve();
  }

  _spawn() {
    const w = new Worker(WORKER_PATH);
    this.worker = w;
    this.ready = new Promise((resolve, reject) => {
      const onMsg = (m) => {
        if (m.ready) {
          this._call({ type: 'load', columns: this.columns, rows: this.rows }, 30000).then(() => resolve(), reject);
        } else {
          const p = this.pending.get(m.id);
          if (p) { this.pending.delete(m.id); clearTimeout(p.timer); m.ok ? p.resolve(m) : p.reject(new AppError('query_error', m.error, 400)); }
        }
      };
      w.on('message', onMsg);
      w.on('error', (e) => { this._fail(e); reject(e); });
      w.on('exit', () => { if (this.worker === w) { this.worker = null; this.ready = null; this._failPending(new AppError('engine_stopped', 'The query engine stopped.', 500)); } });
    });
    this.ready.catch(() => {});
    return this.ready;
  }
  _fail() { this.worker = null; this.ready = null; }
  _failPending(err) { for (const [id, p] of this.pending) { clearTimeout(p.timer); p.reject(err); this.pending.delete(id); } }
  _call(msg, timeoutMs) {
    return new Promise((resolve, reject) => {
      const id = ++this.seq;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        const w = this.worker;
        this.worker = null; this.ready = null; // lazily respawn on next call
        if (w) w.terminate();
        this._failPending(new AppError('query_timeout', 'engine restarted', 500));
        reject(new AppError('query_timeout', `The query took longer than ${Math.round(timeoutMs / 1000)}s and was stopped. Try a narrower question.`, 408));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.worker.postMessage({ ...msg, id });
    });
  }

  _enqueue(fn) {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => {});
    return run;
  }

  async _exec(msg, timeoutMs) {
    return this._enqueue(async () => {
      if (!this.worker) await this._spawn(); else await this.ready;
      return this._call(msg, timeoutMs);
    });
  }

  /** Safe path: guard is always applied. */
  async query(sql, params = [], { timeoutMs = config.limits.queryTimeoutMs, maxRows = config.limits.maxResultRows } = {}) {
    assertSafeSql(sql);
    const t0 = performance.now();
    const r = await this._exec({ type: 'query', sql, params, maxRows }, timeoutMs);
    return { columns: r.columns, rows: r.rows, truncated: r.truncated, ms: +(performance.now() - t0).toFixed(1) };
  }

  /** TEST ONLY: bypasses every guard to prove the engine itself is read-only. */
  async _unsafeExecForTests(sql, { timeoutMs = config.limits.queryTimeoutMs } = {}) {
    return this._exec({ type: 'unsafe', sql }, timeoutMs);
  }
  async _unsafeQueryForTests(sql, params = [], { timeoutMs = config.limits.queryTimeoutMs } = {}) {
    return this._exec({ type: 'query', sql, params, maxRows: config.limits.maxResultRows }, timeoutMs);
  }

  async dispose() { const w = this.worker; this.worker = null; this.ready = null; if (w) await w.terminate(); }
}
