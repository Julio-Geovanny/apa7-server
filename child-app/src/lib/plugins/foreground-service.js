import { registerPlugin } from '@capacitor/core';

const ForegroundService = registerPlugin('ForegroundService', {
  web: () => import('./foreground-service.web').then(m => new m.ForegroundServiceWeb()),
});

export default ForegroundService;
