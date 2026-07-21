import { createWorker } from 'tesseract.js';

let worker = null;
let workerReady = false;
let currentLogger = null;

export async function ocrImage(imageSource, options = {}) {
  const { language = 'spa', logger = null } = options;

  try {
    currentLogger = logger;

    if (!worker || !workerReady) {
      worker = await createWorker(language, 1, {
        logger: (msg) => {
          if (currentLogger) currentLogger(msg);
        },
      });
      workerReady = true;
    } else {
      await worker.setLanguage(language);
    }

    const result = await worker.recognize(imageSource);

    return {
      text: (result.data.text || '').trim(),
      confidence: result.data.confidence || 0,
      lines: result.data.lines?.map(l => ({
        text: l.text,
        confidence: l.confidence,
        bbox: l.bbox,
      })) || [],
      words: result.data.words?.map(w => ({
        text: w.text,
        confidence: w.confidence,
        bbox: w.bbox,
      })) || [],
      paragraphs: result.data.paragraphs?.map(p => ({
        text: p.text,
        confidence: p.confidence,
      })) || [],
    };
  } catch (e) {
    workerReady = false;
    throw new Error(`OCR: ${e.message}`);
  }
}

export async function ocrImageFromFile(file, options = {}) {
  return ocrImage(file, options);
}

export async function ocrImageFromUrl(url, options = {}) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise((resolve, reject) => {
    let done = false;
    img.onload = () => { if (!done) { done = true; resolve(); } };
    img.onerror = () => { if (!done) { done = true; reject(new Error(`No se pudo cargar: ${url}`)); } };
    img.src = url;
    setTimeout(() => { if (!done) { done = true; reject(new Error('Timeout cargando imagen')); } }, 30000);
  });

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);

  return ocrImage(canvas, options);
}

export async function terminateOcr() {
  if (worker) {
    try { await worker.terminate(); } catch (_) {}
    worker = null;
    workerReady = false;
  }
}
