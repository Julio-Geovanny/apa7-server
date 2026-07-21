import { Router } from 'express';
import path from 'path';
import { CONFIG } from '../config.js';

export function createFilesRouter(db) {
  const router = Router();

  router.get('/list/:deviceId', (req, res) => {
    const { deviceId } = req.params;
    const files = db.prepare('SELECT * FROM files WHERE device_id = ? ORDER BY synced_at DESC').all(deviceId);
    res.json(files);
  });

  router.get('/download/:fileId', (req, res) => {
    const { fileId } = req.params;
    const file = db.prepare('SELECT * FROM files WHERE id = ?').get(fileId);
    if (!file) return res.status(404).json({ error: 'File not found' });
    res.download(file.file_path, file.file_name);
  });

  return router;
}
