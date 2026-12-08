// Every texture here is drawn in code on a canvas. No external assets.
import * as THREE from 'three';
import { inkify, type InkOptions } from './ink';
import type { PBR } from './assets';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!] as const;
}

function tex(c: HTMLCanvasElement, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** 1 texture repeat = `metres` metres (UVs are world metres) */
function setScale(t: THREE.Texture, metres: number) { t.repeat.set(1 / metres, 1 / metres); return t; }

export function oakTextures() {
  const S = 1024, M = 2.4; // canvas covers 2.4 m
  const [c, g] = canvas(S, S);
  const [rc, rg] = canvas(S, S);
  const r = rng(7);
  const px = S / M;
  const plankW = 0.16 * px;
  g.fillStyle = '#9a6b3f'; g.fillRect(0, 0, S, S);
  rg.fillStyle = '#8a8a8a'; rg.fillRect(0, 0, S, S);
  for (let col = 0; col * plankW < S; col++) {
    let y = -r() * 1.6 * px;
    while (y < S) {
      const L = (0.9 + r() * 1.1) * px;
      const x = col * plankW;
      const hue = 29 + r() * 5, sat = 34 + r() * 8, lig = 50 + r() * 7;
      g.fillStyle = `hsl(${hue} ${sat}% ${lig}%)`;
      g.fillRect(x, y, plankW, L);
      // grain
      for (let k = 0; k < 26; k++) {
        const gx = x + r() * plankW;
        g.strokeStyle = `hsla(${hue - 4} ${sat + 8}% ${lig - 14 - r() * 8}% / ${0.06 + r() * 0.12})`;
        g.lineWidth = 0.6 + r() * 1.6;
        g.beginPath();
        g.moveTo(gx, y);
        const amp = 1 + r() * 3, f = 0.004 + r() * 0.01, ph = r() * 6;
        for (let yy = y; yy < y + L; yy += 8) g.lineTo(gx + Math.sin(yy * f + ph) * amp, yy);
        g.stroke();
      }
      // knots
      if (r() < 0.12) {
        const kx = x + plankW * (0.2 + r() * 0.6), ky = y + L * r();
        g.fillStyle = `hsla(${hue - 6} 45% ${lig - 28}% / 0.5)`;
        g.beginPath(); g.ellipse(kx, ky, 2 + r() * 3, 5 + r() * 6, 0, 0, Math.PI * 2); g.fill();
      }
      // seams
      g.fillStyle = 'rgba(40,24,10,0.4)';
      g.fillRect(x, y, plankW, 1.5);
      g.fillRect(x, y, 1.2, L);
      const rv = 120 + r() * 50;
      rg.fillStyle = `rgb(${rv},${rv},${rv})`;
      rg.fillRect(x, y, plankW, L);
      rg.fillStyle = 'rgb(230,230,230)';
      rg.fillRect(x, y, plankW, 2); rg.fillRect(x, y, 2, L);
      y += L;
    }
  }
  const map = setScale(tex(c), M);
  const rough = setScale(tex(rc, false), M);
  return { map, rough };
}

/** long-grain timber for furniture: straight streaks along u, slow colour drift, a few flecks */
export function woodTexture(base: [number, number, number], seed: number, metres = 0.9) {
  const S = 512;
  const [c, g] = canvas(S, S);
  const r = rng(seed);
  const [h, sat, l] = base;
  g.fillStyle = `hsl(${h} ${sat}% ${l}%)`; g.fillRect(0, 0, S, S);
  // broad bands
  for (let k = 0; k < 14; k++) {
    const y = r() * S, w = 10 + r() * 50;
    g.fillStyle = `hsla(${h + (r() - 0.5) * 4} ${sat}% ${l + (r() - 0.5) * 10}% / 0.35)`;
    g.fillRect(0, y, S, w); g.fillRect(0, y - S, S, w);
  }
  // fine grain lines, gently wavy, wrapping vertically so the texture tiles
  for (let k = 0; k < 260; k++) {
    const y0 = r() * S, amp = 0.5 + r() * 4, f = (Math.round(1 + r() * 3) * 2 * Math.PI) / S, ph = r() * 6;
    g.strokeStyle = `hsla(${h - 3} ${sat + 8}% ${l - 12 - r() * 14}% / ${0.05 + r() * 0.14})`;
    g.lineWidth = 0.5 + r() * 1.3;
    for (const dy of [0, -S, S]) {
      g.beginPath();
      for (let x = 0; x <= S; x += 8) g.lineTo(x, y0 + dy + Math.sin(x * f + ph) * amp);
      g.stroke();
    }
  }
  return setScale(tex(c), metres);
}

/** plaster: soft low-frequency mottling plus a very faint fine grain (no speckle) */
export function plasterTexture(base: string, seed: number, metres = 2.0) {
  const S = 512;
  const [c, g] = canvas(S, S);
  const r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  for (let k = 0; k < 220; k++) {
    const x = r() * S, y = r() * S, rad = 20 + r() * 70;
    const light = r() > 0.5;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      gr.addColorStop(0, light ? 'rgba(255,255,255,0.022)' : 'rgba(90,80,65,0.016)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    }
  }
  for (let k = 0; k < S * S * 0.08; k++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.018})`; g.fillRect(r() * S, r() * S, 1, 1); }
  return setScale(tex(c), metres);
}

/** glazed wall tiles, 200 x 100 mm, half-bond, off-white with a slight per-tile shift */
export function wallTileTexture() {
  const S = 512, M = 0.8; // canvas covers 0.8 m: 4 x 8 tiles
  const [c, g] = canvas(S, S);
  const r = rng(61);
  g.fillStyle = '#cfcac0'; g.fillRect(0, 0, S, S);
  const tw = S / 4, th = S / 8, j = 2;
  for (let row = 0; row < 8; row++) for (let col = -1; col < 5; col++) {
    const x = col * tw + (row % 2 ? tw / 2 : 0), y = row * th;
    const l = 93 + r() * 3;
    g.fillStyle = `hsl(${180 + r() * 20} 14% ${l}%)`;
    g.fillRect(x + j, y + j, tw - 2 * j, th - 2 * j);
    const gr = g.createLinearGradient(x, y, x, y + th);
    gr.addColorStop(0, 'rgba(255,255,255,0.25)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.04)');
    g.fillStyle = gr; g.fillRect(x + j, y + j, tw - 2 * j, th - 2 * j);
  }
  return setScale(tex(c), M);
}

export function tileTextures() {
  const S = 512, M = 1.2, n = 4;
  const [c, g] = canvas(S, S);
  const r = rng(11);
  g.fillStyle = '#b9b4aa'; g.fillRect(0, 0, S, S);
  const t = S / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const l = 84 + r() * 5;
    g.fillStyle = `hsl(40 12% ${l}%)`;
    g.fillRect(i * t + 2, j * t + 2, t - 4, t - 4);
    for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(120,110,95,${r() * 0.06})`; g.fillRect(i * t + r() * t, j * t + r() * t, 2 + r() * 6, 2 + r() * 6); }
  }
  return { map: setScale(tex(c), M) };
}

export function noiseTexture(base: string, amount: number, metres: number, seed = 3, size = 256) {
  const [c, g] = canvas(size, size);
  const r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (let k = 0; k < size * size * 0.15; k++) {
    const v = r();
    g.fillStyle = v > 0.5 ? `rgba(255,255,255,${amount * r()})` : `rgba(0,0,0,${amount * r()})`;
    g.fillRect(r() * size, r() * size, 1 + r() * 2, 1 + r() * 2);
  }
  return setScale(tex(c), metres);
}

export function fabricTexture(base: string, metres = 0.25, seed = 5) {
  const S = 256;
  const [c, g] = canvas(S, S);
  const r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 2) { g.fillStyle = `rgba(255,255,255,${0.03 + r() * 0.05})`; g.fillRect(0, y, S, 1); }
  for (let x = 0; x < S; x += 2) { g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`; g.fillRect(x, 0, 1, S); }
  for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(0,0,0,${r() * 0.07})`; g.fillRect(r() * S, r() * S, 2, 2); }
  return setScale(tex(c), metres);
}

export function rugTexture() {
  const W = 1024, H = 720;
  const [c, g] = canvas(W, H);
  const r = rng(21);
  g.fillStyle = '#e4d9c4'; g.fillRect(0, 0, W, H);
  for (let k = 0; k < 40000; k++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '90,70,50'},${r() * 0.07})`; g.fillRect(r() * W, r() * H, 2, 2); }
  g.strokeStyle = '#a4553a'; g.lineWidth = 16; g.strokeRect(40, 40, W - 80, H - 80);
  g.strokeStyle = '#2f4a4c'; g.lineWidth = 6; g.strokeRect(70, 70, W - 140, H - 140);
  g.fillStyle = '#a4553a';
  for (let x = 120; x < W - 120; x += 64) for (let y = 120; y < H - 120; y += 64) {
    if (((x + y) / 64) % 2 < 1) { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-8, -8, 16, 16); g.restore(); }
  }
  const t = tex(c, true, false);
  return t;
}

export function grassTexture() {
  const S = 512;
  const [c, g] = canvas(S, S);
  const r = rng(31);
  g.fillStyle = '#6f8a4a'; g.fillRect(0, 0, S, S);
  for (let k = 0; k < 26000; k++) {
    const l = 26 + r() * 24;
    g.fillStyle = `hsla(${78 + r() * 22} ${32 + r() * 20}% ${l}% / 0.55)`;
    g.fillRect(r() * S, r() * S, 1 + r() * 2, 2 + r() * 5);
  }
  return setScale(tex(c), 3);
}

export function pavingTexture() {
  const S = 512, M = 2.0;
  const [c, g] = canvas(S, S);
  const r = rng(41);
  g.fillStyle = '#8f8a80'; g.fillRect(0, 0, S, S);
  const t = S / 4;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const off = (j % 2) * t / 2;
    g.fillStyle = `hsl(36 ${8 + r() * 6}% ${66 + r() * 8}%)`;
    g.fillRect(((i * t + off) % S) + 3, j * t + 3, t - 6, t - 6);
    if (off) g.fillRect(-t / 2 + 3, j * t + 3, t / 2 - 6 + t / 2, t - 6);
  }
  return setScale(tex(c), M);
}

/** sky-glow texture for window "backdrop" cards: warm horizon, garden silhouette */
export function backdropTexture() {
  const W = 1024, H = 512;
  const [c, g] = canvas(W, H);
  const r = rng(51);
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#9ec3e0'); grad.addColorStop(0.55, '#f6e3c4'); grad.addColorStop(0.62, '#f1d2a6'); grad.addColorStop(1, '#a7b77f');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  return tex(c, true, false);
}

export interface MatOpts extends InkOptions {
  color?: string;
  map?: THREE.Texture | null;
  roughnessMap?: THREE.Texture | null;
  roughness?: number;
  metalness?: number;
  side?: THREE.Side;
  envMapIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  emissive?: string;
  emissiveIntensity?: number;
  clip?: THREE.Plane[];
  polygonOffset?: boolean;
  /** Poly Haven set: diffuse (unless `map` overrides), normal, AO/rough/metal */
  pbr?: PBR;
  normalScale?: number;
  /** use the set's diffuse only for its pattern and take the colour from `color` */
  recolour?: boolean;
  /** use the set's metalness channel (most sets are dielectric; keep it off unless metal) */
  metalMap?: boolean;
  /** keep the packed AO out of the aoMap slot (the floors use that slot for contact shading) */
  noTexAO?: boolean;
  /** MeshPhysicalMaterial extras */
  sheen?: number; sheenRoughness?: number; sheenColor?: string;
  clearcoat?: number; clearcoatRoughness?: number;
  specularIntensity?: number;
}

export function std(o: MatOpts): THREE.MeshStandardMaterial {
  const physical = o.sheen !== undefined || o.clearcoat !== undefined || o.specularIntensity !== undefined;
  const Ctor = physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new Ctor({
    color: o.color ?? '#ffffff',
    map: o.map ?? null,
    roughnessMap: o.roughnessMap ?? null,
    roughness: o.roughness ?? 0.8,
    metalness: o.metalness ?? 0,
    side: o.side ?? THREE.FrontSide,
    transparent: o.transparent ?? false,
    opacity: o.opacity ?? 1,
    emissive: o.emissive ?? '#000000',
    emissiveIntensity: o.emissiveIntensity ?? 1,
  });
  if (o.envMapIntensity !== undefined) m.envMapIntensity = o.envMapIntensity;
  if (o.clip) m.clippingPlanes = o.clip;
  if (o.polygonOffset ?? true) { m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1; }
  if (o.pbr) {
    if (!o.map) m.map = o.pbr.map;
    m.normalMap = o.pbr.normalMap;
    const ns = o.normalScale ?? 1;
    m.normalScale.set(ns, ns);
    m.roughnessMap = o.pbr.arm;
    if (o.metalMap) m.metalnessMap = o.pbr.arm;
    if (!o.noTexAO) { m.aoMap = o.pbr.arm; m.aoMapIntensity = 0.8; }
  }
  if (physical) {
    const pm = m as THREE.MeshPhysicalMaterial;
    if (o.sheen !== undefined) { pm.sheen = o.sheen; pm.sheenRoughness = o.sheenRoughness ?? 0.6; pm.sheenColor.set(o.sheenColor ?? '#ffffff'); }
    if (o.clearcoat !== undefined) { pm.clearcoat = o.clearcoat; pm.clearcoatRoughness = o.clearcoatRoughness ?? 0.1; }
    if (o.specularIntensity !== undefined) pm.specularIntensity = o.specularIntensity;
  }
  return inkify(m, { ...o, tint: o.recolour && o.pbr ? o.pbr.mean : undefined });
}

/** rewrite UVs as world metres by box projection (dominant normal axis) */
export function worldUV(geo: THREE.BufferGeometry) {
  const p = geo.getAttribute('position');
  const n = geo.getAttribute('normal');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ay >= ax && ay >= az) { uv[i * 2] = x; uv[i * 2 + 1] = -z; }
    else if (ax >= az) { uv[i * 2] = -z; uv[i * 2 + 1] = y; }
    else { uv[i * 2] = x; uv[i * 2 + 1] = y; }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
