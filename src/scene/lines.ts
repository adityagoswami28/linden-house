// Collects line strokes with pen timing and builds one LineSegments2 per style.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import type { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { noise1 } from '../plan/geom';

export type P3 = [number, number, number];

export interface Stroke {
  pts: P3[];
  /** pen phase name; strokes in a phase are drawn one after another in insertion order */
  phase: string;
  group: number;
  width: number;
  /** if set, all segments appear at this pen time (no progressive draw) */
  at?: number;
  /** hand-drawn wobble amplitude in metres (applied in the horizontal plane) */
  wobble?: number;
  seed?: number;
  taper?: boolean;
  /** pen-lift time after this stroke (metres-equivalent) */
  lift?: number;
  /** explicit pen times for the first and last point (drawn linearly between) */
  times?: [number, number];
}

export class PenSchedule {
  private phases = new Map<string, [number, number]>();
  constructor(windows: Record<string, [number, number]>) {
    for (const [k, v] of Object.entries(windows)) this.phases.set(k, v);
  }
  window(phase: string): [number, number] {
    const w = this.phases.get(phase);
    if (!w) throw new Error(`unknown pen phase ${phase}`);
    return w;
  }
}

function strokeLength(pts: P3[]) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
  return L;
}

/** subdivide and wobble a polyline in the XZ plane (world), keeping endpoints near their places */
export function handDraw(pts: P3[], amp: number, seed: number): P3[] {
  if (amp <= 0) return pts;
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
  const last = pts[pts.length - 1];
  out.push([last[0] - 0, last[1], last[2]]);
  return out;
}

export class LineSet {
  strokes: Stroke[] = [];
  add(s: Stroke) { if (s.pts.length >= 2) this.strokes.push(s); }

  /** build geometry; pen times assigned per phase in order, proportional to length */
  build(schedule: PenSchedule, material: LineMaterial): LineSegments2 {
    const byPhase = new Map<string, Stroke[]>();
    for (const s of this.strokes) { const l = byPhase.get(s.phase) ?? []; l.push(s); byPhase.set(s.phase, l); }
    const pos: number[] = [], pen: number[] = [], meta: number[] = [];
    for (const [phase, strokes] of byPhase) {
      const [t0, t1] = schedule.window(phase);
      const drawn = strokes.map((s) => (s.wobble ? handDraw(s.pts, s.wobble, s.seed ?? 0) : s.pts));
      const liftOf = (s: Stroke) => s.lift ?? 0.06; // pen-lift time, in metres-equivalent
      const total = drawn.reduce((acc, p, i) => acc + (strokes[i].at === undefined ? strokeLength(p) + liftOf(strokes[i]) : 0), 0) || 1;
      let cursor = 0;
      drawn.forEach((p, si) => {
        const s = strokes[si];
        const L = strokeLength(p) || 1;
        let acc = 0;
        for (let i = 0; i < p.length - 1; i++) {
          const a = p[i], b = p[i + 1];
          const segL = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
          let ta: number, tb: number;
          if (s.at !== undefined) { ta = tb = s.at; }
          else {
            ta = t0 + ((cursor + acc) / total) * (t1 - t0);
            tb = t0 + ((cursor + acc + segL) / total) * (t1 - t0);
          }
          const u0 = acc / L, u1 = (acc + segL) / L;
          const wv = (u: number) => s.taper ? s.width * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, Math.max(0, u)))) * (0.85 + 0.3 * (noise1(u * 9, (s.seed ?? 0) + 3) * 0.5 + 0.5)) : s.width;
          pos.push(a[0], a[1], a[2], b[0], b[1], b[2]);
          pen.push(ta, tb);
          meta.push((wv(u0) + wv(u1)) / 2, s.group);
          acc += segL;
        }
        if (s.at === undefined) cursor += L + liftOf(s);
      });
    }
    const g = new LineSegmentsGeometry();
    g.setPositions(pos);
    g.setAttribute('instancePen', new THREE.InstancedBufferAttribute(new Float32Array(pen), 2));
    g.setAttribute('instanceMeta', new THREE.InstancedBufferAttribute(new Float32Array(meta), 2));
    const line = new LineSegments2(g, material);
    line.frustumCulled = false;
    return line;
  }
}
