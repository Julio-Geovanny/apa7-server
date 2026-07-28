import { Router } from 'express';
import { CONFIG } from '../config.js';

let googleClient = null;

async function getGoogleClient() {
  if (googleClient) return googleClient;
  const { OAuth2Client } = await import('google-auth-library');
  googleClient = new OAuth2Client(CONFIG.GOOGLE_CLIENT_ID);
  return googleClient;
}

export function createAuthRouter(db) {
  const router = Router();

  router.post('/parent/login', (req, res) => {
    const { password } = req.body;
    if (password === CONFIG.PARENT_PASSWORD) {
      return res.json({ ok: true, token: 'parent-' + Date.now() });
    }
    res.status(401).json({ ok: false, error: 'Invalid password' });
  });

  router.post('/child/google', async (req, res) => {
    const { credential } = req.body;

    if (!credential) {
      return res.status(400).json({ ok: false, error: 'No credential provided' });
    }

    if (!CONFIG.GOOGLE_CLIENT_ID) {
      return res.status(500).json({ ok: false, error: 'Google OAuth no configurado en el servidor' });
    }

    try {
      const client = await getGoogleClient();
      const ticket = await client.verifyIdToken({
        idToken: credential,
        audience: CONFIG.GOOGLE_CLIENT_ID,
      });

      const payload = ticket.getPayload();
      if (!payload) {
        return res.status(401).json({ ok: false, error: 'Token inválido' });
      }

      res.json({
        ok: true,
        childToken: CONFIG.CHILD_TOKEN,
        user: {
          name: payload.name,
          email: payload.email,
          picture: payload.picture,
          sub: payload.sub,
        },
      });
    } catch (e) {
      console.error('[auth] Google verification error:', e.message);
      res.status(401).json({ ok: false, error: 'Error verificando credencial Google: ' + e.message });
    }
  });

  router.get('/child/google/config', (req, res) => {
    res.json({
      enabled: !!CONFIG.GOOGLE_CLIENT_ID,
      clientId: CONFIG.GOOGLE_CLIENT_ID || null,
      androidClientId: CONFIG.GOOGLE_ANDROID_CLIENT_ID || null,
    });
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
