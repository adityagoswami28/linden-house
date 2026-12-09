// Frame cost: at phone and desktop size, renders many scroll poses and every room view synchronously
// (setProgress / walkStart, then a 1-pixel readPixels, which waits for the GPU to finish) and reports the
// median and 90th-percentile time per frame. With --parts, each pose is also drawn once per part left out
// (shadow-map redraw, AO, bloom, finish, all post), so the difference is that part's cost. Several builds
// (and query flags) can be given: every pose is timed on each in turn, so a GPU shared with other work slows
// them alike. Each page holds its own copy of every texture, though, and with more than one page open the
// colour frames slow down several times over: for colour timings, run one build at a time (A, B, A, B). The clock runs, as for a visitor, so the shadow map is redrawn in every
// colour frame. GPU timer queries are no help here (on ANGLE/Metal they report more GPU time than wall time).
// Headless Chrome on a desktop GPU is far faster than a phone: read the numbers relative to each other.
// npx tsx scripts/frame-cost.ts [--parts] [--reps=N] [--phone|--desktop] <dist[?query]>...   e.g. dist dist?ao=half
import { readFileSync } from 'node:fs';
import { launch, serve } from './lib';
import { roomViews } from './capture';
import type { Plan } from '../src/plan/types';

const args = process.argv.slice(2);
const parts = args.includes('--parts'), reps = Number(args.find((a) => a.startsWith('--reps='))?.slice(7) ?? 3);
const targets = args.filter((a) => !a.startsWith('--')).map((t) => ({ name: t, dir: t.split('?')[0], query: t.split('?')[1] ?? '' }));
if (!targets.length) targets.push({ name: 'dist', dir: 'dist', query: '' });
const plan = JSON.parse(readFileSync('data/plan.json', 'utf8')) as Plan;
const DEVICES = [
  { name: 'phone 430×932 @3', width: 430, height: 932, dpr: 3, mobile: true },
  { name: 'desktop 1440×900 @1.75', width: 1440, height: 900, dpr: 1.75, mobile: false },
].filter((d) => !(args.includes('--phone') && !d.mobile) && !(args.includes('--desktop') && d.mobile));
/** what each variant leaves out: composer passes by index (render, AO, bloom, finish) and the shadow-map redraw */
const VARIANTS: Record<string, { off: number[]; shadow?: false }> = parts
  ? { all: { off: [] }, 'no shadow redraw': { off: [], shadow: false }, 'no AO': { off: [1] }, 'no bloom': { off: [2] }, 'no finish': { off: [3] }, 'no post': { off: [1, 2, 3] } }
  : { all: { off: [] } };
const SCROLL = Array.from({ length: 41 }, (_, i) => i / 40);
type Pose = { scroll: number } | { walk: number[] };

const servers = await Promise.all([...new Set(targets.map((t) => t.dir))].map(async (dir) => [dir, await serve(dir)] as const));
const url = new Map(servers.map(([dir, s]) => [dir, s.url]));
const browser = await launch();
for (const dev of DEVICES) {
  const ctx = await browser.newContext({ viewport: { width: dev.width, height: dev.height }, deviceScaleFactor: dev.dpr, ...(dev.mobile ? { screen: { width: dev.width, height: dev.height }, isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript('window.__name = (f) => f'); // tsx names the functions it compiles into page code
  const pages = await Promise.all(targets.map(async (t) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log(t.name, 'pageerror', String(e)));
    await page.goto(`${url.get(t.dir)}?hud=0${t.query ? `&${t.query}` : ''}`, { waitUntil: 'load' });
    await page.waitForFunction(() => (window as any).__app?.ready, null, { timeout: 180000 });
    await page.evaluate(() => (window as any).__app.ready);
    return page;
  }));
  const poses: Pose[] = [...SCROLL.map((scroll) => ({ scroll })), ...roomViews(plan, dev.width / dev.height).map((v) => ({ walk: [v.x, v.y, v.heading, v.pitch] }))];
  // samples[target][variant][group] = ms
  const samples = targets.map(() => Object.fromEntries(Object.keys(VARIANTS).map((v) => [v, { plan: [] as number[], colour: [] as number[], walk: [] as number[] }])));
  for (let r = 0; r <= reps; r++) { // round 0 warms up (uploads, first use) and is not counted
    for (const pose of poses) for (const [i, page] of pages.entries()) {
      const out = await page.evaluate(({ pose, variants }) => {
        const app = (window as any).__app, { renderer, composer } = app.debug.internals();
        const gl = renderer.getContext(), px = new Uint8Array(4), sm = renderer.shadowMap, finish = composer.passes[3];
        const sync = () => { renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
        const res: Record<string, [string, number]> = {};
        for (const [name, v] of Object.entries(variants)) {
          composer.passes.forEach((p: any, k: number) => (p.enabled = !v.off.includes(k)));
          if (v.shadow === false) Object.defineProperty(sm, 'needsUpdate', { configurable: true, get: () => false, set: () => {} });
          finish.uniforms.uAmount.value = -1; // post.render sets it, so -1 afterwards means the frame skipped post
          sync();
          const t0 = performance.now();
          if ('scroll' in pose) app.setProgress(pose.scroll); else app.debug.walkStart(...pose.walk);
          sync();
          res[name] = ['walk' in pose ? 'walk' : finish.uniforms.uAmount.value < 0 ? 'plan' : 'colour', performance.now() - t0];
          if (v.shadow === false) { delete sm.needsUpdate; sm.needsUpdate = true; }
        }
        composer.passes.forEach((p: any) => (p.enabled = true));
        return res;
      }, { pose, variants: VARIANTS });
      if (r) for (const [v, [g, ms]] of Object.entries(out)) (samples[i][v] as any)[g].push(ms);
    }
  }
  await Promise.all(pages.map((p) => p.evaluate(() => (window as any).__app.setProgress(0))));
  const q = (a: number[], f: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(f * s.length))] : NaN; };
  const ref = samples[0].all;
  console.log(`\n## ${dev.name}, ${reps} rounds of ${poses.length} poses`);
  console.log('| build | variant | plan ms med / p90 | colour ms med / p90 | walk ms med / p90 | colour, walk median vs first row |');
  console.log('|---|---|---|---|---|---|');
  targets.forEach((t, i) => {
    for (const [v, s] of Object.entries(samples[i])) {
      const cell = (g: 'plan' | 'colour' | 'walk') => `${q(s[g], 0.5).toFixed(2)} / ${q(s[g], 0.9).toFixed(2)}`;
      const rel = (g: 'colour' | 'walk') => `${(100 * (q(s[g], 0.5) / q(ref[g], 0.5) - 1)).toFixed(0)} %`;
      console.log(`| ${t.name.split('/').pop()} | ${v} | ${cell('plan')} | ${cell('colour')} | ${cell('walk')} | ${s === ref ? '—' : `${rel('colour')}, ${rel('walk')}`} |`);
    }
  });
  await ctx.close();
}
await browser.close();
await Promise.all(servers.map(([, s]) => s.close()));
