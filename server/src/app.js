import express from 'express';
import cors from 'cors';
import { config, AppError } from './lib/config.js';
import { health } from './routes/health.js';
import { dataset } from './routes/dataset.js';
import { agent } from './routes/agent.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(cors({
    origin: (origin, cb) => (!origin || config.corsOrigins().includes(origin) ? cb(null, true) : cb(null, false)),
    methods: ['GET', 'POST', 'OPTIONS'],
  }));
  app.use(express.json({ limit: '256kb' }));
  app.use('/api', health, dataset, agent);
  app.use('/api', (_req, _res, next) => next(new AppError('not_found', 'Unknown endpoint.', 404)));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof AppError) return res.status(err.status).json({ error: { code: err.code, message: err.message } });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: { code: 'invalid_json', message: 'Request body is not valid JSON.' } });
    if (err?.type === 'entity.too.large') return res.status(413).json({ error: { code: 'payload_too_large', message: 'Request body is too large.' } });
    console.error('[error]', err?.message);
    res.status(500).json({ error: { code: 'internal_error', message: 'Something went wrong on the server. Please try again.' } });
  });
  return app;
}
export const app = createApp();
