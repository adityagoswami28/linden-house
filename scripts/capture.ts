// npm run capture: builds the site and saves screenshots to artifacts/ at fixed progress values and
// one standing view per room, at 1440x900 and 390x844. Fails if any image is one flat colour.
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { blankness, frames, launch, open, serve } from './lib';
import { derive } from '../src/plan/derive';
import type { Plan } from '../src/plan/types';
import { add, dist, distToPolygonBoundary, pointInPolygon, scale } from '../src/plan/geom';
import type { Vec2 } from '../src/plan/types';

export const PROGRESS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.85, 1];
export const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900, dpr: 1 },
  { name: 'phone', width: 390, height: 844, dpr: 2 },
];

/** one standing view per room: just inside its main doorway, looking at the most open far point */
export function roomViews(plan: Plan) {
  const d = derive(plan);
  const views: { room: string; x: number; y: number; heading: number }[] = [];
  for (const r of d.rooms) {
    const ops = d.openings.filter((o) => o.spec.type !== 'window' && o.rooms.includes(r.spec.id));
    const o = ops.sort((a, b) => b.spec.width - a.spec.width)[0];
    const w = d.wallById.get(o.wallId)!;
    let n = w.normal;
    if (!pointInPolygon(add(o.centre, scale(n, w.thickness / 2 + 0.05)), r.net)) n = scale(n, -1);
    let pos: Vec2 = add(o.centre, scale(n, w.thickness / 2 + 0.45));
    if (r.spec.id === 'hall') pos = add(o.centre, scale(n, w.thickness / 2 + 0.35));
    // look toward the room point farthest from the standing spot (keeps the most of the room in view)
    let far: Vec2 = r.centroid, best = -1;
    for (const p of r.net) { const dd = dist(p, pos); if (dd > best) { best = dd; far = p; } }
    const aim: Vec2 = [(far[0] + r.centroid[0]) / 2, (far[1] + r.centroid[1]) / 2];
    void distToPolygonBoundary;
    views.push({ room: r.spec.id, x: pos[0], y: pos[1], heading: (Math.atan2(aim[1] - pos[1], aim[0] - pos[0]) * 180) / Math.PI });
  }
  return views;
}

export async function capture(opts: { build?: boolean } = {}) {
  if (opts.build !== false) execSync('npx vite build --logLevel warn', { stdio: 'inherit' });
  mkdirSync('artifacts', { recursive: true });
  const plan = JSON.parse(readFileSync('data/plan.json', 'utf8')) as Plan;
  const server = await serve();
  const browser = await launch();
  const results: { file: string; blank: boolean; std: number; colours: number; errors: string[]; calls?: number; triangles?: number }[] = [];
  const shot = async (file: string, url: string, vp: { width: number; height: number; dpr: number }, after?: (page: any) => Promise<void>) => {
    const { page, consoleErrors, gl } = await open(browser, server.url + url, vp, vp.dpr);
    if (after) await after(page);
    await frames(page, 3);
    const st = await page.evaluate(() => (window as any).__app.state());
    const buf = await page.screenshot({ path: `artifacts/${file}` });
    const b = blankness(buf);
    results.push({ file, blank: b.blank, std: b.std, colours: b.colours, errors: [...consoleErrors, ...(st.errorMessages ?? [])], calls: st.drawCalls, triangles: st.triangles });
    if (!gl.includes('Apple') && !gl.includes('NVIDIA') && !gl.includes('AMD') && !gl.includes('Intel')) console.warn(`warning: renderer is ${gl}`);
    await page.context().close();
  };
  for (const vp of VIEWPORTS) {
    for (const p of PROGRESS) await shot(`p${p.toFixed(2)}-${vp.name}.png`, `?p=${p}&hud=0`, vp);
    for (const v of roomViews(plan)) await shot(`room-${v.room}-${vp.name}.png`, `?walk=${v.x.toFixed(3)},${v.y.toFixed(3)},${v.heading.toFixed(1)}&hud=0`, vp);
    await shot(`ui-start-${vp.name}.png`, `?p=0`, vp);
    await shot(`ui-end-${vp.name}.png`, `?p=1`, vp);
  }
  await shot('top-walls.png', '?view=top', { width: 1120, height: 820, dpr: 1 });
  await browser.close();
  await server.close();
  writeFileSync('artifacts/capture.json', JSON.stringify(results, null, 2));
  return results;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  capture().then((r) => {
    const bad = r.filter((x) => x.blank);
    for (const x of r) console.log(`${x.blank ? 'BLANK' : 'ok   '} ${x.file.padEnd(30)} std ${x.std.toFixed(1).padStart(5)} colours ${String(x.colours).padStart(5)} calls ${x.calls} tris ${x.triangles}${x.errors.length ? '  ERR ' + x.errors.join(' | ') : ''}`);
    if (bad.length) { console.error(`${bad.length} blank capture(s)`); process.exit(1); }
  }).catch((e) => { console.error(e); process.exit(1); });
}
