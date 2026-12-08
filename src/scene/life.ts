// The living layer: things that move. Trees with leaf cards that sway and flutter (and cast moving dappled
// shadows through the glazing), a lawn of grass tufts in the wind, sheer curtains breathing at the tall
// windows, a garden pool with travelling ripples and caustics, and drifting clouds that dim the sun.
// Every motion runs on one clock (inkUniforms.uTime), which captures freeze, so frames stay reproducible.
// Nothing here is part of the plan: it is planting, water and window dressing around the measured building.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { planToWorld } from '../plan/axes';
import type { Derived } from '../plan/derive';
import type { Vec2 } from '../plan/types';
import { add, pointInPolygon, scale } from '../plan/geom';
import { windDepthMaterial, inkUniforms } from './ink';
import { std } from './materials';
import type { PBR } from './assets';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
/** a stable 0..1 value per (index, seed) that leaves the rng streams (and so every shape) untouched */
const jitter = (i: number, seed: number) => { const v = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453; return v - Math.floor(v); };

// ---------------------------------------------------------------- clouds (same noise as ink.ts inkCloud)
const fract = (x: number) => x - Math.floor(x);
function hash(x: number, y: number) {
  let px = fract(x * 123.34), py = fract(y * 456.21);
  const dd = px * (px + 45.32) + py * (py + 45.32);
  px += dd; py += dd;
  return fract(px * py);
}
function vnoise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), e = hash(ix + 1, iy + 1);
  return (a + (b - a) * ux) * (1 - uy) + (c + (e - c) * ux) * uy;
}
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** cloud cover over a world xz point at time t, 0..1 (matches the shader, so the sun dims as a shadow passes) */
export function cloudAt(wx: number, wz: number, t: number) {
  const ox = t * 0.055, oz = t * 0.021;
  const n = vnoise(wx * 0.012 + ox, wz * 0.012 + oz) * 0.65 + vnoise(wx * 0.031 + ox * 1.7 + 3, wz * 0.031 + oz * 1.7 + 3) * 0.35;
  return sstep(0.52, 0.78, n);
}

// ---------------------------------------------------------------- textures (drawn in code)
/** Canvas pixels are premultiplied, so fully transparent texels are black and mipmaps darken cut-out edges.
 * Rebuild the texture with every transparent texel carrying the average opaque colour (alpha kept). */
function bleed(c: HTMLCanvasElement) {
  const g = c.getContext('2d')!;
  const im = g.getImageData(0, 0, c.width, c.height);
  const px = im.data;
  let sr = 0, sg = 0, sb = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) { sr += px[i]; sg += px[i + 1]; sb += px[i + 2]; n++; }
  const ar = n ? sr / n : 128, ag = n ? sg / n : 128, ab = n ? sb / n : 128;
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3] / 255;
    if (a < 0.999) { px[i] = px[i] * a + ar * (1 - a); px[i + 1] = px[i + 1] * a + ag * (1 - a); px[i + 2] = px[i + 2] * a + ab * (1 - a); }
  }
  const t = new THREE.DataTexture(new Uint8Array(px.buffer.slice(0)), c.width, c.height, THREE.RGBAFormat);
  t.flipY = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
function leafTexture() {
  const S = 512;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  const r = rng(91);
  g.clearRect(0, 0, S, S);
  // a loose cluster of leaves on short twigs, dense in the middle, ragged at the edge
  g.strokeStyle = 'rgba(70,52,34,0.9)'; g.lineWidth = 3;
  for (let k = 0; k < 9; k++) {
    g.beginPath(); g.moveTo(S / 2, S * 0.92);
    g.quadraticCurveTo(S / 2 + (r() - 0.5) * 120, S * 0.6, S / 2 + (r() - 0.5) * 360, S * (0.12 + r() * 0.5)); g.stroke();
  }
  for (let k = 0; k < 230; k++) {
    const a = r() * Math.PI * 2, rad = Math.sqrt(r()) * S * 0.42;
    const x = S / 2 + Math.cos(a) * rad, y = S * 0.47 + Math.sin(a) * rad * 0.9;
    const len = 26 + r() * 26, wid = len * (0.38 + r() * 0.16);
    const hue = 78 + r() * 34, sat = 34 + r() * 28, lig = 24 + r() * 26;
    g.save(); g.translate(x, y); g.rotate(r() * Math.PI * 2);
    const gr = g.createLinearGradient(-wid, 0, wid, 0);
    gr.addColorStop(0, `hsl(${hue} ${sat}% ${lig - 6}%)`); gr.addColorStop(0.5, `hsl(${hue} ${sat + 6}% ${lig + 8}%)`); gr.addColorStop(1, `hsl(${hue} ${sat}% ${lig - 4}%)`);
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, -len / 2); g.quadraticCurveTo(wid, 0, 0, len / 2); g.quadraticCurveTo(-wid, 0, 0, -len / 2); g.fill();
    g.strokeStyle = `hsla(${hue} 30% ${lig + 20}% / 0.35)`; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -len / 2); g.lineTo(0, len / 2); g.stroke();
    g.restore();
  }
  return bleed(c);
}

function grassTuftTexture() {
  const W = 256, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const r = rng(17);
  // blades rise from a narrow clump and fan out, so the tuft reads as a fan, not a square
  for (let k = 0; k < 90; k++) {
    const x0 = W * (0.42 + r() * 0.16), lean = (x0 - W / 2) * 5 + (r() - 0.5) * W * 0.45, h = H * (0.3 + r() * 0.7), w = 2 + r() * 3.5;
    const hue = 70 + r() * 30, lig = 26 + r() * 24;
    const gr = g.createLinearGradient(0, H, 0, H - h);
    gr.addColorStop(0, `hsl(${hue} 38% ${lig * 0.85}%)`); gr.addColorStop(1, `hsl(${hue + 8} 45% ${lig + 14}%)`);
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(x0 - w, H); g.quadraticCurveTo(x0 + lean * 0.3, H - h * 0.6, x0 + lean, H - h); g.quadraticCurveTo(x0 + lean * 0.3 + w * 0.3, H - h * 0.6, x0 + w, H); g.fill();
  }
  return bleed(c);
}

/** sheer linen: fine weave, a few slubs; alpha comes from the material */
function sheerTexture() {
  const S = 256;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  const r = rng(23);
  g.fillStyle = '#f6f1e8'; g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 2) { g.fillStyle = `rgba(150,135,115,${0.04 + r() * 0.05})`; g.fillRect(0, y, S, 1); }
  for (let x = 0; x < S; x += 2) { g.fillStyle = `rgba(150,135,115,${0.03 + r() * 0.04})`; g.fillRect(x, 0, 1, S); }
  for (let k = 0; k < 60; k++) { g.fillStyle = 'rgba(160,145,120,0.12)'; g.fillRect(0, r() * S, S, 1); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 6); t.anisotropy = 8;
  return t;
}

// ---------------------------------------------------------------- geometry helpers
interface Acc { pos: number[]; nor: number[]; uv: number[]; wind: number[]; idx: number[] }
const acc = (): Acc => ({ pos: [], nor: [], uv: [], wind: [], idx: [] });
function toGeo(a: Acc) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(a.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(a.uv, 2));
  g.setAttribute('aWind', new THREE.Float32BufferAttribute(a.wind, 4));
  g.setIndex(a.idx);
  g.computeBoundingSphere();
  return g;
}
/** append a geometry already in world space with a per-vertex wind function */
function append(a: Acc, src: THREE.BufferGeometry, wind: (x: number, y: number, z: number) => [number, number, number, number]) {
  const s = src.index ? src : src;
  const p = s.getAttribute('position'), n = s.getAttribute('normal'), uv = s.getAttribute('uv');
  const base = a.pos.length / 3;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    a.pos.push(x, y, z); a.nor.push(n.getX(i), n.getY(i), n.getZ(i)); a.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    a.wind.push(...wind(x, y, z));
  }
  if (s.index) for (let i = 0; i < s.index.count; i++) a.idx.push(base + s.index.getX(i));
  else for (let i = 0; i < p.count; i++) a.idx.push(base + i);
}

// ---------------------------------------------------------------- trees
/** a broadleaf tree: tapered trunk, a few limbs, a crown of leaf cards with rounded normals. `reveal` is the
 * sky value at which its trunk appears; its leaves fill in over the next 0.42. Returns the crown in plan. */
function tree(wood: Acc, leaves: Acc, at: Vec2, hgt: number, seed: number, reveal: number): { at: Vec2; r: number } {
  const r = rng(seed * 977 + 13);
  const [wx, , wz] = planToWorld(at[0], at[1], 0);
  const phase = r() * 6.28;
  const sway = (y: number) => 0.05 * (hgt / 8) * Math.pow(Math.max(0, y) / hgt, 2);
  const trunkH = hgt * (0.42 + r() * 0.1), r0 = 0.12 + hgt * 0.018;
  const lean = [(r() - 0.5) * 0.25, (r() - 0.5) * 0.25];
  const limb = (p0: THREE.Vector3, p1: THREE.Vector3, ra: number, rb: number, seg = 7) => {
    const dir = p1.clone().sub(p0); const L = dir.length();
    const g = new THREE.CylinderGeometry(rb, ra, L, seg, 3, true);
    g.translate(0, L / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    g.translate(p0.x, p0.y, p0.z);
    // UVs in metres around and along the bark
    const uv = g.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ra * 6.28, uv.getY(i) * L);
    append(wood, g, (_x, y) => [sway(y), phase, 0, reveal]);
  };
  const base = new THREE.Vector3(wx, -0.05, wz);
  const top = new THREE.Vector3(wx + lean[0], trunkH, wz + lean[1]);
  limb(base, top, r0, r0 * 0.7, 10);
  const crownC = new THREE.Vector3(top.x, hgt * 0.68, top.z);
  const crownR = hgt * (0.3 + r() * 0.06), crownRy = hgt * 0.27;
  const tips: THREE.Vector3[] = [];
  const nLimbs = 5 + Math.floor(r() * 3);
  for (let k = 0; k < nLimbs; k++) {
    const a = (k / nLimbs) * Math.PI * 2 + r() * 0.6;
    const from = top.clone().lerp(base, r() * 0.25);
    const tip = new THREE.Vector3(crownC.x + Math.cos(a) * crownR * 0.65, crownC.y + (r() - 0.2) * crownRy * 0.8, crownC.z + Math.sin(a) * crownR * 0.65);
    limb(from, tip, r0 * 0.55, r0 * 0.18, 6);
    tips.push(tip);
  }
  tips.push(new THREE.Vector3(crownC.x, crownC.y + crownRy * 0.5, crownC.z));
  // leaf cards: clustered around limb tips and through the crown volume
  const nCards = Math.round(260 + hgt * 26);
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let k = 0; k < nCards; k++) {
    let c: THREE.Vector3;
    if (k % 3 !== 0) {
      const t = tips[Math.floor(r() * tips.length)];
      c = t.clone().add(new THREE.Vector3((r() - 0.5) * 2, (r() - 0.4) * 1.6, (r() - 0.5) * 2).multiplyScalar(crownR * 0.42));
    } else {
      const u = r() * Math.PI * 2, v = Math.acos(2 * r() - 1), rr = Math.cbrt(r());
      c = new THREE.Vector3(Math.sin(v) * Math.cos(u) * crownR * rr, Math.cos(v) * crownRy * rr, Math.sin(v) * Math.sin(u) * crownR * rr).add(crownC);
    }
    const s = (0.9 + r() * 0.8) * (hgt / 8) ** 0.5;
    const g = new THREE.PlaneGeometry(s, s);
    e.set(r() * Math.PI, r() * Math.PI * 2, r() * Math.PI); q.setFromEuler(e);
    g.applyQuaternion(q); g.translate(c.x, c.y, c.z);
    // rounded normals: from the crown centre, leaning up, so the crown shades like a volume
    const n = g.getAttribute('normal'), p = g.getAttribute('position');
    for (let i = 0; i < n.count; i++) {
      const d = new THREE.Vector3(p.getX(i) - crownC.x, (p.getY(i) - crownC.y) * 1.3 + crownRy * 0.35, p.getZ(i) - crownC.z).normalize();
      n.setXYZ(i, d.x, d.y, d.z);
    }
    const ph = phase + k * 0.37;
    const show = reveal + 0.42 * jitter(k, seed);
    append(leaves, g, (_x, y) => [sway(y), ph, 0.035, show]);
  }
  return { at: [crownC.x, -crownC.z], r: crownR };
}

// ---------------------------------------------------------------- grass
function grass(acc_: Acc, region: (p: Vec2) => boolean, count: number, seed: number, centre: Vec2, reach: number) {
  const r = rng(seed);
  let made = 0;
  for (let tries = 0; made < count && tries < count * 6; tries++) {
    // denser near the house: radius ~ reach * u^1.6
    const a = r() * Math.PI * 2, rad = reach * Math.pow(r(), 0.75);
    const pt: Vec2 = [centre[0] + Math.cos(a) * rad * 1.25, centre[1] + Math.sin(a) * rad];
    if (!region(pt)) continue;
    const h = 0.14 + r() * 0.2, w = 0.22 + r() * 0.16, yaw = r() * Math.PI;
    const [x, , z] = planToWorld(pt[0], pt[1], 0);
    const ph = r() * 6.28 + pt[0] * 0.4 + pt[1] * 0.25; // neighbours move together, like a wave over the lawn
    const show = 0.02 + 0.6 * jitter(made, seed); // the lawn grows in as the drawing comes alive
    for (let k = 0; k < 2; k++) {
      const ang = yaw + k * Math.PI / 2, cx = Math.cos(ang) * w / 2, cz = Math.sin(ang) * w / 2;
      const base = acc_.pos.length / 3;
      acc_.pos.push(x - cx, -0.03, z - cz, x + cx, -0.03, z + cz, x + cx, h, z + cz, x - cx, h, z - cz);
      for (let i = 0; i < 4; i++) acc_.nor.push(0, 1, 0);
      acc_.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      acc_.wind.push(0, ph, 0, show, 0, ph, 0, show, 0.07 * h / 0.3, ph, 0.01, show, 0.07 * h / 0.3, ph, 0.01, show);
      acc_.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    made++;
  }
}

// ---------------------------------------------------------------- curtains
/** a pleated sheer panel hung inside a window, from the ceiling to just above the floor */
function curtainPanel(a: Acc, d: Derived, o: Derived['openings'][number], fromS: number, toS: number, inN: Vec2) {
  const w = d.wallById.get(o.wallId)!;
  const H = d.wallHeight;
  const off = w.thickness / 2 + 0.13;
  const nx = Math.max(8, Math.round((toS - fromS) / 0.025)), ny = 24;
  const pleat = 0.11; // metres per pleat
  const base = a.pos.length / 3;
  for (let j = 0; j <= ny; j++) {
    const v = j / ny, z = 0.015 + (H - 0.06) * v;
    for (let i = 0; i <= nx; i++) {
      const u = i / nx, s = fromS + (toS - fromS) * u;
      const depth = 0.035 * Math.sin((s / pleat) * Math.PI * 2);
      const pc = add(add(w.a, scale(w.dir, s)), scale(inN, off + depth));
      const [x, y, zz] = planToWorld(pc[0], pc[1], z);
      a.pos.push(x, y, zz);
      const tilt = Math.cos((s / pleat) * Math.PI * 2) * 1.3;
      const nn = add(scale(inN, 1), scale(w.dir, -tilt));
      const [nx3, , nz3] = planToWorld(nn[0], nn[1], 0);
      const L = Math.hypot(nx3, nz3) || 1;
      a.nor.push(nx3 / L, 0, nz3 / L);
      a.uv.push(s, z);
      const [inx, , inz] = planToWorld(inN[0], inN[1], 0);
      a.wind.push(1 - v, s, inx, inz);
    }
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = base + j * (nx + 1) + i;
    a.idx.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1);
  }
}

// ---------------------------------------------------------------- the layer
export interface LifeOptions {
  clip: THREE.Plane[];
  bark: PBR;
  /** rectangles kept clear of grass and trees: paving, the pool, the path */
  keepClear: Vec2[][];
}

export function buildLife(d: Derived, o: LifeOptions) {
  const outdoor = new THREE.Group(); outdoor.name = 'life:outdoor';
  const indoor = new THREE.Group(); indoor.name = 'life:indoor';
  const bm = d.bounds;
  const cx = (bm.minX + bm.maxX) / 2, cy = (bm.minY + bm.maxY) / 2;
  const front = d.openings.find((q) => q.spec.entrance)!;
  const inHouse = (p: Vec2, m = 0.35) => p[0] > bm.minX - m && p[0] < bm.maxX + m && p[1] > bm.minY - m && p[1] < bm.maxY + m;
  const clear = (p: Vec2) => !inHouse(p) && !o.keepClear.some((poly) => pointInPolygon(p, poly));

  // trees: a few placed so the low sun throws their shade through the glazing, then a loose ring
  const wood = acc(), leaves = acc();
  const placed: [Vec2, number][] = [
    [[-5.0, 2.2], 7.5], [[-4.6, 7.6], 6.5], [[-5.2, 12.2], 7.5], [[-3.6, -4.6], 6.5], [[16.8, 12.6], 8.5], [[13.5, -5.2], 7.0], [[3.2, 16.6], 9.0],
  ];
  const r = rng(5);
  for (let i = 0; placed.length < 30 && i < 600; i++) {
    const a = i * 2.39996, rad = 15 + ((i * 37) % 23) * 1.25;
    const pt: Vec2 = [cx + Math.cos(a) * rad * 1.2, cy + Math.sin(a) * rad];
    if (pt[1] < bm.minY && Math.abs(pt[0] - front.centre[0]) < 6) continue;
    if (!clear(pt) || placed.some(([q]) => Math.hypot(q[0] - pt[0], q[1] - pt[1]) < 6)) continue;
    placed.push([pt, 6 + r() * 5]);
  }
  // in the drawing the trees are canopy symbols (build.ts); each real tree grows in at its own moment
  const canopies = placed.map(([pt, h], i) => tree(wood, leaves, pt, h, i + 1, 0.04 + 0.46 * jitter(i, 91)));
  const leafTex = leafTexture();
  const leafMat = std({ map: leafTex, color: '#ffffff', roughness: 0.7, side: THREE.DoubleSide, outdoor: true, plain: true, twoSided: true, wind: 'sway', reveal: true, polygonOffset: false, sheen: 0.4, sheenColor: '#d8eaa0', sheenRoughness: 0.5 });
  leafMat.alphaTest = 0.45;
  leafMat.shadowSide = THREE.DoubleSide;
  const leafMesh = new THREE.Mesh(toGeo(leaves), leafMat);
  leafMesh.castShadow = true; leafMesh.receiveShadow = true;
  leafMesh.customDepthMaterial = windDepthMaterial('sway', leafTex, 0.45, true);
  leafMesh.userData.noAO = true; leafMesh.name = 'life:leaves';
  const barkMat = std({ pbr: o.bark, roughness: 1, outdoor: true, plain: true, wind: 'sway', reveal: true, polygonOffset: false });
  const woodMesh = new THREE.Mesh(toGeo(wood), barkMat);
  woodMesh.castShadow = true; woodMesh.receiveShadow = true;
  woodMesh.customDepthMaterial = windDepthMaterial('sway', null, 0, true);
  woodMesh.name = 'life:wood';
  outdoor.add(leafMesh, woodMesh);

  // lawn tufts
  const tufts = acc();
  const treeClear = (p: Vec2) => clear(p) && !placed.some(([q]) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.4);
  grass(tufts, treeClear, 34000, 33, [cx, cy], 24);
  const tuftTex = grassTuftTexture();
  const tuftMat = std({ map: tuftTex, color: '#e2edb6', roughness: 0.9, side: THREE.DoubleSide, outdoor: true, plain: true, twoSided: true, wind: 'sway', reveal: true, polygonOffset: false });
  tuftMat.alphaTest = 0.5;
  const tuftMesh = new THREE.Mesh(toGeo(tufts), tuftMat);
  tuftMesh.receiveShadow = true; tuftMesh.userData.noAO = true; tuftMesh.name = 'life:grass';
  outdoor.add(tuftMesh);

  // sheer curtains at every floor-to-ceiling window: a gathered panel at each end
  const cloth = acc();
  for (const op of d.openings) {
    if (op.spec.type !== 'window' || op.spec.sill > 0.05) continue;
    const w = d.wallById.get(op.wallId)!;
    const room = d.roomById.get(op.rooms[0])!;
    const inN = pointInPolygon(add(op.centre, scale(w.normal, w.thickness / 2 + 0.05)), room.net) ? w.normal : scale(w.normal, -1);
    const panel = Math.min(0.75, (op.s1 - op.s0) * 0.16);
    curtainPanel(cloth, d, op, Math.max(w.clearStart + 0.02, op.s0 - 0.3), op.s0 + panel, inN);
    curtainPanel(cloth, d, op, op.s1 - panel, Math.min(w.clearEnd - 0.02, op.s1 + 0.3), inN);
  }
  const sheer = sheerTexture();
  const clothMat = std({ map: sheer, color: '#e8e1d5', roughness: 0.95, side: THREE.DoubleSide, transparent: true, opacity: 0.48, clip: o.clip, twoSided: true, wind: 'cloth', polygonOffset: false, sheen: 0.7, sheenColor: '#ffffff', sheenRoughness: 0.6 });
  clothMat.depthWrite = false;
  const clothMesh = new THREE.Mesh(toGeo(cloth), clothMat);
  clothMesh.receiveShadow = true; clothMesh.renderOrder = 2; clothMesh.userData.noAO = true; clothMesh.name = 'life:curtains';
  indoor.add(clothMesh);

  return { outdoor, indoor, canopies, materials: [leafMat, barkMat, tuftMat, clothMat] };
}

/** a garden pool: coping, tiled basin with caustics, rippling water. `rect` is in plan metres. */
export function buildPool(rect: { x0: number; x1: number; y0: number; y1: number }, paving: THREE.Material) {
  const g = new THREE.Group(); g.name = 'life:pool';
  const depth = 1.2, water = -0.09;
  const tileTex = (() => {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d')!; const r = rng(77);
    x.fillStyle = '#9fc4c4'; x.fillRect(0, 0, S, S);
    const n = 8, t = S / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = `hsl(${180 + r() * 14} ${30 + r() * 14}% ${70 + r() * 8}%)`; x.fillRect(i * t + 1.5, j * t + 1.5, t - 3, t - 3); }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(1 / 0.4, 1 / 0.4); tx.anisotropy = 8;
    return tx;
  })();
  const basinMat = std({ map: tileTex, roughness: 0.35, outdoor: true, plain: true, caustics: true, polygonOffset: false, side: THREE.BackSide });
  const box = new THREE.BoxGeometry(rect.x1 - rect.x0, depth, rect.y1 - rect.y0);
  // world-metre UVs on every face
  const p = box.getAttribute('position'), n = box.getAttribute('normal'), uv = box.getAttribute('uv');
  const [cx, , cz] = planToWorld((rect.x0 + rect.x1) / 2, (rect.y0 + rect.y1) / 2, 0);
  box.translate(cx, -depth / 2 - 0.02, cz);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    if (ay > 0.5) uv.setXY(i, p.getX(i), p.getZ(i)); else if (ax > 0.5) uv.setXY(i, p.getZ(i), p.getY(i)); else uv.setXY(i, p.getX(i), p.getY(i));
  }
  const basin = new THREE.Mesh(box, basinMat);
  basin.geometry.clearGroups();
  const idx = box.index!; const keep: number[] = [];
  for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i); if (n.getY(a) > 0.5) continue; keep.push(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)); } // open at the top
  box.setIndex(keep);
  basin.receiveShadow = true;
  const waterMat = std({ color: '#3f7f86', roughness: 0.03, metalness: 0, outdoor: true, plain: true, water: true, transparent: true, opacity: 0.72, envMapIntensity: 1.6, polygonOffset: false, specularIntensity: 1 });
  waterMat.depthWrite = false;
  const wg = new THREE.PlaneGeometry(rect.x1 - rect.x0, rect.y1 - rect.y0, 1, 1);
  wg.rotateX(-Math.PI / 2); wg.translate(cx, water, cz);
  const waterMesh = new THREE.Mesh(wg, waterMat);
  waterMesh.receiveShadow = true; waterMesh.renderOrder = 1; waterMesh.userData.noAO = true;
  // coping: a 0.35 m stone frame
  const cw = 0.35, parts: THREE.BufferGeometry[] = [];
  const slab = (x0: number, x1: number, y0: number, y1: number) => {
    const b = new THREE.BoxGeometry(x1 - x0, 0.06, y1 - y0);
    const [sx, , sz] = planToWorld((x0 + x1) / 2, (y0 + y1) / 2, 0);
    b.translate(sx, 0.0, sz);
    const bp = b.getAttribute('position'), buv = b.getAttribute('uv'), bn = b.getAttribute('normal');
    for (let i = 0; i < bp.count; i++) { if (Math.abs(bn.getY(i)) > 0.5) buv.setXY(i, bp.getX(i), -bp.getZ(i)); else buv.setXY(i, bp.getX(i) + bp.getZ(i), bp.getY(i)); }
    parts.push(b);
  };
  slab(rect.x0 - cw, rect.x1 + cw, rect.y0 - cw, rect.y0);
  slab(rect.x0 - cw, rect.x1 + cw, rect.y1, rect.y1 + cw);
  slab(rect.x0 - cw, rect.x0, rect.y0, rect.y1);
  slab(rect.x1, rect.x1 + cw, rect.y0, rect.y1);
  const coping = new THREE.Mesh(mergeGeometries(parts), paving);
  coping.receiveShadow = true; coping.castShadow = true;
  g.add(basin, waterMesh, coping);
  return g;
}

export { inkUniforms };

/** a few swifts wheeling high over the garden: two-triangle silhouettes flapping on a slow loop */
export function buildBirds(centre: Vec2) {
  const n = 9;
  const pos: number[] = [], seed: number[] = [], wing: number[] = [];
  const r = rng(404);
  for (let i = 0; i < n; i++) {
    const s = r();
    // body point, left tip, right tip (local: x = span, z = forward)
    for (const [x, z, w] of [[0, 0.18, 0], [-0.55, -0.1, 1], [0, -0.15, 0], [0, 0.18, 0], [0, -0.15, 0], [0.55, -0.1, 1]] as const) {
      pos.push(x, 0, z); seed.push(s, i); wing.push(w);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 2));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
  const [cx, , cz] = planToWorld(centre[0], centre[1], 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: inkUniforms.uTime, uSky: inkUniforms.uSky, uC: { value: new THREE.Vector2(cx, cz) } },
    vertexShader: /* glsl */ `
      attribute vec2 aSeed; attribute float aWing; uniform float uTime; uniform vec2 uC; varying float vA;
      void main(){
        float t = uTime * (0.055 + aSeed.x * 0.02) + aSeed.x * 6.28;
        float R = 26.0 + aSeed.x * 14.0;
        vec3 c = vec3(uC.x + cos(t) * R * 1.3, 16.0 + aSeed.x * 10.0 + sin(t * 2.3 + aSeed.y) * 2.0, uC.y + sin(t) * R);
        vec3 fwd = normalize(vec3(-sin(t) * 1.3, 0.0, cos(t)));
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
        float flap = sin(uTime * (9.0 + aSeed.x * 4.0) + aSeed.y * 3.0);
        vec3 p = c + side * position.x * 0.6 + fwd * position.z * 0.6 + vec3(0.0, aWing * flap * 0.28, 0.0);
        vA = 1.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `uniform float uSky; void main(){ if (uSky < 0.02) discard; gl_FragColor = vec4(vec3(0.12, 0.12, 0.13), uSky); }`,
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false; m.userData.noAO = true; m.name = 'life:birds';
  return m;
}
