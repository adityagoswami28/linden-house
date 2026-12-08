// The one material factory (every surface is a standard/physical material wrapped by the ink shader),
// world-metre UVs, and the rug pattern drawn in code.
import * as THREE from 'three';
import { rng } from '../plan/geom';
import { inkify, type InkOptions } from './ink';
import type { PBR } from './assets';

export interface MatOpts extends InkOptions {
  color?: string;
  map?: THREE.Texture;
  roughness?: number;
  metalness?: number;
  side?: THREE.Side;
  envMapIntensity?: number;
  /** transparent with this opacity (and no depth write) */
  opacity?: number;
  alphaTest?: number;
  emissive?: string;
  emissiveIntensity?: number;
  clip?: THREE.Plane[];
  polygonOffset?: boolean;
  /** Poly Haven set: diffuse (unless `map` overrides), normal, AO/rough/metal */
  pbr?: PBR;
  normalScale?: number;
  /** use the set's diffuse only for its pattern and take the colour from `color` */
  recolour?: boolean;
  /** contact-shading map for the aoMap slot (the floors), instead of the set's packed AO */
  aoMap?: THREE.Texture;
  /** MeshPhysicalMaterial extras */
  sheen?: number; sheenRoughness?: number; sheenColor?: string;
  clearcoat?: number; clearcoatRoughness?: number;
  specularIntensity?: number;
}

export function std(o: MatOpts): THREE.MeshStandardMaterial {
  const physical = o.sheen !== undefined || o.clearcoat !== undefined || o.specularIntensity !== undefined;
  const m = new (physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({
    color: o.color ?? '#ffffff', map: o.map ?? o.pbr?.map ?? null, roughness: o.roughness ?? 0.8, metalness: o.metalness ?? 0,
    side: o.side ?? THREE.FrontSide, emissive: o.emissive ?? '#000000', emissiveIntensity: o.emissiveIntensity ?? 1,
    transparent: o.opacity !== undefined, opacity: o.opacity ?? 1, depthWrite: o.opacity === undefined, alphaTest: o.alphaTest ?? 0,
    clippingPlanes: o.clip ?? null, polygonOffset: o.polygonOffset ?? true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  if (o.envMapIntensity !== undefined) m.envMapIntensity = o.envMapIntensity;
  if (o.pbr) {
    m.normalMap = o.pbr.normalMap;
    m.normalScale.setScalar(o.normalScale ?? 1);
    m.roughnessMap = o.pbr.arm;
    if (!o.aoMap) { m.aoMap = o.pbr.arm; m.aoMapIntensity = 0.8; }
  }
  if (o.aoMap) m.aoMap = o.aoMap;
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
  const p = geo.getAttribute('position'), n = geo.getAttribute('normal');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    uv.set(ay >= ax && ay >= az ? [x, -z] : ax >= az ? [-z, y] : [x, y], i * 2);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** a canvas to draw a texture on, and the texture made from it */
export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

export function rugTexture() {
  const W = 1024, H = 720, r = rng(21);
  return canvasTexture(W, H, (g) => {
    g.fillStyle = '#e4d9c4'; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 40000; k++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '90,70,50'},${r() * 0.07})`; g.fillRect(r() * W, r() * H, 2, 2); }
    g.strokeStyle = '#a4553a'; g.lineWidth = 16; g.strokeRect(40, 40, W - 80, H - 80);
    g.strokeStyle = '#2f4a4c'; g.lineWidth = 6; g.strokeRect(70, 70, W - 140, H - 140);
    g.fillStyle = '#a4553a';
    for (let x = 120; x < W - 120; x += 64) for (let y = 120; y < H - 120; y += 64) {
      if (((x + y) / 64) % 2 < 1) { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-8, -8, 16, 16); g.restore(); }
    }
  });
}
