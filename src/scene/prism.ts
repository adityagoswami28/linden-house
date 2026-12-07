// Geometry helpers that take plan coordinates. Every vertex goes through planToWorld.
import * as THREE from 'three';
import { planToWorld, worldToPlan } from '../plan/axes';
import type { Vec2 } from '../plan/types';
import { signedArea } from '../plan/geom';

/** closed prism over a plan polygon between heights bottom and top; non-indexed, world-metre UVs */
export function prism(polyIn: Vec2[], bottom: number, top: number, opts: { caps?: 'both' | 'top' | 'none' } = {}): THREE.BufferGeometry {
  const poly = signedArea(polyIn) < 0 ? polyIn.slice().reverse() : polyIn;
  const caps = opts.caps ?? 'both';
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  const push = (p: [number, number, number], n: [number, number, number], u: number, v: number) => { pos.push(...p); nor.push(...n); uv.push(u, v); };
  const tris = THREE.ShapeUtils.triangulateShape(poly.map(([x, y]) => new THREE.Vector2(x, y)), []);
  const up = planToWorld(0, 0, 1);
  const down: [number, number, number] = [-up[0], -up[1], -up[2]];
  if (caps !== 'none') {
    for (const [a, b, c] of tris) {
      // top: CCW in plan seen from above
      for (const i of [a, b, c]) push(planToWorld(poly[i][0], poly[i][1], top), up, poly[i][0], poly[i][1]);
    }
  }
  if (caps === 'both') {
    for (const [a, b, c] of tris) for (const i of [a, c, b]) push(planToWorld(poly[i][0], poly[i][1], bottom), down, poly[i][0], poly[i][1]);
  }
  let run = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const dx = q[0] - p[0], dy = q[1] - p[1];
    const L = Math.hypot(dx, dy);
    if (L < 1e-9) continue;
    const n = planToWorld(dy / L, -dx / L, 0); // outward for CCW polygons (right of edge direction)
    const p0 = planToWorld(p[0], p[1], bottom), q0 = planToWorld(q[0], q[1], bottom);
    const p1 = planToWorld(p[0], p[1], top), q1 = planToWorld(q[0], q[1], top);
    const u0 = run, u1 = run + L;
    push(p0, n, u0, bottom); push(q0, n, u1, bottom); push(q1, n, u1, top);
    push(p0, n, u0, bottom); push(q1, n, u1, top); push(p1, n, u0, top);
    run += L;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** horizontal polygon at height h facing up (or down) */
export function flat(polyIn: Vec2[], h: number, facing: 'up' | 'down' = 'up'): THREE.BufferGeometry {
  const poly = signedArea(polyIn) < 0 ? polyIn.slice().reverse() : polyIn;
  const tris = THREE.ShapeUtils.triangulateShape(poly.map(([x, y]) => new THREE.Vector2(x, y)), []);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  const n = planToWorld(0, 0, facing === 'up' ? 1 : -1);
  for (const [a, b, c] of tris) {
    for (const i of facing === 'up' ? [a, b, c] : [a, c, b]) {
      pos.push(...planToWorld(poly[i][0], poly[i][1], h)); nor.push(...n); uv.push(poly[i][0], poly[i][1]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** oriented box in plan: centre (x,y), size along local x/y, heights, rotation (radians CCW) */
export function planBox(cx: number, cy: number, w: number, d: number, bottom: number, top: number, ang = 0): THREE.BufferGeometry {
  const c = Math.cos(ang), s = Math.sin(ang);
  const corners: Vec2[] = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
  return prism(corners, bottom, top);
}

/** add a second uv set (uv1) that maps plan bounds to [0,1] for the floor AO map */
export function planUV1(g: THREE.BufferGeometry, b: { minX: number; minY: number; w: number; h: number }) {
  const p = g.getAttribute('position');
  const uv1 = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [x, y] = worldToPlan(p.getX(i), p.getY(i), p.getZ(i));
    uv1[i * 2] = (x - b.minX) / b.w;
    uv1[i * 2 + 1] = (y - b.minY) / b.h;
  }
  g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
  return g;
}
