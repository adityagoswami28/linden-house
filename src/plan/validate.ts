// Plan checks for the verify table: plan data, openings, furniture. Pure (runs in Node).
import type { Plan, Vec2 } from './types';
import { derive, doorSwingPolygon, type Derived, type DerivedOpening } from './derive';
import { along, area, bbox, convexOverlap, cross, dist, distToPolygonBoundary, distToSegment, isSimplePolygon, pointInPolygon, signedArea, sub } from './geom';

export interface CheckResult { pass: boolean; summary: string; failures: string[] }

const LEN_TOL = 0.02; // 2 cm
const AREA_TOL = 0.01; // 1 %
const NIB = 0.1; // minimum solid wall between an opening and a meeting wall face
const WALKWAY = 0.7;
const COLLISION_RADIUS = 0.25;

const result = (failures: string[], okSummary: string): CheckResult =>
  ({ pass: failures.length === 0, summary: failures.length ? `${failures.length} problem(s): ${failures[0]}` : okSummary, failures });
/** every unordered pair of a list */
const pairs = <T>(list: T[]) => list.flatMap((a, i) => list.slice(i + 1).map((b) => [a, b] as [T, T]));

// ---------------------------------------------------------------- plan data
export function checkPlanData(plan: Plan): CheckResult {
  const f: string[] = [];
  const ids = new Set<string>();
  for (const id of [...Object.keys(plan.nodes), ...[plan.walls, plan.openings, plan.rooms, plan.furniture].flatMap((l) => l.map((x) => x.id))]) {
    if (ids.has(id)) f.push(`duplicate id ${id}`);
    ids.add(id);
  }
  const wallIds = new Set(plan.walls.map((w) => w.id)), roomIds = new Set(plan.rooms.map((r) => r.id));
  for (const w of plan.walls) {
    if (!plan.nodes[w.a] || !plan.nodes[w.b]) f.push(`wall ${w.id} references a missing node`);
    if (!(w.thickness > 0.05 && w.thickness < 0.6)) f.push(`wall ${w.id} thickness ${w.thickness} out of range`);
  }
  for (const o of plan.openings) {
    if (!wallIds.has(o.wall)) f.push(`opening ${o.id} references missing wall ${o.wall}`);
    if (o.swingInto && !roomIds.has(o.swingInto)) f.push(`opening ${o.id} swings into missing room ${o.swingInto}`);
  }
  for (const r of plan.rooms) for (const n of r.loop) if (!plan.nodes[n]) f.push(`room ${r.id} references missing node ${n}`);
  for (const x of plan.furniture) if (!roomIds.has(x.room)) f.push(`furniture ${x.id} references missing room ${x.room}`);
  if (f.length) return result(f, '');

  // zero-length walls, duplicate walls
  const seen = new Set<string>();
  for (const w of plan.walls) {
    const L = dist(plan.nodes[w.a], plan.nodes[w.b]);
    if (L < 0.05) f.push(`wall ${w.id} is ${L.toFixed(3)} m long`);
    const k = [w.a, w.b].sort().join('|');
    if (seen.has(k)) f.push(`two walls between ${w.a} and ${w.b}`);
    seen.add(k);
  }
  // corners shared: distinct nodes are > 1 mm apart; no node lies inside another wall's span; walls only meet at nodes
  const nodes = Object.entries(plan.nodes);
  for (const [[i, p], [j, q]] of pairs(nodes)) if (dist(p, q) < 0.001) f.push(`nodes ${i} and ${j} coincide (should be one shared node)`);
  for (const w of plan.walls) for (const [id, p] of nodes) {
    if (id !== w.a && id !== w.b && distToSegment(p, plan.nodes[w.a], plan.nodes[w.b]) < 0.001) f.push(`node ${id} sits on wall ${w.id} without splitting it`);
  }
  for (const [w1, w2] of pairs(plan.walls)) {
    if ([w1.a, w1.b].some((n) => n === w2.a || n === w2.b)) continue;
    const a1 = plan.nodes[w1.a], b1 = plan.nodes[w1.b], a2 = plan.nodes[w2.a], b2 = plan.nodes[w2.b];
    const near = Math.min(distToSegment(a1, a2, b2), distToSegment(b1, a2, b2), distToSegment(a2, a1, b1), distToSegment(b2, a1, b1));
    const side = (p: Vec2, q: Vec2, r: Vec2) => cross(sub(q, p), sub(r, p));
    const crosses = side(a1, b1, a2) * side(a1, b1, b2) < 0 && side(a2, b2, a1) * side(a2, b2, b1) < 0;
    if (crosses || near < 0.001) f.push(`walls ${w1.id} and ${w2.id} meet away from a shared node`);
  }

  let d: Derived;
  try { d = derive(plan); } catch (e) { f.push(`derive failed: ${(e as Error).message}`); return result(f, ''); }

  // rooms are closed, simple, counter-clockwise loops
  for (const r of d.rooms) {
    if (r.spec.loop.length < 3) f.push(`room ${r.spec.id} has fewer than 3 corners`);
    if (!isSimplePolygon(r.centreLine)) f.push(`room ${r.spec.id} loop self-intersects`);
    if (signedArea(r.centreLine) <= 0) f.push(`room ${r.spec.id} loop is not counter-clockwise`);
  }
  // outer outline from exterior walls, chained into a loop; the rooms' centre-line areas tile it exactly
  const ext = plan.walls.filter((w) => w.kind === 'exterior'), loop: Vec2[] = [], used = new Set<string>();
  let cur = ext[0].a;
  for (let k = 0; k < ext.length; k++) {
    const w = ext.find((x) => !used.has(x.id) && (x.a === cur || x.b === cur));
    if (!w) { f.push('exterior walls do not form one closed loop'); break; }
    used.add(w.id);
    loop.push(plan.nodes[cur]);
    cur = w.a === cur ? w.b : w.a;
  }
  if (cur !== ext[0].a) f.push('exterior walls do not close');
  const outlineArea = area(loop), roomSum = d.rooms.reduce((s, r) => s + signedArea(r.centreLine), 0);
  if (Math.abs(outlineArea - roomSum) > 1e-6) f.push(`room centre-line areas sum to ${roomSum.toFixed(4)} m² but the outline is ${outlineArea.toFixed(4)} m²`);
  for (const r of d.rooms) if (!pointInPolygon(r.centroid, loop)) f.push(`room ${r.spec.id} is outside the outline`);
  for (const [r, q] of pairs(d.rooms)) if (pointInPolygon(r.centroid, q.net)) f.push(`rooms ${r.spec.id} and ${q.spec.id} overlap`);

  // printed sizes
  for (const r of d.rooms) {
    const e = r.spec.expect, da = Math.abs(r.netArea - e.netArea) / e.netArea;
    if (Math.abs(r.clear[0] - e.clear[0]) > LEN_TOL || Math.abs(r.clear[1] - e.clear[1]) > LEN_TOL) f.push(`room ${r.spec.id} clear ${r.clear.map((v) => v.toFixed(3)).join('×')} vs printed ${e.clear.join('×')}`);
    if (da > AREA_TOL) f.push(`room ${r.spec.id} net area ${r.netArea.toFixed(3)} vs printed ${e.netArea} (${(da * 100).toFixed(2)}%)`);
  }
  // overall outside size
  const ov = plan.overall.outside;
  if (Math.abs(d.bounds.w - ov[0]) > 0.001 || Math.abs(d.bounds.h - ov[1]) > 0.001) f.push(`built outside size ${d.bounds.w.toFixed(3)}×${d.bounds.h.toFixed(3)} vs printed ${ov.join('×')}`);

  // dimension chains: printed sums and the actual sequence along the line
  for (const c of plan.dimensionChains) {
    const k = c.axis === 'x' ? 0 : 1, name = `chain ${c.axis}@${c.at}`;
    let printed = 0, built = 0;
    for (const it of c.items) {
      const [kind, id] = it.split(':'), w = d.wallById.get(id), r = d.roomById.get(id);
      if (kind === 'wall' ? !w : !r) { f.push(`chain item ${it} unknown`); continue; }
      printed += kind === 'wall' ? w!.thickness : r!.spec.expect.clear[k];
      built += kind === 'wall' ? w!.thickness : r!.clear[k];
    }
    if (Math.abs(printed - ov[k]) > LEN_TOL) f.push(`${name}: printed sizes sum to ${printed.toFixed(3)}, overall is ${ov[k]}`);
    if (Math.abs(built - ov[k]) > 0.001) f.push(`${name}: built sizes sum to ${built.toFixed(4)}, overall is ${ov[k]}`);
    // walk the line and record which wall/room each sample is in
    const seq: string[] = [];
    const lo = (k ? d.bounds.minY : d.bounds.minX) - 0.05, hi = (k ? d.bounds.maxY : d.bounds.maxX) + 0.05;
    for (let s = lo; s <= hi; s += 0.0025) {
      const p: Vec2 = k ? [c.at, s] : [s, c.at];
      const w = d.walls.find((w) => pointInPolygon(p, w.outline)), r = w ? undefined : d.rooms.find((r) => pointInPolygon(p, r.net));
      const tag = w ? `wall:${w.spec.id}` : r ? `room:${r.spec.id}` : '';
      if (tag && seq[seq.length - 1] !== tag) seq.push(tag);
    }
    if (seq.join(',') !== c.items.join(',')) f.push(`${name} crosses ${seq.join(' ')} but lists ${c.items.join(' ')}`);
  }
  return result(f, `${plan.walls.length} walls, ${d.rooms.length} rooms; areas tile ${outlineArea.toFixed(2)} m²; sizes match print; ${plan.dimensionChains.length} chains add up`);
}

// ---------------------------------------------------------------- openings
export function checkOpenings(plan: Plan): CheckResult {
  const f: string[] = [];
  const d = derive(plan);
  for (const w of d.walls) {
    for (const o of w.openings) {
      const s = o.spec;
      if (s.width <= 0) f.push(`${s.id}: width ${s.width}`);
      if (o.s0 < w.clearStart + NIB - 1e-9) f.push(`${s.id}: starts ${(o.s0 - w.clearStart).toFixed(3)} m from the corner face of ${w.spec.id} (need ≥ ${NIB})`);
      if (o.s1 > w.clearEnd - NIB + 1e-9) f.push(`${s.id}: ends ${(w.clearEnd - o.s1).toFixed(3)} m from the corner face of ${w.spec.id} (need ≥ ${NIB})`);
      if (!(s.sill >= 0 && s.head > s.sill + 0.3 && s.head <= d.wallHeight)) f.push(`${s.id}: sill ${s.sill} / head ${s.head} invalid for wall height ${d.wallHeight}`);
      if (s.type !== 'window') {
        if (s.sill !== 0) f.push(`${s.id}: a door must start at the floor`);
        if (s.width < 2 * COLLISION_RADIUS + 0.2) f.push(`${s.id}: ${s.width} m is too narrow to walk through`);
      }
      if (s.type === 'door') {
        if (!s.hinge) f.push(`${s.id}: door without hinge`);
        if (!s.swingInto || !o.rooms.includes(s.swingInto)) f.push(`${s.id}: swings into ${s.swingInto}, which is not beside it (${o.rooms.join(',')})`);
      }
      if (s.type === 'window' && w.spec.kind !== 'exterior') f.push(`${s.id}: window in an interior wall`);
      const expectRooms = s.entrance || s.type === 'window' ? 1 : 2;
      if (o.rooms.length !== expectRooms) f.push(`${s.id}: touches ${o.rooms.length} room(s) (${o.rooms.join(',')}), expected ${expectRooms}`);
    }
    w.openings.forEach((q, i) => { const p = w.openings[i - 1]; if (p && q.s0 < p.s1 + NIB) f.push(`${p.spec.id} and ${q.spec.id} overlap or are closer than ${NIB} m`); });
  }
  // reachability from the front door
  const entrances = d.openings.filter((o) => o.spec.entrance);
  if (entrances.length !== 1) f.push(`expected exactly one entrance door, found ${entrances.length}`);
  const links = d.openings.filter((o) => o.spec.type !== 'window' && o.rooms.length === 2).map((o) => o.rooms);
  const start = entrances[0]?.rooms[0], seen = new Set<string>(start ? [start] : []), queue = [...seen];
  while (queue.length) {
    const r = queue.shift()!;
    for (const [a, b] of links) for (const n of a === r ? [b] : b === r ? [a] : []) if (!seen.has(n)) { seen.add(n); queue.push(n); }
  }
  for (const r of d.rooms) if (!seen.has(r.spec.id)) f.push(`room ${r.spec.id} cannot be reached from the front door`);
  return result(f, `${d.openings.length} openings inside their walls, ≥${NIB} m from corners, no overlaps; all ${d.rooms.length} rooms reachable from ${start}`);
}

// ---------------------------------------------------------------- furniture
/** rectangle in front of an opening on each side (keep-clear zone for doorways) */
function doorwayZones(d: Derived, o: DerivedOpening, depth = 0.5): Vec2[][] {
  const ht = d.wallById.get(o.wallId)!.thickness / 2;
  return [1, -1].map((sgn) => {
    const a = along(o.p0, o.inward, sgn * ht), b = along(o.p1, o.inward, sgn * ht);
    return [a, b, along(b, o.inward, sgn * depth), along(a, o.inward, sgn * depth)];
  });
}

export function checkFurniture(plan: Plan): CheckResult {
  const f: string[] = [];
  const d = derive(plan);
  const solid = d.furniture.filter((x) => !x.spec.flat);
  for (const x of d.furniture) {
    const room = d.roomById.get(x.spec.room)!;
    const [w, dep, h] = x.spec.size;
    if (!(w > 0.05 && dep > 0.05 && h > 0)) f.push(`${x.spec.id}: bad size`);
    if (h > d.wallHeight - 0.05) f.push(`${x.spec.id}: ${h} m tall does not fit under the ceiling`);
    for (const p of x.footprint) {
      if (!pointInPolygon(p, room.net)) { f.push(`${x.spec.id}: corner (${p[0].toFixed(2)}, ${p[1].toFixed(2)}) is outside ${room.spec.id}`); break; }
      if (distToPolygonBoundary(p, room.net) < 0.005) { f.push(`${x.spec.id}: touches a wall of ${room.spec.id}`); break; }
    }
  }
  // overlaps between solid pieces
  for (const [a, b] of pairs(solid)) if (convexOverlap(a.footprint, b.footprint, 0)) f.push(`${a.spec.id} overlaps ${b.spec.id}`);
  for (const o of d.openings) for (const x of solid) {
    if (o.spec.type === 'window') {
      // tall pieces in front of windows
      for (const z of doorwayZones(d, o, 0.3)) if (x.spec.size[2] > o.spec.sill + 0.02 && convexOverlap(z, x.footprint, 0)) f.push(`${x.spec.id} (${x.spec.size[2]} m tall) stands in front of ${o.spec.id} (sill ${o.spec.sill})`);
      continue;
    }
    // door swings and doorway zones
    if (o.spec.type === 'door' && convexOverlap(doorSwingPolygon(o, 16), x.footprint, 0)) f.push(`${x.spec.id} is in the swing of ${o.spec.id}`);
    for (const z of doorwayZones(d, o)) if (convexOverlap(z, x.footprint, 0)) f.push(`${x.spec.id} blocks the doorway ${o.spec.id}`);
  }
  // walkway: a 0.7 m disc can travel from each doorway of the room to every other doorway and to every piece
  const R = WALKWAY / 2, cell = 0.02;
  for (const room of d.rooms) {
    const pieces = solid.filter((x) => x.spec.room === room.spec.id);
    const { minX, minY, w, h } = bbox(room.net);
    const nx = Math.ceil(w / cell) + 1, ny = Math.ceil(h / cell) + 1;
    const at = (k: number): Vec2 => [minX + (k % nx) * cell, minY + Math.floor(k / nx) * cell];
    const blocked = (p: Vec2, poly: Vec2[]) => distToPolygonBoundary(p, poly) < R - 1e-9;
    const free = Uint8Array.from({ length: nx * ny }, (_, k) => {
      const p = at(k);
      return pointInPolygon(p, room.net) && !blocked(p, room.net) && !pieces.some((x) => pointInPolygon(p, x.footprint) || blocked(p, x.footprint)) ? 1 : 0;
    });
    // entry cells: in front of each door/opening of this room, at disc radius from the wall face
    const entries: { id: string; cell: number }[] = [];
    for (const o of d.openings.filter((o) => o.spec.type !== 'window' && o.rooms.includes(room.spec.id))) {
      const p = along(o.centre, o.inward, (o.rooms[0] === room.spec.id ? 1 : -1) * (d.wallById.get(o.wallId)!.thickness / 2 + R + 0.02));
      let best = -1, bd = Infinity;
      for (let k = 0; k < free.length; k++) { const dd = free[k] ? dist(p, at(k)) : Infinity; if (dd < bd && dd <= 0.1) { bd = dd; best = k; } }
      if (best < 0) f.push(`no 0.7 m standing space inside ${o.spec.id} in ${room.spec.id}`);
      else entries.push({ id: o.spec.id, cell: best });
    }
    if (!entries.length) continue;
    const reached = new Uint8Array(nx * ny), q = [entries[0].cell];
    reached[q[0]] = 1;
    while (q.length) {
      const c = q.pop()!, i = c % nx;
      // left and right neighbours stay on the row; up and down stay on the grid
      for (const k of [i + 1 < nx ? c + 1 : -1, i > 0 ? c - 1 : -1, c + nx, c - nx]) if (k >= 0 && k < free.length && free[k] && !reached[k]) { reached[k] = 1; q.push(k); }
    }
    for (const e of entries) if (!reached[e.cell]) f.push(`${room.spec.id}: no 0.7 m path from ${entries[0].id} to ${e.id}`);
    for (const x of pieces) if (!reached.some((r, k) => r === 1 && distToPolygonBoundary(at(k), x.footprint) <= R + 0.2)) f.push(`${x.spec.id}: cannot be reached along a 0.7 m path`);
  }
  return result(f, `${d.furniture.length} pieces inside rooms, off walls, clear of ${d.openings.filter((o) => o.spec.type === 'door').length} door swings and each other; ${WALKWAY} m paths to all`);
}
