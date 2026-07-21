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

export function createParentSocket(namespace = '') {
  const serverUrl = getServerUrl();
  const deviceToken = DEFAULT_TOKEN;

  const socket = io(`${serverUrl}${namespace}`, {
    transports: ['websocket'],
    auth: { token: deviceToken },
    reconnection: true,
    reconnectionDelay: 3000,
    reconnectionAttempts: 20,
  });

  socket.on('connect', () => {
    console.log(`[parent] Connected to ${serverUrl}${namespace || '/'}`);
    socket.emit('register', { role: 'parent', deviceToken });
  });

  return socket;
}
