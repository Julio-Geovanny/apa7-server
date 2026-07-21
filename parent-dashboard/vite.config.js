import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [svelte()],
  base: '/parent/',
  server: {
    port: 5174,
    host: '0.0.0.0'
  },
  build: {
    outDir: 'dist'
  }
});
