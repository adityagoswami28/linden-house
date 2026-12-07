// Plan checks for the verify table: plan data, openings, furniture. Pure (runs in Node).
import type { Plan, Vec2 } from './types';
import { derive, doorSwingPolygon, type Derived, type DerivedOpening } from './derive';
import {
  add, area, convexOverlap, dist, distToPolygonBoundary, distToSegment, isSimplePolygon, pointInPolygon,
  polygonDistance, scale, signedArea, sub, dot,
} from './geom';

export interface CheckResult {
  pass: boolean;
  summary: string;
  failures: string[];
  notes: string[];
}

const LEN_TOL = 0.02; // 2 cm
const AREA_TOL = 0.01; // 1 %
export const NIB = 0.1; // minimum solid wall between an opening and a meeting wall face
export const WALKWAY = 0.7;
export const COLLISION_RADIUS = 0.25;

function result(failures: string[], notes: string[], okSummary: string): CheckResult {
  return { pass: failures.length === 0, summary: failures.length ? `${failures.length} problem(s): ${failures[0]}` : okSummary, failures, notes };
}

// ---------------------------------------------------------------- plan data
export function checkPlanData(plan: Plan): CheckResult {
  const f: string[] = [];
  const notes: string[] = [];
  const ids = new Set<string>();
  const dup = (id: string) => { if (ids.has(id)) f.push(`duplicate id ${id}`); ids.add(id); };
  for (const id of Object.keys(plan.nodes)) dup(id);
  plan.walls.forEach((w) => dup(w.id));
  plan.openings.forEach((o) => dup(o.id));
  plan.rooms.forEach((r) => dup(r.id));
  plan.furniture.forEach((x) => dup(x.id));
  const wallIds = new Set(plan.walls.map((w) => w.id));
  const roomIds = new Set(plan.rooms.map((r) => r.id));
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
  if (f.length) return result(f, notes, '');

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
  const nodeEntries = Object.entries(plan.nodes);
  for (let i = 0; i < nodeEntries.length; i++)
    for (let j = i + 1; j < nodeEntries.length; j++)
      if (dist(nodeEntries[i][1], nodeEntries[j][1]) < 0.001) f.push(`nodes ${nodeEntries[i][0]} and ${nodeEntries[j][0]} coincide (should be one shared node)`);
  for (const w of plan.walls) {
    const a = plan.nodes[w.a], b = plan.nodes[w.b];
    for (const [id, p] of nodeEntries) {
      if (id === w.a || id === w.b) continue;
      if (distToSegment(p, a, b) < 0.001) f.push(`node ${id} sits on wall ${w.id} without splitting it`);
    }
  }
  for (let i = 0; i < plan.walls.length; i++)
    for (let j = i + 1; j < plan.walls.length; j++) {
      const w1 = plan.walls[i], w2 = plan.walls[j];
      const shared = [w1.a, w1.b].some((n) => n === w2.a || n === w2.b);
      if (shared) continue;
      const a1 = plan.nodes[w1.a], b1 = plan.nodes[w1.b], a2 = plan.nodes[w2.a], b2 = plan.nodes[w2.b];
      const d = Math.min(distToSegment(a1, a2, b2), distToSegment(b1, a2, b2), distToSegment(a2, a1, b1), distToSegment(b2, a1, b1));
      // crossing test
      const cr = (p: Vec2, q: Vec2, r: Vec2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      const crosses = cr(a1, b1, a2) * cr(a1, b1, b2) < 0 && cr(a2, b2, a1) * cr(a2, b2, b1) < 0;
      if (crosses || d < 0.001) f.push(`walls ${w1.id} and ${w2.id} meet away from a shared node`);
    }

  let d: Derived;
  try { d = derive(plan); } catch (e) { f.push(`derive failed: ${(e as Error).message}`); return result(f, notes, ''); }

  // rooms are closed, simple, counter-clockwise loops
  for (const r of d.rooms) {
    if (r.spec.loop.length < 3) f.push(`room ${r.spec.id} has fewer than 3 corners`);
    if (!isSimplePolygon(r.centreLine)) f.push(`room ${r.spec.id} loop self-intersects`);
    if (signedArea(r.centreLine) <= 0) f.push(`room ${r.spec.id} loop is not counter-clockwise`);
  }
  // outer outline from exterior walls, chained into a loop
  const ext = plan.walls.filter((w) => w.kind === 'exterior');
  const loop: Vec2[] = [];
  {
    const used = new Set<string>();
    let cur = ext[0].a;
    for (let k = 0; k < ext.length; k++) {
      const w = ext.find((x) => !used.has(x.id) && (x.a === cur || x.b === cur));
      if (!w) { f.push('exterior walls do not form one closed loop'); break; }
      used.add(w.id);
      loop.push(plan.nodes[cur]);
      cur = w.a === cur ? w.b : w.a;
    }
    if (cur !== ext[0].a) f.push('exterior walls do not close');
  }
  const outlineArea = area(loop);
  const roomSum = d.rooms.reduce((s, r) => s + r.centreArea, 0);
  if (Math.abs(outlineArea - roomSum) > 1e-6) f.push(`room centre-line areas sum to ${roomSum.toFixed(4)} m² but the outline is ${outlineArea.toFixed(4)} m²`);
  for (const r of d.rooms) if (!pointInPolygon(r.centroid, loop)) f.push(`room ${r.spec.id} is outside the outline`);
  for (let i = 0; i < d.rooms.length; i++)
    for (let j = i + 1; j < d.rooms.length; j++)
      if (pointInPolygon(d.rooms[i].centroid, d.rooms[j].net)) f.push(`rooms ${d.rooms[i].spec.id} and ${d.rooms[j].spec.id} overlap`);
  notes.push(`outline ${outlineArea.toFixed(2)} m² = rooms ${roomSum.toFixed(2)} m² (centre-lines)`);

  // printed sizes
  for (const r of d.rooms) {
    const e = r.spec.expect;
    const dw = Math.abs(r.clear[0] - e.clear[0]), dh = Math.abs(r.clear[1] - e.clear[1]);
    if (dw > LEN_TOL || dh > LEN_TOL) f.push(`room ${r.spec.id} clear ${r.clear.map((v) => v.toFixed(3)).join('×')} vs printed ${e.clear.join('×')}`);
    const da = Math.abs(r.netArea - e.netArea) / e.netArea;
    if (da > AREA_TOL) f.push(`room ${r.spec.id} net area ${r.netArea.toFixed(3)} vs printed ${e.netArea} (${(da * 100).toFixed(2)}%)`);
    notes.push(`${r.spec.id}: clear ${r.clear.map((v) => v.toFixed(3)).join(' × ')} (printed ${e.clear.join(' × ')}), net ${r.netArea.toFixed(3)} m² (printed ${e.netArea})`);
  }
  // overall outside size
  const ov = plan.overall.outside;
  if (Math.abs(d.bounds.w - ov[0]) > 0.001 || Math.abs(d.bounds.h - ov[1]) > 0.001)
    f.push(`built outside size ${d.bounds.w.toFixed(3)}×${d.bounds.h.toFixed(3)} vs printed ${ov.join('×')}`);

  // dimension chains: printed sums and the actual sequence along the line
  for (const c of plan.dimensionChains) {
    const axisIdx = c.axis === 'x' ? 0 : 1;
    let printed = 0, derived = 0;
    for (const it of c.items) {
      const [kind, id] = it.split(':');
      if (kind === 'wall') {
        const w = d.wallById.get(id);
        if (!w) { f.push(`chain item ${it} unknown`); continue; }
        printed += w.thickness; derived += w.thickness;
      } else {
        const r = d.roomById.get(id);
        if (!r) { f.push(`chain item ${it} unknown`); continue; }
        printed += r.spec.expect.clear[axisIdx];
        derived += r.clear[axisIdx];
      }
    }
    const target = ov[axisIdx];
    if (Math.abs(printed - target) > LEN_TOL) f.push(`chain ${c.axis}@${c.at}: printed sizes sum to ${printed.toFixed(3)}, overall is ${target}`);
    if (Math.abs(derived - target) > 0.001) f.push(`chain ${c.axis}@${c.at}: built sizes sum to ${derived.toFixed(4)}, overall is ${target}`);
    // walk the line and record which wall/room each sample is in
    const seq: string[] = [];
    const lo = (c.axis === 'x' ? d.bounds.minX : d.bounds.minY) - 0.05, hi = (c.axis === 'x' ? d.bounds.maxX : d.bounds.maxY) + 0.05;
    for (let s = lo; s <= hi; s += 0.0025) {
      const p: Vec2 = c.axis === 'x' ? [s, c.at] : [c.at, s];
      let tag = '';
      const w = d.walls.find((w) => pointInPolygon(p, w.outline));
      if (w) tag = `wall:${w.spec.id}`;
      else { const r = d.rooms.find((r) => pointInPolygon(p, r.net)); if (r) tag = `room:${r.spec.id}`; }
      if (tag && seq[seq.length - 1] !== tag) seq.push(tag);
    }
    if (seq.join(',') !== c.items.join(',')) f.push(`chain ${c.axis}@${c.at} crosses ${seq.join(' ')} but lists ${c.items.join(' ')}`);
    else notes.push(`chain ${c.axis}@${c.at}: ${derived.toFixed(3)} = ${target}`);
  }
  return result(f, notes, `${plan.walls.length} walls, ${d.rooms.length} rooms; areas tile ${outlineArea.toFixed(2)} m²; sizes match print; ${plan.dimensionChains.length} chains add up`);
}

// ---------------------------------------------------------------- openings
export function checkOpenings(plan: Plan): CheckResult {
  const f: string[] = [];
  const notes: string[] = [];
  const d = derive(plan);
  for (const w of d.walls) {
    for (const o of w.openings) {
      const s = o.spec;
      if (s.width <= 0) f.push(`${s.id}: width ${s.width}`);
      if (o.s0 < w.clearStart + NIB - 1e-9) f.push(`${s.id}: starts ${(o.s0 - w.clearStart).toFixed(3)} m from the corner face of ${w.spec.id} (need ≥ ${NIB})`);
      if (o.s1 > w.clearEnd - NIB + 1e-9) f.push(`${s.id}: ends ${(w.clearEnd - o.s1).toFixed(3)} m from the corner face of ${w.spec.id} (need ≥ ${NIB})`);
      if (!(s.sill >= 0 && s.head > s.sill + 0.3 && s.head <= d.wallHeight)) f.push(`${s.id}: sill ${s.sill} / head ${s.head} invalid for wall height ${d.wallHeight}`);
      if (s.type === 'door' || s.type === 'opening') {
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
    for (let i = 1; i < w.openings.length; i++) {
      const p = w.openings[i - 1], q = w.openings[i];
      if (q.s0 < p.s1 + NIB) f.push(`${p.spec.id} and ${q.spec.id} overlap or are closer than ${NIB} m`);
    }
  }
  // reachability from the front door
  const entrances = d.openings.filter((o) => o.spec.entrance);
  if (entrances.length !== 1) f.push(`expected exactly one entrance door, found ${entrances.length}`);
  const adj = new Map<string, Set<string>>();
  for (const o of d.openings) {
    if (o.spec.type === 'window' || o.rooms.length !== 2) continue;
    const [r1, r2] = o.rooms;
    if (!adj.has(r1)) adj.set(r1, new Set());
    if (!adj.has(r2)) adj.set(r2, new Set());
    adj.get(r1)!.add(r2); adj.get(r2)!.add(r1);
  }
  const start = entrances[0]?.rooms[0];
  const seen = new Set<string>(start ? [start] : []);
  const queue = start ? [start] : [];
  while (queue.length) { const r = queue.shift()!; for (const n of adj.get(r) ?? []) if (!seen.has(n)) { seen.add(n); queue.push(n); } }
  for (const r of d.rooms) if (!seen.has(r.spec.id)) f.push(`room ${r.spec.id} cannot be reached from the front door`);
  notes.push(`front door opens into ${start}; reachable: ${[...seen].join(', ')}`);
  return result(f, notes, `${d.openings.length} openings inside their walls, ≥${NIB} m from corners, no overlaps; all ${d.rooms.length} rooms reachable from ${start}`);
}

// ---------------------------------------------------------------- furniture
/** rectangle in front of an opening on each side (keep-clear zone for doorways) */
export function doorwayZones(d: Derived, o: DerivedOpening, depth = 0.5): Vec2[][] {
  const w = d.wallById.get(o.wallId)!;
  const ht = w.thickness / 2;
  const zones: Vec2[][] = [];
  for (const sgn of [1, -1]) {
    const n = scale(w.normal, sgn);
    const a = add(o.p0, scale(n, ht)), b = add(o.p1, scale(n, ht));
    zones.push([a, b, add(b, scale(n, depth)), add(a, scale(n, depth))]);
  }
  return zones;
}

export function checkFurniture(plan: Plan): CheckResult {
  const f: string[] = [];
  const notes: string[] = [];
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
  for (let i = 0; i < solid.length; i++)
    for (let j = i + 1; j < solid.length; j++)
      if (convexOverlap(solid[i].footprint, solid[j].footprint, 0)) f.push(`${solid[i].spec.id} overlaps ${solid[j].spec.id}`);
  // door swings and doorway zones
  for (const o of d.openings) {
    if (o.spec.type === 'window') continue;
    const zones = doorwayZones(d, o);
    const swing = o.spec.type === 'door' ? doorSwingPolygon(o, 16) : [];
    for (const x of solid) {
      if (swing.length && convexOverlap(swing, x.footprint, 0)) f.push(`${x.spec.id} is in the swing of ${o.spec.id}`);
      for (const z of zones) if (convexOverlap(z, x.footprint, 0)) f.push(`${x.spec.id} blocks the doorway ${o.spec.id}`);
    }
  }
  // tall pieces in front of windows
  for (const o of d.openings) {
    if (o.spec.type !== 'window') continue;
    for (const z of doorwayZones(d, o, 0.3)) for (const x of solid) {
      if (x.spec.size[2] > o.spec.sill + 0.02 && convexOverlap(z, x.footprint, 0)) f.push(`${x.spec.id} (${x.spec.size[2]} m tall) stands in front of ${o.spec.id} (sill ${o.spec.sill})`);
    }
  }
  // walkway: a 0.7 m disc can travel from each doorway of the room to every other doorway and to every piece
  const R = WALKWAY / 2, cell = 0.02;
  for (const room of d.rooms) {
    const pieces = solid.filter((x) => x.spec.room === room.spec.id);
    const minX = Math.min(...room.net.map((p) => p[0])), maxX = Math.max(...room.net.map((p) => p[0]));
    const minY = Math.min(...room.net.map((p) => p[1])), maxY = Math.max(...room.net.map((p) => p[1]));
    const nx = Math.ceil((maxX - minX) / cell) + 1, ny = Math.ceil((maxY - minY) / cell) + 1;
    const free = new Uint8Array(nx * ny);
    const at = (i: number, j: number): Vec2 => [minX + i * cell, minY + j * cell];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const p = at(i, j);
      if (!pointInPolygon(p, room.net)) continue;
      if (distToPolygonBoundary(p, room.net) < R - 1e-9) continue;
      let ok = true;
      for (const x of pieces) if (pointInPolygon(p, x.footprint) || distToPolygonBoundary(p, x.footprint) < R - 1e-9) { ok = false; break; }
      if (ok) free[j * nx + i] = 1;
    }
    // entry cells: in front of each door/opening of this room, at disc radius from the wall face
    const doors = d.openings.filter((o) => o.spec.type !== 'window' && o.rooms.includes(room.spec.id));
    const nearestFree = (p: Vec2, maxD: number): number => {
      let best = -1, bd = Infinity;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        if (!free[j * nx + i]) continue;
        const q = at(i, j), dd = dist(p, q);
        if (dd < bd && dd <= maxD) { bd = dd; best = j * nx + i; }
      }
      return best;
    };
    const entryCells: { id: string; cell: number }[] = [];
    for (const o of doors) {
      const w = d.wallById.get(o.wallId)!;
      let n = w.normal;
      if (!pointInPolygon(add(o.centre, scale(n, w.thickness / 2 + 0.05)), room.net)) n = scale(n, -1);
      const p = add(o.centre, scale(n, w.thickness / 2 + R + 0.02));
      const c = nearestFree(p, 0.1);
      if (c < 0) f.push(`no 0.7 m standing space inside ${o.spec.id} in ${room.spec.id}`);
      else entryCells.push({ id: o.spec.id, cell: c });
    }
    if (!entryCells.length) continue;
    const reached = new Uint8Array(nx * ny);
    const q = [entryCells[0].cell];
    reached[entryCells[0].cell] = 1;
    while (q.length) {
      const c = q.pop()!;
      const i = c % nx, j = (c - i) / nx;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const k = jj * nx + ii;
        if (free[k] && !reached[k]) { reached[k] = 1; q.push(k); }
      }
    }
    for (const e of entryCells) if (!reached[e.cell]) f.push(`${room.spec.id}: no 0.7 m path from ${entryCells[0].id} to ${e.id}`);
    for (const x of pieces) {
      let ok = false;
      for (let k = 0; k < reached.length && !ok; k++) {
        if (!reached[k]) continue;
        const i = k % nx, j = (k - i) / nx;
        const p = at(i, j);
        if (distToPolygonBoundary(p, x.footprint) <= R + 0.2) ok = true;
      }
      if (!ok) f.push(`${x.spec.id}: cannot be reached along a 0.7 m path`);
    }
    notes.push(`${room.spec.id}: ${pieces.length} pieces reachable along a ${WALKWAY} m path from ${entryCells.map((e) => e.id).join(', ')}`);
  }
  // minimum gap between pieces (informational)
  let minGap = Infinity;
  for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) if (solid[i].spec.room === solid[j].spec.room) minGap = Math.min(minGap, polygonDistance(solid[i].footprint, solid[j].footprint));
  notes.push(`closest pair of pieces: ${minGap.toFixed(3)} m apart`);
  void sub; void dot;
  return result(f, notes, `${d.furniture.length} pieces inside rooms, off walls, clear of ${d.openings.filter((o) => o.spec.type === 'door').length} door swings and each other; ${WALKWAY} m paths to all`);
}

export function checkAll(plan: Plan) {
  return { planData: checkPlanData(plan), openings: checkOpenings(plan), furniture: checkFurniture(plan) };
}
