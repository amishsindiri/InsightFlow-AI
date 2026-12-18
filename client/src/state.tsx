import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DatasetInfo, Health, HistoryEntry } from './types';
import { api, ApiError } from './lib/api';
import { loadDatasetId, loadHistory, saveDatasetId, saveHistory } from './lib/storage';

interface Toast { id: number; text: string; kind: 'ok' | 'err' }
interface Ctx {
  dataset: DatasetInfo | null; suggestions: string[]; health: Health | null; backendDown: boolean; datasetLoading: boolean;
  history: HistoryEntry[]; toasts: Toast[]; pendingQuestion: string | null;
  toast: (text: string, kind?: 'ok' | 'err') => void;
  setDatasetResponse: (d: DatasetInfo, s: string[]) => void;
  loadDemo: () => Promise<boolean>; refreshHealth: () => Promise<void>;
  addHistory: (e: HistoryEntry) => void; clearHistory: () => void;
  expireDataset: () => void; queueQuestion: (q: string | null) => void;
}
const C = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(C);

export function AppProvider({ children }: { children: ReactNode }) {
  const [dataset, setDataset] = useState<DatasetInfo | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [health, setHealth] = useState<Health | null>(null);
  const [backendDown, setBackendDown] = useState(false);
  const [datasetLoading, setDatasetLoading] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [pendingQuestion, queueQuestion] = useState<string | null>(null);
  const seq = useRef(0);

  const toast = useCallback((text: string, kind: 'ok' | 'err' = 'ok') => {
    const id = ++seq.current;
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);

  const refreshHealth = useCallback(async () => {
    try { setHealth(await api.health()); setBackendDown(false); } catch { setBackendDown(true); setHealth(null); }
  }, []);

  const setDatasetResponse = useCallback((d: DatasetInfo, s: string[]) => { setDataset(d); setSuggestions(s); saveDatasetId(d.datasetId); }, []);

  const loadDemo = useCallback(async () => {
    setDatasetLoading(true);
    try {
      const r = await api.schema('demo-sales');
      setDatasetResponse(r.dataset, r.suggestions); setBackendDown(false); return true;
    } catch (e) {
      if (e instanceof ApiError && e.code === 'network') setBackendDown(true);
      toast((e as Error).message, 'err'); return false;
    } finally { setDatasetLoading(false); }
  }, [setDatasetResponse, toast]);

  useEffect(() => {
    refreshHealth();
    const id = loadDatasetId();
    if (id) {
      setDatasetLoading(true);
      api.schema(id).then((r) => setDatasetResponse(r.dataset, r.suggestions)).catch(() => saveDatasetId(null)).finally(() => setDatasetLoading(false));
    }
  }, [refreshHealth, setDatasetResponse]);

  const addHistory = useCallback((e: HistoryEntry) => setHistory((h) => { const n = [e, ...h].slice(0, 50); saveHistory(n); return n; }), []);
  const clearHistory = useCallback(() => { setHistory([]); saveHistory([]); }, []);
  const expireDataset = useCallback(() => { setDataset(null); setSuggestions([]); saveDatasetId(null); }, []);

  const value = useMemo(() => ({
    dataset, suggestions, health, backendDown, datasetLoading, history, toasts, pendingQuestion,
    toast, setDatasetResponse, loadDemo, refreshHealth, addHistory, clearHistory, expireDataset, queueQuestion,
  }), [dataset, suggestions, health, backendDown, datasetLoading, history, toasts, pendingQuestion, toast, setDatasetResponse, loadDemo, refreshHealth, addHistory, clearHistory, expireDataset]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
