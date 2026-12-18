import { useState } from 'react';
import { Loader2, PlugZap, Trash2, CheckCircle2, XCircle } from 'lucide-react';
import { useApp } from '../state';
import { api, defaultApiUrl, getApiUrl, setApiUrl } from '../lib/api';

const Row = ({ k, v, ok }: { k: string; v: string; ok?: boolean }) => (
  <div className="flex items-center justify-between gap-3 py-2 border-t border-white/5 text-sm">
    <span className="text-slate-400">{k}</span>
    <span className="flex items-center gap-1.5 text-slate-100 text-right">{ok !== undefined && (ok ? <CheckCircle2 size={14} className="text-emerald-400" /> : <XCircle size={14} className="text-amber-300" />)}{v}</span>
  </div>
);

export default function Settings() {
  const { health, refreshHealth, toast, clearHistory, history, backendDown } = useApp();
  const [url, setUrl] = useState(getApiUrl());
  const [testing, setTesting] = useState(false);
  const test = async () => {
    setTesting(true);
    const clean = url.trim().replace(/\/$/, '');
    setApiUrl(clean === defaultApiUrl ? '' : clean);
    try { const h = await api.health(); await refreshHealth(); toast(`Connected · v${h.version}`); }
    catch (e) { await refreshHealth(); toast((e as Error).message, 'err'); }
    finally { setTesting(false); }
  };
  return (
    <div className="space-y-6 max-w-3xl">
      <div><div className="eyebrow mb-3">05 / Settings</div><h1 className="display text-4xl sm:text-5xl text-white">Settings</h1><p className="text-slate-400">Connection and privacy.</p></div>
      <div className="card p-5">
        <h2 className="font-semibold text-white mb-3">Backend</h2>
        <label className="text-xs text-slate-400" htmlFor="api">Backend URL</label>
        <div className="flex flex-wrap gap-2 mt-1">
          <input id="api" value={url} onChange={(e) => setUrl(e.target.value)} className="flex-1 min-w-[12rem] rounded-xl bg-black/30 border border-line-strong px-3 py-2 text-white outline-none focus:border-brand" />
          <button className="btn btn-primary" onClick={test} disabled={testing}>{testing ? <Loader2 size={15} className="animate-spin" /> : <PlugZap size={15} />}Test connection</button>
        </div>
        <div className="mt-4">
          <Row k="Status" v={backendDown ? 'Unreachable' : health ? 'Online' : 'Checking…'} ok={!backendDown && !!health} />
          {health && <>
            <Row k="Gemini" v={health.gemini.configured ? `Configured · ${health.gemini.model}` : 'Not configured'} ok={health.gemini.configured} />
            <Row k="Offline rule-based fallback" v={health.offlineFallback ? 'Enabled' : 'Disabled'} />
            <Row k="Supabase logging" v={health.supabase.configured ? 'Enabled (metadata only)' : 'Off (optional)'} />
            <Row k="Limits" v={`${health.limits.maxFileMb} MB · ${health.limits.maxRows.toLocaleString()} rows · ${health.limits.maxColumns} cols · ${health.limits.maxResultRows} result rows · ${health.limits.queryTimeoutMs / 1000}s timeout`} />
          </>}
        </div>
      </div>
      <div className="card p-5">
        <h2 className="font-semibold text-white mb-2">History</h2>
        <p className="text-sm text-slate-400 mb-3">{history.length} saved analyses in this browser.</p>
        <button className="btn btn-ghost" disabled={!history.length} onClick={() => { clearHistory(); toast('History cleared'); }}><Trash2 size={15} />Clear history</button>
      </div>
      <div className="card p-5 text-sm text-slate-300 space-y-2">
        <h2 className="font-semibold text-white">Privacy</h2>
        <p>The Gemini API key lives only on the server. Your browser never sees it and never runs SQL.</p>
        <p>Only column names, data types, summary statistics and category values are sent to Gemini to plan a query. Raw rows are never sent; at most 30 aggregated result rows are shared to word the explanation.</p>
        <p>Your uploaded data is held in server memory for up to 3 hours and is never modified. The agent has read-only access.</p>
      </div>
    </div>
  );
}
