// Small 2D geometry kit, plan coordinates (metres). Pure functions, no three.js.
import type { Vec2 } from './types';

export const EPS = 1e-9;

export const add = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
export const scale = (a: Vec2, s: number): Vec2 => [a[0] * s, a[1] * s];
export const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
export const cross = (a: Vec2, b: Vec2) => a[0] * b[1] - a[1] * b[0];
export const len = (a: Vec2) => Math.hypot(a[0], a[1]);
export const norm = (a: Vec2): Vec2 => {
  const l = len(a);
  return l < EPS ? [0, 0] : [a[0] / l, a[1] / l];
};
/** left-hand normal (rotate +90 degrees, CCW) */
export const leftOf = (d: Vec2): Vec2 => [-d[1], d[0]];
export const dist = (a: Vec2, b: Vec2) => len(sub(a, b));
export const lerp2 = (a: Vec2, b: Vec2, t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const rotate = (v: Vec2, ang: number): Vec2 => {
  const c = Math.cos(ang), s = Math.sin(ang);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c];
};

/** signed area, positive when counter-clockwise */
export function signedArea(poly: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    s += p[0] * q[1] - q[0] * p[1];
  }
  return s / 2;
}

export const area = (poly: Vec2[]) => Math.abs(signedArea(poly));

export function bbox(points: Vec2[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

/** intersection of line p + t*d and q + u*e; null when parallel */
export function lineIntersect(p: Vec2, d: Vec2, q: Vec2, e: Vec2): Vec2 | null {
  const den = cross(d, e);
  if (Math.abs(den) < 1e-12) return null;
  const t = cross(sub(q, p), e) / den;
  return add(p, scale(d, t));
}

/** Sutherland–Hodgman: keep the part of poly where dot(P - origin, n) >= 0 */
export function clipHalfPlane(poly: Vec2[], origin: Vec2, n: Vec2): Vec2[] {
  const out: Vec2[] = [];
  const f = (p: Vec2) => dot(sub(p, origin), n);
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const fp = f(p), fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) {
      const t = fp / (fp - fq);
      out.push(lerp2(p, q, t));
    }
  }
  return out;
}

/** remove duplicate and collinear vertices */
export function simplify(poly: Vec2[], tol = 1e-7): Vec2[] {
  let pts = poly.slice();
  let changed = true;
  while (changed && pts.length > 3) {
    changed = false;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[(i - 1 + pts.length) % pts.length], c = pts[i], n = pts[(i + 1) % pts.length];
      if (dist(p, c) < tol || Math.abs(cross(sub(c, p), sub(n, c))) < tol * Math.max(1, dist(p, n))) {
        pts.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return pts;
}

export function pointInPolygon(pt: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function closestOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  if (l2 < EPS) return a;
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
  return add(a, scale(ab, t));
}

export const distToSegment = (p: Vec2, a: Vec2, b: Vec2) => dist(p, closestOnSegment(p, a, b));

export function distToPolygonBoundary(p: Vec2, poly: Vec2[]): number {
  let m = Infinity;
  for (let i = 0; i < poly.length; i++) m = Math.min(m, distToSegment(p, poly[i], poly[(i + 1) % poly.length]));
  return m;
}

/** signed distance: negative inside the polygon */
export function signedDistToPolygon(p: Vec2, poly: Vec2[]): number {
  const d = distToPolygonBoundary(p, poly);
  return pointInPolygon(p, poly) ? -d : d;
}

/** separating-axis overlap depth test for convex polygons; returns true when interiors overlap by > tol */
export function convexOverlap(a: Vec2[], b: Vec2[], tol = 1e-6): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const e = sub(poly[(i + 1) % poly.length], poly[i]);
      const n = norm(leftOf(e));
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      for (const p of a) { const v = dot(p, n); minA = Math.min(minA, v); maxA = Math.max(maxA, v); }
      for (const p of b) { const v = dot(p, n); minB = Math.min(minB, v); maxB = Math.max(maxB, v); }
      if (maxA - minB <= tol || maxB - minA <= tol) return false;
    }
  }
  return true;
}

/** minimum distance between two convex polygons (0 when overlapping) */
export function polygonDistance(a: Vec2[], b: Vec2[]): number {
  if (convexOverlap(a, b, 0)) return 0;
  let m = Infinity;
  for (const p of a) m = Math.min(m, distToPolygonBoundary(p, b));
  for (const p of b) m = Math.min(m, distToPolygonBoundary(p, a));
  return m;
}

export function segmentsIntersect(p1: Vec2, p2: Vec2, q1: Vec2, q2: Vec2): boolean {
  const d1 = cross(sub(q2, q1), sub(p1, q1));
  const d2 = cross(sub(q2, q1), sub(p2, q1));
  const d3 = cross(sub(p2, p1), sub(q1, p1));
  const d4 = cross(sub(p2, p1), sub(q2, p1));
  return d1 * d2 < 0 && d3 * d4 < 0;
}

export function isSimplePolygon(poly: Vec2[]): boolean {
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(i - j) <= 1 || (i === 0 && j === n - 1)) continue;
      if (segmentsIntersect(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n])) return false;
    }
  }
  return true;
}

/** deterministic hash noise in [0,1) */
export function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** smooth 1D value noise in [-1,1] */
export function noise1(x: number, seed = 0): number {
  const i = Math.floor(x), f = x - i;
  const u = f * f * (3 - 2 * f);
  const a = hash1(i + seed * 57.3), b = hash1(i + 1 + seed * 57.3);
  return (a + (b - a) * u) * 2 - 1;
}
