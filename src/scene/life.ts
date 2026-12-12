// The living layer: things that move. Trees with leaf cards that sway and flutter (and cast moving dappled
// shadows through the glazing), a lawn of grass tufts in the wind, sheer curtains breathing at the tall
// windows, a garden pool with travelling ripples and caustics, and drifting clouds that dim the sun.
// Every motion runs on one clock (inkUniforms.uTime), which captures freeze, so frames stay reproducible.
// Nothing here is part of the plan: it is planting, water and window dressing around the measured building.
import * as THREE from 'three';
import { planToWorld } from '../plan/axes';
import type { Derived, DerivedOpening } from '../plan/derive';
import type { Vec2 } from '../plan/types';
import { along, dist, pointInPolygon, rect, rng } from '../plan/geom';
import { inkUniforms, windDepthMaterial } from './ink';
import { canvasTexture, std } from './materials';
import { attrs, merge, mesh, prism } from './prism';
import type { PBR } from './assets';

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
/** cloud cover over a world xz point at time t, 0..1 (matches the shader, so the sun dims as a shadow passes) */
export function cloudAt(wx: number, wz: number, t: number) {
  const ox = t * 0.055, oz = t * 0.021;
  const n = vnoise(wx * 0.012 + ox, wz * 0.012 + oz) * 0.65 + vnoise(wx * 0.031 + ox * 1.7 + 3, wz * 0.031 + oz * 1.7 + 3) * 0.35;
  return THREE.MathUtils.smoothstep(n, 0.52, 0.78);
}

// ---------------------------------------------------------------- textures (drawn in code)
/** A cut-out texture. Canvas pixels are premultiplied, so fully transparent texels are black and mipmaps
 * darken cut-out edges: every transparent texel is given the average opaque colour (alpha kept). */
function cutout(S: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = canvasTexture(S, S, draw).image as HTMLCanvasElement;
  const px = c.getContext('2d')!.getImageData(0, 0, S, S).data;
  const sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) { for (let k = 0; k < 3; k++) sum[k] += px[i + k]; n++; }
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3] / 255;
    if (a < 0.999) for (let k = 0; k < 3; k++) px[i + k] = px[i + k] * a + (n ? sum[k] / n : 128) * (1 - a);
  }
  const t = new THREE.DataTexture(new Uint8Array(px.buffer), S, S, THREE.RGBAFormat);
  t.flipY = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
/** a loose cluster of leaves on short twigs, dense in the middle, ragged at the edge */
const leafTexture = () => cutout(512, (g) => {
  const S = 512, r = rng(91);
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
});
/** blades rise from a narrow clump and fan out, so the tuft reads as a fan, not a square */
const tuftTexture = () => cutout(256, (g) => {
  const W = 256, H = 256, r = rng(17);
  for (let k = 0; k < 90; k++) {
    const x0 = W * (0.42 + r() * 0.16), lean = (x0 - W / 2) * 5 + (r() - 0.5) * W * 0.45, h = H * (0.3 + r() * 0.7), w = 2 + r() * 3.5;
    const hue = 70 + r() * 30, lig = 26 + r() * 24;
    const gr = g.createLinearGradient(0, H, 0, H - h);
    gr.addColorStop(0, `hsl(${hue} 38% ${lig * 0.85}%)`); gr.addColorStop(1, `hsl(${hue + 8} 45% ${lig + 14}%)`);
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(x0 - w, H); g.quadraticCurveTo(x0 + lean * 0.3, H - h * 0.6, x0 + lean, H - h); g.quadraticCurveTo(x0 + lean * 0.3 + w * 0.3, H - h * 0.6, x0 + w, H); g.fill();
  }
});
/** sheer linen: fine weave, a few slubs; alpha comes from the material */
const sheerTexture = () => canvasTexture(256, 256, (g) => {
  const S = 256, r = rng(23);
  g.fillStyle = '#f6f1e8'; g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 2) { g.fillStyle = `rgba(150,135,115,${0.04 + r() * 0.05})`; g.fillRect(0, y, S, 1); }
  for (let x = 0; x < S; x += 2) { g.fillStyle = `rgba(150,135,115,${0.03 + r() * 0.04})`; g.fillRect(x, 0, 1, S); }
  for (let k = 0; k < 60; k++) { g.fillStyle = 'rgba(160,145,120,0.12)'; g.fillRect(0, r() * S, S, 1); }
}, [4, 6]);
const poolTileTexture = () => canvasTexture(256, 256, (g) => {
  const r = rng(77), n = 8, t = 256 / n;
  g.fillStyle = '#9fc4c4'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = `hsl(${180 + r() * 14} ${30 + r() * 14}% ${70 + r() * 8}%)`; g.fillRect(i * t + 1.5, j * t + 1.5, t - 3, t - 3); }
}, [2.5, 2.5]);

// ---------------------------------------------------------------- geometry helpers
/** an indexed geometry being collected, with a wind vector per vertex (aWind, see ink.ts) */
class Acc {
  position: number[] = []; normal: number[] = []; uv: number[] = []; aWind: number[] = []; idx: number[] = [];
  get count() { return this.position.length / 3; }
  /** append a geometry already in world space with a per-vertex wind function */
  append(src: THREE.BufferGeometry, wind: (y: number) => number[]) {
    // plain loops: spreading large arrays into push is slow in WebKit
    const p = src.getAttribute('position'), base = this.count, ix = src.index!.array;
    const put = (to: number[], from: ArrayLike<number>) => { for (let i = 0; i < from.length; i++) to.push(from[i]); };
    put(this.position, p.array); put(this.normal, src.getAttribute('normal').array); put(this.uv, src.getAttribute('uv').array);
    for (let i = 0; i < p.count; i++) put(this.aWind, wind(p.getY(i)));
    for (let i = 0; i < ix.length; i++) this.idx.push(base + ix[i]);
  }
  /** two triangles over the last four vertices */
  quad(a = this.count - 4, b = a + 1, c = a + 2, d = a + 3) { this.idx.push(a, b, c, a, c, d); }
  geo() { return attrs({ position: this.position, normal: this.normal, uv: this.uv, aWind: this.aWind }, this.idx); }
}

// ---------------------------------------------------------------- trees
/** a broadleaf tree: tapered trunk, a few limbs, a crown of leaf cards with rounded normals. `reveal` is the
 * sky value at which its trunk appears; its leaves fill in over the next 0.42. Returns the crown in plan. */
function tree(wood: Acc, leaves: Acc, at: Vec2, hgt: number, seed: number, reveal: number): { at: Vec2; r: number } {
  const V = THREE.Vector3, r = rng(seed * 977 + 13);
  const [wx, , wz] = planToWorld(at[0], at[1], 0);
  const phase = r() * 6.28;
  const sway = (y: number) => 0.05 * (hgt / 8) * Math.pow(Math.max(0, y) / hgt, 2);
  const trunkH = hgt * (0.42 + r() * 0.1), r0 = 0.12 + hgt * 0.018;
  const lean = [(r() - 0.5) * 0.25, (r() - 0.5) * 0.25];
  const limb = (p0: THREE.Vector3, p1: THREE.Vector3, ra: number, rb: number, seg: number) => {
    const dir = p1.clone().sub(p0), L = dir.length();
    const g = new THREE.CylinderGeometry(rb, ra, L, seg, 3, true);
    g.translate(0, L / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), dir.normalize()));
    g.translate(p0.x, p0.y, p0.z);
    // UVs in metres around and along the bark
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ra * 6.28, uv.getY(i) * L);
    wood.append(g, (y) => [sway(y), phase, 0, reveal]);
  };
  const base = new V(wx, -0.05, wz), top = new V(wx + lean[0], trunkH, wz + lean[1]);
  limb(base, top, r0, r0 * 0.7, 10);
  const crownC = new V(top.x, hgt * 0.68, top.z);
  const crownR = hgt * (0.3 + r() * 0.06), crownRy = hgt * 0.27;
  const tips: THREE.Vector3[] = [];
  const nLimbs = 5 + Math.floor(r() * 3);
  for (let k = 0; k < nLimbs; k++) {
    const a = (k / nLimbs) * Math.PI * 2 + r() * 0.6;
    const from = top.clone().lerp(base, r() * 0.25);
    const tip = new V(crownC.x + Math.cos(a) * crownR * 0.65, crownC.y + (r() - 0.2) * crownRy * 0.8, crownC.z + Math.sin(a) * crownR * 0.65);
    limb(from, tip, r0 * 0.55, r0 * 0.18, 6);
    tips.push(tip);
  }
  tips.push(new V(crownC.x, crownC.y + crownRy * 0.5, crownC.z));
  // leaf cards: clustered around limb tips and through the crown volume
  const nCards = Math.round(260 + hgt * 26);
  const q = new THREE.Quaternion(), e = new THREE.Euler(), d = new V();
  for (let k = 0; k < nCards; k++) {
    let c: THREE.Vector3;
    if (k % 3 !== 0) {
      const t = tips[Math.floor(r() * tips.length)];
      c = t.clone().add(new V((r() - 0.5) * 2, (r() - 0.4) * 1.6, (r() - 0.5) * 2).multiplyScalar(crownR * 0.42));
    } else {
      const u = r() * Math.PI * 2, v = Math.acos(2 * r() - 1), rr = Math.cbrt(r());
      c = new V(Math.sin(v) * Math.cos(u) * crownR * rr, Math.cos(v) * crownRy * rr, Math.sin(v) * Math.sin(u) * crownR * rr).add(crownC);
    }
    const s = (0.9 + r() * 0.8) * (hgt / 8) ** 0.5;
    const g = new THREE.PlaneGeometry(s, s);
    e.set(r() * Math.PI, r() * Math.PI * 2, r() * Math.PI); q.setFromEuler(e);
    g.applyQuaternion(q); g.translate(c.x, c.y, c.z);
    // rounded normals: from the crown centre, leaning up, so the crown shades like a volume
    const n = g.getAttribute('normal'), p = g.getAttribute('position');
    for (let i = 0; i < n.count; i++) {
      d.set(p.getX(i) - crownC.x, (p.getY(i) - crownC.y) * 1.3 + crownRy * 0.35, p.getZ(i) - crownC.z).normalize();
      n.setXYZ(i, d.x, d.y, d.z);
    }
    const ph = phase + k * 0.37, show = reveal + 0.42 * jitter(k, seed);
    leaves.append(g, (y) => [sway(y), ph, 0.035, show]);
  }
  return { at: [crownC.x, -crownC.z], r: crownR };
}

// ---------------------------------------------------------------- grass
function grass(a: Acc, region: (p: Vec2) => boolean, count: number, seed: number, centre: Vec2, reach: number) {
  const r = rng(seed);
  for (let made = 0, tries = 0; made < count && tries < count * 6; tries++) {
    // denser near the house
    const ang0 = r() * Math.PI * 2, rad = reach * Math.pow(r(), 0.75);
    const pt: Vec2 = [centre[0] + Math.cos(ang0) * rad * 1.25, centre[1] + Math.sin(ang0) * rad];
    if (!region(pt)) continue;
    const h = 0.14 + r() * 0.2, w = 0.22 + r() * 0.16, yaw = r() * Math.PI;
    const [x, , z] = planToWorld(pt[0], pt[1], 0);
    const ph = r() * 6.28 + pt[0] * 0.4 + pt[1] * 0.25; // neighbours move together, like a wave over the lawn
    const show = 0.02 + 0.6 * jitter(made, seed); // the lawn grows in as the drawing comes alive
    for (let k = 0; k < 2; k++) {
      const ang = yaw + k * Math.PI / 2, cx = Math.cos(ang) * w / 2, cz = Math.sin(ang) * w / 2, amp = 0.07 * h / 0.3;
      a.position.push(x - cx, -0.03, z - cz, x + cx, -0.03, z + cz, x + cx, h, z + cz, x - cx, h, z - cz);
      a.normal.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      a.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      a.aWind.push(0, ph, 0, show, 0, ph, 0, show, amp, ph, 0.01, show, amp, ph, 0.01, show);
      a.quad();
    }
    made++;
  }
}

// ---------------------------------------------------------------- curtains
/** a pleated sheer panel hung inside a window, from the ceiling to just above the floor */
function curtainPanel(a: Acc, d: Derived, o: DerivedOpening, fromS: number, toS: number) {
  const w = d.wallById.get(o.wallId)!, inN = o.inward;
  const off = w.thickness / 2 + 0.13, pleat = 0.11; // metres per pleat
  const nx = Math.max(8, Math.round((toS - fromS) / 0.025)), ny = 24, base = a.count;
  const [inx, , inz] = planToWorld(inN[0], inN[1], 0);
  for (let j = 0; j <= ny; j++) {
    const v = j / ny, z = 0.015 + (d.wallHeight - 0.06) * v;
    for (let i = 0; i <= nx; i++) {
      const s = fromS + (toS - fromS) * (i / nx), turn = (s / pleat) * Math.PI * 2;
      a.position.push(...planToWorld(...along(along(w.a, w.dir, s), inN, off + 0.035 * Math.sin(turn)), z));
      const [nx3, , nz3] = planToWorld(...along(inN, w.dir, -Math.cos(turn) * 1.3), 0);
      const L = Math.hypot(nx3, nz3) || 1;
      a.normal.push(nx3 / L, 0, nz3 / L);
      a.uv.push(s, z);
      a.aWind.push(1 - v, s, inx, inz);
    }
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = base + j * (nx + 1) + i;
    a.quad(k, k + 1, k + nx + 2, k + nx + 1);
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
  const outdoor = new THREE.Group(), bm = d.bounds;
  const cx = (bm.minX + bm.maxX) / 2, cy = (bm.minY + bm.maxY) / 2;
  const front = d.openings.find((q) => q.spec.entrance)!;
  const inHouse = (p: Vec2, m = 0.35) => p[0] > bm.minX - m && p[0] < bm.maxX + m && p[1] > bm.minY - m && p[1] < bm.maxY + m;
  const clear = (p: Vec2) => !inHouse(p) && !o.keepClear.some((poly) => pointInPolygon(p, poly));
  const noAO = <T extends THREE.Object3D>(m: T) => { m.userData.noAO = true; return m; };
  const wind = { outdoor: true, plain: true, wind: 'sway', reveal: true, polygonOffset: false } as const;

  // trees: a few placed so the low sun throws their shade through the glazing, then a loose ring
  const wood = new Acc(), leaves = new Acc();
  const placed: [Vec2, number][] = [
    [[-5.0, 2.2], 7.5], [[-4.6, 7.6], 6.5], [[-5.2, 12.2], 7.5], [[-3.6, -4.6], 6.5], [[16.8, 12.6], 8.5], [[13.5, -5.2], 7.0], [[3.2, 16.6], 9.0],
  ];
  const r = rng(5);
  for (let i = 0; placed.length < 30 && i < 600; i++) {
    const a = i * 2.39996, rad = 15 + ((i * 37) % 23) * 1.25;
    const pt: Vec2 = [cx + Math.cos(a) * rad * 1.2, cy + Math.sin(a) * rad];
    if (pt[1] < bm.minY && Math.abs(pt[0] - front.centre[0]) < 6) continue;
    if (!clear(pt) || placed.some(([q]) => dist(q, pt) < 6)) continue;
    placed.push([pt, 6 + r() * 5]);
  }
  // in the drawing the trees are canopy symbols (build.ts); each real tree grows in at its own moment
  const canopies = placed.map(([pt, h], i) => tree(wood, leaves, pt, h, i + 1, 0.04 + 0.46 * jitter(i, 91)));
  const leafTex = leafTexture();
  const leafMat = std({ ...wind, map: leafTex, roughness: 0.7, side: THREE.DoubleSide, twoSided: true, alphaTest: 0.45, sheen: 0.4, sheenColor: '#d8eaa0', sheenRoughness: 0.5 });
  leafMat.shadowSide = THREE.DoubleSide;
  const leafMesh = noAO(mesh(leaves.geo(), leafMat, true));
  leafMesh.customDepthMaterial = windDepthMaterial(leafTex, 0.45);
  const woodMesh = mesh(wood.geo(), std({ ...wind, pbr: o.bark, roughness: 1 }), true);
  woodMesh.customDepthMaterial = windDepthMaterial(null, 0);
  outdoor.add(leafMesh, woodMesh);

  // lawn tufts
  const tufts = new Acc();
  grass(tufts, (p) => clear(p) && !placed.some(([q]) => dist(q, p) < 0.4), 34000, 33, [cx, cy], 24);
  outdoor.add(noAO(mesh(tufts.geo(), std({ ...wind, map: tuftTexture(), color: '#e2edb6', roughness: 0.9, side: THREE.DoubleSide, twoSided: true, alphaTest: 0.5 }))));

  // sheer curtains at every floor-to-ceiling window: a gathered panel at each end
  const cloth = new Acc();
  for (const op of d.openings) {
    if (op.spec.type !== 'window' || op.spec.sill > 0.05) continue;
    const w = d.wallById.get(op.wallId)!, panel = Math.min(0.75, (op.s1 - op.s0) * 0.16);
    curtainPanel(cloth, d, op, Math.max(w.clearStart + 0.02, op.s0 - 0.3), op.s0 + panel);
    curtainPanel(cloth, d, op, op.s1 - panel, Math.min(w.clearEnd - 0.02, op.s1 + 0.3));
  }
  const indoor = noAO(mesh(cloth.geo(), std({ map: sheerTexture(), color: '#e8e1d5', roughness: 0.95, side: THREE.DoubleSide, opacity: 0.48, clip: o.clip, twoSided: true, wind: 'cloth', polygonOffset: false, sheen: 0.7, sheenColor: '#ffffff', sheenRoughness: 0.6 })));
  indoor.renderOrder = 2;
  return { outdoor, indoor, canopies };
}

/** a garden pool: coping, tiled basin with caustics, rippling water. `r` is x0, y0, x1, y1 in plan metres. */
export function buildPool([x0, y0, x1, y1]: number[], paving: THREE.Material) {
  const g = new THREE.Group(), depth = 1.2, cw = 0.35; // coping: a 0.35 m stone frame
  // the basin is seen from inside: a box open at the top, drawn by its back faces
  const basin = mesh(prism(rect(x0, y0, x1, y1), -depth - 0.02, -0.02, 'bs'), std({ map: poolTileTexture(), roughness: 0.35, outdoor: true, plain: true, caustics: true, polygonOffset: false, side: THREE.BackSide }));
  const water = mesh(prism(rect(x0, y0, x1, y1), -0.09, -0.09, 't'), std({ color: '#3f7f86', roughness: 0.03, outdoor: true, plain: true, water: true, opacity: 0.72, envMapIntensity: 1.6, polygonOffset: false, specularIntensity: 1 }));
  water.renderOrder = 1; water.userData.noAO = true;
  const slabs = [[x0 - cw, y0 - cw, x1 + cw, y0], [x0 - cw, y1, x1 + cw, y1 + cw], [x0 - cw, y0, x0, y1], [x1, y0, x1 + cw, y1]];
  g.add(basin, water, mesh(merge(slabs.map(([a, b, c, e]) => prism(rect(a, b, c, e), -0.03, 0.03))), paving, true));
  return g;
}

/** a few swifts wheeling high over the garden: two-triangle silhouettes flapping on a slow loop */
export function buildBirds(centre: Vec2) {
  const pos: number[] = [], seed: number[] = [], r = rng(404);
  for (let i = 0; i < 9; i++) {
    const s = r();
    // body point, left tip, right tip (local: x = span, z = forward; y = 1 on a wing tip)
    for (const [x, w, z] of [[0, 0, 0.18], [-0.55, 1, -0.1], [0, 0, -0.15], [0, 0, 0.18], [0, 0, -0.15], [0.55, 1, -0.1]]) { pos.push(x, w, z); seed.push(s, i, 0); }
  }
  const [cx, , cz] = planToWorld(centre[0], centre[1], 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: inkUniforms.uTime, uSky: inkUniforms.uSky, uC: { value: new THREE.Vector2(cx, cz) } },
    vertexShader: /* glsl */ `
      attribute vec3 aBird; uniform float uTime; uniform vec2 uC;
      void main(){
        float t = uTime * (0.055 + aBird.x * 0.02) + aBird.x * 6.28;
        float R = 26.0 + aBird.x * 14.0;
        vec3 c = vec3(uC.x + cos(t) * R * 1.3, 16.0 + aBird.x * 10.0 + sin(t * 2.3 + aBird.y) * 2.0, uC.y + sin(t) * R);
        vec3 fwd = normalize(vec3(-sin(t) * 1.3, 0.0, cos(t)));
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
        float flap = sin(uTime * (9.0 + aBird.x * 4.0) + aBird.y * 3.0);
        vec3 p = c + side * position.x * 0.6 + fwd * position.z * 0.6 + vec3(0.0, position.y * flap * 0.28, 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `uniform float uSky; void main(){ if (uSky < 0.02) discard; gl_FragColor = vec4(vec3(0.12, 0.12, 0.13), uSky); }`,
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
  });
  const m = new THREE.Mesh(attrs({ position: pos, aBird: seed }), mat);
  m.frustumCulled = false; m.userData.noAO = true;
  return m;
}
