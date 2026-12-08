// Furniture built in code from plan.json sizes. Local frame: x across the width, y across the depth
// (front faces -y), z up; [-w/2, w/2] x [-d/2, d/2] x [0, h]. Every part is placed through the plan
// helpers, so nothing here converts axes by hand. Types drawn with a Poly Haven model (models.ts) list
// only what the model lacks: their accessories, and for the plant the pot outline the plan draws.
import * as THREE from 'three';
import type { DerivedFurniture } from '../plan/derive';
import type { Vec2 } from '../plan/types';
import { add, rect, rotate } from '../plan/geom';
import { planToWorld } from '../plan/axes';
import { attrs, merge, prism } from './prism';

export type MatKey =
  | 'sofa' | 'armchair' | 'oak' | 'walnut' | 'white' | 'sage' | 'stone' | 'black' | 'steel' | 'ceramic'
  | 'linen' | 'duvet' | 'throw' | 'shade' | 'books' | 'rug' | 'mirror' | 'brass' | 'glass';

export interface Part { geo: THREE.BufferGeometry; mat: MatKey; accessory?: boolean; edges?: boolean }
type Opt = Partial<Part>;

class Builder {
  parts: Part[] = [];
  constructor(private f: DerivedFurniture) {}
  private toPlan = ([x, y]: Vec2): Vec2 => add(this.f.spec.at, rotate([x, y], this.f.angle));
  poly(local: Vec2[], z0: number, z1: number, mat: MatKey, o: Opt = {}) {
    this.parts.push({ geo: prism(local.map(this.toPlan), z0, z1), mat, ...o });
  }
  /** box by local min/max */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: MatKey, o: Opt = {}) {
    this.poly(rect(x0, y0, x1, y1), z0, z1, mat, o);
  }
  rbox(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, r: number, mat: MatKey, o: Opt = {}) {
    this.poly(roundedRect(x0, x1, y0, y1, r), z0, z1, mat, o);
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, z0: number, z1: number, mat: MatKey, o: Opt = {}, seg = 24) {
    this.poly(Array.from({ length: seg }, (_, i): Vec2 => { const a = (i / seg) * Math.PI * 2; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; }), z0, z1, mat, o);
  }
  cyl(cx: number, cy: number, r: number, z0: number, z1: number, mat: MatKey, o: Opt = {}, seg = 20) {
    this.ellipse(cx, cy, r, r, z0, z1, mat, o, seg);
  }
  /** cone frustum (lamp shade) between radii */
  frustum(cx: number, cy: number, r0: number, r1: number, z0: number, z1: number, mat: MatKey, o: Opt = {}) {
    const g = new THREE.CylinderGeometry(r1, r0, z1 - z0, 24, 1, false);
    g.translate(...planToWorld(...this.toPlan([cx, cy]), (z0 + z1) / 2));
    this.parts.push({ geo: g.toNonIndexed(), mat, ...o });
  }
  /** a basin: outer rounded rect minus inner rounded rect, with an inner floor */
  ring(outer: Vec2[], inner: Vec2[], z0: number, z1: number, floorZ: number, mat: MatKey) {
    const O = outer.map(this.toPlan), I = inner.map(this.toPlan);
    // inner walls face into the basin: flip their winding and normals
    const walls = prism(I, floorZ, z1, 's'), p = walls.getAttribute('position'), n = walls.getAttribute('normal');
    for (let i = 0; i < p.count; i += 3) {
      const [x, y, z] = [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)];
      p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2));
      p.setXYZ(i + 2, x, y, z);
    }
    for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    // top ring with the hole
    const shape = new THREE.Shape(O.map(([x, y]) => new THREE.Vector2(x, y)));
    shape.holes.push(new THREE.Path(I.map(([x, y]) => new THREE.Vector2(x, y))));
    const pts = shape.extractPoints(1);
    const contour = THREE.ShapeUtils.isClockWise(pts.shape) ? pts.shape.reverse() : pts.shape;
    const holes = pts.holes.map((h) => (THREE.ShapeUtils.isClockWise(h) ? h : h.reverse()));
    const all = [...contour, ...holes.flat()], tris = THREE.ShapeUtils.triangulateShape(contour, holes).flat();
    const top = attrs({
      position: tris.flatMap((i) => planToWorld(all[i].x, all[i].y, z1)), normal: tris.flatMap(() => planToWorld(0, 0, 1)), uv: tris.flatMap((i) => [all[i].x, all[i].y]),
    });
    this.parts.push({ geo: merge([prism(O, z0, z1, 's'), walls, top, prism(I, floorZ - 0.001, floorZ, 'ts')]), mat });
  }
}

function roundedRect(x0: number, x1: number, y0: number, y1: number, r: number, seg = 5): Vec2[] {
  r = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2);
  const corners: [number, number, number][] = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]];
  return corners.flatMap(([cx, cy, a0]) => Array.from({ length: seg + 1 }, (_, i): Vec2 => { const a = a0 + (i / seg) * (Math.PI / 2); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; }));
}

// ---------------------------------------------------------------- builders
type Fn = (b: Builder, w: number, d: number, h: number) => void;

const legs = (b: Builder, w: number, d: number, inset: number, s: number, z1: number, mat: MatKey, round = false) => {
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const cx = sx * (w / 2 - inset - s / 2), cy = sy * (d / 2 - inset - s / 2);
    if (round) b.cyl(cx, cy, s / 2, 0, z1, mat, {}, 10);
    else b.box(cx - s / 2, cx + s / 2, cy - s / 2, cy + s / 2, 0, z1, mat);
  }
};
const acc: Opt = { accessory: true };

export const BUILDERS: Record<string, Fn> = {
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
  coffee_table(b, _w, _d, h) {
    b.box(-0.3, 0.02, -0.12, 0.12, h, h + 0.035, 'books', acc);
  },
  table(b, w, d, h) {
    legs(b, w, d, 0.06, 0.06, h - 0.035, 'oak');
    b.box(-w / 2 + 0.08, w / 2 - 0.08, -d / 2 + 0.08, d / 2 - 0.08, h - 0.11, h - 0.035, 'oak');
    b.rbox(-w / 2, w / 2, -d / 2, d / 2, h - 0.035, h, 0.01, 'oak');
  },
  counter(b, w, d, h) {
    const top = 0.04, plinth = 0.1;
    b.box(-w / 2, w / 2, -d / 2 + 0.07, d / 2, 0, plinth, 'black');
    b.box(-w / 2, w / 2, -d / 2 + 0.02, d / 2, plinth, h - top, 'white');
    const n = Math.round(w / 0.6), dw = w / n;
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + i * dw;
      b.box(x0 + 0.002, x0 + dw - 0.002, -d / 2, -d / 2 + 0.02, plinth + 0.003, h - top - 0.003, 'sage');
      b.box(x0 + dw / 2 - 0.08, x0 + dw / 2 + 0.08, -d / 2 - 0, -d / 2 + 0.004, h - top - 0.06, h - top - 0.045, 'brass', { accessory: true, edges: false });
    }
    b.box(-w / 2, w / 2, -d / 2, d / 2, h - top, h - 0.003, 'stone');
    // sink and hob, flush-ish with the worktop
    b.rbox(-0.45, 0.05, -0.2, 0.2, h - top, h, 0.03, 'steel');
    b.box(0.6, 1.2, -0.25, 0.25, h - top, h, 'black');
    for (const [cx, cy] of [[0.75, -0.11], [1.05, -0.11], [0.75, 0.11], [1.05, 0.11]]) b.cyl(cx, cy, 0.08, h, h + 0.002, 'steel', acc, 18);
    // tap
    b.cyl(-0.2, 0.25, 0.018, h, h + 0.28, 'steel', acc);
    b.box(-0.21, -0.19, 0.08, 0.26, h + 0.26, h + 0.285, 'steel', acc);
    // a few things on the worktop
    b.box(1.3, 1.5, 0.05, 0.25, h, h + 0.3, 'oak', acc);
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
    b.ellipse(-0.35, 0.05, 0.16, 0.16, h, h + 0.07, 'ceramic', acc);
    b.box(0.25, 0.7, -0.05, 0.22, h, h + 0.025, 'oak', acc);
  },
  desk(b, w, d, h) {
    legs(b, w, d, 0.03, 0.035, h - 0.03, 'black');
    b.box(-w / 2, w / 2, -d / 2, d / 2, h - 0.03, h, 'oak');
    b.box(w / 2 - 0.45, w / 2 - 0.04, -d / 2 + 0.03, d / 2 - 0.03, h - 0.2, h - 0.03, 'white');
    // a laptop, closed, and a lamp
    b.box(-0.25, 0.08, -0.12, 0.12, h, h + 0.018, 'steel', acc);
    b.cyl(-w / 2 + 0.15, d / 2 - 0.12, 0.07, h, h + 0.02, 'black', acc);
    b.cyl(-w / 2 + 0.15, d / 2 - 0.12, 0.01, h + 0.02, h + 0.38, 'brass', acc);
    b.frustum(-w / 2 + 0.15, d / 2 - 0.12, 0.1, 0.06, h + 0.3, h + 0.44, 'shade', acc);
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
    b.box(-w / 2 + 0.5, w / 2 - 0.02, -d / 2 + 0.01, -d / 2 + 0.02, 0.04, h, 'glass');
    b.box(w / 2 - 0.02, w / 2 - 0.01, -d / 2 + 0.02, d / 2 - 0.02, 0.04, h, 'glass');
    b.box(-w / 2 + 0.5, w / 2 - 0.02, -d / 2 + 0.005, -d / 2 + 0.025, h - 0.02, h, 'black', acc);
    b.cyl(0, d / 2 - 0.3, 0.13, h + 0.05, h + 0.07, 'steel', acc, 28);
    b.box(-0.012, 0.012, d / 2 - 0.3, d / 2, h + 0.07, h + 0.09, 'steel', acc);
    b.cyl(0.25, d / 2 - 0.03, 0.03, 1.0, 1.2, 'steel', acc);
    b.box(-w / 2 + 0.1, w / 2 - 0.1, -d / 2 + 0.25, d / 2 - 0.1, 0.04, 0.045, 'black', { accessory: true, edges: false });
  },
  fridge(b, w, d, h) {
    b.box(-w / 2, w / 2, -d / 2 + 0.03, d / 2, 0, h, 'white');
    b.box(-w / 2 + 0.002, w / 2 - 0.002, -d / 2, -d / 2 + 0.03, 0.05, 0.84, 'white');
    b.box(-w / 2 + 0.002, w / 2 - 0.002, -d / 2, -d / 2 + 0.03, 0.86, h - 0.01, 'white');
    b.box(w / 2 - 0.07, w / 2 - 0.05, -d / 2, -d / 2 + 0.004, 0.55, 0.8, 'steel', acc);
    b.box(w / 2 - 0.07, w / 2 - 0.05, -d / 2, -d / 2 + 0.004, 0.9, 1.3, 'steel', acc);
  },
  bookcase(b, w, d, h) {
    const t = 0.025, shelves = 5;
    b.box(-w / 2, -w / 2 + t, -d / 2, d / 2, 0, h, 'oak');
    b.box(w / 2 - t, w / 2, -d / 2, d / 2, 0, h, 'oak');
    b.box(-w / 2 + t, w / 2 - t, d / 2 - 0.012, d / 2, 0, h, 'white');
    for (let i = 0; i <= shelves; i++) {
      const z = i === 0 ? 0.06 : (i / shelves) * (h - t);
      b.box(-w / 2 + t, w / 2 - t, -d / 2, d / 2 - 0.012, z - (i === 0 ? 0.06 : 0), z + t, 'oak');
      if (i === shelves) break;
      // a row of books, with gaps
      const zz = z + t, maxH = (h - t) / shelves - t - 0.03;
      for (let x = -w / 2 + t + 0.01, k = i * 31; x < w / 2 - t - 0.08; k++) {
        if (Math.sin(k * 1.9) > 0.75) { x += 0.06; continue; }
        const bw = 0.02 + ((Math.sin(k * 7.13) + 1) / 2) * 0.035, bh = maxH * (0.62 + ((Math.sin(k * 3.7) + 1) / 2) * 0.35);
        b.box(x, Math.min(x + bw, w / 2 - t - 0.005), -d / 2 + 0.04 + ((k % 3) * 0.01), d / 2 - 0.03, zz, zz + bh, 'books', { edges: false });
        x += bw + 0.002;
      }
    }
  },
  plant(b, w, d) {
    b.rbox(-w / 2, w / 2, -d / 2, d / 2, 0, 0.4, 0.03, 'black');
  },
  floor_lamp(b, w, d, h) {
    const r = Math.min(w, d) / 2;
    b.cyl(0, 0, r * 0.75, 0, 0.03, 'black');
    b.cyl(0, 0, 0.012, 0.03, h - 0.28, 'brass');
    b.frustum(0, 0, r, r * 0.72, h - 0.3, h, 'shade');
  },
  rug(b, w, d, h) {
    b.box(-w / 2, w / 2, -d / 2, d / 2, 0, h, 'rug');
  },
  console(b, w, d, h) {
    legs(b, w, d, 0.02, 0.03, h - 0.03, 'black');
    b.box(-w / 2, w / 2, -d / 2, d / 2, h - 0.03, h, 'walnut');
    b.box(-w / 2 + 0.03, w / 2 - 0.03, -d / 2 + 0.02, d / 2 - 0.01, h - 0.18, h - 0.03, 'walnut');
    b.rbox(-0.32, -0.02, d / 2 - 0.02, d / 2, h + 0.15, h + 0.85, 0.12, 'mirror', acc);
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
  bedside(b, _w, _d, h) {
    b.cyl(0.06, 0.04, 0.06, h, h + 0.02, 'ceramic', acc);
    b.cyl(0.06, 0.04, 0.01, h + 0.02, h + 0.3, 'brass', acc);
    b.frustum(0.06, 0.04, 0.11, 0.08, h + 0.24, h + 0.42, 'shade', acc);
  },
  wardrobe(b, w, d, h) {
    b.box(-w / 2, w / 2, -d / 2 + 0.06, d / 2, 0, 0.06, 'black');
    b.box(-w / 2, w / 2, -d / 2 + 0.02, d / 2, 0.06, h, 'white');
    const n = 3, dw = w / n;
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + i * dw;
      b.box(x0 + 0.002, x0 + dw - 0.002, -d / 2, -d / 2 + 0.02, 0.065, h - 0.005, 'white');
      const hx = i < 2 ? x0 + dw - 0.05 : x0 + 0.05;
      b.box(hx - 0.008, hx + 0.008, -d / 2, -d / 2 + 0.004, 0.9, 1.3, 'black', acc);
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
    b.ring(roundedRect(-w / 2, w / 2, -d / 2, d / 2, 0.06), roundedRect(-w / 2 + 0.07, w / 2 - 0.07, -d / 2 + 0.07, d / 2 - 0.07, 0.2), 0, h, 0.12, 'ceramic');
    b.cyl(w / 2 - 0.16, d / 2 - 0.04, 0.02, h, h + 0.2, 'steel', acc);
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
    b.ring(roundedRect(-w / 2, w / 2, -d / 2, d / 2, 0.02), roundedRect(-0.22, 0.22, -0.15, 0.12, 0.08), h - 0.05, h, h - 0.12, 'ceramic');
    b.cyl(0, 0.19, 0.016, h, h + 0.2, 'steel', acc);
    b.rbox(-0.35, 0.35, d / 2 - 0.02, d / 2, h + 0.25, h + 1.0, 0.04, 'mirror', acc);
  },
};

/** the code-built parts of a piece, in world space (none for a type that is all model) */
export function buildFurniture(f: DerivedFurniture): Part[] {
  const b = new Builder(f);
  BUILDERS[f.spec.type]?.(b, ...f.spec.size);
  return b.parts;
}
