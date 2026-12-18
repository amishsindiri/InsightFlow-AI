import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Area, AreaChart, Pie, PieChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, LineChart as LineIcon, AreaChart as AreaIcon, PieChart as PieIcon, Table2 } from 'lucide-react';
import type { ChartSpec, ResultData } from '../types';
import { fmtCompact, fmtNum, pretty } from '../lib/format';
import { DataTable } from './DataTable';

const COLORS = ['#c1aaff', '#5eead4', '#f0abfc', '#fbbf24', '#818cf8', '#fb7185', '#86efac', '#94a3b8'];
type Kind = 'bar' | 'line' | 'area' | 'pie' | 'table';
const TYPES: { k: Kind; icon: typeof BarChart3; label: string }[] = [
  { k: 'bar', icon: BarChart3, label: 'Bar' }, { k: 'line', icon: LineIcon, label: 'Line' }, { k: 'area', icon: AreaIcon, label: 'Area' }, { k: 'pie', icon: PieIcon, label: 'Pie' }, { k: 'table', icon: Table2, label: 'Table' },
];

export function ResultChart({ chart, result }: { chart: ChartSpec; result: ResultData }) {
  const [override, setOverride] = useState<Kind | null>(null);
  const type: Kind = override ?? (chart.type === 'kpi' ? 'table' : chart.type);

  const { data, keys } = useMemo(() => {
    const ix = (c: string) => result.columns.indexOf(c);
    const xi = chart.x ? ix(chart.x) : -1;
    if (xi < 0) return { data: [] as Record<string, string | number>[], keys: [] as string[] };
    if (chart.series) {
      const si = ix(chart.series), yi = ix(chart.y[0]);
      const by = new Map<string, Record<string, string | number>>(); const ks = new Set<string>();
      for (const r of result.rows) {
        const x = String(r[xi]); const s = String(r[si] ?? 'n/a'); ks.add(s);
        const row = by.get(x) ?? { [chart.x as string]: x }; row[s] = Number(r[yi] ?? 0); by.set(x, row);
      }
      return { data: [...by.values()], keys: [...ks] };
    }
    const ys = chart.y.filter((y) => ix(y) >= 0);
    return { data: result.rows.map((r) => Object.fromEntries([[chart.x as string, String(r[xi] ?? 'n/a')], ...ys.map((y) => [y, Number(r[ix(y)] ?? 0)])])), keys: ys };
  }, [chart, result]);

  const canChart = data.length > 0 && keys.length > 0 && !!chart.x;
  const show: Kind = canChart ? type : 'table';
  const axis = { stroke: '#8f8aa3', fontSize: 12 };
  const tip = { contentStyle: { background: '#120d1f', border: '1px solid #624482', borderRadius: 10, color: '#e2e8f0' }, formatter: (v: unknown) => fmtNum(Number(v)) };
  const hl = (chart.highlight || []).filter((p) => data.some((d) => d[chart.x as string] === p));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h3 className="text-sm font-semibold text-slate-200">{chart.title}</h3>
        {canChart && (
          <div className="flex gap-1 rounded-xl bg-field border border-line p-1" role="group" aria-label="Chart type">
            {TYPES.filter((t) => t.k !== 'pie' || (!chart.series && keys.length === 1)).map((t) => (
              <button key={t.k} title={t.label} aria-label={t.label} aria-pressed={show === t.k} onClick={() => setOverride(t.k)}
                className={`rounded-lg p-1.5 transition-colors ${show === t.k ? 'bg-accent text-ink' : 'text-slate-400 hover:text-white'}`}><t.icon size={15} /></button>
            ))}
          </div>
        )}
      </div>
      {show === 'table' && <DataTable columns={result.columns} rows={result.rows} />}
      {show !== 'table' && (
        <div className="h-72 w-full" role="img" aria-label={chart.title}>
          <ResponsiveContainer>
            {show === 'pie' ? (
              <PieChart>
                <Pie data={data.slice(0, 8)} dataKey={keys[0]} nameKey={chart.x as string} outerRadius="80%" label={(p) => String(p.name)}>
                  {data.slice(0, 8).map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie><Tooltip {...tip} /><Legend />
              </PieChart>
            ) : show === 'line' ? (
              <LineChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 18 }}>
                <CartesianGrid stroke="rgba(193,170,255,.09)" /><XAxis dataKey={chart.x as string} {...axis} label={{ value: chart.xLabel, position: 'insideBottom', offset: -10, fill: '#94a3b8', fontSize: 12 }} />
                <YAxis {...axis} tickFormatter={fmtCompact} width={56} /><Tooltip {...tip} />{keys.length > 1 && <Legend />}
                {keys.map((k, i) => <Line key={k} type="monotone" dataKey={k} name={pretty(k)} stroke={COLORS[i % COLORS.length]} strokeWidth={2.5} dot={data.length < 30} />)}
                {hl.map((p) => { const d = data.find((r) => r[chart.x as string] === p)!; return <ReferenceDot key={p} x={p} y={Number(d[keys[0]])} r={7} fill="#f43f5e" stroke="#fff" />; })}
              </LineChart>
            ) : show === 'area' ? (
              <AreaChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 18 }}>
                <CartesianGrid stroke="rgba(193,170,255,.09)" /><XAxis dataKey={chart.x as string} {...axis} label={{ value: chart.xLabel, position: 'insideBottom', offset: -10, fill: '#94a3b8', fontSize: 12 }} />
                <YAxis {...axis} tickFormatter={fmtCompact} width={56} /><Tooltip {...tip} />{keys.length > 1 && <Legend />}
                {keys.map((k, i) => <Area key={k} type="monotone" dataKey={k} name={pretty(k)} stroke={COLORS[i % COLORS.length]} fill={COLORS[i % COLORS.length]} fillOpacity={0.2} strokeWidth={2} />)}
              </AreaChart>
            ) : (
              <BarChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 18 }}>
                <CartesianGrid stroke="rgba(193,170,255,.09)" vertical={false} /><XAxis dataKey={chart.x as string} {...axis} interval={0} tick={{ ...axis, fontSize: data.length > 8 ? 10 : 12 }} label={{ value: chart.xLabel, position: 'insideBottom', offset: -10, fill: '#94a3b8', fontSize: 12 }} />
                <YAxis {...axis} tickFormatter={fmtCompact} width={56} label={{ value: chart.yLabel, angle: -90, position: 'insideLeft', fill: '#94a3b8', fontSize: 12, offset: 8 }} /><Tooltip {...tip} cursor={{ fill: 'rgba(255,255,255,.05)' }} />{keys.length > 1 && <Legend />}
                {keys.map((k, i) => <Bar key={k} dataKey={k} name={pretty(k)} fill={COLORS[i % COLORS.length]} radius={[6, 6, 0, 0]} />)}
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
      {!canChart && chart.type !== 'table' && chart.type !== 'kpi' && <div className="text-xs text-slate-500 mt-1">No chartable data for this result; showing a table.</div>}
    </div>
  );
}
