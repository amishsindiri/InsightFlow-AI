import { HelpCircle } from 'lucide-react';
import type { ClarificationResponse } from '../types';

export function ClarificationCard({ r, onPick, disabled }: { r: ClarificationResponse; onPick: (q: string) => void; disabled?: boolean }) {
  return (
    <div className="card p-5 border-amber-400/30 fade-in">
      <div className="flex items-start gap-3">
        <HelpCircle className="text-amber-300 shrink-0 mt-0.5" size={20} />
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-wider text-amber-300/80 mb-1">I need a bit more detail</div>
          <p className="text-white font-medium">{r.clarification_question}</p>
          <p className="text-sm text-slate-400 mt-1">Rather than guess, pick one of these (or rephrase your question):</p>
          <div className="flex flex-wrap gap-2 mt-3">
            {r.clarification_options.map((o) => <button key={o} disabled={disabled} className="chip" onClick={() => onPick(o)}>{o}</button>)}
          </div>
        </div>
      </div>
    </div>
  );
}
