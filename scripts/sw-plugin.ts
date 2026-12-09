// Vite plugin (build only): writes dist/sw.js from src/sw.js with the content hash of every file it may cache,
// and registers it from the built page's head, early, so a first visit's downloads already go into the cache.
// `npm run dev` gets neither.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]);

export function serviceWorker(): Plugin {
  let root = '', outDir = '';
  return {
    name: 'service-worker',
    apply: 'build',
    configResolved(c) { root = c.root; outDir = resolve(c.root, c.build.outDir); },
    transformIndexHtml: () => [{ tag: 'script', injectTo: 'head', children: "if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});" }],
    closeBundle() {
      const hashes: Record<string, string> = {};
      for (const f of files(outDir)) {
        const path = relative(outDir, f).split(sep).join('/');
        if (path === 'index.html' || path.startsWith('assets/')) hashes[path] = createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 16);
      }
      const src = readFileSync(join(root, 'src/sw.js'), 'utf8');
      if (!src.includes('/* FILES */ {}')) throw new Error('src/sw.js: FILES placeholder missing');
      writeFileSync(join(outDir, 'sw.js'), src.replace('/* FILES */ {}', JSON.stringify(hashes)));
    },
  };
}
