// npm run capture: builds the site and saves screenshots to artifacts/ at fixed progress values and
// one standing view per room, at 1440x900 and 390x844. Fails if any image is one flat colour.
import { execSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { blankness, frames, launch, open, serve } from './lib';
import { topViewFrame } from '../src/plan/svg';
import { derive } from '../src/plan/derive';
import type { Plan } from '../src/plan/types';
import { pointInPolygon } from '../src/plan/geom';
import { wallPieces } from '../src/plan/derive';
import { buildBlockers, clearance, segmentsOf } from '../src/walk/collision';
import type { Vec2 } from '../src/plan/types';

export const PROGRESS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.85, 1];
export const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900, dpr: 1 },
  { name: 'phone', width: 390, height: 844, dpr: 2 },
];

/** one standing view per room, per screen shape: a spot with walking clearance inside the room and a
 * heading that keeps as many of the room's furniture pieces in frame as possible (ties: stand further
 * back so more of the room shows). `aspect` sets the horizontal field of the walk camera. */
export function roomViews(plan: Plan, aspect = 1440 / 900) {
  const d = derive(plan);
  const blockers = buildBlockers(d);
  const segs = segmentsOf(blockers);
  const vfov = aspect < 1 ? 74 : 60; // the walk camera's vertical lens (src/rig.ts walkFov)
  const half = (Math.atan(Math.tan((vfov / 2) * Math.PI / 180) * aspect) * 180) / Math.PI - 4; // keep a margin
  const views: { room: string; x: number; y: number; heading: number; pitch: number }[] = [];
  for (const r of d.rooms) {
    const pieces = d.furniture.filter((f) => f.spec.room === r.spec.id);
    // what blocks the eye: full-height wall and furniture taller than 1.2 m
    const occluders = [
      ...d.walls.flatMap((w) => wallPieces(d, w)).filter((pc) => pc.kind === 'full').map((pc) => ({ id: '', poly: pc.polygon })),
      ...d.furniture.filter((f) => !f.spec.flat && f.spec.size[2] > 1.2).map((f) => ({ id: f.spec.id, poly: f.footprint })),
      ...blockers.filter((bk) => bk.id.startsWith('leaf:')), // open door leaves, full height
    ];
    const visible = (from: Vec2, to: Vec2, self: string) => {
      const n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.05);
      for (let k = 1; k < n; k++) {
        const q: Vec2 = [from[0] + ((to[0] - from[0]) * k) / n, from[1] + ((to[1] - from[1]) * k) / n];
        if (occluders.some((o) => o.id !== self && pointInPolygon(q, o.poly))) return false;
      }
      return true;
    };
    const facesWall = (from: Vec2, hDeg: number) => {
      for (let t = 0.1; t < 1.2; t += 0.05) {
        for (const off of [-10, 0, 10]) {
          const a = ((hDeg + off) * Math.PI) / 180, q: Vec2 = [from[0] + Math.cos(a) * t, from[1] + Math.sin(a) * t];
          if (occluders.some((o) => pointInPolygon(q, o.poly))) return true;
        }
      }
      return false;
    };
    let best = { score: -Infinity, pos: r.centroid as Vec2, heading: 0 };
    const xs = r.net.map((p) => p[0]), ys = r.net.map((p) => p[1]);
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.1) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.1) {
      const pos: Vec2 = [x, y];
      if (!pointInPolygon(pos, r.net) || blockers.some((bk) => pointInPolygon(pos, bk.poly)) || clearance(pos, segs).d < 0.4) continue;
      for (let h = 0; h < 360; h += 5) {
        if (facesWall(pos, h)) continue;
        let seen = 0, depth = 0;
        for (const f of pieces) {
          const v = [f.spec.at[0] - x, f.spec.at[1] - y];
          let da = (Math.atan2(v[1], v[0]) * 180) / Math.PI - h;
          da = ((da % 360) + 540) % 360 - 180;
          const dd = Math.hypot(v[0], v[1]);
          if (Math.abs(da) <= half && dd > 0.9 && visible(pos, f.spec.at, f.spec.id)) { seen++; depth += Math.min(dd, 4); }
        }
        const score = seen * 10 + depth;
        if (score > best.score) best = { score, pos, heading: h };
      }
    }
    // a portrait screen is tall: look further down so fixtures, not bare wall, fill the frame
    views.push({ room: r.spec.id, x: best.pos[0], y: best.pos[1], heading: best.heading, pitch: aspect < 1 ? -24 : -14 });
  }
  return views;
}

export async function capture(opts: { build?: boolean } = {}) {
  if (opts.build !== false) execSync('npx vite build --logLevel warn', { stdio: 'inherit' });
  mkdirSync('artifacts', { recursive: true });
  // start clean so a capture from an older plan (e.g. a room that no longer exists) cannot linger
  for (const f of readdirSync('artifacts')) if (/^(p[0-9]|room-|ui-|top-walls).*\.png$/.test(f)) rmSync(`artifacts/${f}`);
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
    for (const v of roomViews(plan, vp.width / vp.height)) await shot(`room-${v.room}-${vp.name}.png`, `?walk=${v.x.toFixed(3)},${v.y.toFixed(3)},${v.heading.toFixed(1)},${v.pitch}&hud=0`, vp);
    // HUD shots: let the CSS fades (≤ 0.6 s) settle first
    const settle = async (page: any) => { await page.waitForTimeout(900); };
    await shot(`ui-start-${vp.name}.png`, `?p=0`, vp, settle);
    await shot(`ui-end-${vp.name}.png`, `?p=1`, vp, settle);
  }
  const tf = topViewFrame(derive(plan));
  await shot('top-walls.png', '?view=top', { width: tf.widthPx, height: tf.heightPx, dpr: 1 });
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
