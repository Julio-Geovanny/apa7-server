import { io } from 'socket.io-client';

const DEFAULT_URL = 'https://apa7-server.onrender.com';
const DEFAULT_TOKEN = 'child-apa7-token';

function getServerUrl() {
  const fromConfig = window.__APA7_CONFIG__?.serverUrl;
  if (fromConfig) return fromConfig;

  const stored = localStorage.getItem('apa7_server_url');
  if (stored) return stored;

  const params = new URLSearchParams(window.location.search);
  const fromUrl = params.get('server');
  if (fromUrl) {
    localStorage.setItem('apa7_server_url', fromUrl);
    return fromUrl;
  }

  return DEFAULT_URL;
}

function getDeviceToken() {
  const stored = localStorage.getItem('apa7_device_token');
  if (stored) return stored;

  const fromConfig = window.__APA7_CONFIG__?.deviceToken;
  if (fromConfig) return fromConfig;

  return DEFAULT_TOKEN;
}

export function createSocketConnection(namespace = '') {
  const serverUrl = getServerUrl();
  const deviceToken = getDeviceToken();

  const socket = io(`${serverUrl}${namespace}`, {
    transports: ['websocket'],
    auth: { token: deviceToken },
    reconnection: true,
    reconnectionDelay: 5000,
    reconnectionAttempts: 20,
  });

  socket.on('connect', () => {
    console.log(`[socket] Connected to ${serverUrl}${namespace || '/'}`);
    socket.emit('register', { role: 'child', deviceToken });
  });

  socket.on('disconnect', (reason) => {
    console.log('[socket] Disconnected:', reason);
  });

  socket.on('connect_error', (err) => {
    console.log('[socket] Connection error:', err.message);
  });

  return socket;
}
