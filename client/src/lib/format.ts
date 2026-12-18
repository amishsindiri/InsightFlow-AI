import type { Cell } from '../types';

export const fmtNum = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
export const fmtCompact = (n: number) => Math.abs(n) >= 10000 ? new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n) : fmtNum(n);
export const fmtCell = (v: Cell | undefined) => (v === null || v === undefined ? '—' : typeof v === 'number' ? fmtNum(v) : String(v));
export const pretty = (s: string) => { const t = s.replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
export const timeAgo = (t: number) => {
  const s = Math.floor((Date.now() - t) / 1000);
  if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)} min ago`; if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString();
};
