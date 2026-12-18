import { useNavigate } from 'react-router-dom';
import { Database, Sparkles, Loader2, Play } from 'lucide-react';
import { useApp } from '../state';
import { KpiCard } from '../components/KpiCard';
import { timeAgo } from '../lib/format';

export default function Overview() {
  const { dataset, suggestions, history, loadDemo, datasetLoading, queueQuestion } = useApp();
  const nav = useNavigate();
  const ask = (q: string) => { queueQuestion(q); nav('/app/analyst'); };
  const s = dataset?.stats;
  return (
    <div className="space-y-6">
      <div><div className="eyebrow mb-3">01 / Overview</div><h1 className="display text-4xl sm:text-5xl text-white">Welcome to InsightFlow</h1><p className="text-slate-400">Ask your data questions in plain English. Everything stays read-only.</p></div>

      <div className="card p-5">
        {dataset ? (
          <div className="flex flex-wrap items-center gap-3 justify-between">
            <div className="flex items-center gap-3 min-w-0"><Database className="text-cyan shrink-0" /><div className="min-w-0"><div className="font-semibold text-white truncate">{dataset.name}</div>
              <div className="flex gap-2 mt-1"><span className={`badge ${dataset.isDemo ? 'text-fuchsia-200 border-fuchsia-400/40' : 'text-sky-200 border-sky-400/40'}`}>{dataset.isDemo ? 'DEMO DATA' : 'Upload'}</span><span className="badge text-emerald-200 border-emerald-400/40">Ready · read-only</span></div></div></div>
            <div className="flex gap-2"><button className="btn btn-primary" onClick={() => nav('/app/analyst')}><Sparkles size={16} />Ask a question</button><button className="btn btn-ghost" onClick={() => nav('/app/data')}>Manage data</button></div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 justify-between"><div><div className="font-semibold text-white">No dataset loaded</div><div className="text-sm text-slate-400">Load the demo sales data or upload your own CSV.</div></div>
            <div className="flex gap-2"><button className="btn btn-primary" disabled={datasetLoading} onClick={loadDemo}>{datasetLoading ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}Use demo dataset</button><button className="btn btn-ghost" onClick={() => nav('/app/data')}>Upload CSV</button></div></div>
        )}
      </div>

      {s && <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard kpi={{ label: 'Records', value: s.rowCount }} />
        <KpiCard kpi={{ label: 'Columns', value: s.columnCount }} />
        <KpiCard kpi={{ label: 'Missing cells', value: s.missingCells }} />
        <KpiCard kpi={{ label: 'Duplicate rows', value: s.duplicateRows }} />
      </div>}

      <div className="grid lg:grid-cols-2 gap-5">
        <div className="card p-5"><h2 className="font-semibold text-white mb-3">Suggested questions</h2>
          {dataset && suggestions.length ? <div className="flex flex-wrap gap-2">{suggestions.map((q) => <button key={q} className="chip" onClick={() => ask(q)}>{q}</button>)}</div> : <p className="text-sm text-slate-400">Load a dataset to see suggestions tailored to its columns.</p>}
        </div>
        <div className="card p-5"><h2 className="font-semibold text-white mb-3">Recent analyses</h2>
          {history.length ? <ul className="space-y-1">{history.slice(0, 5).map((h) => (
            <li key={h.id}><button className="w-full text-left rounded-lg px-2 py-1.5 hover:bg-white/5 transition-colors" onClick={() => nav('/app/analyst', { state: { open: h.id } })}>
              <div className="text-sm text-slate-200 truncate">{h.question}</div><div className="text-xs text-slate-500">{h.datasetName} · {h.status.replace('_', ' ')} · {timeAgo(h.at)}</div></button></li>))}</ul>
            : <p className="text-sm text-slate-400">Your questions will show up here.</p>}
        </div>
      </div>
    </div>
  );
}
