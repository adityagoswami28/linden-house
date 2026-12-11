// npx tsx scripts/compare.ts <dirA[?query]> <dirB[?query]> [--out dir]: renders the same poses from two built sites
// and compares them pixel by pixel (e.g. `dist-main dist?videoMode=1` must be identical; `dist?videoMode=1 dist`
// measures what the live tier changes). Poses: eight scroll positions and the seven room views, at a phone
// (430×932 @3) and a desktop (1440×900 @1.75) size, the clock pinned (?t=12) and the ambient-occlusion noise
// seeded. A site compared with itself gives 0 differing pixels on SwiftShader; on the M4 Pro's GPU, main against
// itself differs in 275 px by 1 level at phone p0.00 and nowhere else. Prints, per pose, the differing pixels, the
// largest channel difference and the PSNR; --out saves both frames side by side.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import type { Plan } from '../src/plan/types';
import { roomViews } from './capture';
import { frames, launch, serve } from './lib';

const [a, b] = process.argv.slice(2).filter((s) => !s.startsWith('--'));
const outAt = process.argv.indexOf('--out'), out = outAt > 0 ? process.argv[outAt + 1] : '';
if (!a || !b) throw new Error('usage: compare.ts <dirA[?query]> <dirB[?query]> [--out dir]');
const plan = JSON.parse(readFileSync('data/plan.json', 'utf8')) as Plan;
const SIZES = [
  { name: 'phone', width: 430, height: 932, dpr: 3 },
  { name: 'desktop', width: 1440, height: 900, dpr: 1.75 },
];
// Math.random seeded per page, so GTAO's noise (drawn when the pass is built) is the same in every load
const SEED = `(() => { let s = 1; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })()`;

const browser = await launch();
const sites = await Promise.all([a, b].map(async (t) => { const [dir, q = ''] = t.split('?'); return { server: await serve(dir), q }; }));
async function shot(site: (typeof sites)[0], pose: string, vp: (typeof SIZES)[0]) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.dpr });
  await ctx.addInitScript(SEED);
  const page = await ctx.newPage();
  await page.goto(`${site.server.url}?${pose}&hud=0&t=12${site.q ? `&${site.q}` : ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => (window as any).__app?.ready, null, { timeout: 120000 });
  await page.evaluate(() => (window as any).__app.ready);
  await frames(page, 3);
  const png = PNG.sync.read(await page.screenshot());
  await ctx.close();
  return png;
}
if (out) mkdirSync(out, { recursive: true });
let worst = Infinity, differing = 0;
for (const vp of SIZES) {
  const poses = [0, 0.3, 0.4, 0.5, 0.6, 0.75, 0.9, 1].map((p) => ({ name: `p${p.toFixed(2)}`, q: `p=${p}` }))
    .concat(roomViews(plan, vp.width / vp.height).map((v) => ({ name: v.room, q: `walk=${v.x.toFixed(3)},${v.y.toFixed(3)},${v.heading.toFixed(1)},${v.pitch}` })));
  for (const pose of poses) {
    const [A, B] = [await shot(sites[0], pose.q, vp), await shot(sites[1], pose.q, vp)];
    let n = 0, max = 0, se = 0;
    for (let i = 0; i < A.data.length; i += 4) {
      let px = false;
      for (let k = 0; k < 3; k++) { const d = Math.abs(A.data[i + k] - B.data[i + k]); se += d * d; max = Math.max(max, d); px ||= d > 0; }
      if (px) n++;
    }
    const psnr = se ? 10 * Math.log10((255 * 255) / (se / ((A.data.length / 4) * 3))) : Infinity;
    worst = Math.min(worst, psnr); differing += n;
    console.log(`${vp.name.padEnd(8)} ${pose.name.padEnd(8)} ${String(n).padStart(8)} px differ  max Δ ${String(max).padStart(3)}  ${psnr === Infinity ? '∞' : psnr.toFixed(1)} dB`);
    if (out) {
      const both = new PNG({ width: A.width * 2, height: A.height });
      PNG.bitblt(A, both, 0, 0, A.width, A.height, 0, 0); PNG.bitblt(B, both, 0, 0, B.width, B.height, A.width, 0);
      writeFileSync(`${out}/${vp.name}-${pose.name}.png`, PNG.sync.write(both));
    }
  }
}
console.log(`${differing} differing pixels in all; worst PSNR ${worst === Infinity ? '∞' : `${worst.toFixed(1)} dB`}`);
await browser.close();
await Promise.all(sites.map((s) => s.server.close()));
