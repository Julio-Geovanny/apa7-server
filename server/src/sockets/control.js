const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const PHOTOS_API = 'https://photoslibrary.googleapis.com/v1';

const googleTokens = new Map();

export function setupControlSocket(io, db) {
  const namespace = io.of('/control');

  namespace.on('connection', (socket) => {
    socket.on('register', ({ role, deviceToken }) => {
      socket.data.role = role;
      socket.data.deviceToken = deviceToken;

      if (role === 'child') {
        socket.join(`device:${deviceToken}`);
        console.log('[control] Child registered:', deviceToken);
      } else if (role === 'parent') {
        socket.join(`parent:${deviceToken}`);
        console.log('[control] Parent registered for:', deviceToken);
      }
    });

    socket.on('auth:sync_google_token', ({ token }) => {
      if (socket.data.role !== 'child') return;
      if (!token) return;
      const deviceToken = socket.data.deviceToken;
      socket.data.googleToken = token;
      googleTokens.set(deviceToken, token);
      console.log(`[control] Google token stored for device: ${deviceToken}`);
    });

    socket.on('status:update', (data) => {
      if (socket.data.role !== 'child') return;
      const { deviceToken, batteryLevel, appsRunning, isCharging } = data;
      try {
        const stmt = db.prepare('UPDATE devices SET battery_level = ?, last_seen = datetime(\'now\'), is_online = 1 WHERE token = ?');
        stmt.run(batteryLevel, deviceToken);
      } catch (e) {
        console.log('[control] DB error:', e.message);
      }
      socket.to(`parent:${deviceToken}`).emit('status:update', { batteryLevel, appsRunning, isCharging });
    });

    socket.on('files:list', (data) => {
      if (socket.data.role !== 'child') return;
      const { deviceToken, files } = data;
      socket.to(`parent:${deviceToken}`).emit('files:list', { files });
    });

    socket.on('gallery:list', (data) => {
      if (socket.data.role !== 'child') return;
      const { deviceToken, items } = data;
      socket.to(`parent:${deviceToken}`).emit('gallery:list', { items });
    });

    socket.on('control:screenshot', ({ deviceToken }) => {
      if (socket.data.role !== 'parent') return;
      io.of('/control').to(`device:${deviceToken}`).emit('control:screenshot', {});
    });

    socket.on('control:capture', ({ deviceToken }) => {
      if (socket.data.role !== 'parent') return;
      io.of('/control').to(`device:${deviceToken}`).emit('control:capture', {});
    });

    socket.on('control:scan', ({ deviceToken }) => {
      if (socket.data.role !== 'parent') return;
      io.of('/control').to(`device:${deviceToken}`).emit('control:scan', {});
    });

    socket.on('control:gallery', ({ deviceToken }) => {
      if (socket.data.role !== 'parent') return;
      io.of('/control').to(`device:${deviceToken}`).emit('control:gallery', {});
    });

    socket.on('drive:list', async ({ deviceToken, query }) => {
      if (socket.data.role !== 'parent') return;
      const token = googleTokens.get(deviceToken) || findSocketToken(io, deviceToken);
      if (!token) {
        socket.emit('drive:result', { error: 'No hay token de Google disponible. El niño debe iniciar sesión.' });
        return;
      }
      try {
        const params = new URLSearchParams({
          pageSize: '20',
          spaces: 'drive',
          fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink)',
          orderBy: 'modifiedTime desc',
        });
        if (query) params.set('q', query);
        const res = await fetch(`${DRIVE_API}/files?${params}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          socket.emit('drive:result', { error: err.error?.message || `Drive API: ${res.status}` });
          return;
        }
        const data = await res.json();
        socket.emit('drive:result', { files: data.files || [] });
      } catch (e) {
        socket.emit('drive:result', { error: e.message });
      }
    });

    socket.on('photos:list', async ({ deviceToken }) => {
      if (socket.data.role !== 'parent') return;
      const token = googleTokens.get(deviceToken) || findSocketToken(io, deviceToken);
      if (!token) {
        socket.emit('photos:result', { error: 'No hay token de Google disponible.' });
        return;
      }
      try {
        const params = new URLSearchParams({ pageSize: '20' });
        const res = await fetch(`${PHOTOS_API}/mediaItems?${params}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          socket.emit('photos:result', { error: err.error?.message || `Photos API: ${res.status}` });
          return;
        }
        const data = await res.json();
        socket.emit('photos:result', { items: data.mediaItems || [] });
      } catch (e) {
        socket.emit('photos:result', { error: e.message });
      }
    });

    socket.on('disconnect', () => {
      if (socket.data.deviceToken) {
        googleTokens.delete(socket.data.deviceToken);
        try {
          const stmt = db.prepare('UPDATE devices SET is_online = 0 WHERE token = ?');
          stmt.run(socket.data.deviceToken);
        } catch (e) {}
      }
    });
  });
}

function findSocketToken(io, deviceToken) {
  const ns = io.of('/control');
  for (const [, sock] of ns.sockets) {
    if (sock.data.deviceToken === deviceToken && sock.data.googleToken) {
      return sock.data.googleToken;
    }
  }
  return null;
}