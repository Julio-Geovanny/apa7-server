export function setupScreenSocket(io, db) {
  const namespace = io.of('/screen');

  namespace.on('connection', (socket) => {
    console.log('[screen] Client connected:', socket.id);

    socket.on('register', ({ role, deviceToken }) => {
      socket.data.role = role;
      socket.data.deviceToken = deviceToken;

      if (role === 'child') {
        socket.join(`device:${deviceToken}`);
        console.log('[screen] Child registered:', deviceToken);
      } else if (role === 'parent') {
        socket.join(`parent:${deviceToken}`);
        console.log('[screen] Parent registered for:', deviceToken);
      }
    });

    socket.on('screen:frame', (data) => {
      if (socket.data.role !== 'child') return;
      const { deviceToken, image } = data;
      socket.to(`parent:${deviceToken}`).emit('screen:frame', { image });
    });

    socket.on('disconnect', () => {
      console.log('[screen] Disconnected:', socket.id);
    });
  });
}
