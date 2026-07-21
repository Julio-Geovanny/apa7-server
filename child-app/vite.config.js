import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [svelte()],
  server: {
    port: 5173,
    host: '0.0.0.0'
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0
  },
  optimizeDeps: {
    include: ['mammoth', 'pdfjs-dist', 'tesseract.js', 'docx']
  }
});
