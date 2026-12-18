import { Outlet } from 'react-router-dom';
import { WifiOff } from 'lucide-react';
import { Sidebar } from '../components/Sidebar';
import { useApp } from '../state';

export default function AppLayout() {
  const { backendDown, refreshHealth, toast } = useApp();
  return (
    <div className="min-h-screen md:flex">
      <Sidebar />
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
        {backendDown && (
          <div role="alert" className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-red-500/30 bg-red-950/40 p-3 text-sm text-red-100">
            <WifiOff size={16} /><span className="flex-1">Cannot reach the backend. Check that the server is running and the URL in Settings is right.</span>
            <button className="btn btn-ghost !py-1" onClick={async () => { await refreshHealth(); toast('Checked connection'); }}>Retry</button>
          </div>
        )}
        <div className="max-w-6xl mx-auto"><Outlet /></div>
      </main>
    </div>
  );
}
