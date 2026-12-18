import type { HistoryEntry } from '../types';

const HKEY = 'insightflow.history.v1', DKEY = 'insightflow.dataset.v1';
export function loadHistory(): HistoryEntry[] { try { return JSON.parse(localStorage.getItem(HKEY) || '[]'); } catch { return []; } }
export function saveHistory(h: HistoryEntry[]) { try { localStorage.setItem(HKEY, JSON.stringify(h.slice(0, 50))); } catch { /* quota or blocked */ } }
export function loadDatasetId(): string | null { try { return localStorage.getItem(DKEY); } catch { return null; } }
export function saveDatasetId(id: string | null) { try { if (id) localStorage.setItem(DKEY, id); else localStorage.removeItem(DKEY); } catch { /* ignore */ } }
