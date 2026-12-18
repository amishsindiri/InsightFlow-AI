import 'dotenv/config';

const bool = (v, d) => (v === undefined || v === '' ? d : String(v).toLowerCase() === 'true');

export const config = {
  port: Number(process.env.PORT || 8787),
  geminiKey: () => process.env.GEMINI_API_KEY || '',
  geminiModel: () => process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  geminiBase: () => (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/$/, ''),
  geminiTimeoutMs: Number(process.env.GEMINI_TIMEOUT_MS || 25000),
  corsOrigins: () =>
    (process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173').split(',').map((s) => s.trim()).filter(Boolean),
  offlineFallback: () => bool(process.env.ENABLE_OFFLINE_FALLBACK, true),
  supabaseUrl: () => process.env.SUPABASE_URL || '',
  supabaseKey: () => process.env.SUPABASE_ANON_KEY || '',
  limits: {
    maxFileMb: 5,
    maxRows: 100000,
    maxColumns: 60,
    maxResultRows: 500,
    queryTimeoutMs: Number(process.env.QUERY_TIMEOUT_MS || 5000),
  },
  datasetTtlMs: 3 * 60 * 60 * 1000,
  maxDatasets: 25,
  demoId: 'demo-sales',
  version: '1.0.0',
};

export class AppError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}
