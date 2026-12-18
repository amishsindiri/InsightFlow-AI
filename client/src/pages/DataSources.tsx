import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Play, Sparkles } from 'lucide-react';
import { useApp } from '../state';
import { Uploader } from '../components/Uploader';
import { QualityReport } from '../components/QualityReport';
import { DataTable } from '../components/DataTable';
import { api } from '../lib/api';
import type { PreviewResponse } from '../types';
import { fmtNum } from '../lib/format';

const typeColor: Record<string, string> = { numeric: 'text-sky-200 border-sky-400/40', date: 'text-violet-200 border-violet-400/40', categorical: 'text-emerald-200 border-emerald-400/40', text: 'text-slate-300 border-slate-400/40' };

export default function DataSources() {
  const { dataset, loadDemo, datasetLoading } = useApp();
  const nav = useNavigate();
  const [prev, setPrev] = useState<PreviewResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    setPrev(null); setErr(null);
    if (dataset) api.preview(dataset.datasetId, 20).then(setPrev).catch((e) => setErr(e.message));
  }, [dataset]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><div className="eyebrow mb-3">02 / Data sources</div><h1 className="display text-4xl sm:text-5xl text-white">Data Sources</h1><p className="text-slate-400">Upload a CSV, or use the built-in demo. Your file is never modified.</p></div>
        <button className="btn btn-ghost" disabled={datasetLoading} onClick={loadDemo}>{datasetLoading ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}Use demo dataset</button>
      </div>
      <Uploader />

      {dataset && (
        <>
          <div className="card p-5 flex flex-wrap items-center justify-between gap-3">
            <div><div className="font-semibold text-white">{dataset.name}</div><div className="text-sm text-slate-400">{fmtNum(dataset.stats.rowCount)} rows · {dataset.stats.columnCount} columns · {dataset.source}</div></div>
            <button className="btn btn-primary" onClick={() => nav('/app/analyst')}><Sparkles size={16} />Analyse this data</button>
          </div>
          <div className="grid lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 card p-5 overflow-hidden">
              <h3 className="font-semibold text-white mb-3">Columns</h3>
              <div className="overflow-x-auto scroll-thin"><table className="w-full text-sm">
                <thead><tr className="text-left text-slate-400 text-xs uppercase"><th className="py-2 pr-3">Name</th><th className="pr-3">Type</th><th className="pr-3">Role</th><th className="pr-3 text-right">Missing</th><th className="pr-3 text-right">Distinct</th><th>Range</th></tr></thead>
                <tbody>{dataset.columns.map((c) => (
                  <tr key={c.name} className="border-t border-white/5"><td className="py-2 pr-3 font-mono text-slate-200 whitespace-nowrap">{c.name}</td>
                    <td className="pr-3"><span className={`badge ${typeColor[c.type]}`}>{c.type}</span></td><td className="pr-3 text-slate-400">{c.role}</td>
                    <td className="pr-3 text-right tabular-nums">{c.missingPct}%</td><td className="pr-3 text-right tabular-nums">{c.distinct}</td>
                    <td className="text-slate-400 whitespace-nowrap">{c.min !== undefined ? `${typeof c.min === 'number' ? fmtNum(c.min) : c.min} → ${typeof c.max === 'number' ? fmtNum(c.max) : c.max}` : '—'}</td></tr>))}</tbody>
              </table></div>
            </div>
            <QualityReport d={dataset} />
          </div>
          <div className="card p-5"><h3 className="font-semibold text-white mb-3">Preview (first 20 rows)</h3>
            {err && <div className="text-sm text-red-300">{err}</div>}
            {!prev && !err && <div className="text-sm text-slate-400 flex items-center gap-2"><Loader2 size={14} className="animate-spin" />Loading preview…</div>}
            {prev && <DataTable columns={prev.columns} rows={prev.rows.map((r) => prev.columns.map((c) => r[c]))} max={20} />}
          </div>
        </>
      )}
      {!dataset && !datasetLoading && <div className="card p-6 text-center text-slate-400">No dataset yet. Drop a CSV above or click “Use demo dataset”.</div>}
    </div>
  );
}
