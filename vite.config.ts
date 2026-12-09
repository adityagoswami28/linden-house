import { defineConfig } from 'vite';
import { serviceWorker } from './scripts/sw-plugin.ts';
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  server: { port: 5173 },
  plugins: [serviceWorker()],
});
