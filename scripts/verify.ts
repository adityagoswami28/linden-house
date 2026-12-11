// npm run verify: runs every check, cheapest first, and prints one PASS/FAIL table, on the video tier (?videoMode=1,
// today's full look). npm run verify:live runs the same checks on the live tier and writes to artifacts/live/.
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { Resvg } from '@resvg/resvg-js';
import type { Plan, Vec2 } from '../src/plan/types';
import { derive, wallPieces, type Derived } from '../src/plan/derive';
import { checkFurniture, checkOpenings, checkPlanData } from '../src/plan/validate';
import { wallsSvg, topViewFrame } from '../src/plan/svg';
import { planToWorld, worldToPlan } from '../src/plan/axes';
import { area, dist, distToPolygonBoundary, distToSegment, pointInPolygon, add, scale } from '../src/plan/geom';
import { buildBlockers, clearance as clearanceOf, segmentsOf } from '../src/walk/collision';
import { ART, blankness, frames, launch, LIVE, open, serve } from './lib';
import { capture, PROGRESS, VIEWPORTS, roomViews } from './capture';

// ---------------------------------------------------------------- limits (set before measuring; see REPORT.md)
export const LIMITS = {
  wallTol: 0.001, // 1 mm
  pixelDiff: 0.005, // 0.5 % of pixels
  continuity: {
    steps: 200,
    dirDeg: 2.5, // max view-direction change per step
    fovDeg: 1.5, // max lens change per step
    posAbs: 0.3, // m, or posRel × camera height, whichever is larger
    posRel: 0.08,
    screen: 0.06, // median on-screen movement of reference points per step, fraction of screen height
    spike: 3, // a step may not exceed 3x the larger neighbouring step (no single-frame pop)
    wallClear: 0.1, // m between the eye and any wall when below wall-top height
  },
  walk: { reach: 0.15, timeout: 30, radiusTol: 0.001 },
  // triangles were 1.5 M for the 70 m² flat; raised once, recorded in PROGRESS.md, when the brief grew to a
  // 150 m² house with a planted garden (trees, lawn tufts, pool). The draw-call budget is unchanged.
  budget: { drawCalls: 300, triangles: 2_500_000 },
};

interface Row { name: string; pass: boolean; detail: string; extra?: string[] }
const rows: Row[] = [];
const allConsoleErrors: string[] = [];
const t0 = Date.now();
function add_(r: Row) {
  rows.push(r);
  console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name} — ${r.detail}`);
  for (const e of r.extra ?? []) console.log(`        ${e}`);
}

const plan = JSON.parse(readFileSync('data/plan.json', 'utf8')) as Plan;
let d: Derived;

// ---------------------------------------------------------------- 1-3: pure plan rows
{
  const r = checkPlanData(plan);
  add_({ name: 'Plan data', pass: r.pass, detail: r.summary, extra: r.failures.slice(0, 8) });
  d = derive(plan);
  const o = checkOpenings(plan);
  add_({ name: 'Openings', pass: o.pass, detail: o.summary, extra: o.failures.slice(0, 8) });
  const f = checkFurniture(plan);
  add_({ name: 'Furniture', pass: f.pass, detail: f.summary, extra: f.failures.slice(0, 8) });
}

// ---------------------------------------------------------------- type check and build (reported under Health)
let tscOk = true, buildOk = true, tscOut = '', buildOut = '';
try { tscOut = execSync('npx tsc --noEmit -p .', { encoding: 'utf8', stdio: 'pipe' }); } catch (e: any) { tscOk = false; tscOut = String(e.stdout ?? e); }
try { buildOut = execSync('npx vite build --logLevel warn', { encoding: 'utf8', stdio: 'pipe' }); } catch (e: any) { buildOk = false; buildOut = String(e.stdout ?? e); }

mkdirSync(ART, { recursive: true });
const server = buildOk ? await serve() : null;
const browser = buildOk ? await launch() : null;
let maxCalls = 0, maxTris = 0;
const glNames = new Set<string>();

async function page(url: string, vp = { width: 1440, height: 900 }, dpr = 1) {
  const o = await open(browser!, server!.url + url, vp, dpr);
  glNames.add(o.gl);
  return o;
}
const done = async (o: Awaited<ReturnType<typeof page>>) => {
  const st = await o.page.evaluate(() => (window as any).__app.state());
  allConsoleErrors.push(...o.consoleErrors, ...(st.errorMessages ?? []).map((m: string) => `app: ${m}`));
  if (st.errors && !st.errorMessages?.length) allConsoleErrors.push(`app error count ${st.errors}`);
  await o.page.context().close();
};

// ---------------------------------------------------------------- 4: built walls
if (buildOk) {
  const o = await page('?p=0&hud=0');
  const meshes = await o.page.evaluate(() => (window as any).__app.debug.wallMeshes()) as { id: string; positions: number[] }[];
  const furn = await o.page.evaluate(() => (window as any).__app.debug.furniture()) as Record<string, { main: number[]; acc: number[] }>;
  await done(o);
  const fails: string[] = [];
  const H = d.wallHeight, tol = LIMITS.wallTol;
  let worst = 0;
  let sMinX = Infinity, sMinY = Infinity, sMaxX = -Infinity, sMaxY = -Infinity, sMinH = Infinity, sMaxH = -Infinity;
  for (const w of d.walls) {
    const m = meshes.find((x) => x.id === w.spec.id);
    if (!m) { fails.push(`no mesh for wall ${w.spec.id}`); continue; }
    const P = m.positions;
    const tris: Vec2[][] = [];
    for (let i = 0; i < P.length; i += 9) {
      const ys = [P[i + 1], P[i + 4], P[i + 7]];
      const pts: Vec2[] = [0, 3, 6].map((k) => worldToPlan(P[i + k], P[i + k + 1], P[i + k + 2]));
      for (let k = 0; k < 3; k++) {
        sMinX = Math.min(sMinX, pts[k][0]); sMaxX = Math.max(sMaxX, pts[k][0]); sMinY = Math.min(sMinY, pts[k][1]); sMaxY = Math.max(sMaxY, pts[k][1]);
        sMinH = Math.min(sMinH, ys[k]); sMaxH = Math.max(sMaxH, ys[k]);
      }
      if (ys.every((y) => Math.abs(y - H) < 1e-5)) tris.push(pts);
    }
    // footprint = projection of the top faces; their outer boundary must equal the plan outline
    const key = (p: Vec2) => `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)}`;
    const edges = new Map<string, [Vec2, Vec2]>();
    let topArea = 0;
    for (const t of tris) {
      topArea += area(t);
      for (let k = 0; k < 3; k++) {
        const a = t[k], b = t[(k + 1) % 3];
        const rev = `${key(b)}>${key(a)}`;
        if (edges.has(rev)) edges.delete(rev); else edges.set(`${key(a)}>${key(b)}`, [a, b]);
      }
    }
    const outline = w.outline;
    const perim = outline.reduce((s, p, i) => s + dist(p, outline[(i + 1) % outline.length]), 0);
    const da = Math.abs(topArea - area(outline));
    if (da > perim * tol) fails.push(`${w.spec.id}: footprint area ${topArea.toFixed(5)} vs plan ${area(outline).toFixed(5)} m²`);
    for (const [a, b] of edges.values()) for (const p of [a, b]) {
      const e = distToPolygonBoundary(p, outline); worst = Math.max(worst, e);
      if (e > tol) { fails.push(`${w.spec.id}: footprint vertex (${p[0].toFixed(4)}, ${p[1].toFixed(4)}) is ${(e * 1000).toFixed(2)} mm off the plan outline`); break; }
    }
    const bnd = [...edges.values()];
    for (const p of outline) {
      let m2 = Infinity; for (const [a, b] of bnd) m2 = Math.min(m2, distToSegment(p, a, b));
      worst = Math.max(worst, m2);
      if (m2 > tol) { fails.push(`${w.spec.id}: plan corner (${p[0].toFixed(3)}, ${p[1].toFixed(3)}) missing from the mesh footprint (${(m2 * 1000).toFixed(2)} mm)`); break; }
    }
  }
  const ov = plan.overall.outside;
  const sw = sMaxX - sMinX, sh = sMaxY - sMinY;
  if (Math.abs(sw - ov[0]) > tol || Math.abs(sh - ov[1]) > tol) fails.push(`scene walls bounding box ${sw.toFixed(4)} × ${sh.toFixed(4)} m vs plan ${ov[0]} × ${ov[1]}`);
  if (Math.abs(sMinH) > tol || Math.abs(sMaxH - H) > tol) fails.push(`walls run ${sMinH.toFixed(4)}..${sMaxH.toFixed(4)} m high, plan says 0..${H}`);
  // furniture built to its plan size
  let furnWorst = 0;
  for (const f of d.furniture) {
    const e = furn[f.spec.id];
    if (!e) { fails.push(`no built furniture for ${f.spec.id}`); continue; }
    const xs = f.footprint.map((p) => p[0]), ys = f.footprint.map((p) => p[1]);
    const want = [Math.min(...xs), Math.min(...ys), 0, Math.max(...xs), Math.max(...ys), f.spec.size[2]];
    if (f.spec.rotation % 90 !== 0) { fails.push(`${f.spec.id}: rotation not a multiple of 90°, bbox test not valid`); continue; }
    const err = Math.max(...want.map((v, i) => Math.abs(v - e.main[i])));
    furnWorst = Math.max(furnWorst, err);
    if (err > tol) fails.push(`${f.spec.id}: built ${e.main.map((v) => v.toFixed(3)).join(',')} vs plan ${want.map((v) => v.toFixed(3)).join(',')}`);
    if (Number.isFinite(e.acc[0])) {
      const out = Math.max(want[0] - e.acc[0], want[1] - e.acc[1], e.acc[3] - want[3], e.acc[4] - want[4]);
      if (out > tol) fails.push(`${f.spec.id}: an accessory sticks out of the footprint by ${(out * 1000).toFixed(1)} mm`);
    }
  }
  add_({ name: 'Built walls', pass: fails.length === 0, detail: fails.length ? fails[0] : `${d.walls.length} wall meshes match plan outlines (worst ${(worst * 1000).toFixed(3)} mm); scene ${sw.toFixed(3)} × ${sh.toFixed(3)} m = plan; ${d.furniture.length} furniture pieces match size (worst ${(furnWorst * 1000).toFixed(3)} mm)`, extra: fails.slice(1, 8) });
}

// ---------------------------------------------------------------- 5: plan vs model
if (buildOk) {
  const f = topViewFrame(d);
  const o = await page('?view=top', { width: f.widthPx, height: f.heightPx });
  await frames(o.page, 2);
  const shot = await o.page.screenshot({ clip: { x: 0, y: 0, width: f.widthPx, height: f.heightPx } });
  await done(o);
  writeFileSync(`${ART}/top-model.png`, shot);
  const svg = wallsSvg(d);
  writeFileSync(`${ART}/top-plan.svg`, svg);
  const svgPng = new Resvg(svg, { fitTo: { mode: 'original' }, background: '#ffffff' }).render().asPng();
  writeFileSync(`${ART}/top-plan.png`, svgPng);
  const A = PNG.sync.read(shot), B = PNG.sync.read(svgPng);
  if (A.width !== B.width || A.height !== B.height) {
    add_({ name: 'Plan vs model', pass: false, detail: `size mismatch ${A.width}×${A.height} vs ${B.width}×${B.height}` });
  } else {
    const diff = new PNG({ width: A.width, height: A.height });
    const n = pixelmatch(A.data, B.data, diff.data, A.width, A.height, { threshold: 0.1, includeAA: false });
    writeFileSync(`${ART}/top-diff.png`, PNG.sync.write(diff));
    const total = A.width * A.height;
    const dark = (img: PNG) => { let c = 0; for (let i = 0; i < total; i++) if (img.data[i * 4] < 128) c++; return c / total; };
    const frac = n / total, da = dark(A), db = dark(B);
    const ok = frac < LIMITS.pixelDiff && da > 0.02 && Math.abs(da - db) < 0.005;
    add_({ name: 'Plan vs model', pass: ok, detail: `${(frac * 100).toFixed(3)}% of ${A.width}×${A.height} px differ (limit ${LIMITS.pixelDiff * 100}%); wall ink ${(da * 100).toFixed(2)}% model vs ${(db * 100).toFixed(2)}% SVG at ${f.pxPerM} px/m` });
  }
}

// ---------------------------------------------------------------- 6: screenshots
if (buildOk) {
  const res = await capture({ build: false });
  const expected = PROGRESS.length * VIEWPORTS.length + roomViews(plan).length * VIEWPORTS.length + 2 * VIEWPORTS.length + 1;
  const missing = res.filter((r) => !existsSync(`${ART}/${r.file}`));
  const blank = res.filter((r) => r.blank);
  for (const r of res) { allConsoleErrors.push(...r.errors.map((e) => `${r.file}: ${e}`)); maxCalls = Math.max(maxCalls, r.calls ?? 0); maxTris = Math.max(maxTris, r.triangles ?? 0); }
  // re-check from disk, not from memory
  const diskBlank = res.filter((r) => existsSync(`${ART}/${r.file}`) && blankness(readFileSync(`${ART}/${r.file}`)).blank);
  const ok = res.length === expected && !missing.length && !blank.length && !diskBlank.length;
  add_({ name: 'Screenshots', pass: ok, detail: ok ? `${res.length} captures saved and non-blank (min contrast σ ${Math.min(...res.map((r) => r.std)).toFixed(1)})` : `${res.length}/${expected} captured, ${missing.length} missing, ${blank.length + diskBlank.length} blank: ${[...missing, ...blank].map((r) => r.file).join(', ')}` });
}

// ---------------------------------------------------------------- 7: continuity
const solidPieces: { wallId: string; polygon: Vec2[]; bottom: number; top: number; kind: string }[] = [
  ...d.walls.flatMap((w) => wallPieces(d, w)),
  ...d.openings.filter((o) => o.spec.type === 'window').map((o) => ({ wallId: o.wallId, polygon: o.footprint, bottom: o.spec.sill, top: o.spec.head, kind: 'glass' })),
];
if (buildOk) {
  const L = LIMITS.continuity;
  const fails: string[] = [];
  const summary: string[] = [];
  const refs: THREE.Vector3[] = [];
  for (let x = d.bounds.minX; x <= d.bounds.maxX + 1e-9; x += d.bounds.w / 10) for (let y = d.bounds.minY; y <= d.bounds.maxY + 1e-9; y += d.bounds.h / 7) for (const h of [0, 1.2, d.wallHeight]) refs.push(new THREE.Vector3(...planToWorld(x, y, h)));
  for (const vp of VIEWPORTS) {
    const o = await page('?p=0&hud=0', { width: vp.width, height: vp.height }, 1);
    const states = await o.page.evaluate((n) => { const a = (window as any).__app; const out = []; for (let i = 0; i <= n; i++) out.push(a.setProgress(i / n)); return out; }, L.steps) as any[];
    await done(o);
    const aspect = vp.width / vp.height;
    const cams = states.map((s) => {
      const c = new THREE.PerspectiveCamera(s.camera.fov, aspect, s.camera.near, s.camera.far);
      c.position.set(...planToWorld(s.camera.pos[0], s.camera.pos[1], s.camera.pos[2]));
      const t = planToWorld(s.camera.pos[0] + s.camera.dir[0], s.camera.pos[1] + s.camera.dir[1], s.camera.pos[2] + s.camera.dir[2]);
      c.up.set(0, 1, 0); c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(); c.updateProjectionMatrix();
      return c;
    });
    const posStep: number[] = [], dirStep: number[] = [], fovStep: number[] = [], scrStep: number[] = [];
    for (let i = 1; i < states.length; i++) {
      const a = states[i - 1].camera, b = states[i].camera;
      const dp = Math.hypot(b.pos[0] - a.pos[0], b.pos[1] - a.pos[1], b.pos[2] - a.pos[2]);
      const dotv = Math.min(1, a.dir[0] * b.dir[0] + a.dir[1] * b.dir[1] + a.dir[2] * b.dir[2]);
      const dd = (Math.acos(dotv) * 180) / Math.PI;
      const df = Math.abs(b.fov - a.fov);
      posStep.push(dp); dirStep.push(dd); fovStep.push(df);
      const lim = Math.max(L.posAbs, L.posRel * Math.min(a.pos[2], b.pos[2]));
      const pi = `p=${(i / L.steps).toFixed(3)} (${vp.name})`;
      if (dp > lim) fails.push(`${pi}: camera moved ${dp.toFixed(3)} m in one step (limit ${lim.toFixed(2)})`);
      if (dd > L.dirDeg) fails.push(`${pi}: view turned ${dd.toFixed(2)}° in one step (limit ${L.dirDeg})`);
      if (df > L.fovDeg) fails.push(`${pi}: lens changed ${df.toFixed(2)}° in one step (limit ${L.fovDeg})`);
      // on-screen movement of reference points visible in both frames
      const moves: number[] = [];
      for (const r of refs) {
        const pa = r.clone().project(cams[i - 1]), pb = r.clone().project(cams[i]);
        const vis = (q: THREE.Vector3) => Math.abs(q.x) <= 1 && Math.abs(q.y) <= 1 && q.z > -1 && q.z < 1;
        if (vis(pa) && vis(pb)) moves.push(Math.hypot((pb.x - pa.x) * aspect, pb.y - pa.y) / 2);
      }
      moves.sort((x, y) => x - y);
      const med = moves.length >= 3 ? moves[Math.floor(moves.length / 2)] : 0;
      scrStep.push(med);
      if (med > L.screen) fails.push(`${pi}: the picture moved ${(med * 100).toFixed(1)}% of the screen height in one step (limit ${L.screen * 100}%)`);
      // inside a wall?
      const c = b.pos;
      if (c[2] < d.wallHeight + 0.05) {
        // the wall material that exists at the eye's height: door gaps are open, sills below and
        // lintels above the eye are not in the way (an earlier version used whole wall outlines,
        // which counted every doorway as wall and failed any walk through the front door)
        const solid = solidPieces.filter((pc) => c[2] >= pc.bottom - 0.05 && c[2] <= pc.top + 0.05);
        for (const pc of solid) {
          const inside = pointInPolygon([c[0], c[1]], pc.polygon);
          const dw = distToPolygonBoundary([c[0], c[1]], pc.polygon);
          if (inside || dw < L.wallClear) { fails.push(`${pi}: eye at (${c[0].toFixed(2)}, ${c[1].toFixed(2)}, ${c[2].toFixed(2)}) is ${inside ? 'inside' : `${(dw * 100).toFixed(1)} cm from`} wall ${pc.wallId} (${pc.kind})`); break; }
        }
        for (const f of d.furniture) if (!f.spec.flat && c[2] < f.spec.size[2] + 0.05 && pointInPolygon([c[0], c[1]], f.footprint)) fails.push(`${pi}: eye inside ${f.spec.id}`);
      }
    }
    // spikes: one step much larger than both neighbours
    const spikes = (arr: number[], floor: number, what: string) => {
      for (let i = 1; i < arr.length - 1; i++) {
        const nb = Math.max(arr[i - 1], arr[i + 1]);
        if (arr[i] > floor && arr[i] > L.spike * nb) fails.push(`p=${((i + 1) / L.steps).toFixed(3)} (${vp.name}): ${what} spike ${arr[i].toFixed(4)} vs neighbours ${arr[i - 1].toFixed(4)}/${arr[i + 1].toFixed(4)}`);
      }
    };
    spikes(posStep.map((v, i) => v / Math.max(0.5, Math.min(states[i].camera.pos[2], states[i + 1].camera.pos[2]))), 0.004, 'relative move');
    spikes(dirStep, 0.15, 'turn');
    spikes(scrStep, 0.004, 'screen move');
    summary.push(`${vp.name}: max turn ${Math.max(...dirStep).toFixed(2)}°, lens ${Math.max(...fovStep).toFixed(2)}°, screen ${(Math.max(...scrStep) * 100).toFixed(1)}%`);
  }
  add_({ name: 'Continuity', pass: fails.length === 0, detail: fails.length ? `${fails.length} problem(s): ${fails[0]}` : `${L.steps} steps × ${VIEWPORTS.length} sizes, no jumps; ${summary.join('; ')}; never inside a wall`, extra: fails.slice(1, 8) });
}

// ---------------------------------------------------------------- 8: walk test
if (buildOk) {
  const fails: string[] = [];
  const R = 0.25;
  const blockers = buildBlockers(d);
  const segs = segmentsOf(blockers);
  // free grid for route planning (planning only; the walk itself uses the app's controller)
  const cell = 0.05, b = d.bounds;
  const nx = Math.ceil(b.w / cell) + 1, ny = Math.ceil(b.h / cell) + 1;
  const walkable = (p: Vec2) => d.rooms.some((r) => pointInPolygon(p, r.net)) || d.openings.some((o) => o.spec.type !== 'window' && !o.spec.entrance && pointInPolygon(p, o.footprint));
  const free = new Uint8Array(nx * ny);
  const P = (i: number, j: number): Vec2 => [b.minX + i * cell, b.minY + j * cell];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = P(i, j); if (walkable(p) && !blockers.some((bk) => pointInPolygon(p, bk.poly)) && clearanceOf(p, segs).d >= R + 0.08) free[j * nx + i] = 1; }
  const cellOf = (p: Vec2) => [Math.round((p[0] - b.minX) / cell), Math.round((p[1] - b.minY) / cell)];
  const nearestFree = (p: Vec2) => { let best = -1, bd = Infinity; for (let k = 0; k < free.length; k++) if (free[k]) { const q = P(k % nx, Math.floor(k / nx)); const dd = dist(p, q); if (dd < bd) { bd = dd; best = k; } } return best; };
  const route = (a: Vec2, z: Vec2): Vec2[] => {
    const s = nearestFree(a), g = nearestFree(z);
    const prev = new Int32Array(free.length).fill(-1); prev[s] = s;
    const q = [s];
    while (q.length) { const c = q.shift()!; if (c === g) break; const i = c % nx, j = Math.floor(c / nx); for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue; const k = jj * nx + ii; if (free[k] && prev[k] < 0) { prev[k] = c; q.push(k); } } }
    if (prev[g] < 0) return [];
    const path: Vec2[] = []; for (let c = g; c !== s; c = prev[c]) path.push(P(c % nx, Math.floor(c / nx))); path.push(P(s % nx, Math.floor(s / nx))); path.reverse();
    // shortcut while the straight line stays in free cells
    const los = (p: Vec2, q2: Vec2) => { const n = Math.ceil(dist(p, q2) / 0.02); for (let k = 0; k <= n; k++) { const t = k / n; const [ci, cj] = cellOf([p[0] + (q2[0] - p[0]) * t, p[1] + (q2[1] - p[1]) * t]); if (!free[cj * nx + ci]) return false; } return true; };
    const out: Vec2[] = [path[0]]; let k = 0;
    while (k < path.length - 1) { let m = path.length - 1; while (m > k + 1 && !los(path[k], path[m])) m--; out.push(path[m]); k = m; }
    return out;
  };
  const front = d.openings.find((o) => o.spec.entrance)!;
  const start: Vec2 = add(front.centre, scale(front.swingNormal!, 0.1 + 0.45));
  const openSpot = (roomId: string): Vec2 => { const r = d.roomById.get(roomId)!; let best = r.centroid, bv = -1; for (let k = 0; k < free.length; k++) if (free[k]) { const p = P(k % nx, Math.floor(k / nx)); if (!pointInPolygon(p, r.net)) continue; const v = clearanceOf(p, segs).d - dist(p, r.centroid) * 0.05; if (v > bv) { bv = v; best = p; } } return best; };
  const hallSpot = openSpot('hall');
  const legs: Vec2[][] = [];
  const order = d.rooms.map((r) => r.spec.id).filter((id) => id !== 'hall');
  let cur: Vec2 = start;
  for (const id of [...order]) { const sp = openSpot(id); legs.push(route(cur, sp)); legs.push(route(sp, hallSpot)); cur = hallSpot; }
  legs.push(route(cur, start));
  if (legs.some((l) => l.length === 0)) fails.push('route planner found no free path for some leg (doors too narrow for the walker?)');
  const waypoints = legs.flat();
  const o = await page('?p=1&hud=0');
  const trail = await o.page.evaluate(`(() => {
    const a = window.__app.debug; const wps = ${JSON.stringify(waypoints)}; const reach = ${LIMITS.walk.reach}; const tmax = ${LIMITS.walk.timeout};
    a.walkStart(${start[0]}, ${start[1]}, 90);
    const trail = []; const stuck = [];
    for (const w of wps) {
      let t = 0;
      while (t < tmax) {
        const p = a.walkPose();
        const dx = w[0] - p.x, dy = w[1] - p.y;
        if (Math.hypot(dx, dy) < reach) break;
        a.walkFace(Math.atan2(dy, dx) * 180 / Math.PI);
        a.walkStep(1 / 60, 1, 0);
        const q = a.walkPose();
        trail.push([q.x, q.y, q.clearance.d, q.clearance.id]);
        t += 1 / 60;
      }
      if (t >= tmax) stuck.push(w);
    }
    return { trail, stuck };
  })()`) as { trail: [number, number, number, string][]; stuck: Vec2[] };
  // wall push tests through the app's controller
  const pushes = [
    { name: 'west glazing', x: 1.0, y: 7.0, h: 180, s: 3 },
    { name: 'living north wall', x: 1.0, y: 9.6, h: 90, s: 3 },
    { name: 'hall NW corner', x: 8.0, y: 4.6, h: 135, s: 3 },
    { name: 'sofa back', x: 4.7, y: 6.2, h: 180, s: 3 },
    { name: 'closed front door', x: 8.3, y: 0.9, h: 270, s: 3 },
    { name: 'bath door jamb (oblique)', x: 8.6, y: 1.9, h: 20, s: 3 },
    { name: 'main bedroom east window', x: 13.0, y: 8.0, h: 0, s: 3 },
  ];
  const pushRes = await o.page.evaluate(`(() => { const a = window.__app.debug; return ${JSON.stringify(pushes)}.map((t) => {
    a.walkStart(t.x, t.y, t.h); let minC = 1e9; const p0 = a.walkPose();
    for (let i = 0; i < t.s * 60; i++) { a.walkFace(t.h); a.walkStep(1 / 60, 1, 0); minC = Math.min(minC, a.walkPose().clearance.d); }
    const p1 = a.walkPose(); return { name: t.name, minC, start: [p0.x, p0.y], end: [p1.x, p1.y], id: p1.clearance.id }; }); })()`) as any[];
  // sliding: push diagonally into the living west glazing; must keep moving along it
  const slide = await o.page.evaluate(`(() => { const a = window.__app.debug; a.walkStart(0.8, 7.0, 150); const p0 = a.walkPose(); for (let i = 0; i < 120; i++) { a.walkFace(150); a.walkStep(1/60, 1, 0); } const p1 = a.walkPose(); return { dx: p1.x - p0.x, dy: p1.y - p0.y, c: p1.clearance.d }; })()`) as any;
  await done(o);
  for (const w of trail.stuck) fails.push(`walker could not reach waypoint (${w[0].toFixed(2)}, ${w[1].toFixed(2)})`);
  const visited = new Set<string>();
  let minClear = Infinity, outside = 0;
  for (const [x, y, c] of trail.trail) {
    minClear = Math.min(minClear, c);
    const r = d.rooms.find((rr) => pointInPolygon([x, y], rr.net));
    if (r) visited.add(r.spec.id);
    else if (!d.openings.some((op) => op.spec.type !== 'window' && pointInPolygon([x, y], op.footprint))) outside++;
  }
  if (outside) fails.push(`${outside} trail points outside every room and doorway`);
  if (minClear < R - LIMITS.walk.radiusTol) fails.push(`eye came ${(minClear * 100).toFixed(1)} cm from a wall (radius ${R * 100} cm)`);
  for (const r of d.rooms) if (!visited.has(r.spec.id)) fails.push(`never entered ${r.spec.id}`);
  const crossed = new Set<string>();
  for (let i = 1; i < trail.trail.length; i++) for (const op of d.openings) if (op.spec.type !== 'window' && pointInPolygon([trail.trail[i][0], trail.trail[i][1]], op.footprint)) crossed.add(op.spec.id);
  for (const op of d.openings) if (op.spec.type !== 'window' && !op.spec.entrance && !crossed.has(op.spec.id)) fails.push(`never passed through ${op.spec.id}`);
  for (const pr of pushRes) if (pr.minC < R - LIMITS.walk.radiusTol) fails.push(`push into ${pr.name}: eye got to ${(pr.minC * 100).toFixed(2)} cm of ${pr.id}`);
  if (Math.hypot(slide.dx, slide.dy) < 0.5 || slide.c < R - LIMITS.walk.radiusTol) fails.push(`no slide along the living west glazing (moved ${slide.dx.toFixed(2)}, ${slide.dy.toFixed(2)})`);
  const lenWalked = trail.trail.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - trail.trail[i - 1][0], p[1] - trail.trail[i - 1][1]) : 0), 0);
  add_({ name: 'Walk test', pass: fails.length === 0, detail: fails.length ? `${fails.length} problem(s): ${fails[0]}` : `${lenWalked.toFixed(1)} m from the front door through ${[...crossed].join(', ')} into ${[...visited].join(', ')} and back; closest approach ${(minClear * 100).toFixed(1)} cm; ${pushRes.length} wall pushes held ≥ ${R * 100} cm; slides along walls`, extra: fails.slice(1, 8) });
}

// ---------------------------------------------------------------- 9: health
{
  const fails: string[] = [];
  if (!tscOk) fails.push(`type check failed: ${tscOut.split('\n').slice(0, 3).join(' ')}`);
  if (!buildOk) fails.push(`build failed: ${buildOut.split('\n').slice(0, 3).join(' ')}`);
  const errs = [...new Set(allConsoleErrors)];
  if (errs.length) fails.push(`${errs.length} console error(s): ${errs.slice(0, 3).join(' | ')}`);
  if (maxCalls > LIMITS.budget.drawCalls) fails.push(`${maxCalls} draw calls (budget ${LIMITS.budget.drawCalls})`);
  if (maxTris > LIMITS.budget.triangles) fails.push(`${maxTris} triangles (budget ${LIMITS.budget.triangles})`);
  if (maxCalls === 0) fails.push('no draw-call figures were collected');
  const gpu = [...glNames].join(', ');
  if (![...glNames].every((g) => /Apple|NVIDIA|AMD|Intel|Metal/.test(g))) fails.push(`not GPU-backed: ${gpu}`);
  add_({ name: 'Health', pass: fails.length === 0, detail: fails.length ? fails[0] : `0 console errors; tsc and vite build pass; max ${maxCalls} draw calls / ${maxTris.toLocaleString('en')} triangles (budget ${LIMITS.budget.drawCalls} / ${LIMITS.budget.triangles.toLocaleString('en')}); ${gpu.replace(/ANGLE \(|\)$/g, '')}`, extra: fails.slice(1) });
}

await browser?.close();
await server?.close();

// ---------------------------------------------------------------- the table
const w1 = Math.max(...rows.map((r) => r.name.length));
const line = '─'.repeat(w1 + 2) + '┼' + '──────' + '┼' + '─'.repeat(100);
const out: string[] = [];
out.push(`npm run verify${LIVE ? ':live' : ''} — ${new Date().toISOString().slice(0, 19)}Z — ${((Date.now() - t0) / 1000).toFixed(0)} s`);
out.push(` ${'Row'.padEnd(w1)} │ Res. │ Detail`);
out.push(line);
for (const r of rows) out.push(` ${r.name.padEnd(w1)} │ ${r.pass ? 'PASS' : 'FAIL'} │ ${r.detail}`);
const allPass = rows.length === 9 && rows.every((r) => r.pass);
out.push(line);
out.push(` ${allPass ? 'ALL 9 ROWS PASS' : `${rows.filter((r) => !r.pass).length + (9 - rows.length)} ROW(S) FAILING`}`);
console.log('\n' + out.join('\n'));
writeFileSync(`${ART}/verify.txt`, out.join('\n') + '\n');
process.exit(allPass ? 0 : 1);
