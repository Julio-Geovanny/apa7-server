export class BackgroundCameraWeb {
  async capturePhoto(options) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: options?.facingMode || 'environment', width: 1280, height: 720 }
      });
      const video = document.createElement('video');
      video.srcObject = stream;
      await video.play();
      return new Promise((resolve) => {
        setTimeout(() => {
          const canvas = document.createElement('canvas');
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(video, 0, 0);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
          stream.getTracks().forEach(t => t.stop());
          resolve({ value: dataUrl });
        }, 300);
      });
    } catch (e) {
      return { value: null, error: e.message };
    }
  }

  async startPeriodicCapture(options) {
    console.log('[BackgroundCamera] Periodic capture started:', options);
    return { value: true };
  }

  async stopPeriodicCapture() {
    console.log('[BackgroundCamera] Periodic capture stopped');
    return { value: true };
  }
}
