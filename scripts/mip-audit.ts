// npx tsx scripts/mip-audit.ts [--story] [width height dpr ...]: which mip levels of each texture image the
// GPU samples, pose by pose. Every material that uses a Poly Haven image is drawn, for one frame per pose,
// with a probe texture of the same size whose levels carry their own number (green falls by 30 a level, red
// marks even levels), sampled with the same filtering and anisotropy, so the GPU itself reports the finest
// level it blends into each pixel. A surface counts only where it shows colour: inside the colour sweep, or
// for outdoor materials once the sky has begun to come in. Other opaque surfaces still hide what is behind
// them; lines, glass, sky, cut-out foliage and the not yet coloured part of a surface are left out, which can
// only show more surfaces, never fewer.
// Poses: the scroll story from the colour sweep on, every 0.0025 of scroll, and (unless --story) walking
// poses on a grid through the whole site plus every wall and furniture edge at the walker's closest
// approach, at several pitches. Writes artifacts/mip-audit-*.json (with walking poses) and data/detail.json:
// per image, from which story time on which resolution is needed relative to the screen (scene/detail.ts).
// The table is the most any audited screen needs, so run it with the default screens: phones both ways up,
// a laptop and a large desktop.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { frames, launch, serve } from './lib';
import { derive } from '../src/plan/derive';
import type { Plan, Vec2 } from '../src/plan/types';
import { pointInPolygon } from '../src/plan/geom';
import { buildBlockers, clearance, segmentsOf } from '../src/walk/collision';
import { WALK } from '../src/walk/controller';
import { COLOUR_FROM } from '../src/rig';

const storyOnly = process.argv.includes('--story');
const args = process.argv.slice(2).filter((a) => a !== '--story').map(Number);
const screens = args.length >= 3
  ? Array.from({ length: Math.floor(args.length / 3) }, (_, i) => ({ width: args[i * 3], height: args[i * 3 + 1], dpr: args[i * 3 + 2] }))
  : [{ width: 430, height: 932, dpr: 3 }, { width: 932, height: 430, dpr: 3 }, { width: 1440, height: 900, dpr: 1.75 }, { width: 2560, height: 1440, dpr: 2 }];
/** finest level the probe tells apart (coarser ones count as this one: 8 px across for a 2k image) */
const LEVELS = 8;

/** walking poses: a grid through the site and the closest approach to every blocker edge */
function walkPoses(plan: Plan) {
  const d = derive(plan), blockers = buildBlockers(d), segs = segmentsOf(blockers);
  const free = (p: Vec2) => !blockers.some((b) => pointInPolygon(p, b.poly)) && clearance(p, segs).d >= WALK.radius;
  const spots: { x: number; y: number; face?: number }[] = [];
  const { minX, maxX, minY, maxY } = d.bounds;
  for (let x = minX - 3; x <= maxX + 3; x += 0.6) for (let y = minY - 3; y <= maxY + 3; y += 0.6) if (free([x, y])) spots.push({ x, y });
  for (const [a, b] of segs) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.05) continue;
    const n: Vec2 = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
    for (const t of len > 1.2 ? [0.25, 0.5, 0.75] : [0.5]) for (const s of [1, -1]) {
      const m: Vec2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const p: Vec2 = [m[0] + n[0] * s * (WALK.radius + 0.01), m[1] + n[1] * s * (WALK.radius + 0.01)];
      if (free(p)) spots.push({ x: p[0], y: p[1], face: (Math.atan2(-n[1] * s, -n[0] * s) * 180) / Math.PI });
    }
  }
  const poses: [number, number, number, number][] = [];
  for (const s of spots) {
    const headings = s.face === undefined ? [0, 45, 90, 135, 180, 225, 270, 315] : [s.face - 30, s.face, s.face + 30];
    for (const h of headings) for (const pitch of [-60, -25, 10]) poses.push([s.x, s.y, h, pitch]);
  }
  return poses;
}

// runs in the page: draw the current pose with probes; count, per material, pixels that use level 0, and
// return the finest level each material samples on any pixel (with the drawing buffer's longer side)
const PROBE = `(() => {
  const { THREE, scene, camera, renderer, inkUniforms } = window.__app.debug.internals();
  // the sweep: an inked surface is plain paper beyond world x = uScan + uScanW (ink.ts)
  const sweep = new THREE.Plane(new THREE.Vector3(-1, 0, 0), inkUniforms.uScan.value + inkUniforms.uScanW.value);
  const st = window.__audit ??= { sets: new Map(), probes: new Map(), stats: {} };
  const SLOTS = ['map', 'normalMap', 'roughnessMap', 'aoMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'bumpMap'];
  const probeFor = (w, h) => {
    const key = w + 'x' + h;
    if (!st.probes.has(key)) {
      const levels = [];
      for (let L = 0, lw = w, lh = h; ; L++, lw = Math.max(1, lw >> 1), lh = Math.max(1, lh >> 1)) {
        const c = document.createElement('canvas'); c.width = lw; c.height = lh;
        const g = c.getContext('2d'); g.fillStyle = 'rgb(' + (L % 2 ? 0 : 255) + ',' + Math.max(0, 255 - 30 * L) + ',255)'; g.fillRect(0, 0, lw, lh);
        levels.push(c);
        if (lw === 1 && lh === 1) break;
      }
      const t = new THREE.Texture(); t.image = levels[0]; t.mipmaps = levels; t.generateMipmaps = false;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.flipY = false;
      t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.needsUpdate = true;
      st.probes.set(key, t);
    }
    return st.probes.get(key);
  };
  const swaps = [], hidden = [], black = new THREE.MeshBasicMaterial({ color: 0x000000 });
  scene.traverse((o) => {
    if (!o.visible) return;
    if (o.isLineSegments2 || o.isLine || o.isPoints || o.isSprite) { o.visible = false; hidden.push(o); return; }
    if (!o.isMesh) return;
    const m = o.material;
    if (Array.isArray(m)) { o.visible = false; hidden.push(o); return; }
    const texs = SLOTS.map((s) => m[s]).filter((t) => t && t.userData && t.userData.url);
    const paper = m.userData.inkReveal === 'sky' && inkUniforms.uSky.value <= 0;
    if (texs.length && !paper) {
      const urls = [...new Set(texs.map((t) => t.userData.url))].sort();
      const setKey = urls.join('|');
      if (!st.sets.has(setKey)) st.sets.set(setKey, { id: st.sets.size + 1, urls, size: [0, 0], material: m.name || m.type });
      const set = st.sets.get(setKey);
      // the largest image in the material decides the probe; its transform is the map's
      const dims = (t) => t.userData.size || [0, 0];
      const big = texs.reduce((a, t) => (dims(t)[0] * dims(t)[1] > dims(a)[0] * dims(a)[1] ? t : a), texs[0]);
      const [w, h] = dims(big);
      if (!w) { o.visible = false; hidden.push(o); return; }
      set.size = [w, h];
      const ref = m.map || big, pt = probeFor(w, h).clone();
      pt.repeat.copy(ref.repeat); pt.offset.copy(ref.offset); pt.rotation = ref.rotation; pt.center.copy(ref.center); pt.channel = ref.channel;
      pt.matrixAutoUpdate = ref.matrixAutoUpdate; if (!ref.matrixAutoUpdate) pt.matrix.copy(ref.matrix);
      const clip = [...(m.clippingPlanes ?? []), ...(m.userData.inkReveal === 'sweep' ? [sweep] : [])];
      const pm = new THREE.MeshBasicMaterial({ map: pt, side: m.side, clippingPlanes: clip });
      pm.color.setRGB(1, 1, set.id / 255);
      swaps.push([o, m]); o.material = pm;
    } else if ((texs.length || !m.transparent) && !(m.alphaTest > 0) && m.depthWrite !== false && (m.isMeshStandardMaterial || m.isMeshBasicMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) {
      swaps.push([o, m]); o.material = new THREE.MeshBasicMaterial({ color: 0x000000, side: m.side, clippingPlanes: m.clippingPlanes });
    } else { o.visible = false; hidden.push(o); }
  });
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = st.rt && st.rt.width === size.x && st.rt.height === size.y ? st.rt : (st.rt = new THREE.WebGLRenderTarget(size.x, size.y));
  const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), prevTarget = renderer.getRenderTarget();
  const bg = scene.background; scene.background = null;
  renderer.setClearColor(0x000000, 1); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
  const px = new Uint8Array(size.x * size.y * 4); renderer.readRenderTargetPixels(rt, 0, 0, size.x, size.y, px);
  renderer.setRenderTarget(prevTarget); renderer.setClearColor(clear, alpha); scene.background = bg;
  for (const [o, m] of swaps) { o.material.dispose(); o.material = m; }
  for (const o of hidden) o.visible = true;
  // trilinear filtering blends two neighbouring levels: green says which pair, red how much of the even one;
  // a level counts as sampled from a weight of 2/255
  const byId = {};
  for (let i = 0; i < px.length; i += 4) {
    const id = px[i + 2]; if (!id) continue;
    let L = Math.min(${LEVELS}, Math.floor((255 - px[i + 1]) / 30));
    const w = L % 2 ? 255 - px[i] : px[i];
    if (w < 2 && L < ${LEVELS}) L++;
    const e = byId[id] ??= [0, 0, 0, ${LEVELS}];
    e[0]++; if (L === 0) { e[1]++; if (w > e[2]) e[2] = w; } if (L < e[3]) e[3] = L;
  }
  const finest = {};
  for (const id in byId) {
    const s = st.stats[id] ??= { pixels: 0, level0: 0, maxWeight: 0, poses: 0, posesWithLevel0: 0, worst: null, worstFrac: 0 };
    const [n, l0, mx, L] = byId[id];
    s.pixels += n; s.level0 += l0; s.maxWeight = Math.max(s.maxWeight, mx); s.poses++;
    if (l0) { s.posesWithLevel0++; if (l0 / n > s.worstFrac) { s.worstFrac = l0 / n; s.worst = window.__auditPose; } }
    finest[id] = L;
  }
  return { side: Math.max(size.x, size.y), finest };
})()`;

// every image any material uses, seen or not (an image missing from the table is assumed needed at once)
const IMAGES = `(() => {
  const { scene } = window.__app.debug.internals(), urls = new Set();
  scene.traverse((o) => { for (const m of [o.material].flat()) if (m) for (const v of Object.values(m)) if (v && v.isTexture && v.userData.url) urls.add(v.userData.url); });
  return [...urls];
})()`;

const REPORT = `(() => { const st = window.__audit; return [...st.sets.values()].map((s) => ({ ...s, ...(st.stats[s.id] ?? { pixels: 0, level0: 0, maxWeight: 0, poses: 0, posesWithLevel0: 0 }) })); })()`;

const keyOf = (url: string) => url.slice(url.indexOf('assets/ph/') + 'assets/ph/'.length);
/** story samples: the story time, the one before it on that screen, the buffer's longer side, finest level per
 * material's image set (by its urls) */
interface Sample { s: number; before: number; side: number; finest: Record<string, number> }
interface ImageSet { urls: string[]; size: number[] }

/** per image: steps [story time, log2(needed px / buffer side)], rounded up, running maximum over the story */
function detailTable(samples: Sample[], sets: Map<string, ImageSet>, images: string[]) {
  const needs = new Map<string, [number, number][]>(images.map((u) => [keyOf(u), []]));
  for (const x of samples) for (const [k, L] of Object.entries(x.finest)) {
    const set = sets.get(k)!, long = Math.max(...set.size);
    // a need starts at the sample before the one that saw it, so nothing between two samples is missed
    for (const u of set.urls) needs.get(keyOf(u))!.push([x.before, Math.log2(Math.max(1, long >> L) / x.side)]);
  }
  const files: Record<string, [number, number][]> = {};
  for (const [key, list] of [...needs].sort(([a], [b]) => a.localeCompare(b))) {
    list.sort((a, b) => a[0] - b[0]);
    const steps: [number, number][] = [];
    for (const [s, need] of list) {
      const up = Math.ceil(need * 100) / 100;
      if (!steps.length || up > steps[steps.length - 1][1]) steps.push([Math.floor(s * 1e4) / 1e4, up]);
    }
    files[key] = steps;
  }
  return files;
}

async function main() {
  execSync('npx vite build --logLevel warn', { stdio: 'inherit' });
  const plan = JSON.parse(readFileSync('data/plan.json', 'utf8')) as Plan;
  const walks = storyOnly ? [] : walkPoses(plan);
  const samples: Sample[] = [], allSets = new Map<string, ImageSet>();
  let images: string[] = [];
  const server = await serve(), browser = await launch();
  mkdirSync('artifacts', { recursive: true });
  for (const sc of screens) {
    const ctx = await browser.newContext({ viewport: { width: sc.width, height: sc.height }, deviceScaleFactor: sc.dpr });
    const page = await ctx.newPage();
    // a capture link: it opens with every image in and uploaded
    await page.goto(server.url + '?p=1&hud=0&t=12&videoMode=1', { waitUntil: 'load' });
    await page.waitForFunction(() => (window as any).__app?.ready, null, { timeout: 180000 });
    await page.evaluate(() => (window as any).__app.ready);
    await frames(page, 3);
    images = (await page.evaluate(IMAGES)) as string[];
    let n = 0, before = 0;
    const local: Sample[] = []; // set ids are this page's own until the report names them
    for (let i = 0; i <= 400; i++) {
      const p = i / 400;
      const s = (await page.evaluate((v) => { (window as any).__auditPose = `p=${v.toFixed(4)}`; return (window as any).__app.setProgress(v).story; }, p)) as number;
      if (s >= COLOUR_FROM - 0.01) {
        const r = (await page.evaluate(PROBE)) as { side: number; finest: Record<string, number> };
        local.push({ s, before, side: r.side, finest: r.finest }); n++;
      }
      before = s;
    }
    for (const [x, y, h, pitch] of walks) {
      await page.evaluate(([x, y, h, pitch]) => { (window as any).__auditPose = `walk=${x.toFixed(2)},${y.toFixed(2)},${h.toFixed(0)},${pitch}`; (window as any).__app.debug.walkStart(x, y, h, pitch); }, [x, y, h, pitch]);
      await page.evaluate(PROBE); n++;
      if (n % 500 === 0) console.log(`  ${sc.width}x${sc.height}: ${n} poses`);
    }
    const sets = (await page.evaluate(REPORT)) as any[];
    const named = new Map(sets.map((s) => [String(s.id), s.urls.join('|')]));
    for (const s of sets) allSets.set(s.urls.join('|'), { urls: s.urls, size: s.size });
    for (const x of local) samples.push({ ...x, finest: Object.fromEntries(Object.entries(x.finest).map(([id, L]) => [named.get(id)!, L])) });
    if (storyOnly) { console.log(`${sc.width}x${sc.height}@${sc.dpr}: ${n} story poses`); await ctx.close(); continue; }
    sets.sort((a, b) => b.level0 / Math.max(1, b.pixels) - a.level0 / Math.max(1, a.pixels));
    const name = `${sc.width}x${sc.height}@${sc.dpr}`;
    writeFileSync(`artifacts/mip-audit-${name}.json`, JSON.stringify({ screen: sc, poses: n, sets }, null, 2));
    console.log(`\n${name}: ${n} poses`);
    for (const s of sets) {
      const files = s.urls.map((u: string) => u.split('/').pop()).join(', ');
      console.log(`${s.posesWithLevel0 ? 'USES L0' : 'never  '} ${String(s.posesWithLevel0).padStart(5)}/${String(s.poses).padEnd(5)} poses  worst ${(100 * s.worstFrac).toFixed(1).padStart(5)}% of its pixels  ${s.size.join('x').padEnd(9)} ${files}${s.worst ? '  @' + s.worst : ''}`);
    }
    await ctx.close();
  }
  await browser.close();
  await server.close();
  const files = detailTable(samples, allSets, images);
  writeFileSync('data/detail.json', JSON.stringify({ screens, files }).replace(/\],"/g, '],\n"') + '\n');
  const seen = Object.values(files).filter((f) => f.length).length;
  console.log(`\ndata/detail.json: ${Object.keys(files).length} images, ${seen} seen in the story`);
}

main().catch((e) => { console.error(e); process.exit(1); });
