// Geometry helpers that take plan coordinates. Every vertex goes through planToWorld.
import * as THREE from 'three';
import { planToWorld, worldToPlan } from '../plan/axes';
import type { Vec2 } from '../plan/types';
import { ccw, edgesOf, type Box } from '../plan/geom';

/** A prism over a plan polygon between heights bottom and top; non-indexed, world-metre UVs.
 * `faces` picks what is built: t = top cap, b = bottom cap, s = sides (a flat polygon is 't' or 'b' alone). */
export function prism(polyIn: Vec2[], bottom: number, top: number, faces = 'tbs'): THREE.BufferGeometry {
  const poly = ccw(polyIn);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  const push = (p: Vec2, h: number, n: number[], u: number, v: number) => { pos.push(...planToWorld(p[0], p[1], h)); nor.push(...n); uv.push(u, v); };
  const tris = THREE.ShapeUtils.triangulateShape(poly.map(([x, y]) => new THREE.Vector2(x, y)), []);
  // caps: CCW in plan seen from above for the top, reversed for the bottom
  if (faces.includes('t')) for (const [a, b, c] of tris) for (const i of [a, b, c]) push(poly[i], top, planToWorld(0, 0, 1), poly[i][0], poly[i][1]);
  if (faces.includes('b')) for (const [a, b, c] of tris) for (const i of [a, c, b]) push(poly[i], bottom, planToWorld(0, 0, -1), poly[i][0], poly[i][1]);
  let run = 0;
  if (faces.includes('s')) for (const [p, q] of edgesOf(poly)) {
    const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
    if (L < 1e-9) continue;
    const n = planToWorld(dy / L, -dx / L, 0); // outward for CCW polygons (right of edge direction)
    for (const [e, h, u] of [[p, bottom, run], [q, bottom, run + L], [q, top, run + L], [p, bottom, run], [q, top, run + L], [p, top, run]] as [Vec2, number, number][]) push(e, h, n, u, h);
    run += L;
  }
  return attrs({ position: pos, normal: nor, uv });
}

const ITEM_SIZE: Record<string, number> = { uv: 2, uv1: 2, aWind: 4, aRoom: 4, aSeed: 1, aGroup: 1 };
/** a geometry from plain attribute arrays (three numbers per vertex unless ITEM_SIZE says otherwise) */
export function attrs(a: Record<string, ArrayLike<number>>, index?: number[]) {
  const g = new THREE.BufferGeometry();
  for (const [name, v] of Object.entries(a)) g.setAttribute(name, new THREE.Float32BufferAttribute(v, ITEM_SIZE[name] ?? 3));
  if (index) g.setIndex(index);
  return g;
}

/** one non-indexed geometry from many, keeping only the named attributes */
export function merge(geos: THREE.BufferGeometry[], names = ['position', 'normal', 'uv']): THREE.BufferGeometry {
  const flat = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  return attrs(Object.fromEntries(names.map((n) => {
    const parts = flat.map((g) => g.getAttribute(n).array as Float32Array);
    const buf = new Float32Array(parts.reduce((s, a) => s + a.length, 0));
    parts.reduce((o, a) => (buf.set(a, o), o + a.length), 0);
    return [n, buf];
  })));
}

/** a mesh with its shadow flags (cast, receive) */
export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, cast = false, receive = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = receive;
  return m;
}

/** add a second uv set (uv1) that maps plan bounds to [0,1] for the floor AO map */
export function planUV1(g: THREE.BufferGeometry, b: Box) {
  const p = g.getAttribute('position');
  const uv1 = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [x, y] = worldToPlan(p.getX(i), p.getY(i), p.getZ(i));
    uv1.set([(x - b.minX) / b.w, (y - b.minY) / b.h], i * 2);
  }
  g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
  return g;
}
