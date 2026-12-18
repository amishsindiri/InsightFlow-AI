import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Play, Eye, Trash2 } from 'lucide-react';
import { useApp } from '../state';
import { timeAgo } from '../lib/format';

export default function History() {
  const { history, clearHistory, queueQuestion, toast, dataset } = useApp();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const list = useMemo(() => history.filter((h) => (h.question + ' ' + (h.sql || '')).toLowerCase().includes(q.toLowerCase())), [history, q]);
  const rerun = (question: string) => {
    if (!dataset) { toast('Load a dataset first (Data Sources).', 'err'); return nav('/app/data'); }
    queueQuestion(question);
    nav('/app/analyst');
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><div className="eyebrow mb-3">04 / History</div><h1 className="display text-4xl sm:text-5xl text-white">Query History</h1><p className="text-slate-400">Stored only in this browser.</p></div>
        <button className="btn btn-ghost" disabled={!history.length} onClick={() => { if (confirm('Clear all saved history?')) { clearHistory(); toast('History cleared'); } }}><Trash2 size={15} />Clear all</button>
      </div>
      <div className="card p-2 flex items-center gap-2"><Search size={16} className="ml-2 text-slate-500" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search questions or SQL…" aria-label="Search history" className="flex-1 bg-transparent outline-none px-1 py-2 text-white placeholder:text-slate-500" /></div>
      {!list.length ? <div className="card p-8 text-center text-slate-400">{history.length ? 'No matches.' : 'No analyses yet. Ask something in the AI Analyst.'}</div> : (
        <ul className="space-y-3">{list.map((h) => (
          <li key={h.id} className="card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0"><div className="text-white font-medium break-words">{h.question}</div><div className="text-xs text-slate-500 mt-0.5">{h.datasetName} · <span className="uppercase">{h.status.replace('_', ' ')}</span> · {timeAgo(h.at)}</div></div>
              <div className="flex gap-2"><button className="btn btn-ghost !py-1.5" onClick={() => nav('/app/analyst', { state: { open: h.id } })}><Eye size={14} />Open</button><button className="btn btn-ghost !py-1.5" onClick={() => rerun(h.question)}><Play size={14} />Re-run</button></div>
            </div>
            {h.sql && <pre className="mt-3 rounded-lg bg-black/30 border border-line p-2 text-xs text-violet-200 overflow-x-auto scroll-thin"><code>{h.sql}</code></pre>}
          </li>))}</ul>
      )}
    </div>
  );
}
