import { Router } from 'express';
import { CONFIG } from '../config.js';

export function createAuthRouter(db) {
  const router = Router();

  router.post('/parent/login', (req, res) => {
    const { password } = req.body;
    if (password === CONFIG.PARENT_PASSWORD) {
      return res.json({ ok: true, token: 'parent-' + Date.now() });
    }
    res.status(401).json({ ok: false, error: 'Invalid password' });
  });

  router.post('/child/register', (req, res) => {
    const { token, name } = req.body;
    if (token !== CONFIG.CHILD_TOKEN) {
      return res.status(401).json({ ok: false, error: 'Invalid token' });
    }
    const stmt = db.prepare('INSERT OR IGNORE INTO devices (name, token) VALUES (?, ?)');
    stmt.run(name || 'Child Device', token);
    res.json({ ok: true });
  });

  return router;
}
