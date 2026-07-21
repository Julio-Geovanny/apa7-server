export class ForegroundServiceWeb {
  async start(options) {
    console.log('[ForegroundService] Started with notification:', options?.title);
    return { value: true };
  }

  async update(options) {
    console.log('[ForegroundService] Updated:', options?.content);
    return { value: true };
  }

  async stop() {
    console.log('[ForegroundService] Stopped');
    return { value: true };
  }

  async isRunning() {
    return { value: false };
  }
}
