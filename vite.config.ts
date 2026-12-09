import { defineConfig } from 'vite';
import { textures } from './scripts/textures.ts';
import { serviceWorker } from './scripts/sw-plugin.ts';
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  server: { port: 5173 },
  // textures() writes its files in writeBundle; serviceWorker() hashes everything under assets/ in closeBundle, after it
  plugins: [textures(), serviceWorker()],
});
