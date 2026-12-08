// 2D collision from the plan itself: a circle against wall faces, window glass, open door leaves and
// furniture footprints. Door and cased openings are gaps. Pure; runs in Node and the browser.
import type { Derived } from '../plan/derive';
import { wallPieces } from '../plan/derive';
import type { Vec2 } from '../plan/types';
import { add, along, closestOnSegment, dist, edgesOf, leftOf, norm, pointInPolygon, scale, sub } from '../plan/geom';

export interface Blocker { id: string; poly: Vec2[] }
type Seg = [Vec2, Vec2, string];

export function buildBlockers(d: Derived): Blocker[] {
  const out: Blocker[] = [];
  for (const w of d.walls) {
    // a lintel overhead does not block a walker
    wallPieces(d, w).forEach((pc, i) => { if (pc.kind !== 'lintel' || pc.bottom <= 1.9) out.push({ id: `wall:${w.spec.id}:${i}`, poly: pc.polygon }); });
    // glass blocks; the entrance is closed off so walking stays inside the house
    for (const o of w.openings) if (o.spec.type === 'window' || o.spec.entrance) out.push({ id: `${o.spec.type}:${o.spec.id}`, poly: o.footprint });
  }
  for (const o of d.openings) {
    if (o.spec.type !== 'door' || !o.hinge || !o.openTip || o.spec.entrance) continue;
    // open leaf: 0.04 m thick, from the hinge into the room, on the opening side of the hinge
    const t = scale(norm(sub(o.leafTip!, o.hinge)), 0.04);
    out.push({ id: `leaf:${o.spec.id}`, poly: [o.hinge, o.openTip, add(o.openTip, t), add(o.hinge, t)] });
  }
  for (const f of d.furniture) if (!f.spec.flat) out.push({ id: `furniture:${f.spec.id}`, poly: f.footprint });
  return out;
}

export const segmentsOf = (blockers: Blocker[]) => blockers.flatMap((b) => edgesOf(b.poly).map(([p, q]): Seg => [p, q, b.id]));

/** push a circle out of every segment; a few iterations settle corners */
export function resolve(p: Vec2, r: number, segs: Seg[], blockers: Blocker[], iterations = 4): Vec2 {
  let q: Vec2 = [p[0], p[1]];
  for (let it = 0; it < iterations; it++) {
    let moved = false;
    for (const b of blockers) {
      if (!pointInPolygon(q, b.poly)) continue;
      // inside (should not happen with small steps): leave through the nearest edge
      const best = edgesOf(b.poly).map(([e0, e1]) => closestOnSegment(q, e0, e1)).reduce((m, c) => (dist(c, q) < dist(m, q) ? c : m));
      q = along(best, norm(sub(best, q)), r + 1e-4);
      moved = true;
    }
    for (const [a, b] of segs) {
      const c = closestOnSegment(q, a, b), dd = dist(c, q);
      if (dd >= r - 1e-9) continue;
      q = along(c, dd > 1e-9 ? scale(sub(q, c), 1 / dd) : norm(leftOf(sub(b, a))), r);
      moved = true;
    }
    if (!moved) break;
  }
  return q;
}

/** distance from p to the nearest blocker edge, and whose it is */
export function clearance(p: Vec2, segs: Seg[]) {
  let d = Infinity, id = '';
  for (const [a, b, sid] of segs) { const dd = dist(closestOnSegment(p, a, b), p); if (dd < d) { d = dd; id = sid; } }
  return { d, id };
}
