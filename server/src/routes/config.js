import { Router } from 'express';
import { CONFIG } from '../config.js';

/**
 * GET /api/config/client
 * Returns client-side configuration (no secrets).
 */
export function createConfigRouter() {
  const router = Router();

  router.get('/client', (req, res) => {
    res.json({
      serverUrl: CONFIG.DEPLOYED_URL || `${req.protocol}://${req.get('host')}`,
      wsPath: '',
    });
  });

  return router;
}
