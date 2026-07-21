import { Router } from 'express';
import path from 'path';

export function createGalleryRouter(db) {
  const router = Router();

  router.get('/list/:deviceId', (req, res) => {
    const { deviceId } = req.params;
    const items = db.prepare('SELECT * FROM gallery_items WHERE device_id = ? ORDER BY synced_at DESC').all(deviceId);
    res.json(items);
  });

  router.get('/photo/:itemId', (req, res) => {
    const { itemId } = req.params;
    const item = db.prepare('SELECT * FROM gallery_items WHERE id = ?').get(itemId);
    if (!item) return res.status(404).json({ error: 'Item not found' });
    res.sendFile(item.original_path);
  });

  return router;
}
