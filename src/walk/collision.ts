// 2D collision from the plan itself: a circle against wall faces, window glass, open door leaves and
// furniture footprints. Door and cased openings are gaps. Pure; runs in Node and the browser.
import type { Derived } from '../plan/derive';
import { wallPieces } from '../plan/derive';
import type { Vec2 } from '../plan/types';
import { add, closestOnSegment, dist, norm, pointInPolygon, scale, sub } from '../plan/geom';

export interface Blocker { id: string; poly: Vec2[] }

export function buildBlockers(d: Derived): Blocker[] {
  const out: Blocker[] = [];
  for (const w of d.walls) {
    wallPieces(d, w).forEach((pc, i) => {
      if (pc.kind === 'lintel' && pc.bottom > 1.9) return; // overhead, does not block a walker
      out.push({ id: `wall:${w.spec.id}:${i}`, poly: pc.polygon });
    });
    for (const o of w.openings) {
      // glass blocks; the entrance is closed off so walking stays inside the flat
      if (o.spec.type === 'window' || o.spec.entrance) out.push({ id: `${o.spec.type}:${o.spec.id}`, poly: o.footprint });
    }
  }
  for (const o of d.openings) {
    if (o.spec.type !== 'door' || !o.hinge || !o.openTip || o.spec.entrance) continue;
    // open leaf: 0.04 m thick, from the hinge into the room, on the opening side of the hinge
    const along = norm(sub(o.leafTip!, o.hinge));
    const t = 0.04;
    out.push({ id: `leaf:${o.spec.id}`, poly: [o.hinge, o.openTip, add(o.openTip, scale(along, t)), add(o.hinge, scale(along, t))] });
  }
  for (const f of d.furniture) if (!f.spec.flat) out.push({ id: `furniture:${f.spec.id}`, poly: f.footprint });
  return out;
}

export function segmentsOf(blockers: Blocker[]): [Vec2, Vec2, string][] {
  const segs: [Vec2, Vec2, string][] = [];
  for (const b of blockers) for (let i = 0; i < b.poly.length; i++) segs.push([b.poly[i], b.poly[(i + 1) % b.poly.length], b.id]);
  return segs;
}

/** push a circle out of every segment; a few iterations settle corners */
export function resolve(p: Vec2, r: number, segs: [Vec2, Vec2, string][], blockers: Blocker[], iterations = 4): Vec2 {
  let q: Vec2 = [p[0], p[1]];
  for (let it = 0; it < iterations; it++) {
    let moved = false;
    for (const b of blockers) {
      if (pointInPolygon(q, b.poly)) {
        // inside (should not happen with small steps): leave through the nearest edge
        let best: Vec2 | null = null, bd = Infinity;
        for (let i = 0; i < b.poly.length; i++) { const c = closestOnSegment(q, b.poly[i], b.poly[(i + 1) % b.poly.length]); const dd = dist(c, q); if (dd < bd) { bd = dd; best = c; } }
        if (best) { const n = norm(sub(best, q)); q = add(best, scale(n, r + 1e-4)); moved = true; }
      }
    }
    for (const [a, b] of segs) {
      const c = closestOnSegment(q, a, b);
      const dd = dist(c, q);
      if (dd < r - 1e-9) {
        const n = dd > 1e-9 ? scale(sub(q, c), 1 / dd) : norm([-(b[1] - a[1]), b[0] - a[0]]);
        q = add(c, scale(n, r));
        moved = true;
      }
    }
    if (!moved) break;
  }
  return q;
}

export function clearance(p: Vec2, segs: [Vec2, Vec2, string][]): { d: number; id: string } {
  let m = Infinity, id = '';
  for (const [a, b, sid] of segs) { const dd = dist(closestOnSegment(p, a, b), p); if (dd < m) { m = dd; id = sid; } }
  return { d: m, id };
}
