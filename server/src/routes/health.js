import { Router } from 'express';
import { config } from '../lib/config.js';
import { geminiConfigured } from '../agent/gemini.js';

export const health = Router();
health.get('/health', (_req, res) => {
  res.json({
    status: 'ok', version: config.version,
    gemini: { configured: geminiConfigured(), model: config.geminiModel() },
    offlineFallback: config.offlineFallback(),
    supabase: { configured: Boolean(config.supabaseUrl() && config.supabaseKey()) },
    limits: config.limits, demoDatasetId: config.demoId,
  });
});
