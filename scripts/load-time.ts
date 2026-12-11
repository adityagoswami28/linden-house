// npx tsx scripts/load-time.ts [dir[?query]]... : cold-visit download size and time, per built site and query,
// on a throttled phone and desktop profile (default: dist, then dist?videoMode=1). The site is served like GitHub
// Pages (gzip on text, geometry and JSON; images as they are), with the service worker blocked so every request is
// a plain network fetch the throttle and the byte count see. Milestones, from the start of navigation:
//   plan    the loader is gone and the ink plan is on screen
//   colour  the scroll may first go past the plan into colour (the gate has moved)
//   all     every image is in: the whole story and walking are open
// Bytes are wire bytes of the requests finished by then. `--runs n` repeats each (median shown); `--json` prints rows.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';
import { launch } from './lib';

const PROFILES = {
  // a phone on decent 4G: 12 Mbit/s down, 70 ms round trip, a 390 × 844 screen at 3×
  phone: { viewport: { width: 390, height: 844 }, dpr: 3, mobile: true, mbps: 12, latency: 70 },
  // a laptop on fast Wi-Fi: 50 Mbit/s, 20 ms
  desktop: { viewport: { width: 1440, height: 900 }, dpr: 2, mobile: false, mbps: 50, latency: 20 },
};
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp4': 'video/mp4' };
const GZIP = new Set(['.html', '.js', '.css', '.json', '.gltf', '.bin', '.svg']);

async function pagesLike(dir: string) {
  const server = createServer(async (req, res) => {
    try {
      let p = normalize(join(dir, decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)));
      if ((await stat(p).catch(() => null))?.isDirectory()) p = join(p, 'index.html');
      let body = await readFile(p);
      const head: Record<string, string> = { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream', 'cache-control': 'no-store' };
      if (GZIP.has(extname(p)) && /gzip/.test(String(req.headers['accept-encoding']))) { body = gzipSync(body); head['content-encoding'] = 'gzip'; }
      res.writeHead(200, { ...head, 'content-length': String(body.length) }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}/`, close: () => server.close() };
}

const args = process.argv.slice(2);
const runs = Number(args[args.indexOf('--runs') + 1]) || 1;
const targets = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--runs');
if (!targets.length) targets.push('dist', 'dist?videoMode=1');
const browser = await launch();
const rows: Record<string, unknown>[] = [];
const MB = (b: number) => (b / 1e6).toFixed(1);
for (const target of targets) {
  const [dir, query = ''] = target.split('?');
  const site = await pagesLike(dir);
  for (const [name, pr] of Object.entries(PROFILES)) {
    const results: Record<'plan' | 'colour' | 'all' | 'planB' | 'colourB' | 'allB', number>[] = [];
    for (let run = 0; run < runs; run++) {
      const ctx = await browser.newContext({ viewport: pr.viewport, deviceScaleFactor: pr.dpr, isMobile: pr.mobile, hasTouch: pr.mobile, serviceWorkers: 'block' });
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: pr.latency, downloadThroughput: (pr.mbps * 1e6) / 8, uploadThroughput: (pr.mbps * 1e6) / 8 });
      const done: { t: number; bytes: number }[] = [];
      cdp.on('Network.loadingFinished', (e: { encodedDataLength: number }) => done.push({ t: Date.now(), bytes: e.encodedDataLength }));
      const t0 = Date.now();
      await page.goto(site.url + (query ? `?${query}` : ''), { waitUntil: 'commit' });
      const at: Record<string, number> = {};
      for (let gate0 = -1; Date.now() - t0 < 600_000;) {
        const s = await page.evaluate(`(() => { const a = window.__app, st = a && a.state(); return { plan: !!document.querySelector('#loader.done'), gate: st ? st.gate : -1, loaded: !!(st && st.loaded && st.gate >= 1) }; })()`).catch(() => null) as { plan: boolean; gate: number; loaded: boolean } | null;
        const now = Date.now() - t0;
        if (s?.plan && at.plan === undefined) { at.plan = now; gate0 = s.gate; }
        if (s && at.plan !== undefined && at.colour === undefined && s.gate > gate0 + 1e-6) at.colour = now;
        if (s?.loaded) { at.all = now; at.colour ??= now; break; }
        await new Promise((r) => setTimeout(r, 100));
      }
      const bytesBy = (ms?: number) => ms === undefined ? NaN : done.filter((d) => d.t - t0 <= ms + 100).reduce((a, d) => a + d.bytes, 0);
      results.push({ plan: at.plan, colour: at.colour, all: at.all, planB: bytesBy(at.plan), colourB: bytesBy(at.colour), allB: bytesBy(at.all) });
      await ctx.close();
    }
    const med = (k: keyof (typeof results)[0]) => { const v = results.map((r) => r[k]).sort((a, b) => a - b); return v[v.length >> 1]; };
    const row = { target, profile: name, plan: med('plan'), colour: med('colour'), all: med('all'), planMB: MB(med('planB')), colourMB: MB(med('colourB')), allMB: MB(med('allB')), transferAllS: ((med('allB') * 8) / (pr.mbps * 1e6)).toFixed(1) };
    rows.push(row);
    const s = (ms: number) => (ms / 1000).toFixed(1).padStart(5);
    console.log(`${target.padEnd(28)} ${name.padEnd(8)} plan ${s(row.plan)} s ${row.planMB.padStart(6)} MB · colour ${s(row.colour)} s ${row.colourMB.padStart(6)} MB · all ${s(row.all)} s ${row.allMB.padStart(6)} MB (transfer alone ${row.transferAllS} s)`);
  }
  site.close();
}
await browser.close();
if (args.includes('--json')) console.log(JSON.stringify(rows, null, 2));
