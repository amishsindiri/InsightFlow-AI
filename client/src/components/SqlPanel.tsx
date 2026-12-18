import { useState } from 'react';
import { Copy, ListChecks, Terminal } from 'lucide-react';
import type { QueryInfo } from '../types';
import { useApp } from '../state';

export function SqlPanel({ queries }: { queries: QueryInfo[] }) {
  const { toast } = useApp();
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const copy = async (sql: string) => {
    try { await navigator.clipboard.writeText(sql); toast('SQL copied to clipboard'); }
    catch {
      const ta = document.createElement('textarea'); ta.value = sql; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('SQL copied to clipboard'); } catch { toast('Could not copy. Select the SQL manually.', 'err'); }
      ta.remove();
    }
  };
  return (
    <div className="space-y-3">
      {queries.map((q, i) => (
        <div key={i} className="rounded-xl border border-line bg-black/30 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-line">
            <div className="flex items-center gap-2 text-xs text-slate-300"><Terminal size={14} className="text-cyan" /><span className="font-semibold">{q.title}</span><span className="text-slate-500">read-only · {q.ms} ms</span></div>
            <div className="flex gap-2">
              <button className="btn btn-ghost !py-1 !px-2.5 !text-xs" onClick={() => copy(q.sql)}><Copy size={13} />Copy SQL</button>
              <button className="btn btn-ghost !py-1 !px-2.5 !text-xs" aria-pressed={!!open[i]} onClick={() => setOpen((o) => ({ ...o, [i]: !o[i] }))}><ListChecks size={13} />Explain SQL</button>
            </div>
          </div>
          <pre className="p-3 text-[13px] leading-relaxed overflow-x-auto text-violet-200 scroll-thin"><code>{q.sql}</code></pre>
          {open[i] && (
            <ol className="fade-in list-decimal pl-9 pr-4 py-3 text-sm text-slate-300 space-y-1 border-t border-line bg-white/[0.02]">
              {q.explanation_steps.map((s, k) => <li key={k}>{s}</li>)}
            </ol>
          )}
        </div>
      ))}
    </div>
  );
}
