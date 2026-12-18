import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Send, Loader2, RotateCcw, AlertTriangle, ShieldAlert, Play, Database } from 'lucide-react';
import { useApp } from '../state';
import { api, ApiError } from '../lib/api';
import type { ChatTurn, HistoryTurn, SuccessResponse } from '../types';
import { ResultView } from '../components/ResultView';
import { ClarificationCard } from '../components/ClarificationCard';

const STEPS = ['Understanding question', 'Validating plan', 'Running read-only query', 'Explaining'];
let uid = 0;

export default function Analyst() {
  const { dataset, suggestions, addHistory, history, expireDataset, queueQuestion, pendingQuestion, loadDemo, datasetLoading } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [step, setStep] = useState(0);
  const [expired, setExpired] = useState(false);
  const busy = turns.some((t) => t.loading);
  const end = useRef<HTMLDivElement>(null);
  const turnsRef = useRef(turns);
  turnsRef.current = turns;

  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [turns]);
  useEffect(() => {
    if (!busy) return;
    setStep(0);
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 900);
    return () => clearInterval(t);
  }, [busy]);

  const ask = useCallback(async (q: string) => {
    const question = q.trim();
    if (!question || !dataset || turnsRef.current.some((t) => t.loading)) return;
    const hist: HistoryTurn[] = turnsRef.current
      .filter((t) => t.response?.status === 'success')
      .slice(-5)
      .map((t) => { const r = t.response as SuccessResponse; return { question: t.question, interpretation: r.interpretation, plan: r.plan }; });
    const id = `t${++uid}`;
    setInput('');
    setExpired(false);
    setTurns((t) => [...t, { id, question, loading: true }]);
    try {
      const response = await api.ask(dataset.datasetId, question, hist);
      setTurns((t) => t.map((x) => (x.id === id ? { ...x, loading: false, response } : x)));
      addHistory({ id: `${Date.now()}-${id}`, question, status: response.status, at: Date.now(), datasetId: dataset.datasetId, datasetName: dataset.name, sql: response.status === 'success' ? response.queries[0]?.sql : undefined, response });
    } catch (e) {
      const err = e as ApiError;
      if (err.code === 'dataset_not_found') { expireDataset(); setExpired(true); }
      setTurns((t) => t.map((x) => (x.id === id ? { ...x, loading: false, error: err.message || 'Something went wrong.' } : x)));
    }
  }, [dataset, addHistory, expireDataset]);

  // a question handed over from Overview / History
  useEffect(() => {
    if (pendingQuestion && dataset) { const q = pendingQuestion; queueQuestion(null); ask(q); }
  }, [pendingQuestion, dataset, ask, queueQuestion]);

  // open a past analysis from History / Overview
  useEffect(() => {
    const openId = (loc.state as { open?: string } | null)?.open;
    if (!openId) return;
    const h = history.find((x) => x.id === openId);
    if (h) setTurns([{ id: `o${++uid}`, question: h.question, response: h.response }]);
    nav(loc.pathname, { replace: true, state: null });
  }, [loc.state]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!dataset) {
    return (
      <div className="card p-8 text-center max-w-lg mx-auto mt-10">
        <Database className="mx-auto text-brand mb-3" size={32} />
        <h1 className="text-xl font-bold text-white">{expired ? 'Your dataset expired' : 'Load a dataset to start'}</h1>
        <p className="text-slate-400 text-sm mt-1 mb-5">{expired ? 'The server no longer has it (it may have restarted). Reload the demo or upload your file again.' : 'Use the demo sales data or upload your own CSV.'}</p>
        <div className="flex justify-center gap-2">
          <button className="btn btn-primary" disabled={datasetLoading} onClick={loadDemo}>{datasetLoading ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}{expired ? 'Reload demo' : 'Use demo dataset'}</button>
          <button className="btn btn-ghost" onClick={() => nav('/app/data')}>Upload CSV</button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-6rem)]">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <div className="eyebrow mb-3">03 / AI analyst</div><h1 className="display text-4xl sm:text-5xl text-white">AI Analyst</h1>
          <div className="text-sm text-slate-400 flex items-center gap-2 flex-wrap">{dataset.name}{dataset.isDemo && <span className="badge text-fuchsia-200 border-fuchsia-400/40">DEMO DATA</span>}</div>
        </div>
        <button className="btn btn-ghost" disabled={!turns.length || busy} onClick={() => setTurns([])}><RotateCcw size={15} />New conversation</button>
      </div>

      <div className="flex-1 space-y-5 pb-4">
        {!turns.length && (
          <div className="card p-6">
            <h2 className="text-lg font-semibold text-white mb-1">What would you like to know?</h2>
            <p className="text-sm text-slate-400 mb-4">Try one of these, or type your own question below.</p>
            <div className="flex flex-wrap gap-2">{suggestions.map((q) => <button key={q} className="chip" onClick={() => ask(q)}>{q}</button>)}</div>
          </div>
        )}
        {turns.map((t) => (
          <div key={t.id} className="space-y-3">
            <div className="flex justify-end"><div className="max-w-[85%] rounded-xl rounded-br-sm bg-raised border border-line-strong px-4 py-2.5 text-white whitespace-pre-wrap break-words">{t.question}</div></div>
            {t.loading && (
              <div className="card p-4 fade-in" aria-live="polite">
                <div className="flex items-center gap-2 text-slate-200 text-sm"><Loader2 size={16} className="animate-spin text-cyan" />{STEPS[step]}…</div>
                <div className="flex gap-1.5 mt-3">{STEPS.map((s, i) => <div key={s} className={`h-1 flex-1 rounded transition-colors ${i <= step ? 'bg-gradient-to-r from-accent-deep to-accent' : 'bg-white/10'}`} />)}</div>
              </div>
            )}
            {t.error && (
              <div role="alert" className="card border-red-500/30 p-4 text-sm text-red-200 flex gap-2">
                <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                <div>{t.error}{!expired && <div className="mt-2"><button className="btn btn-ghost !py-1" disabled={busy} onClick={() => ask(t.question)}>Retry</button></div>}</div>
              </div>
            )}
            {t.response?.status === 'success' && <ResultView r={t.response} onAsk={ask} disabled={busy} />}
            {t.response?.status === 'clarification_required' && <ClarificationCard r={t.response} onPick={ask} disabled={busy} />}
            {t.response?.status === 'unsupported' && <div className="card border-amber-400/30 p-4 text-sm text-amber-100 flex gap-2 fade-in"><AlertTriangle size={16} className="shrink-0 mt-0.5" /><div>{t.response.message}</div></div>}
            {t.response?.status === 'rejected' && (
              <div className="card border-red-500/40 bg-red-950/30 p-4 text-sm text-red-100 flex gap-2 fade-in">
                <ShieldAlert size={18} className="shrink-0 mt-0.5 text-red-300" />
                <div><div className="font-semibold mb-0.5">{t.response.code === 'read_only' ? 'Blocked: read-only access' : 'Blocked: unsafe input'}</div>{t.response.message}</div>
              </div>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>

      <form className="sticky bottom-0 -mx-4 sm:mx-0 px-4 sm:px-0 pt-3 pb-3 bg-gradient-to-t from-ink via-ink to-transparent" onSubmit={(e) => { e.preventDefault(); ask(input); }}>
        <div className="card p-2 flex items-end gap-2">
          <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={1} maxLength={500} placeholder="Ask about your data…" aria-label="Your question"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input); } }}
            className="flex-1 resize-none bg-transparent outline-none px-3 py-2 text-white placeholder:text-slate-500 max-h-32" />
          <button type="submit" className="btn btn-primary" disabled={busy || !input.trim()}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}Ask</button>
        </div>
        <div className="text-[11px] text-slate-500 mt-1 px-1">Enter to send · Shift+Enter for a new line · read-only access</div>
      </form>
    </div>
  );
}
