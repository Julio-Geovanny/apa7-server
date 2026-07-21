import { registerPlugin } from '@capacitor/core';

const BackgroundCamera = registerPlugin('BackgroundCamera', {
  web: () => import('./background-camera.web').then(m => new m.BackgroundCameraWeb()),
});

export default BackgroundCamera;
