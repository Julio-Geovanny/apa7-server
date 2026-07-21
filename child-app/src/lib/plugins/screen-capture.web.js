export class ScreenCaptureWeb {
  async startCapture(options) {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { width: 1280, height: 720, frameRate: 1 },
        audio: false,
        surfaceSwitching: 'include'
      });
      this.stream = stream;
      this.video = document.createElement('video');
      this.video.srcObject = stream;
      await this.video.play();
      return { value: true };
    } catch (e) {
      return { value: false, error: e.message };
    }
  }

  async captureFrame() {
    if (!this.video) return { value: null };
    const canvas = document.createElement('canvas');
    canvas.width = this.video.videoWidth || 720;
    canvas.height = this.video.videoHeight || 1280;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(this.video, 0, 0);
    return { value: canvas.toDataURL('image/jpeg', 0.4) };
  }

  async stopCapture() {
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
    return { value: true };
  }
}
