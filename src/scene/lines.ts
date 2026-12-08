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
      this.pos.push(...p[i], ...p[i + 1]);
      this.meta.push(o.taper ? width * (0.7 + 0.3 * Math.sin((Math.PI * (i + 0.5)) / n)) : width, group);
    }
  }

  /** the crease edges of a geometry (already in world space) */
  addEdges(geo: THREE.BufferGeometry, group: number, width = 1, angle = 25) {
    const p = new THREE.EdgesGeometry(geo, angle).getAttribute('position');
    for (let i = 0; i < p.count; i += 2) this.add([[p.getX(i), p.getY(i), p.getZ(i)], [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)]], group, width);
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
