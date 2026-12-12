// Collects ink strokes and builds one fat-line object (LineSegments2) per material.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import type { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { noise1 } from '../plan/geom';

export type P3 = [number, number, number];

/** subdivide and wobble a polyline in the XZ plane (world), keeping endpoints near their places */
function handDraw(pts: P3[], amp: number, seed: number): P3[] {
  const out: P3[] = [];
  let s = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const n = Math.max(1, Math.ceil(L / 0.12));
    const dx = (b[0] - a[0]) / (L || 1), dz = (b[2] - a[2]) / (L || 1);
    for (let j = 0; j < n; j++) {
      const t = j / n;
      const off = noise1((s + t * L) * 2.3, seed) * amp;
      out.push([a[0] + (b[0] - a[0]) * t - dz * off, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + dx * off]);
    }
    s += L;
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export class LineSet {
  private pos: number[] = [];
  private meta: number[] = [];

  /** a polyline in world space. `group` picks what fades it (LINE_GROUP), `width` is in pixels; `wobble` is a
   * hand-drawn amplitude in metres and `taper` thins the stroke toward its ends */
  add(pts: P3[], group: number, width: number, o: { wobble?: number; seed?: number; taper?: boolean } = {}) {
    const p = o.wobble ? handDraw(pts, o.wobble, o.seed ?? 0) : pts, n = p.length - 1;
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[i + 1];
      this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      this.meta.push(o.taper ? width * (0.7 + 0.3 * Math.sin((Math.PI * (i + 0.5)) / n)) : width, group);
    }
  }

  /** the crease edges of a geometry (already in world space) */
  addEdges(geo: THREE.BufferGeometry, group: number, width = 1, angle = 25) {
    const p = creases(geo, angle);
    for (let i = 0; i < p.length; i += 6) this.add([[p[i], p[i + 1], p[i + 2]], [p[i + 3], p[i + 4], p[i + 5]]], group, width);
  }

  build(material: LineMaterial, renderOrder = 0): LineSegments2 {
    const g = new LineSegmentsGeometry();
    g.setPositions(this.pos);
    g.setAttribute('instanceMeta', new THREE.InstancedBufferAttribute(new Float32Array(this.meta), 2));
    const line = new LineSegments2(g, material);
    line.frustumCulled = false;
    line.renderOrder = renderOrder;
    return line;
  }
}

/** THREE.EdgesGeometry's edge positions, in its order and with its arithmetic, but each vertex hashed once and the
 * edges keyed by number: three builds two strings per triangle edge, which WebKit runs slowly (0.55 s of an M4 Pro's
 * start). Anything but plain float positions goes to three's own. */
function creases(geo: THREE.BufferGeometry, angle: number): ArrayLike<number> {
  const pos = geo.getAttribute('position'), index = geo.getIndex();
  if (!(pos instanceof THREE.BufferAttribute) || pos.itemSize !== 3 || pos.normalized || (index && index.normalized)) {
    return new THREE.EdgesGeometry(geo, angle).getAttribute('position').array;
  }
  const p = pos.array, n = pos.count, P = 1e4, thresholdDot = Math.cos(THREE.MathUtils.DEG2RAD * angle);
  // a vertex's id stands for three's hash string of its position rounded to 1e-4 (equal ids, equal strings)
  const ids = new Map<string, number>(), vid = new Int32Array(n).fill(-1);
  const id = (v: number) => {
    if (vid[v] < 0) {
      const h = `${Math.round(p[3 * v] * P)},${Math.round(p[3 * v + 1] * P)},${Math.round(p[3 * v + 2] * P)}`;
      let k = ids.get(h);
      if (k === undefined) ids.set(h, (k = ids.size));
      vid[v] = k;
    }
    return vid[v];
  };
  const edges = new Map<number, { i0: number; i1: number; nx: number; ny: number; nz: number } | null>();
  const out: number[] = [], ix = index?.array, count = index ? index.count : n, t = [0, 0, 0], h = [0, 0, 0];
  const put = (v: number) => out.push(p[3 * v], p[3 * v + 1], p[3 * v + 2]);
  for (let i = 0; i < count; i += 3) {
    for (let j = 0; j < 3; j++) { t[j] = ix ? ix[i + j] : i + j; h[j] = id(t[j]); }
    if (h[0] === h[1] || h[1] === h[2] || h[2] === h[0]) continue; // degenerate
    // the face normal as Triangle.getNormal: (c - b) × (a - b), normalised
    const a = 3 * t[0], b = 3 * t[1], c = 3 * t[2];
    const ux = p[c] - p[b], uy = p[c + 1] - p[b + 1], uz = p[c + 2] - p[b + 2];
    const vx = p[a] - p[b], vy = p[a + 1] - p[b + 1], vz = p[a + 2] - p[b + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l2 = nx * nx + ny * ny + nz * nz;
    if (l2 > 0) { const s = 1 / Math.sqrt(l2); nx *= s; ny *= s; nz *= s; } else nx = ny = nz = 0;
    for (let j = 0; j < 3; j++) {
      const k = (j + 1) % 3, key = h[j] * n + h[k], rev = h[k] * n + h[j], sib = edges.get(rev);
      if (sib) {
        if (nx * sib.nx + ny * sib.ny + nz * sib.nz <= thresholdDot) { put(t[j]); put(t[k]); }
        edges.set(rev, null);
      } else if (!edges.has(key)) edges.set(key, { i0: t[j], i1: t[k], nx, ny, nz });
    }
  }
  for (const e of edges.values()) if (e) { put(e.i0); put(e.i1); }
  return out;
}
