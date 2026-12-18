import { NavLink, Link } from 'react-router-dom';
import { LayoutDashboard, Database, Sparkles, History, Settings, Home } from 'lucide-react';
import { Logo } from './Logo';

const items = [
  { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/app/data', label: 'Data Sources', icon: Database },
  { to: '/app/analyst', label: 'AI Analyst', icon: Sparkles },
  { to: '/app/history', label: 'Query History', icon: History },
  { to: '/app/settings', label: 'Settings', icon: Settings },
];
const cls = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${isActive ? 'bg-raised text-white border border-line-strong' : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'}`;

export function Sidebar() {
  return (
    <>
      <aside className="hidden md:flex w-64 shrink-0 flex-col gap-6 border-r border-line bg-surface p-5 sticky top-0 h-screen">
        <Link to="/"><Logo /></Link>
        <nav className="flex flex-col gap-1">
          {items.map((i) => <NavLink key={i.to} to={i.to} end={i.end} className={cls}><i.icon size={18} />{i.label}</NavLink>)}
        </nav>
        <Link to="/" className="mt-auto flex items-center gap-2 text-xs text-slate-500 hover:text-slate-300"><Home size={14} /> Back to landing page</Link>
      </aside>
      <header className="md:hidden sticky top-0 z-30 border-b border-line bg-ink/90 backdrop-blur">
        <div className="flex items-center justify-between px-4 py-3"><Link to="/"><Logo size={28} /></Link></div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-2 scroll-thin">
          {items.map((i) => <NavLink key={i.to} to={i.to} end={i.end} className={cls}><i.icon size={16} />{i.label}</NavLink>)}
        </nav>
      </header>
    </>
  );
}
