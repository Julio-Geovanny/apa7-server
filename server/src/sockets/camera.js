export function setupCameraSocket(io, db) {
  const namespace = io.of('/camera');

  namespace.on('connection', (socket) => {
    socket.on('register', ({ role, deviceToken }) => {
      socket.data.role = role;
      socket.data.deviceToken = deviceToken;

      if (role === 'child') {
        socket.join(`device:${deviceToken}`);
        console.log('[camera] Child registered:', deviceToken);
      } else if (role === 'parent') {
        socket.join(`parent:${deviceToken}`);
        console.log('[camera] Parent registered for:', deviceToken);
      }
    });

    socket.on('camera:snapshot', (data) => {
      if (socket.data.role !== 'child') return;
      const { deviceToken, image, isFrontCamera } = data;
      socket.to(`parent:${deviceToken}`).emit('camera:snapshot', { image, isFrontCamera });
    });

    socket.on('control:capture', ({ deviceToken }) => {
      if (socket.data.role !== 'parent') return;
      io.of('/camera').to(`device:${deviceToken}`).emit('control:capture', {});
    });

    socket.on('disconnect', () => {
      console.log('[camera] Disconnected:', socket.id);
    });
  });
}
