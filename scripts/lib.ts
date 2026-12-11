// Shared helpers for capture and verify: a static server for dist/, a GPU-backed Chromium, page loading.
import { createServer, type Server } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright';
import { PNG } from 'pngjs';

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

/** The quality tier the capture scripts load (src/tier.ts): the video tier (?videoMode=1, today's full look) unless
 * TIER=live. Each tier keeps its own screenshots: artifacts/ for video, artifacts/live/ for live. */
export const LIVE = process.env.TIER === 'live';
export const ART = LIVE ? 'artifacts/live' : 'artifacts';
/** a page url in the tier being checked */
export const inTier = (url: string) => (LIVE ? url : `${url}${url.includes('?') ? '&' : '?'}videoMode=1`);

export async function serve(dir = 'dist', port = 0): Promise<{ url: string; close: () => Promise<void> }> {
  const server: Server = createServer(async (req, res) => {
    try {
      const u = new URL(req.url ?? '/', 'http://x');
      let p = normalize(join(dir, decodeURIComponent(u.pathname)));
      if (!p.startsWith(normalize(dir))) { res.writeHead(403).end(); return; }
      if ((await stat(p).catch(() => null))?.isDirectory()) p = join(p, 'index.html');
      const body = await readFile(p);
      res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', () => r()));
  const actual = (server.address() as { port: number }).port;
  return { url: `http://127.0.0.1:${actual}/`, close: () => new Promise((r) => server.close(() => r())) };
}

/** System Google Chrome in headless mode renders through the GPU (ANGLE/Metal on macOS). Where it is not
 * installed, Playwright's own Chromium (`npx playwright install chromium`). */
export async function launch(): Promise<Browser> {
  const o = { headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'] };
  return chromium.launch({ ...o, channel: 'chrome' }).catch(() => chromium.launch({ ...o, channel: 'chromium' }));
}

export interface Opened { page: Page; consoleErrors: string[]; gl: string }

export async function open(browser: Browser, url: string, viewport: { width: number; height: number }, dpr = 1): Promise<Opened> {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr });
  const page = await ctx.newPage();
  const consoleErrors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push(String(e)));
  await page.goto(inTier(url), { waitUntil: 'load' });
  const hasApp = await page.waitForFunction(() => (window as any).__app?.ready, null, { timeout: 30000 }).then(() => true).catch(() => false);
  if (!hasApp) throw new Error(`window.__app missing on ${url}`);
  await page.evaluate(() => (window as any).__app.ready);
  await frames(page, 2);
  const gl = await page.evaluate(`(() => { const c = document.createElement('canvas').getContext('webgl2'); const e = c && c.getExtension('WEBGL_debug_renderer_info'); return e ? String(c.getParameter(e.UNMASKED_RENDERER_WEBGL)) : 'unknown'; })()`) as string;
  return { page, consoleErrors, gl };
}

export async function frames(page: Page, n = 2) {
  // string form: tsx would otherwise inject a __name helper that does not exist in the page
  await page.evaluate(`new Promise((r) => { let i = 0; function f() { if (++i >= ${n}) r(); else requestAnimationFrame(f); } requestAnimationFrame(f); })`);
}

/** a capture is blank if it is (nearly) one flat colour */
export function blankness(png: Buffer) {
  const img = PNG.sync.read(png);
  const n = img.width * img.height;
  let s = 0, s2 = 0;
  const colours = new Map<number, number>();
  for (let i = 0; i < n; i += 7) {
    const r = img.data[i * 4], g = img.data[i * 4 + 1], b = img.data[i * 4 + 2];
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    s += l; s2 += l * l;
    const key = (r >> 3) << 10 | (g >> 3) << 5 | (b >> 3);
    colours.set(key, (colours.get(key) ?? 0) + 1);
  }
  const m = n / 7;
  const std = Math.sqrt(Math.max(0, s2 / m - (s / m) ** 2));
  // share of the single most common colour: a flat fill (or a fill with a speck) is ~100%
  const dominant = Math.max(...colours.values()) / Math.ceil(m);
  // (An earlier rule also called anything with < 12 colours blank, which wrongly failed the deliberately
  // two-tone ?view=top render. Blank means flat, so the test is contrast and the dominant-colour share.)
  return { std, colours: colours.size, dominant, blank: std < 2 || dominant > 0.995, width: img.width, height: img.height };
}
