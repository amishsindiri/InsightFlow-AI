import { useRef, useState } from 'react';
import { UploadCloud, Loader2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useApp } from '../state';

const MAX_MB = 5;
export function Uploader() {
  const { setDatasetResponse, toast } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [pct, setPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const go = async (file: File | undefined) => {
    setError(null);
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) return setError('Only .csv files are supported.');
    if (file.size === 0) return setError('That file is empty.');
    if (file.size > MAX_MB * 1024 * 1024) return setError(`File is too large (${(file.size / 1048576).toFixed(1)} MB). The limit is ${MAX_MB} MB.`);
    setPct(0);
    try {
      const r = await api.upload(file, setPct);
      setDatasetResponse(r.dataset, r.suggestions); toast(`Loaded ${r.dataset.name}`);
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Upload failed.'); }
    finally { setPct(null); if (input.current) input.current.value = ''; }
  };

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); go(e.dataTransfer.files[0]); }}
        className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${drag ? 'border-cyan bg-cyan/10' : 'border-line-strong bg-white/[0.02]'}`}
      >
        {pct === null ? <UploadCloud className="mx-auto text-brand" size={36} /> : <Loader2 className="mx-auto text-cyan animate-spin" size={36} />}
        <p className="mt-3 text-white font-medium">{pct === null ? 'Drag & drop a CSV file here' : `Uploading… ${pct}%`}</p>
        <p className="text-sm text-slate-400">or</p>
        <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => go(e.target.files?.[0])} />
        <button className="btn btn-primary mt-2" disabled={pct !== null} onClick={() => input.current?.click()}>Browse files</button>
        <p className="mt-3 text-xs text-slate-500">.csv only · up to {MAX_MB} MB · 100,000 rows · 60 columns</p>
        {pct !== null && <div className="mt-3 h-1.5 rounded bg-white/10 overflow-hidden max-w-xs mx-auto"><div className="h-full bg-gradient-to-r from-accent-deep to-accent transition-all" style={{ width: `${pct}%` }} /></div>}
      </div>
      {error && <div role="alert" className="mt-3 rounded-xl border border-red-500/30 bg-red-950/40 p-3 text-sm text-red-200">{error}</div>}
    </div>
  );
}
