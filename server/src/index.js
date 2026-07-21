import fs from 'fs';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { CONFIG } from './config.js';
import db from './db/database.js';
import { createAuthRouter } from './routes/auth.js';
import { createStatusRouter } from './routes/status.js';
import { createFilesRouter } from './routes/files.js';
import { createGalleryRouter } from './routes/gallery.js';
import { createConfigRouter } from './routes/config.js';
import { setupScreenSocket } from './sockets/screen.js';
import { setupCameraSocket } from './sockets/camera.js';
import { setupControlSocket } from './sockets/control.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, '..', '..');

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

app.use(cors());
app.use(express.json({ limit: '50mb' }));

app.use('/api/auth', createAuthRouter(db));
app.use('/api/status', createStatusRouter(db));
app.use('/api/files', createFilesRouter(db));
app.use('/api/gallery', createGalleryRouter(db));
app.use('/api/config', createConfigRouter());

function injectConfig(htmlPath) {
  return (req, res) => {
    const serverUrl = CONFIG.DEPLOYED_URL || `${req.protocol}://${req.get('host')}`;
    const configScript = `<script>window.__APA7_CONFIG__ = ${JSON.stringify({
      serverUrl,
      deviceToken: CONFIG.CHILD_TOKEN,
    })}</script>`;
    const content = fs.readFileSync(htmlPath, 'utf-8');
    const injected = content.replace('</head>', `${configScript}</head>`);
    res.type('html').send(injected);
  };
}

const parentHtml = path.join(rootDir, 'parent-dashboard', 'dist', 'index.html');
const childHtml = path.join(rootDir, 'child-app', 'dist', 'index.html');

app.use('/parent', express.static(path.join(rootDir, 'parent-dashboard', 'dist')));
app.use('/parent', (req, res) => injectConfig(parentHtml)(req, res));

app.use(express.static(path.join(rootDir, 'child-app', 'dist')));
app.use((req, res) => injectConfig(childHtml)(req, res));

setupScreenSocket(io, db);
setupCameraSocket(io, db);
setupControlSocket(io, db);

httpServer.listen(CONFIG.PORT, CONFIG.HOST, () => {
  console.log(`[server] APA7 Backend running on ${CONFIG.HOST}:${CONFIG.PORT}`);
  if (CONFIG.DEPLOYED_URL) {
    console.log(`[server] Deployed at: ${CONFIG.DEPLOYED_URL}`);
  }
  console.log(`[server] Child app:      http://localhost:${CONFIG.PORT}`);
  console.log(`[server] Parent dashboard: http://localhost:${CONFIG.PORT}/parent`);
});
