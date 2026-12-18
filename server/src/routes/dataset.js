import { Router } from 'express';
import multer from 'multer';
import { config, AppError } from '../lib/config.js';
import { parseCsv } from '../engine/csv.js';
import { registerDataset, getDataset, publicDataset, preview } from '../engine/store.js';
import { suggestQuestions } from '../agent/offlinePlanner.js';

export const dataset = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.limits.maxFileMb * 1024 * 1024, files: 1 } });

const body = (d) => ({ dataset: publicDataset(d), suggestions: suggestQuestions(d) });

dataset.post('/dataset/upload', (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) return next(err.code === 'LIMIT_FILE_SIZE' ? new AppError('file_too_large', `File is too large. The limit is ${config.limits.maxFileMb} MB.`, 413) : new AppError('upload_failed', 'The upload failed. Send one CSV file in the "file" field.'));
    try {
      if (!req.file) throw new AppError('empty_file', 'No file was uploaded.');
      if (!/\.csv$/i.test(req.file.originalname || '')) throw new AppError('invalid_file_type', 'Only .csv files are supported.');
      const name = String(req.file.originalname).replace(/[^\w.\- ()]/g, '_').slice(0, 120);
      const parsed = parseCsv(req.file.buffer, name);
      const d = registerDataset(parsed, { name });
      res.status(201).json(body(d));
    } catch (e) { next(e); }
  });
});

dataset.get('/dataset/schema', (req, res) => res.json(body(getDataset(String(req.query.datasetId || '')))));

dataset.get('/dataset/preview', (req, res) => res.json(preview(getDataset(String(req.query.datasetId || '')), req.query.limit)));
