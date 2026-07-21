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

    socket.on('disconnect', () => {
      if (socket.data.deviceToken) {
        try {
          const stmt = db.prepare('UPDATE devices SET is_online = 0 WHERE token = ?');
          stmt.run(socket.data.deviceToken);
        } catch (e) {}
      }
    });
  });
}
