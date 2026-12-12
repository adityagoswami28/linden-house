// Small 2D geometry kit, plan coordinates (metres). Pure functions, no three.js.
import type { Vec2 } from './types';

export const add = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
export const scale = (a: Vec2, s: number): Vec2 => [a[0] * s, a[1] * s];
/** a + b·s */
export const along = (a: Vec2, b: Vec2, s: number): Vec2 => [a[0] + b[0] * s, a[1] + b[1] * s];
export const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
export const cross = (a: Vec2, b: Vec2) => a[0] * b[1] - a[1] * b[0];
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const norm = (a: Vec2): Vec2 => { const l = Math.hypot(a[0], a[1]); return l < 1e-9 ? [0, 0] : [a[0] / l, a[1] / l]; };
/** left-hand normal (rotate +90 degrees, CCW) */
export const leftOf = (d: Vec2): Vec2 => [-d[1], d[0]];
export const rotate = (v: Vec2, ang: number): Vec2 => {
  const c = Math.cos(ang), s = Math.sin(ang);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c];
};
/** every edge [p, q] of a closed polygon */
export const edgesOf = (poly: Vec2[]) => poly.map((p, i) => [p, poly[(i + 1) % poly.length]] as [Vec2, Vec2]);
/** an axis-aligned rectangle, CCW */
export const rect = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** signed area, positive when counter-clockwise */
export const signedArea = (poly: Vec2[]) => edgesOf(poly).reduce((s, [p, q]) => s + cross(p, q), 0) / 2;
export const area = (poly: Vec2[]) => Math.abs(signedArea(poly));
/** the polygon wound counter-clockwise */
export const ccw = (poly: Vec2[]) => (signedArea(poly) < 0 ? poly.slice().reverse() : poly);

export function bbox(points: Vec2[]) {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const minX = Math.min(...xs), minY = Math.min(...ys), maxX = Math.max(...xs), maxY = Math.max(...ys);
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}
export type Box = ReturnType<typeof bbox>;

/** intersection of line p + t*d and q + u*e; null when parallel */
export function lineIntersect(p: Vec2, d: Vec2, q: Vec2, e: Vec2): Vec2 | null {
  const den = cross(d, e);
  return Math.abs(den) < 1e-12 ? null : along(p, d, cross(sub(q, p), e) / den);
}

/** Sutherland–Hodgman: keep the part of poly where dot(P - origin, n) >= 0 */
export function clipHalfPlane(poly: Vec2[], origin: Vec2, n: Vec2): Vec2[] {
  const out: Vec2[] = [];
  const f = (p: Vec2) => dot(sub(p, origin), n);
  for (const [p, q] of edgesOf(poly)) {
    const fp = f(p), fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) out.push(along(p, sub(q, p), fp / (fp - fq)));
  }
  return out;
}

/** remove duplicate and collinear vertices */
export function simplify(poly: Vec2[], tol = 1e-7): Vec2[] {
  const pts = poly.slice();
  for (let i = 0; i < pts.length && pts.length > 3; i++) {
    const p = pts[(i - 1 + pts.length) % pts.length], c = pts[i], n = pts[(i + 1) % pts.length];
    if (dist(p, c) < tol || Math.abs(cross(sub(c, p), sub(n, c))) < tol * Math.max(1, dist(p, n))) { pts.splice(i, 1); i = -1; }
  }
  return pts;
}

export function pointInPolygon(pt: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function closestOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const ab = sub(b, a), l2 = dot(ab, ab);
  return l2 < 1e-9 ? a : along(a, ab, Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2)));
}
export const distToSegment = (p: Vec2, a: Vec2, b: Vec2) => dist(p, closestOnSegment(p, a, b));
// plain loops, no spread or destructuring: the room-label search (build.ts) calls these millions of times, and
// in those forms it took 11.8 s in WebKit against 0.85 s in Chrome on an M4 Pro, most of an iPhone's start
export const distToPolygonBoundary = (p: Vec2, poly: Vec2[]) => {
  let m = Infinity;
  for (let i = 0; i < poly.length; i++) m = Math.min(m, distToSegment(p, poly[i], poly[(i + 1) % poly.length]));
  return m;
};

/** separating-axis test for convex polygons; true when their interiors overlap by more than tol */
export function convexOverlap(a: Vec2[], b: Vec2[], tol = 1e-6): boolean {
  for (const [p, q] of [...edgesOf(a), ...edgesOf(b)]) {
    const n = norm(leftOf(sub(q, p)));
    const pa = a.map((v) => dot(v, n)), pb = b.map((v) => dot(v, n));
    if (Math.max(...pa) - Math.min(...pb) <= tol || Math.max(...pb) - Math.min(...pa) <= tol) return false;
  }
  return true;
}

/** true when no two non-adjacent edges cross */
export function isSimplePolygon(poly: Vec2[]): boolean {
  const E = edgesOf(poly), n = E.length;
  const side = (a: Vec2, b: Vec2, p: Vec2) => cross(sub(b, a), sub(p, a));
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const [p1, p2] = E[i], [q1, q2] = E[j];
    if (side(q1, q2, p1) * side(q1, q2, p2) < 0 && side(p1, p2, q1) * side(p1, p2, q2) < 0) return false;
  }
  return true;
}

/** smooth 1D value noise in [-1,1], deterministic */
export function noise1(x: number, seed = 0): number {
  const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return s - Math.floor(s); };
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f), a = hash(i + seed * 57.3), b = hash(i + 1 + seed * 57.3);
  return (a + (b - a) * u) * 2 - 1;
}

/** a seeded random stream in [0, 1) */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
