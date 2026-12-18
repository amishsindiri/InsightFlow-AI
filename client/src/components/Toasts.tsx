import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { useApp } from '../state';

export function Toasts() {
  const { toasts } = useApp();
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`fade-in flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm shadow-xl border ${t.kind === 'ok' ? 'bg-emerald-950/90 border-emerald-500/30 text-emerald-100' : 'bg-red-950/90 border-red-500/30 text-red-100'}`}>
          {t.kind === 'ok' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}{t.text}
        </div>
      ))}
    </div>
  );
}
