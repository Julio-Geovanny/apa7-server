import { registerPlugin } from '@capacitor/core';

const ScreenCapture = registerPlugin('ScreenCapture', {
  web: () => import('./screen-capture.web').then(m => new m.ScreenCaptureWeb()),
});

export default ScreenCapture;
