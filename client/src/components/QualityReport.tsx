import { CheckCircle2, AlertTriangle } from 'lucide-react';
import type { DatasetInfo } from '../types';

export function QualityReport({ d }: { d: DatasetInfo }) {
  const s = d.stats;
  const missPct = s.totalCells ? ((s.missingCells / s.totalCells) * 100).toFixed(2) : '0';
  const rows = [
    { label: 'Missing cells', value: `${s.missingCells.toLocaleString()} (${missPct}%)`, bad: s.missingCells > 0 },
    { label: 'Duplicate rows', value: s.duplicateRows.toLocaleString(), bad: s.duplicateRows > 0 },
    { label: 'Malformed rows skipped', value: s.malformedRowsSkipped.toLocaleString(), bad: s.malformedRowsSkipped > 0 },
  ];
  return (
    <div className="card p-5">
      <h3 className="font-semibold text-white mb-3">Data quality</h3>
      <ul className="space-y-2">
        {rows.map((r) => <li key={r.label} className="flex items-center justify-between text-sm gap-3"><span className="flex items-center gap-2 text-slate-300">{r.bad ? <AlertTriangle size={15} className="text-amber-300" /> : <CheckCircle2 size={15} className="text-emerald-400" />}{r.label}</span><span className="font-mono text-slate-200">{r.value}</span></li>)}
      </ul>
      {d.warnings.length > 0 && <ul className="mt-3 pt-3 border-t border-line text-xs text-slate-400 space-y-1 list-disc pl-4">{d.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
    </div>
  );
}
