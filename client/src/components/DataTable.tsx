import type { Cell } from '../types';
import { fmtCell, pretty } from '../lib/format';

export function DataTable({ columns, rows, max = 100 }: { columns: string[]; rows: Cell[][]; max?: number }) {
  if (!rows.length) return <div className="text-sm text-slate-400 p-4">No rows to show.</div>;
  const shown = rows.slice(0, max);
  return (
    <div>
      <div className="overflow-auto max-h-80 rounded-xl border border-line scroll-thin">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-card"><tr>{columns.map((c) => <th key={c} className="px-3 py-2 text-left font-semibold text-slate-300 whitespace-nowrap border-b border-line">{pretty(c)}</th>)}</tr></thead>
          <tbody>{shown.map((r, i) => (
            <tr key={i} className="odd:bg-white/[0.015] hover:bg-accent/5">{r.map((v, j) => <td key={j} className={`px-3 py-1.5 whitespace-nowrap ${typeof v === 'number' ? 'text-right tabular-nums' : ''}`}>{fmtCell(v)}</td>)}</tr>
          ))}</tbody>
        </table>
      </div>
      {rows.length > max && <div className="mt-1 text-xs text-slate-500">Showing first {max} of {rows.length} rows (download CSV for all).</div>}
    </div>
  );
}
