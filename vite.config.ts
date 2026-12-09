import { defineConfig } from 'vite';
import { textures } from './scripts/textures.ts';
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  server: { port: 5173 },
  plugins: [textures()],
});
