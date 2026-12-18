import type { AskResponse, DatasetResponse, Health, HistoryTurn, PreviewResponse } from '../types';

const KEY = 'insightflow.apiUrl';
const DEFAULT = (import.meta.env.VITE_API_URL as string | undefined) || 'http://localhost:8787';
export const getApiUrl = () => { try { return (localStorage.getItem(KEY) || DEFAULT).replace(/\/$/, ''); } catch { return DEFAULT; } };
export const setApiUrl = (u: string) => { try { if (u) localStorage.setItem(KEY, u); else localStorage.removeItem(KEY); } catch { /* storage blocked */ } };
export const defaultApiUrl = DEFAULT;

export class ApiError extends Error {
  code: string; status: number;
  constructor(code: string, message: string, status = 0) { super(message); this.code = code; this.status = status; }
}

async function parse<T>(res: Response): Promise<T> {
  let data: unknown = null;
  try { data = await res.json(); } catch { /* not json */ }
  if (!res.ok) {
    const e = (data as { error?: { code: string; message: string } } | null)?.error;
    throw new ApiError(e?.code || 'http_error', e?.message || `Request failed (${res.status}).`, res.status);
  }
  return data as T;
}
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try { res = await fetch(getApiUrl() + path, init); }
  catch { throw new ApiError('network', `Cannot reach the backend at ${getApiUrl()}. Check that the server is running.`); }
  return parse<T>(res);
}

export const api = {
  health: () => request<Health>('/api/health'),
  schema: (id: string) => request<DatasetResponse>(`/api/dataset/schema?datasetId=${encodeURIComponent(id)}`),
  preview: (id: string, limit = 20) => request<PreviewResponse>(`/api/dataset/preview?datasetId=${encodeURIComponent(id)}&limit=${limit}`),
  ask: (datasetId: string, question: string, history: HistoryTurn[]) =>
    request<AskResponse>('/api/agent/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ datasetId, question, history }) }),
  upload(file: File, onProgress: (pct: number) => void): Promise<DatasetResponse> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', getApiUrl() + '/api/dataset/upload');
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
      xhr.onerror = () => reject(new ApiError('network', `Cannot reach the backend at ${getApiUrl()}.`));
      xhr.onload = () => {
        let data: any = null;
        try { data = JSON.parse(xhr.responseText); } catch { /* ignore */ }
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else reject(new ApiError(data?.error?.code || 'http_error', data?.error?.message || `Upload failed (${xhr.status}).`, xhr.status));
      };
      const fd = new FormData(); fd.append('file', file);
      xhr.send(fd);
    });
  },
};
