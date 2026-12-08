// derive(plan): the one pure function that turns plan.json into geometry.
// Both the SVG drawing and the three.js model are built only from its result.
import type { FurnitureSpec, OpeningSpec, Plan, RoomSpec, Vec2, WallSpec } from './types';
import { add, along, area, bbox, ccw, clipHalfPlane, cross, dist, dot, leftOf, lineIntersect, norm, pointInPolygon, rect, rotate, scale, simplify, sub, type Box } from './geom';

export interface DerivedOpening {
  spec: OpeningSpec;
  wallId: string;
  /** along-wall interval from node a */
  s0: number; s1: number;
  centre: Vec2;
  /** jamb points on the centre-line */
  p0: Vec2; p1: Vec2;
  /** footprint of the cut through the wall (4 corners, CCW) */
  footprint: Vec2[];
  /** the rooms it touches, and the unit wall normal pointing into the first of them */
  rooms: string[];
  inward: Vec2;
  /** door: hinge point on the face of the swing side, the closed and open (90°) leaf end points, and the
   * unit normal pointing into the room the leaf swings into */
  hinge?: Vec2; leafTip?: Vec2; openTip?: Vec2; swingNormal?: Vec2;
}

export interface DerivedWall {
  spec: WallSpec;
  a: Vec2; b: Vec2;
  dir: Vec2;
  normal: Vec2; // left of dir
  length: number;
  thickness: number;
  /** mitred outline polygon, CCW, simplified */
  outline: Vec2[];
  /** along-axis interval clear of other walls at each end */
  clearStart: number; clearEnd: number;
  openings: DerivedOpening[];
}

export interface DerivedRoom {
  spec: RoomSpec;
  centreLine: Vec2[];
  /** inside face of the walls, and its area, bounding size and centroid */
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
}

export interface WallPiece { wallId: string; polygon: Vec2[]; bottom: number; top: number; kind: 'full' | 'sill' | 'lintel' }

export interface Derived {
  plan: Plan;
  walls: DerivedWall[];
  wallById: Map<string, DerivedWall>;
  openings: DerivedOpening[];
  rooms: DerivedRoom[];
  roomById: Map<string, DerivedRoom>;
  furniture: DerivedFurniture[];
  /** bounding box of all wall outlines (the outside size) */
  bounds: Box;
  wallHeight: number;
  cutHeight: number;
}

export function derive(plan: Plan): Derived {
  const node = (id: string, who: string) => { const p = plan.nodes[id]; if (!p) throw new Error(`${who}: unknown node ${id}`); return p; };

  // ---- junctions: the walls meeting at each node, sorted by outward angle, mitred against their neighbours
  interface Inc { wall: WallSpec; out: Vec2; angle: number; atA: boolean }
  const incident = new Map<string, Inc[]>();
  for (const w of plan.walls) {
    const d = norm(sub(node(w.b, `wall ${w.id}`), node(w.a, `wall ${w.id}`)));
    for (const [id, out, atA] of [[w.a, d, true], [w.b, scale(d, -1), false]] as [string, Vec2, boolean][]) {
      incident.set(id, [...(incident.get(id) ?? []), { wall: w, out, angle: Math.atan2(out[1], out[0]), atA }]);
    }
  }
  // corner[wall:end] = [left, right] face points, seen looking out of the node along the wall
  const corner = new Map<string, [Vec2, Vec2]>();
  for (const [id, list] of incident) {
    const N = plan.nodes[id];
    list.sort((p, q) => p.angle - q.angle);
    const face = (w: Inc, side: number) => along(N, leftOf(w.out), (side * w.wall.thickness) / 2);
    list.forEach((w, i) => {
      // a face meets the facing face of its neighbour; parallel faces, or a mitre past the limit, butt instead
      const mitre = (side: number, other: Inc) => {
        const o = face(w, side), p = lineIntersect(o, w.out, face(other, -side), other.out);
        return !p || dist(p, N) > 10 * Math.max(w.wall.thickness, other.wall.thickness) ? o : p;
      };
      corner.set(`${w.wall.id}:${w.atA}`, [mitre(1, list[(i + 1) % list.length]), mitre(-1, list[(i - 1 + list.length) % list.length])]);
    });
  }

  // ---- walls
  const walls: DerivedWall[] = plan.walls.map((w) => {
    const a = plan.nodes[w.a], b = plan.nodes[w.b], dir = norm(sub(b, a)), length = dist(a, b);
    const [la, ra] = corner.get(`${w.id}:true`)!, [lb, rb] = corner.get(`${w.id}:false`)!;
    // clear span: largest half-thickness of the other walls meeting at each end
    const others = (id: string) => Math.max(0, ...incident.get(id)!.filter((i) => i.wall.id !== w.id).map((i) => i.wall.thickness / 2));
    return {
      spec: w, a, b, dir, normal: leftOf(dir), length, thickness: w.thickness, outline: ccw(simplify([ra, lb, b, rb, la, a])),
      clearStart: others(w.a), clearEnd: length - others(w.b), openings: [],
    };
  });
  const wallById = new Map(walls.map((w) => [w.spec.id, w]));

  // ---- rooms
  const rooms: DerivedRoom[] = plan.rooms.map((r) => {
    const centreLine = r.loop.map((id) => node(id, `room ${r.id}`));
    // offset each edge inward by half the thickness of the wall that runs along it, merging collinear runs
    const edges: { o: Vec2; d: Vec2; t: number }[] = [];
    const sameLine = (p: { d: Vec2 }, q: { d: Vec2 }) => Math.abs(cross(p.d, q.d)) < 1e-9 && dot(p.d, q.d) > 0;
    r.loop.forEach((ia, i) => {
      const ib = r.loop[(i + 1) % r.loop.length];
      const wall = plan.walls.find((w) => (w.a === ia && w.b === ib) || (w.a === ib && w.b === ia));
      if (!wall) throw new Error(`room ${r.id}: no wall between ${ia} and ${ib}`);
      const d = norm(sub(plan.nodes[ib], plan.nodes[ia]));
      const e = { o: along(plan.nodes[ia], leftOf(d), wall.thickness / 2), d, t: wall.thickness };
      const last = edges[edges.length - 1];
      if (!last || !sameLine(last, e)) edges.push(e);
      else if (Math.abs(last.t - e.t) > 1e-9) throw new Error(`room ${r.id}: collinear walls of different thickness not supported`);
    });
    if (edges.length > 1 && sameLine(edges[edges.length - 1], edges[0])) edges.shift();
    const net = edges.map((e1, i) => {
      const e0 = edges[(i - 1 + edges.length) % edges.length], p = lineIntersect(e0.o, e0.d, e1.o, e1.d);
      if (!p) throw new Error(`room ${r.id}: degenerate corner`);
      return p;
    });
    const nb = bbox(net);
    const sum = net.reduce((s, p) => add(s, p), [0, 0] as Vec2);
    return { spec: r, centreLine, net, netArea: area(net), clear: [nb.w, nb.h] as Vec2, centroid: [sum[0] / net.length, sum[1] / net.length] as Vec2 };
  });
  const roomById = new Map(rooms.map((r) => [r.spec.id, r]));

  // ---- openings
  const openings: DerivedOpening[] = plan.openings.map((o) => {
    const w = wallById.get(o.wall);
    if (!w) throw new Error(`opening ${o.id}: unknown wall ${o.wall}`);
    const s0 = o.offset - o.width / 2, s1 = o.offset + o.width / 2, ht = w.thickness / 2;
    const p0 = along(w.a, w.dir, s0), p1 = along(w.a, w.dir, s1), centre = along(w.a, w.dir, o.offset);
    const footprint = [along(p0, w.normal, -ht), along(p1, w.normal, -ht), along(p1, w.normal, ht), along(p0, w.normal, ht)];
    const back = scale(w.normal, -1);
    const beside = (n: Vec2, r?: DerivedRoom) => !!r && pointInPolygon(along(centre, n, ht + 0.05), r.net);
    const touched = rooms.filter((r) => beside(w.normal, r) || beside(back, r));
    const d: DerivedOpening = {
      spec: o, wallId: w.spec.id, s0, s1, centre, p0, p1, footprint,
      rooms: touched.map((r) => r.spec.id), inward: !touched[0] || beside(w.normal, touched[0]) ? w.normal : back,
    };
    if (o.type === 'door') {
      const room = o.swingInto ? roomById.get(o.swingInto) : undefined;
      const sn = room && !beside(w.normal, room) ? back : w.normal;
      d.swingNormal = sn;
      d.hinge = along(o.hinge === 'a' ? p0 : p1, sn, ht);
      d.leafTip = along(o.hinge === 'a' ? p1 : p0, sn, ht);
      d.openTip = along(d.hinge, sn, o.width);
    }
    w.openings.push(d);
    return d;
  });
  for (const w of walls) w.openings.sort((p, q) => p.s0 - q.s0);

  // ---- furniture
  const furniture: DerivedFurniture[] = plan.furniture.map((f) => {
    const angle = (f.rotation * Math.PI) / 180, [w, d] = f.size;
    return { spec: f, footprint: rect(-w / 2, -d / 2, w / 2, d / 2).map((p) => add(f.at, rotate(p, angle))), angle };
  });

  return {
    plan, walls, wallById, openings, rooms, roomById, furniture, bounds: bbox(walls.flatMap((w) => w.outline)),
    wallHeight: plan.meta.wallHeight, cutHeight: plan.meta.cutHeight,
  };
}

/** a wall outline clipped to the strip s0 <= along <= s1 (either bound may be infinite) */
function clipWallStrip(w: DerivedWall, s0: number, s1: number): Vec2[] {
  let poly = w.outline;
  if (Number.isFinite(s0)) poly = clipHalfPlane(poly, along(w.a, w.dir, s0), w.dir);
  if (Number.isFinite(s1)) poly = clipHalfPlane(poly, along(w.a, w.dir, s1), scale(w.dir, -1));
  return poly.length >= 3 ? simplify(poly) : [];
}

/** Solid wall pieces in 3D: full-height pieces between openings, a sill block under each opening with
 * sill > 0 and a lintel block over each opening with head < wall height. */
export function wallPieces(d: Derived, w: DerivedWall): WallPiece[] {
  const H = d.wallHeight, wallId = w.spec.id, pieces: WallPiece[] = [];
  let cursor = -Infinity;
  for (const o of [...w.openings, null]) {
    const full = clipWallStrip(w, cursor, o ? o.s0 : Infinity);
    if (full.length) pieces.push({ wallId, polygon: full, bottom: 0, top: H, kind: 'full' });
    if (!o) break;
    const strip = clipWallStrip(w, o.s0, o.s1);
    if (o.spec.sill > 1e-6) pieces.push({ wallId, polygon: strip, bottom: 0, top: o.spec.sill, kind: 'sill' });
    if (o.spec.head < H - 1e-6) pieces.push({ wallId, polygon: strip, bottom: o.spec.head, top: H, kind: 'lintel' });
    cursor = o.s1;
  }
  return pieces;
}

/** wall polygons as cut by a horizontal plane at height h (what an architect's plan shows) */
export function cutWallPolygons(d: Derived, h = d.cutHeight) {
  return d.walls.flatMap((w) => wallPieces(d, w).filter((p) => p.bottom <= h && h < p.top).map((p) => ({ wallId: p.wallId, polygon: p.polygon })));
}

/** the quarter-disc a door leaf sweeps, as a convex polygon (fan) */
export function doorSwingPolygon(o: DerivedOpening, segments = 12): Vec2[] {
  if (!o.hinge || !o.leafTip || !o.openTip) return [];
  const [hx, hy] = o.hinge, r = o.spec.width;
  const v0 = norm(sub(o.leafTip, o.hinge)), v1 = norm(sub(o.openTip, o.hinge)), a0 = Math.atan2(v0[1], v0[0]);
  let da = Math.atan2(v1[1], v1[0]) - a0;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  const pts: Vec2[] = [o.hinge];
  for (let i = 0; i <= segments; i++) pts.push([hx + Math.cos(a0 + (da * i) / segments) * r, hy + Math.sin(a0 + (da * i) / segments) * r]);
  return ccw(pts);
}
