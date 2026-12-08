// Furniture built in code from plan.json sizes. Local frame: x across the width, y across the depth
// (front faces -y), z up; [-w/2, w/2] x [-d/2, d/2] x [0, h]. Every part is placed through the plan
// helpers, so nothing here converts axes by hand.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DerivedFurniture } from '../plan/derive';
import type { Vec2 } from '../plan/types';
import { add, rotate } from '../plan/geom';
import { planToWorld } from '../plan/axes';
import { prism } from './prism';

export type MatKey =
  | 'sofa' | 'armchair' | 'oak' | 'walnut' | 'white' | 'sage' | 'stone' | 'black' | 'steel' | 'ceramic'
  | 'linen' | 'duvet' | 'throw' | 'leaf' | 'pot' | 'shade' | 'books' | 'rug' | 'cushion' | 'mirror' | 'brass' | 'glass';

export interface Part { geo: THREE.BufferGeometry; mat: MatKey; accessory?: boolean; edges?: boolean }

class Builder {
  parts: Part[] = [];
  constructor(private f: DerivedFurniture) {}
  private toPlan(lx: number, ly: number): Vec2 { return add(this.f.spec.at, rotate([lx, ly], this.f.angle)); }
  poly(local: Vec2[], z0: number, z1: number, mat: MatKey, o: Partial<Part> = {}) {
    this.parts.push({ geo: prism(local.map(([x, y]) => this.toPlan(x, y)), z0, z1), mat, ...o });
  }
  /** box by local min/max */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: MatKey, o: Partial<Part> = {}) {
    this.poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, mat, o);
  }
  rbox(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, r: number, mat: MatKey, o: Partial<Part> = {}) {
    this.poly(roundedRect(x0, x1, y0, y1, r), z0, z1, mat, o);
  }
  cyl(cx: number, cy: number, r: number, z0: number, z1: number, mat: MatKey, o: Partial<Part> = {}, seg = 20) {
    const pts: Vec2[] = [];
    for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    this.poly(pts, z0, z1, mat, o);
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, z0: number, z1: number, mat: MatKey, o: Partial<Part> = {}, seg = 24) {
    const pts: Vec2[] = [];
    for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
    this.poly(pts, z0, z1, mat, o);
  }
  /** cone frustum (lamp shade / pot) between radii */
  frustum(cx: number, cy: number, r0: number, r1: number, z0: number, z1: number, mat: MatKey, o: Partial<Part> = {}, seg = 24) {
    const [px, py] = this.toPlan(cx, cy);
    const g = new THREE.CylinderGeometry(r1, r0, z1 - z0, seg, 1, false);
    g.translate(...planToWorld(px, py, (z0 + z1) / 2));
    this.parts.push({ geo: g.toNonIndexed(), mat, ...o });
  }
  blob(cx: number, cy: number, z: number, rx: number, rz: number, mat: MatKey, seed: number, o: Partial<Part> = {}) {
    const [px, py] = this.toPlan(cx, cy);
    // welded sphere so the surface stays closed; smooth, shrink-only lumps keep it inside rx/rz
    const g0 = new THREE.IcosahedronGeometry(1, 3);
    g0.deleteAttribute('normal'); g0.deleteAttribute('uv');
    const g = mergeVertices(g0, 1e-5);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), zz = p.getZ(i);
      const n = Math.sin(x * 4.1 + seed * 1.7) * Math.sin(y * 3.7 + seed * 2.3) * Math.sin(zz * 4.3 + seed * 0.9);
      const j = -0.09 * (0.5 + 0.5 * n);
      p.setXYZ(i, x * rx * (1 + j), y * rz * (1 + j), zz * rx * (1 + j));
    }
    g.computeVertexNormals();
    g.translate(...planToWorld(px, py, z));
    const ng = g.toNonIndexed();
    ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ng.getAttribute('position').count * 2), 2));
    this.parts.push({ geo: ng, mat, edges: false, ...o });
  }
  /** a ring: outer rounded rect minus inner rounded rect, with an inner floor */
  ring(outer: Vec2[], inner: Vec2[], z0: number, z1: number, floorZ: number, mat: MatKey) {
    const O = outer.map(([x, y]) => this.toPlan(x, y)), I = inner.map(([x, y]) => this.toPlan(x, y));
    this.parts.push({ geo: ringPrism(O, I, z0, z1, floorZ), mat });
  }
}

export function roundedRect(x0: number, x1: number, y0: number, y1: number, r: number, seg = 5): Vec2[] {
  r = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2);
  const pts: Vec2[] = [];
  const corner = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= seg; i++) { const a = a0 + (i / seg) * (Math.PI / 2); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  };
  corner(x1 - r, y0 + r, -Math.PI / 2);
  corner(x1 - r, y1 - r, 0);
  corner(x0 + r, y1 - r, Math.PI / 2);
  corner(x0 + r, y0 + r, Math.PI);
  return pts;
}

/** prism with a hole: outer walls z0..z1, inner walls floorZ..z1, top ring, outer bottom, inner floor */
function ringPrism(O: Vec2[], I: Vec2[], z0: number, z1: number, floorZ: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const outer = prism(O, z0, z1, { caps: 'none' });
  parts.push(outer);
  // inner walls: reverse orientation so normals point into the basin
  const inner = prism(I.slice().reverse(), floorZ, z1, { caps: 'none' });
  // prism() re-orients to CCW, so flip the triangles manually
  const ip = inner.getAttribute('position') as THREE.BufferAttribute, inn = inner.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < ip.count; i += 3) {
    for (const arr of [ip, inn]) {
      const ax = arr.getX(i + 1), ay = arr.getY(i + 1), az = arr.getZ(i + 1);
      arr.setXYZ(i + 1, arr.getX(i + 2), arr.getY(i + 2), arr.getZ(i + 2));
      arr.setXYZ(i + 2, ax, ay, az);
    }
  }
  for (let i = 0; i < inn.count; i++) inn.setXYZ(i, -inn.getX(i), -inn.getY(i), -inn.getZ(i));
  parts.push(inner);
  // top ring with hole
  const shape = new THREE.Shape(O.map(([x, y]) => new THREE.Vector2(x, y)));
  shape.holes.push(new THREE.Path(I.map(([x, y]) => new THREE.Vector2(x, y))));
  const pts = shape.extractPoints(1);
  let contour = pts.shape, holes = pts.holes;
  if (THREE.ShapeUtils.isClockWise(contour)) contour = contour.reverse();
  holes = holes.map((h) => (THREE.ShapeUtils.isClockWise(h) ? h : h.reverse()));
  const tris = THREE.ShapeUtils.triangulateShape(contour, holes);
  const all = [...contour, ...holes.flat()];
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  for (const [a, b, c] of tris) for (const i of [a, b, c]) { pos.push(...planToWorld(all[i].x, all[i].y, z1)); nor.push(...planToWorld(0, 0, 1)); uv.push(all[i].x, all[i].y); }
  const top = new THREE.BufferGeometry();
  top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  top.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  top.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  parts.push(top);
  // inner floor (top face only) and outer bottom
  parts.push(prism(I, floorZ - 0.001, floorZ, { caps: 'top' }));
  return mergeSimple(parts);
}

export function mergeSimple(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const names = ['position', 'normal', 'uv'];
  const out = new THREE.BufferGeometry();
  for (const n of names) {
    const arrays = geos.map((g) => (g.index ? g.toNonIndexed() : g).getAttribute(n).array as Float32Array);
    const total = arrays.reduce((s, a) => s + a.length, 0);
    const buf = new Float32Array(total);
    let o = 0;
    for (const a of arrays) { buf.set(a, o); o += a.length; }
    out.setAttribute(n, new THREE.BufferAttribute(buf, n === 'uv' ? 2 : 3));
  }
  return out;
}

// ---------------------------------------------------------------- builders
type Fn = (b: Builder, w: number, d: number, h: number, f: DerivedFurniture) => void;

const legs = (b: Builder, w: number, d: number, inset: number, s: number, z1: number, mat: MatKey, round = false) => {
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const cx = sx * (w / 2 - inset - s / 2), cy = sy * (d / 2 - inset - s / 2);
    if (round) b.cyl(cx, cy, s / 2, 0, z1, mat, {}, 10);
    else b.box(cx - s / 2, cx + s / 2, cy - s / 2, cy + s / 2, 0, z1, mat);
  }
};

const BUILDERS: Record<string, Fn> = {
  sofa(b, w, d, h) {
    const arm = 0.17, back = 0.2;
    legs(b, w, d, 0.06, 0.05, 0.1, 'black');
    b.rbox(-w / 2, w / 2, -d / 2 + 0.02, d / 2, 0.1, 0.4, 0.03, 'sofa');
    b.rbox(-w / 2, w / 2, d / 2 - back, d / 2, 0.4, h, 0.05, 'sofa');
    for (const s of [-1, 1]) b.rbox(s < 0 ? -w / 2 : w / 2 - arm, s < 0 ? -w / 2 + arm : w / 2, -d / 2, d / 2, 0.1, 0.62, 0.05, 'sofa');
    const inner = w - 2 * arm, cw = inner / 2;
    for (let i = 0; i < 2; i++) {
      const x0 = -w / 2 + arm + i * cw;
      b.rbox(x0 + 0.005, x0 + cw - 0.005, -d / 2 + 0.01, d / 2 - back, 0.4, 0.54, 0.07, 'sofa');
      b.rbox(x0 + 0.01, x0 + cw - 0.01, d / 2 - back - 0.15, d / 2 - back, 0.54, 0.8, 0.07, 'sofa');
    }
  },
  armchair(b, w, d, h) {
    const arm = 0.13, back = 0.16;
    legs(b, w, d, 0.05, 0.04, 0.14, 'walnut', true);
    b.rbox(-w / 2, w / 2, -d / 2 + 0.02, d / 2, 0.14, 0.4, 0.04, 'armchair');
    b.rbox(-w / 2, w / 2, d / 2 - back, d / 2, 0.4, h, 0.05, 'armchair');
    for (const s of [-1, 1]) b.rbox(s < 0 ? -w / 2 : w / 2 - arm, s < 0 ? -w / 2 + arm : w / 2, -d / 2, d / 2, 0.14, 0.6, 0.04, 'armchair');
    b.rbox(-w / 2 + arm, w / 2 - arm, -d / 2 + 0.01, d / 2 - back, 0.4, 0.52, 0.05, 'armchair');
  },
  coffee_table(b, w, d, h) {
    legs(b, w, d, 0.07, 0.03, h - 0.04, 'black', true);
    b.rbox(-w / 2, w / 2, -d / 2, d / 2, h - 0.04, h, 0.04, 'walnut');
    b.box(-0.3, 0.02, -0.12, 0.12, h, h + 0.035, 'books', { accessory: true });
  },
  table(b, w, d, h) {
    legs(b, w, d, 0.06, 0.06, h - 0.035, 'oak');
    b.box(-w / 2 + 0.08, w / 2 - 0.08, -d / 2 + 0.08, d / 2 - 0.08, h - 0.11, h - 0.035, 'oak');
    b.rbox(-w / 2, w / 2, -d / 2, d / 2, h - 0.035, h, 0.01, 'oak');
  },
  chair(b, w, d, h) {
    const seatD = d - 0.05;
    legs(b, w, d, 0.02, 0.035, 0.44, 'oak');
    b.box(-w / 2, w / 2, -d / 2, -d / 2 + seatD, 0.44, 0.475, 'oak');
    b.box(-w / 2 + 0.02, w / 2 - 0.02, d / 2 - 0.035, d / 2, 0.475, h, 'oak');
    b.rbox(-w / 2 + 0.03, w / 2 - 0.03, -d / 2 + 0.03, d / 2 - 0.06, 0.475, 0.5, 0.03, 'linen');
  },
  counter(b, w, d, h) {
    const top = 0.04, plinth = 0.1;
    b.box(-w / 2, w / 2, -d / 2 + 0.07, d / 2, 0, plinth, 'black');
    b.box(-w / 2, w / 2, -d / 2 + 0.02, d / 2, plinth, h - top, 'white');
    const n = Math.round(w / 0.6);
    const dw = w / n;
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + i * dw;
      b.box(x0 + 0.002, x0 + dw - 0.002, -d / 2, -d / 2 + 0.02, plinth + 0.003, h - top - 0.003, 'sage');
      b.box(x0 + dw / 2 - 0.08, x0 + dw / 2 + 0.08, -d / 2 - 0, -d / 2 + 0.004, h - top - 0.06, h - top - 0.045, 'brass', { accessory: true, edges: false });
    }
    b.box(-w / 2, w / 2, -d / 2, d / 2, h - top, h - 0.003, 'stone');
    // sink and hob, flush-ish with the worktop
    b.rbox(-0.45, 0.05, -0.2, 0.2, h - top, h, 0.03, 'steel');
    b.box(0.6, 1.2, -0.25, 0.25, h - top, h, 'black');
    for (const [cx, cy] of [[0.75, -0.11], [1.05, -0.11], [0.75, 0.11], [1.05, 0.11]]) b.cyl(cx, cy, 0.08, h, h + 0.002, 'steel', { accessory: true, edges: true }, 18);
    // tap
    b.cyl(-0.2, 0.25, 0.018, h, h + 0.28, 'steel', { accessory: true });
    b.box(-0.21, -0.19, 0.08, 0.26, h + 0.26, h + 0.285, 'steel', { accessory: true });
    // a few things on the worktop
    b.box(1.3, 1.5, 0.05, 0.25, h, h + 0.3, 'oak', { accessory: true });
  },
  island(b, w, d, h) {
    // waterfall-ended stone island: cabinets on the kitchen side, an overhang for stools on the room side
    const top = 0.04, over = 0.25;
    b.box(-w / 2 + 0.04, w / 2 - 0.04, -d / 2 + over, d / 2 - 0.07, 0, 0.1, 'black');
    b.box(-w / 2 + 0.04, w / 2 - 0.04, -d / 2 + over, d / 2 - 0.02, 0.1, h - top, 'sage');
    const n = Math.round((w - 0.08) / 0.6), dw = (w - 0.08) / n;
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + 0.04 + i * dw;
      b.box(x0 + 0.002, x0 + dw - 0.002, d / 2 - 0.02, d / 2, 0.103, h - top - 0.003, 'sage');
      b.box(x0 + dw / 2 - 0.08, x0 + dw / 2 + 0.08, d / 2 - 0.004, d / 2, h - top - 0.06, h - top - 0.045, 'brass', { accessory: true, edges: false });
    }
    b.box(-w / 2, w / 2, -d / 2, d / 2, h - top, h, 'stone');
    for (const s of [-1, 1]) b.box(s < 0 ? -w / 2 : w / 2 - top, s < 0 ? -w / 2 + top : w / 2, -d / 2, d / 2, 0, h - top, 'stone');
    // a bowl of fruit and a chopping board
    b.ellipse(-0.35, 0.05, 0.16, 0.16, h, h + 0.07, 'ceramic', { accessory: true });
    b.box(0.25, 0.7, -0.05, 0.22, h, h + 0.025, 'oak', { accessory: true });
  },
  desk(b, w, d, h) {
    legs(b, w, d, 0.03, 0.035, h - 0.03, 'black');
    b.box(-w / 2, w / 2, -d / 2, d / 2, h - 0.03, h, 'oak');
    b.box(w / 2 - 0.45, w / 2 - 0.04, -d / 2 + 0.03, d / 2 - 0.03, h - 0.2, h - 0.03, 'white');
    // a laptop, closed, and a lamp
    b.box(-0.25, 0.08, -0.12, 0.12, h, h + 0.018, 'steel', { accessory: true });
    b.cyl(-w / 2 + 0.15, d / 2 - 0.12, 0.07, h, h + 0.02, 'black', { accessory: true });
    b.cyl(-w / 2 + 0.15, d / 2 - 0.12, 0.01, h + 0.02, h + 0.38, 'brass', { accessory: true });
    b.frustum(-w / 2 + 0.15, d / 2 - 0.12, 0.1, 0.06, h + 0.3, h + 0.44, 'shade', { accessory: true });
  },
  desk_chair(b, w, d, h) {
    // swivel chair: five-star base, gas column, upholstered seat and back
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2, r = Math.min(w, d) / 2 - 0.03;
      const ex = Math.cos(a) * r, ey = Math.sin(a) * r;
      b.poly([[-0.015 * Math.sin(a), 0.015 * Math.cos(a)], [ex - 0.015 * Math.sin(a), ey + 0.015 * Math.cos(a)], [ex + 0.015 * Math.sin(a), ey - 0.015 * Math.cos(a)], [0.015 * Math.sin(a), -0.015 * Math.cos(a)]], 0.04, 0.07, 'black');
      b.cyl(ex, ey, 0.025, 0, 0.05, 'black', {}, 10);
    }
    b.cyl(0, 0, 0.025, 0.07, 0.42, 'steel', {}, 12);
    b.rbox(-w / 2, w / 2, -d / 2, d / 2 - 0.06, 0.42, 0.48, 0.03, 'armchair');
    b.rbox(-w / 2 + 0.04, w / 2 - 0.04, d / 2 - 0.06, d / 2, 0.55, h, 0.03, 'armchair');
    b.box(-0.02, 0.02, d / 2 - 0.08, d / 2 - 0.04, 0.46, 0.6, 'black');
  },
  shower(b, w, d, h) {
    // stone tray, a fixed glass screen on the open side, rain head on the back wall
    b.box(-w / 2, w / 2, -d / 2, d / 2, 0, 0.04, 'stone');
    b.box(-w / 2 + 0.5, w / 2 - 0.02, -d / 2 + 0.01, -d / 2 + 0.02, 0.04, h, 'glass', { edges: true });
    b.box(w / 2 - 0.02, w / 2 - 0.01, -d / 2 + 0.02, d / 2 - 0.02, 0.04, h, 'glass', { edges: true });
    b.box(-w / 2 + 0.5, w / 2 - 0.02, -d / 2 + 0.005, -d / 2 + 0.025, h - 0.02, h, 'black', { accessory: true });
    b.cyl(0, d / 2 - 0.3, 0.13, h + 0.05, h + 0.07, 'steel', { accessory: true }, 28);
    b.box(-0.012, 0.012, d / 2 - 0.3, d / 2, h + 0.07, h + 0.09, 'steel', { accessory: true });
    b.cyl(0.25, d / 2 - 0.03, 0.03, 1.0, 1.2, 'steel', { accessory: true });
    b.box(-w / 2 + 0.1, w / 2 - 0.1, -d / 2 + 0.25, d / 2 - 0.1, 0.04, 0.045, 'black', { accessory: true, edges: false });
  },
  fridge(b, w, d, h) {
    b.box(-w / 2, w / 2, -d / 2 + 0.03, d / 2, 0, h, 'white');
    b.box(-w / 2 + 0.002, w / 2 - 0.002, -d / 2, -d / 2 + 0.03, 0.05, 0.84, 'white');
    b.box(-w / 2 + 0.002, w / 2 - 0.002, -d / 2, -d / 2 + 0.03, 0.86, h - 0.01, 'white');
    b.box(w / 2 - 0.07, w / 2 - 0.05, -d / 2, -d / 2 + 0.004, 0.55, 0.8, 'steel', { accessory: true });
    b.box(w / 2 - 0.07, w / 2 - 0.05, -d / 2, -d / 2 + 0.004, 0.9, 1.3, 'steel', { accessory: true });
  },
  bookcase(b, w, d, h) {
    const t = 0.025;
    b.box(-w / 2, -w / 2 + t, -d / 2, d / 2, 0, h, 'oak');
    b.box(w / 2 - t, w / 2, -d / 2, d / 2, 0, h, 'oak');
    b.box(-w / 2 + t, w / 2 - t, d / 2 - 0.012, d / 2, 0, h, 'white');
    const shelves = 5;
    for (let i = 0; i <= shelves; i++) {
      const z = i === 0 ? 0.06 : (i / shelves) * (h - t);
      b.box(-w / 2 + t, w / 2 - t, -d / 2, d / 2 - 0.012, z - (i === 0 ? 0.06 : 0), z + t, 'oak');
      if (i < shelves) {
        // books
        let x = -w / 2 + t + 0.01;
        let k = i * 31;
        const zz = z + t;
        const maxH = (h - t) / shelves - t - 0.03;
        while (x < w / 2 - t - 0.08) {
          const bw = 0.02 + ((Math.sin(k * 7.13) + 1) / 2) * 0.035;
          const bh = maxH * (0.62 + ((Math.sin(k * 3.7) + 1) / 2) * 0.35);
          if (Math.sin(k * 1.9) > 0.75) { x += 0.06; k++; continue; }
          b.box(x, Math.min(x + bw, w / 2 - t - 0.005), -d / 2 + 0.04 + ((k % 3) * 0.01), d / 2 - 0.03, zz, zz + bh, 'books', { edges: false });
          x += bw + 0.002; k++;
        }
      }
    }
  },
  plant(b, w, d, h) {
    const r = Math.min(w, d) / 2;
    b.rbox(-w / 2, w / 2, -d / 2, d / 2, 0, 0.4, 0.03, 'pot');
    b.rbox(-w / 2 + 0.03, w / 2 - 0.03, -d / 2 + 0.03, d / 2 - 0.03, 0.4, 0.41, 0.02, 'black', { edges: false });
    const blobs: [number, number, number, number, number][] = [
      [0, 0, 0.72, 0.19, 0.22], [0.07, 0.06, 0.98, 0.15, 0.16], [-0.08, -0.05, 0.92, 0.14, 0.17], [0.02, -0.07, 1.12, 0.12, 0.14], [-0.06, 0.08, 0.6, 0.16, 0.14],
    ];
    const first = b.parts.length;
    blobs.forEach(([x, y, z, rr, rz], i) => b.blob(x, y, z, Math.min(rr, r - Math.hypot(x, y) - 0.01), rz, 'leaf', i + 1));
    // scale foliage vertically about the soil so the plant is exactly its plan height
    let top = 0;
    for (const p of b.parts.slice(first)) { p.geo.computeBoundingBox(); top = Math.max(top, p.geo.boundingBox!.max.y); } // world height (planToWorld puts height on y)
    const k = (h - 0.41) / (top - 0.41);
    const up = planToWorld(0, 0, 1); const m = new THREE.Matrix4().makeTranslation(up[0] * -0.41, up[1] * -0.41, up[2] * -0.41).premultiply(new THREE.Matrix4().makeScale(1 + (k - 1) * Math.abs(up[0]), 1 + (k - 1) * Math.abs(up[1]), 1 + (k - 1) * Math.abs(up[2]))).premultiply(new THREE.Matrix4().makeTranslation(up[0] * 0.41, up[1] * 0.41, up[2] * 0.41));
    for (const p of b.parts.slice(first)) p.geo.applyMatrix4(m);
  },
  floor_lamp(b, w, d, h) {
    const r = Math.min(w, d) / 2;
    b.cyl(0, 0, r * 0.75, 0, 0.03, 'black');
    b.cyl(0, 0, 0.012, 0.03, h - 0.28, 'brass');
    b.frustum(0, 0, r, r * 0.72, h - 0.3, h, 'shade');
  },
  rug(b, w, d, h) {
    b.box(-w / 2, w / 2, -d / 2, d / 2, 0, h, 'rug', { edges: true });
  },
  console(b, w, d, h) {
    legs(b, w, d, 0.02, 0.03, h - 0.03, 'black');
    b.box(-w / 2, w / 2, -d / 2, d / 2, h - 0.03, h, 'walnut');
    b.box(-w / 2 + 0.03, w / 2 - 0.03, -d / 2 + 0.02, d / 2 - 0.01, h - 0.18, h - 0.03, 'walnut');
    b.rbox(-0.32, -0.02, d / 2 - 0.02, d / 2, h + 0.15, h + 0.85, 0.12, 'mirror', { accessory: true });
  },
  bed(b, w, d, h) {
    const head = 0.08;
    b.box(-w / 2, w / 2, d / 2 - head, d / 2, 0, h, 'sofa');
    b.box(-w / 2, w / 2, -d / 2, d / 2 - head, 0.05, 0.3, 'oak');
    legs(b, w, d - head, 0.04, 0.05, 0.05, 'oak');
    b.rbox(-w / 2 + 0.02, w / 2 - 0.02, -d / 2 + 0.02, d / 2 - head - 0.01, 0.3, 0.5, 0.06, 'linen');
    b.rbox(-w / 2 + 0.005, w / 2 - 0.005, -d / 2 + 0.005, d / 2 - head - 0.62, 0.42, 0.56, 0.05, 'duvet');
    b.rbox(-w / 2 + 0.01, w / 2 - 0.01, -d / 2 + 0.12, -d / 2 + 0.55, 0.56, 0.6, 0.04, 'throw');
    for (const s of [-1, 1]) b.rbox(s * 0.04 + (s < 0 ? -w / 2 + 0.08 : 0), s < 0 ? -0.04 : w / 2 - 0.08, d / 2 - head - 0.5, d / 2 - head - 0.06, 0.5, 0.64, 0.09, 'linen');
  },
  bedside(b, w, d, h) {
    b.box(-w / 2, w / 2, -d / 2, d / 2, 0.08, h, 'walnut');
    legs(b, w, d, 0.02, 0.025, 0.08, 'black');
    b.box(-w / 2 + 0.02, w / 2 - 0.02, -d / 2 - 0, -d / 2 + 0.005, 0.3, h - 0.04, 'oak');
    b.cyl(0.06, 0.04, 0.06, h, h + 0.02, 'ceramic', { accessory: true });
    b.cyl(0.06, 0.04, 0.01, h + 0.02, h + 0.3, 'brass', { accessory: true });
    b.frustum(0.06, 0.04, 0.11, 0.08, h + 0.24, h + 0.42, 'shade', { accessory: true });
  },
  wardrobe(b, w, d, h) {
    b.box(-w / 2, w / 2, -d / 2 + 0.06, d / 2, 0, 0.06, 'black');
    b.box(-w / 2, w / 2, -d / 2 + 0.02, d / 2, 0.06, h, 'white');
    const n = 3, dw = w / n;
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + i * dw;
      b.box(x0 + 0.002, x0 + dw - 0.002, -d / 2, -d / 2 + 0.02, 0.065, h - 0.005, 'white');
      const hx = i < 2 ? x0 + dw - 0.05 : x0 + 0.05;
      b.box(hx - 0.008, hx + 0.008, -d / 2, -d / 2 + 0.004, 0.9, 1.3, 'black', { accessory: true });
    }
  },
  dresser(b, w, d, h) {
    legs(b, w, d, 0.03, 0.04, 0.12, 'oak');
    b.box(-w / 2, w / 2, -d / 2 + 0.02, d / 2, 0.12, h, 'oak');
    for (let i = 0; i < 3; i++) {
      const z0 = 0.14 + i * ((h - 0.16) / 3);
      b.box(-w / 2 + 0.02, w / 2 - 0.02, -d / 2, -d / 2 + 0.02, z0, z0 + (h - 0.16) / 3 - 0.01, 'walnut');
    }
  },
  bathtub(b, w, d, h) {
    const outer = roundedRect(-w / 2, w / 2, -d / 2, d / 2, 0.06);
    const inner = roundedRect(-w / 2 + 0.07, w / 2 - 0.07, -d / 2 + 0.07, d / 2 - 0.07, 0.2);
    b.ring(outer, inner, 0, h, 0.12, 'ceramic');
    b.cyl(w / 2 - 0.16, d / 2 - 0.04, 0.02, h, h + 0.2, 'steel', { accessory: true });
  },
  toilet(b, w, d, h) {
    const cist = 0.17;
    b.rbox(-w / 2, w / 2, d / 2 - cist, d / 2, 0.36, h, 0.02, 'ceramic');
    b.ellipse(0, -0.05, w / 2 - 0.05, 0.2, 0, 0.36, 'ceramic');
    b.rbox(-w / 2 + 0.04, w / 2 - 0.04, d / 2 - cist - 0.12, d / 2 - cist, 0.06, 0.36, 0.03, 'ceramic');
    b.ellipse(0, -0.06, w / 2, d / 2 - 0.06, 0.36, 0.4, 'white');
  },
  vanity(b, w, d, h) {
    b.box(-w / 2 + 0.05, w / 2 - 0.05, -d / 2 + 0.08, d / 2, 0, 0.1, 'black');
    b.box(-w / 2 + 0.02, w / 2 - 0.02, -d / 2 + 0.03, d / 2, 0.1, h - 0.05, 'walnut');
    const outer = roundedRect(-w / 2, w / 2, -d / 2, d / 2, 0.02);
    const inner = roundedRect(-0.22, 0.22, -0.15, 0.12, 0.08);
    b.ring(outer, inner, h - 0.05, h, h - 0.12, 'ceramic');
    b.cyl(0, 0.19, 0.016, h, h + 0.2, 'steel', { accessory: true });
    b.rbox(-0.35, 0.35, d / 2 - 0.02, d / 2, h + 0.25, h + 1.0, 0.04, 'mirror', { accessory: true });
  },
};

export function buildFurniture(f: DerivedFurniture): Part[] {
  const fn = BUILDERS[f.spec.type];
  if (!fn) throw new Error(`no builder for furniture type ${f.spec.type}`);
  const b = new Builder(f);
  const [w, d, h] = f.spec.size;
  fn(b, w, d, h, f);
  return b.parts;
}
