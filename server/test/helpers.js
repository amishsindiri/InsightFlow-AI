import http from 'node:http';
import { createApp } from '../src/app.js';
import { loadDemo } from '../src/engine/store.js';

export async function startApp() {
  loadDemo();
  const server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }) };
}
export const post = (base, path, body) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json() }));
export const get = (base, path) => fetch(base + path).then(async (r) => ({ status: r.status, body: await r.json() }));
export async function upload(base, name, content, type = 'text/csv') {
  const fd = new FormData();
  fd.append('file', new Blob([content], { type }), name);
  const r = await fetch(base + '/api/dataset/upload', { method: 'POST', body: fd });
  return { status: r.status, body: await r.json() };
}
export const ask = (base, question, extra = {}) => post(base, '/api/agent/ask', { datasetId: 'demo-sales', question, ...extra });

/** Mock Gemini server. handler(req body) -> {status, json} */
export async function mockGemini(handler) {
  const calls = [];
  const server = http.createServer((req, res) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => {
      const body = JSON.parse(data || '{}');
      calls.push(body);
      const r = handler(body, calls.length);
      res.writeHead(r.status || 200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(r.json ?? {}));
    });
  });
  await new Promise((r) => server.listen(0, r));
  const wrap = (obj) => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] });
  return { url: `http://127.0.0.1:${server.address().port}`, calls, wrap, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }) };
}
