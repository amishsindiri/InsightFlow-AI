import { Download, Bot, Cpu, Info, AlertTriangle, Lightbulb, ShieldCheck, MessageSquareText } from 'lucide-react';
import type { SuccessResponse } from '../types';
import { KpiCard } from './KpiCard';
import { ResultChart } from './ResultChart';
import { DataTable } from './DataTable';
import { SqlPanel } from './SqlPanel';
import { downloadCsv } from '../lib/csv';
import { useApp } from '../state';

const modelName = (m: string | null) => (m ? m.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : 'Gemini');

export function ResultView({ r, onAsk, disabled }: { r: SuccessResponse; onAsk: (q: string) => void; disabled?: boolean }) {
  const { toast } = useApp();
  const gem = r.planner.engine === 'gemini';
  return (
    <div className="card p-5 space-y-5 fade-in">
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <span className={`badge ${gem ? 'text-violet-200 border-accent/40 bg-accent/10' : 'text-amber-200 border-amber-400/40 bg-amber-400/10'}`}>
          {gem ? <Bot size={12} /> : <Cpu size={12} />}{gem ? `Planner: ${modelName(r.planner.model)}` : 'Offline rule-based planner'}
        </span>
        {r.dataset.isDemo && <span className="badge text-fuchsia-200 border-fuchsia-400/40 bg-fuchsia-400/10">DEMO DATA (synthetic)</span>}
      </div>
      {r.planner.notice && <div className="flex gap-2 text-xs text-amber-200 bg-amber-400/10 border border-amber-400/20 rounded-xl p-2.5"><Info size={14} className="shrink-0 mt-0.5" />{r.planner.notice}</div>}

      <div><div className="text-[11px] uppercase tracking-wider text-slate-500">What I understood</div><p className="text-slate-200">{r.interpretation}</p></div>

      <div className="rounded-xl bg-gradient-to-r from-accent/12 to-accent-deep/5 border border-line-strong p-4">
        <div className="flex items-start gap-2"><MessageSquareText size={18} className="text-cyan mt-0.5 shrink-0" /><p className="text-white text-[15px] leading-relaxed font-medium">{r.answer}</p></div>
      </div>

      {r.warnings.map((w) => <div key={w} className="flex gap-2 text-xs text-amber-200"><AlertTriangle size={14} className="shrink-0 mt-0.5" />{w}</div>)}

      {r.kpis.length > 0 && <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{r.kpis.map((k, i) => <KpiCard key={i} kpi={k} />)}</div>}

      {r.chart.type !== 'kpi' && <ResultChart chart={r.chart} result={r.result} />}
      {r.chart.type === 'kpi' && r.result.rowCount > 0 && <DataTable columns={r.result.columns} rows={r.result.rows} />}
      {r.chart.type !== 'table' && r.chart.type !== 'kpi' && (
        <details className="group"><summary className="cursor-pointer text-sm text-slate-400 hover:text-white">Data table ({r.result.rowCount} row{r.result.rowCount === 1 ? '' : 's'}{r.result.truncated ? ', truncated' : ''})</summary><div className="mt-2"><DataTable columns={r.result.columns} rows={r.result.rows} /></div></details>
      )}

      {r.secondary.map((s) => (
        <div key={s.title}><h4 className="text-sm font-semibold text-slate-200 mb-1">{s.title}</h4><DataTable columns={s.columns} rows={s.rows} />
          <pre className="mt-2 rounded-xl bg-black/30 border border-line p-3 text-[12px] text-violet-200 overflow-x-auto scroll-thin"><code>{s.sql}</code></pre></div>
      ))}

      <div><div className="text-[11px] uppercase tracking-wider text-slate-500 mb-2">SQL that was run (read-only)</div><SqlPanel queries={r.queries} /></div>

      <div className="flex flex-wrap gap-2">
        <button className="btn btn-ghost" onClick={() => { downloadCsv(r.result.columns, r.result.rows); toast('CSV downloaded'); }}><Download size={15} />Download CSV</button>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-line p-3"><div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300 mb-1.5"><ShieldCheck size={14} />Evidence</div>
          <ul className="text-sm text-slate-300 space-y-1 list-disc pl-4">{r.evidence.map((e) => <li key={e}>{e}</li>)}</ul></div>
        <div className="rounded-xl border border-line p-3"><div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300 mb-1.5"><AlertTriangle size={14} />Limitations</div>
          <ul className="text-sm text-slate-300 space-y-1 list-disc pl-4">{r.limitations.map((e) => <li key={e}>{e}</li>)}</ul></div>
      </div>

      {r.insights.length > 0 && (
        <div className="rounded-xl border border-line p-3"><div className="flex items-center gap-1.5 text-xs font-semibold text-cyan mb-1.5"><Lightbulb size={14} />Insights</div>
          <ul className="text-sm text-slate-300 space-y-1 list-disc pl-4">{r.insights.map((e) => <li key={e}>{e}</li>)}</ul></div>
      )}

      {r.follow_up_questions.length > 0 && (
        <div><div className="text-[11px] uppercase tracking-wider text-slate-500 mb-2">Try next</div>
          <div className="flex flex-wrap gap-2">{r.follow_up_questions.map((q) => <button key={q} disabled={disabled} className="chip" onClick={() => onAsk(q)}>{q}</button>)}</div></div>
      )}
    </div>
  );
}
