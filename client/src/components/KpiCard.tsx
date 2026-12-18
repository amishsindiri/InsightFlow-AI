import type { Kpi } from '../types';
import { fmtNum } from '../lib/format';

export function KpiCard({ kpi }: { kpi: Kpi }) {
  const v = typeof kpi.value === 'number' ? (kpi.format === 'percent' ? `${kpi.value > 0 ? '+' : ''}${fmtNum(kpi.value)}%` : fmtNum(kpi.value)) : kpi.value;
  const tone = kpi.format === 'percent' ? (Number(kpi.value) >= 0 ? 'text-emerald-300' : 'text-red-300') : 'text-white';
  return (
    <div className="card p-4 min-w-0">
      <div className="eyebrow !text-slate-400 !tracking-[.14em] !text-[10px] truncate" title={kpi.label}>{kpi.label}</div>
      <div className={`mt-1 display !leading-tight text-3xl truncate ${tone}`} title={String(v)}>{v}</div>
    </div>
  );
}
