// derive(plan): the one pure function that turns plan.json into geometry.
// Both the SVG drawing and the three.js model are built only from its result.
import type { FurnitureSpec, OpeningSpec, Plan, RoomSpec, Vec2, WallSpec } from './types';
import {
  add, area, bbox, clipHalfPlane, cross, dist, dot, leftOf, lineIntersect, norm, pointInPolygon,
  rotate, scale, signedArea, simplify, sub,
} from './geom';

export interface DerivedOpening {
  spec: OpeningSpec;
  wallId: string;
  /** along-wall interval from node a */
  s0: number;
  s1: number;
  centre: Vec2;
  /** jamb points on the centre-line */
  p0: Vec2;
  p1: Vec2;
  /** footprint of the cut through the wall (4 corners, CCW) */
  footprint: Vec2[];
  /** door: hinge point on the face of the swing side, and the closed-leaf end point */
  hinge?: Vec2;
  leafTip?: Vec2;
  /** door: unit normal pointing into the room the leaf swings into */
  swingNormal?: Vec2;
  /** door: the open-leaf end point (90 degrees) */
  openTip?: Vec2;
  rooms: string[];
}

export interface DerivedWall {
  spec: WallSpec;
  a: Vec2;
  b: Vec2;
  dir: Vec2;
  normal: Vec2; // left of dir
  length: number;
  thickness: number;
  /** mitred outline polygon, CCW, simplified */
  outline: Vec2[];
  /** along-axis interval clear of other walls at each end */
  clearStart: number;
  clearEnd: number;
  openings: DerivedOpening[];
  /** the two long face segments (for collision / drawing), each split by openings is done elsewhere */
  faceRight: [Vec2, Vec2];
  faceLeft: [Vec2, Vec2];
}

export interface DerivedRoom {
  spec: RoomSpec;
  centreLine: Vec2[];
  centreArea: number;
  net: Vec2[];
  netArea: number;
  clear: Vec2;
  centroid: Vec2;
}

export interface DerivedFurniture {
  spec: FurnitureSpec;
  footprint: Vec2[];
  /** rotation in radians CCW */
  angle: number;
  front: Vec2;
}

export interface WallPiece {
  wallId: string;
  polygon: Vec2[];
  bottom: number;
  top: number;
  kind: 'full' | 'sill' | 'lintel';
}

export interface Derived {
  plan: Plan;
  walls: DerivedWall[];
  wallById: Map<string, DerivedWall>;
  openings: DerivedOpening[];
  rooms: DerivedRoom[];
  roomById: Map<string, DerivedRoom>;
  furniture: DerivedFurniture[];
  /** outer boundary bbox of all wall outlines (the outside size) */
  bounds: { minX: number; minY: number; maxX: number; maxY: number; w: number; h: number };
  centreBounds: { minX: number; minY: number; maxX: number; maxY: number; w: number; h: number };
  wallHeight: number;
  cutHeight: number;
}

function wallEndpoints(plan: Plan, w: WallSpec): [Vec2, Vec2] {
  const a = plan.nodes[w.a], b = plan.nodes[w.b];
  if (!a || !b) throw new Error(`wall ${w.id}: unknown node`);
  return [a, b];
}

export function derive(plan: Plan): Derived {
  const H = plan.meta.wallHeight;

  // ---- junctions: for each node, incident walls sorted by outward angle
  interface Inc { wall: WallSpec; out: Vec2; angle: number; t: number; atA: boolean }
  const incident = new Map<string, Inc[]>();
  for (const w of plan.walls) {
    const [a, b] = wallEndpoints(plan, w);
    const d = norm(sub(b, a));
    for (const [node, out, atA] of [[w.a, d, true], [w.b, scale(d, -1), false]] as [string, Vec2, boolean][]) {
      const list = incident.get(node) ?? [];
      list.push({ wall: w, out, angle: Math.atan2(out[1], out[0]), t: w.thickness, atA });
      incident.set(node, list);
    }
  }
  // corner points: for wall w at node N: left point (on w's left relative to outward) and right point
  const cornerKey = (wallId: string, atA: boolean) => `${wallId}:${atA ? 'a' : 'b'}`;
  const leftPt = new Map<string, Vec2>();
  const rightPt = new Map<string, Vec2>();
  for (const [nodeId, list] of incident) {
    const N = plan.nodes[nodeId];
    list.sort((p, q) => p.angle - q.angle);
    const n = list.length;
    for (let i = 0; i < n; i++) {
      const w = list[i];
      const nl = leftOf(w.out);
      const key = cornerKey(w.wall.id, w.atA);
      if (n === 1) {
        leftPt.set(key, add(N, scale(nl, w.t / 2)));
        rightPt.set(key, add(N, scale(nl, -w.t / 2)));
        continue;
      }
      const next = list[(i + 1) % n];
      const prev = list[(i - 1 + n) % n];
      // left face of w with right face of next (CCW neighbour)
      const wLeftOrigin = add(N, scale(nl, w.t / 2));
      const nextRightOrigin = add(N, scale(leftOf(next.out), -next.t / 2));
      let L = lineIntersect(wLeftOrigin, w.out, nextRightOrigin, next.out);
      if (!L || dist(L, N) > 10 * Math.max(w.t, next.t)) L = wLeftOrigin; // parallel or miter limit: butt
      leftPt.set(key, L);
      const wRightOrigin = add(N, scale(nl, -w.t / 2));
      const prevLeftOrigin = add(N, scale(leftOf(prev.out), prev.t / 2));
      let R = lineIntersect(wRightOrigin, w.out, prevLeftOrigin, prev.out);
      if (!R || dist(R, N) > 10 * Math.max(w.t, prev.t)) R = wRightOrigin;
      rightPt.set(key, R);
    }
  }

  // ---- walls
  const walls: DerivedWall[] = plan.walls.map((w) => {
    const [a, b] = wallEndpoints(plan, w);
    const d = norm(sub(b, a));
    const nl = leftOf(d);
    const length = dist(a, b);
    const ra = rightPt.get(cornerKey(w.id, true))!; // -nl side at a
    const la = leftPt.get(cornerKey(w.id, true))!; // +nl side at a
    const lb = leftPt.get(cornerKey(w.id, false))!; // -nl side at b (left relative to -d)
    const rb = rightPt.get(cornerKey(w.id, false))!; // +nl side at b
    let outline = simplify([ra, lb, b, rb, la, a]);
    if (signedArea(outline) < 0) outline = outline.reverse();
    // clear span: largest half-thickness of other walls meeting at each end
    const others = (node: string) => (incident.get(node) ?? []).filter((i) => i.wall.id !== w.id);
    const clearStart = Math.max(0, ...others(w.a).map((i) => i.t / 2));
    const clearEnd = length - Math.max(0, ...others(w.b).map((i) => i.t / 2));
    return {
      spec: w, a, b, dir: d, normal: nl, length, thickness: w.thickness, outline,
      clearStart, clearEnd, openings: [],
      faceRight: [ra, lb], faceLeft: [la, rb],
    };
  });
  const wallById = new Map(walls.map((w) => [w.spec.id, w]));

  // ---- rooms
  const rooms: DerivedRoom[] = plan.rooms.map((r) => {
    const centreLine = r.loop.map((id) => {
      const p = plan.nodes[id];
      if (!p) throw new Error(`room ${r.id}: unknown node ${id}`);
      return p;
    });
    // offset each edge inward by half the thickness of the wall that runs along it
    const edges: { o: Vec2; d: Vec2; t: number }[] = [];
    for (let i = 0; i < r.loop.length; i++) {
      const ia = r.loop[i], ib = r.loop[(i + 1) % r.loop.length];
      const wall = plan.walls.find((w) => (w.a === ia && w.b === ib) || (w.a === ib && w.b === ia));
      if (!wall) throw new Error(`room ${r.id}: no wall between ${ia} and ${ib}`);
      const pa = plan.nodes[ia], pb = plan.nodes[ib];
      const d = norm(sub(pb, pa));
      edges.push({ o: add(pa, scale(leftOf(d), wall.thickness / 2)), d, t: wall.thickness });
    }
    // merge collinear consecutive edges with the same offset
    const merged: typeof edges = [];
    for (const e of edges) {
      const last = merged[merged.length - 1];
      if (last && Math.abs(cross(last.d, e.d)) < 1e-9 && dot(last.d, e.d) > 0) {
        if (Math.abs(last.t - e.t) > 1e-9) throw new Error(`room ${r.id}: collinear walls of different thickness not supported`);
        continue;
      }
      merged.push(e);
    }
    if (merged.length > 1) {
      const f = merged[0], l = merged[merged.length - 1];
      if (Math.abs(cross(l.d, f.d)) < 1e-9 && dot(l.d, f.d) > 0) merged.shift();
    }
    const net: Vec2[] = [];
    for (let i = 0; i < merged.length; i++) {
      const e0 = merged[(i - 1 + merged.length) % merged.length], e1 = merged[i];
      const p = lineIntersect(e0.o, e0.d, e1.o, e1.d);
      if (!p) throw new Error(`room ${r.id}: degenerate corner`);
      net.push(p);
    }
    const nb = bbox(net);
    let cx = 0, cy = 0;
    for (const p of net) { cx += p[0]; cy += p[1]; }
    return {
      spec: r, centreLine, centreArea: signedArea(centreLine), net, netArea: area(net),
      clear: [nb.w, nb.h] as Vec2, centroid: [cx / net.length, cy / net.length] as Vec2,
    };
  });
  const roomById = new Map(rooms.map((r) => [r.spec.id, r]));

  // ---- openings
  const openings: DerivedOpening[] = plan.openings.map((o) => {
    const w = wallById.get(o.wall);
    if (!w) throw new Error(`opening ${o.id}: unknown wall ${o.wall}`);
    const s0 = o.offset - o.width / 2, s1 = o.offset + o.width / 2;
    const at = (s: number): Vec2 => add(w.a, scale(w.dir, s));
    const p0 = at(s0), p1 = at(s1);
    const ht = w.thickness / 2;
    const footprint: Vec2[] = [
      add(p0, scale(w.normal, -ht)), add(p1, scale(w.normal, -ht)),
      add(p1, scale(w.normal, ht)), add(p0, scale(w.normal, ht)),
    ];
    const centre = at(o.offset);
    const probe = (n: Vec2) => add(centre, scale(n, ht + 0.05));
    const roomsHere = rooms.filter((r) => pointInPolygon(probe(w.normal), r.net) || pointInPolygon(probe(scale(w.normal, -1)), r.net)).map((r) => r.spec.id);
    const d: DerivedOpening = { spec: o, wallId: w.spec.id, s0, s1, centre, p0, p1, footprint, rooms: roomsHere };
    if (o.type === 'door') {
      const room = o.swingInto ? roomById.get(o.swingInto) : undefined;
      let sn = w.normal;
      if (room && !pointInPolygon(probe(w.normal), room.net)) sn = scale(w.normal, -1);
      const hingeC = o.hinge === 'a' ? p0 : p1;
      const otherC = o.hinge === 'a' ? p1 : p0;
      d.swingNormal = sn;
      d.hinge = add(hingeC, scale(sn, ht));
      d.leafTip = add(otherC, scale(sn, ht));
      d.openTip = add(d.hinge, scale(sn, o.width));
    }
    w.openings.push(d);
    return d;
  });
  for (const w of walls) w.openings.sort((p, q) => p.s0 - q.s0);

  // ---- furniture
  const furniture: DerivedFurniture[] = plan.furniture.map((f) => {
    const ang = (f.rotation * Math.PI) / 180;
    const [w, d] = f.size;
    const local: Vec2[] = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
    const footprint = local.map((p) => add(f.at, rotate(p, ang)));
    return { spec: f, footprint, angle: ang, front: rotate([0, -1], ang) };
  });

  const bounds = bbox(walls.flatMap((w) => w.outline));
  const centreBounds = bbox(Object.values(plan.nodes));
  return {
    plan, walls, wallById, openings, rooms, roomById, furniture, bounds, centreBounds,
    wallHeight: H, cutHeight: plan.meta.cutHeight,
  };
}

/** clip a wall outline to the strip s0 <= along <= s1 (either bound may be infinite) */
export function clipWallStrip(w: DerivedWall, s0: number, s1: number): Vec2[] {
  let poly = w.outline;
  if (Number.isFinite(s0)) poly = clipHalfPlane(poly, add(w.a, scale(w.dir, s0)), w.dir);
  if (Number.isFinite(s1)) poly = clipHalfPlane(poly, add(w.a, scale(w.dir, s1)), scale(w.dir, -1));
  return poly.length >= 3 ? simplify(poly) : [];
}

/**
 * Solid wall pieces in 3D: full-height pieces between openings, a sill block under each
 * opening with sill > 0 and a lintel block over each opening with head < wall height.
 */
export function wallPieces(d: Derived, w: DerivedWall): WallPiece[] {
  const H = d.wallHeight;
  const pieces: WallPiece[] = [];
  let cursor = -Infinity;
  for (const o of w.openings) {
    const full = clipWallStrip(w, cursor, o.s0);
    if (full.length) pieces.push({ wallId: w.spec.id, polygon: full, bottom: 0, top: H, kind: 'full' });
    const strip = clipWallStrip(w, o.s0, o.s1);
    if (o.spec.sill > 1e-6) pieces.push({ wallId: w.spec.id, polygon: strip, bottom: 0, top: o.spec.sill, kind: 'sill' });
    if (o.spec.head < H - 1e-6) pieces.push({ wallId: w.spec.id, polygon: strip, bottom: o.spec.head, top: H, kind: 'lintel' });
    cursor = o.s1;
  }
  const last = clipWallStrip(w, cursor, Infinity);
  if (last.length) pieces.push({ wallId: w.spec.id, polygon: last, bottom: 0, top: H, kind: 'full' });
  return pieces;
}

/** wall polygons as cut by a horizontal plane at height h (what an architect's plan shows) */
export function cutWallPolygons(d: Derived, h = d.cutHeight): { wallId: string; polygon: Vec2[] }[] {
  const out: { wallId: string; polygon: Vec2[] }[] = [];
  for (const w of d.walls) {
    for (const p of wallPieces(d, w)) {
      if (p.bottom <= h && h < p.top) out.push({ wallId: w.spec.id, polygon: p.polygon });
    }
  }
  return out;
}

/** the quarter-disc a door leaf sweeps, as a convex polygon (fan) */
export function doorSwingPolygon(o: DerivedOpening, segments = 12): Vec2[] {
  if (!o.hinge || !o.leafTip || !o.openTip) return [];
  const r = o.spec.width;
  const v0 = norm(sub(o.leafTip, o.hinge));
  const v1 = norm(sub(o.openTip, o.hinge));
  const a0 = Math.atan2(v0[1], v0[0]);
  let a1 = Math.atan2(v1[1], v1[0]);
  let da = a1 - a0;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  a1 = a0 + da;
  const pts: Vec2[] = [o.hinge];
  for (let i = 0; i <= segments; i++) {
    const a = a0 + (da * i) / segments;
    pts.push([o.hinge[0] + Math.cos(a) * r, o.hinge[1] + Math.sin(a) * r]);
  }
  return signedArea(pts) < 0 ? pts.reverse() : pts;
}
