import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { ask } from '../agent/agent.js';

export const agent = Router();
const limiter = rateLimit({
  windowMs: 60_000, limit: Number(process.env.ASK_RATE_LIMIT || 30), standardHeaders: true, legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: { code: 'rate_limited', message: 'Too many questions. Please wait a minute and try again.' } }),
});

agent.post('/agent/ask', limiter, async (req, res, next) => {
  try {
    const { datasetId, question, history } = req.body || {};
    res.json(await ask({ datasetId: String(datasetId || ''), question, history }));
  } catch (e) { next(e); }
});
