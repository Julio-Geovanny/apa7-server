import { Router } from 'express';

export function createStatusRouter(db) {
  const router = Router();

  router.get('/device', (req, res) => {
    const device = db.prepare('SELECT * FROM devices ORDER BY last_seen DESC LIMIT 1').get();
    res.json(device || {});
  });

  router.get('/devices', (req, res) => {
    const devices = db.prepare('SELECT * FROM devices ORDER BY last_seen DESC').all();
    res.json(devices);
  });

  return router;
}
