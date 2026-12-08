// Everything on screen is a pure function of one progress number p in [0, 1].
// This module holds the timeline windows and the camera path. Plan coordinates: [x, y, height].
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const ss = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const DEG = Math.PI / 180;
const PITCH_TIP = 64;
/** share of a wide screen's width kept free for the intro text (it is ~470 px of 1440) */
const INTRO_FRACTION = 0.34;
const TILT_LATE = [0.5, 1.0] as const;

// The drawing is complete on the first frame; the story starts with the camera tipping the finished plan up.
export const T = {
  cut: [0.005, 0.24] as const,
  tilt: [0, 0.5] as const, // the tip starts on the first scroll step
  fov: [0.005, 0.5] as const,
  anno: [0.124, 0.281] as const,
  scan: [0.216, 0.503] as const,
  sky: [0.268, 0.477] as const,
  handoff: [0.412, 0.621] as const,
  door: [0.595, 0.712] as const,
  walk: [0.477, 1.0] as const,
  walkButton: 0.961,
};
/** story time from which the scene shows colour, and so needs every texture and the sky loaded */
export const COLOUR_FROM = T.scan[0];

export interface RigContext {
  aspect: number;
  wallHeight: number;
  eye: number;
  /** sheet bounds in plan metres */
  sheet: { minX: number; minY: number; maxX: number; maxY: number };
  /** what must fit across on narrow screens */
  core: { minX: number; minY: number; maxX: number; maxY: number };
  apartmentCentre: [number, number];
  /** walk-in path: points at eye height */
  path: [number, number][];
  /** heading keys (degrees, plan, CCW from east) against p, and pitch keys (degrees) */
  headingKeys: [number, number][];
  pitchKeys: [number, number][];
  doorOutside: [number, number];
}

export interface CameraPose {
  pos: V3; // plan x, plan y, height
  dir: V3; // unit, plan components + up
  fov: number; // vertical, degrees
  near: number;
  far: number;
}

// ---------------------------------------------------------------- path helpers
/** centripetal Catmull-Rom through points, sampled densely and re-parameterised by arc length */
export function buildPath(pts: [number, number][], samplesPerSeg = 64) {
  const P = [pts[0], ...pts, pts[pts.length - 1]].map(([x, y]) => [x, y] as [number, number]);
  // extrapolate ends so the curve starts/ends along the first/last segment
  P[0] = [2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]];
  const n = pts.length;
  P[n + 1] = [2 * pts[n - 1][0] - pts[n - 2][0], 2 * pts[n - 1][1] - pts[n - 2][1]];
  const out: [number, number][] = [];
  for (let i = 1; i < P.length - 2; i++) {
    const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
    const tj = (a: [number, number], b: [number, number], t: number) => t + Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5);
    const t0 = 0, t1 = tj(p0, p1, t0), t2 = tj(p1, p2, t1), t3 = tj(p2, p3, t2);
    for (let k = 0; k < samplesPerSeg; k++) {
      const t = t1 + ((t2 - t1) * k) / samplesPerSeg;
      const A = (a: [number, number], b: [number, number], ta: number, tb: number): [number, number] => {
        const u = (tb - t) / (tb - ta || 1), v = (t - ta) / (tb - ta || 1);
        return [a[0] * u + b[0] * v, a[1] * u + b[1] * v];
      };
      const A1 = A(p0, p1, t0, t1), A2 = A(p1, p2, t1, t2), A3 = A(p2, p3, t2, t3);
      const B1 = A(A1, A2, t0, t2), B2 = A(A2, A3, t1, t3);
      out.push(A(B1, B2, t1, t2));
    }
  }
  out.push(pts[n - 1]);
  const cum = [0];
  for (let i = 1; i < out.length; i++) cum.push(cum[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  const total = cum[cum.length - 1];
  return {
    total,
    at(s: number): [number, number] {
      const d = clamp01(s) * total;
      let lo = 0, hi = cum.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] < d) lo = m; else hi = m; }
      const t = (d - cum[lo]) / (cum[hi] - cum[lo] || 1);
      return [lerp(out[lo][0], out[hi][0], t), lerp(out[lo][1], out[hi][1], t)];
    },
  };
}

/** piecewise smoothstep interpolation between keys [p, value] */
export function keyed(keys: [number, number][], p: number) {
  if (p <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (p <= keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], ss(keys[i - 1][0], keys[i][0], p));
  }
  return keys[keys.length - 1][1];
}

/** piecewise-linear interpolation between keys [p, value] */
export function keyedLinear(keys: [number, number][], p: number) {
  if (p <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (p <= keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], (p - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
  }
  return keys[keys.length - 1][1];
}

function dirFrom(headingDeg: number, pitchDeg: number): V3 {
  const h = headingDeg * DEG, pt = pitchDeg * DEG;
  return [Math.cos(h) * Math.cos(pt), Math.sin(h) * Math.cos(pt), Math.sin(pt)];
}

function normalize(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

// ---------------------------------------------------------------- the rig
export function makeRig(ctx: RigContext) {
  const path = buildPath(ctx.path);
  const portrait = ctx.aspect < 1;
  const sheetW = ctx.sheet.maxX - ctx.sheet.minX, sheetH = ctx.sheet.maxY - ctx.sheet.minY;
  const coreW = ctx.core.maxX - ctx.core.minX, coreH = ctx.core.maxY - ctx.core.minY;
  // the whole sheet fits on every screen shape at the start; on wide screens it sits in the right part
  // of the screen so the intro text on the left never lies over the drawing
  const introFrac = ctx.aspect > 1.2 ? INTRO_FRACTION : 0;
  const frame0 = Math.max(sheetH, sheetW / (ctx.aspect * (1 - introFrac))) * 1.04;
  const sheetC: V3 = [(ctx.sheet.minX + ctx.sheet.maxX) / 2 - (introFrac / 2) * frame0 * ctx.aspect, (ctx.sheet.minY + ctx.sheet.maxY) / 2, 0];
  void coreH;
  const aptC: V3 = [ctx.apartmentCentre[0], ctx.apartmentCentre[1], 0.6];
  const doorT: V3 = [ctx.doorOutside[0], ctx.doorOutside[1], 1.3];
  // mid-way the whole building (plus its dimension lines on wide screens) still fits across
  const frameMid = portrait ? (coreW * 0.92) / ctx.aspect : 10.5;
  const frameEnd = portrait ? 6.5 : 5.2;
  const walkFov = portrait ? 74 : 60;

  function aerial(p: number) {
    const fovT = ss(T.fov[0], T.fov[1], p);
    // tip early, while far away (cheap: a turn), then make the last tilt only once close in, so the
    // long approach is mostly a descent rather than a long low glide toward the door
    const tip = lerp(89.5, PITCH_TIP, ss(T.tilt[0], T.tilt[0] + 0.157, p));
    const pitch = lerp(tip, 27, ss(TILT_LATE[0], TILT_LATE[1], fovT));
    const fov = Math.exp(lerp(Math.log(2), Math.log(46), fovT));
    const a = ss(0, 0.294, p), b = ss(0.242, 0.529, p);
    const frame = lerp(lerp(frame0, frameMid, a), frameEnd, b);
    const target = lerp3(lerp3(sheetC, aptC, a), doorT, b);
    const dist = frame / 2 / Math.tan((fov * DEG) / 2);
    const pr = pitch * DEG;
    const pos: V3 = [target[0], target[1] - dist * Math.cos(pr), target[2] + dist * Math.sin(pr)];
    const dir = normalize([target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]]);
    return { pos, dir, fov, dist };
  }

  function walk(p: number) {
    const s = ss(T.walk[0], T.walk[1], p);
    const [x, y] = path.at(s);
    const heading = keyed(ctx.headingKeys, p);
    const pitch = keyed(ctx.pitchKeys, p);
    return { pos: [x, y, ctx.eye] as V3, dir: dirFrom(heading, pitch), fov: walkFov };
  }

  function rawCamera(p: number): CameraPose {
    const w = ss(T.handoff[0], T.handoff[1], p);
    const A = aerial(p);
    let pos = A.pos, dir = A.dir, fov = A.fov;
    if (w > 0) {
      const W = walk(p);
      pos = lerp3(A.pos, W.pos, w);
      dir = normalize(lerp3(A.dir, W.dir, w));
      fov = lerp(A.fov, W.fov, w);
    }
    // re-fit clip planes: the long lens needs a far-away near plane for depth precision
    const h = pos[2];
    const near = Math.max(0.05, Math.min(h * 0.5, (h - 4) * 0.7));
    const far = Math.max(120, Math.hypot(pos[0] - aptC[0], pos[1] - aptC[1], pos[2]) + 250);
    return { pos, dir, fov, near, far };
  }

  // Story time vs scroll. The windows in T are authored in "story time" s. Scroll progress p maps to
  // s through one monotone warp so that no scroll step asks the camera for more visible change than
  // the continuity budget: a move measured against the camera's height (a 1 m step is nothing at
  // 300 m and a lot at 3 m), a turn, or a lens change, whichever is largest. Where the camera is
  // still the authored pace is kept. Everything (camera and beats) runs on s, so
  // door, cut and sweep stay in step with the camera.
  const N = 4000, STEPS = 200, TARGET = 0.8;
  const need: number[] = [];
  {
    let prev = rawCamera(0);
    for (let i = 1; i <= N; i++) {
      const c = rawCamera(i / N);
      const move = Math.hypot(c.pos[0] - prev.pos[0], c.pos[1] - prev.pos[1], c.pos[2] - prev.pos[2]);
      const lim = Math.max(0.3, 0.08 * Math.min(c.pos[2], prev.pos[2]));
      const dot = Math.min(1, c.dir[0] * prev.dir[0] + c.dir[1] * prev.dir[1] + c.dir[2] * prev.dir[2]);
      const turn = Math.acos(dot) / DEG;
      // scroll steps this slice of story needs
      need.push(Math.max(move / lim, turn / 2.5, Math.abs(c.fov - prev.fov) / 1.5) / TARGET);
      prev = c;
    }
  }
  // authored pace a (steps per unit story time) wherever the camera needs less; solve for a so the
  // whole story fills the scroll
  const fill = (a: number) => need.reduce((sum, v) => sum + Math.max(v, a / N), 0);
  let lo = 0, hi = STEPS * 4;
  for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (fill(m) < STEPS) lo = m; else hi = m; }
  const pace = (lo + hi) / 2;
  const raw = need.map((v) => Math.max(v, pace / N));
  // soften speed changes (keeps the sum, so the scroll still ends where the story ends)
  const R = 40;
  const dens = raw.map((_, i) => { let s = 0, w = 0; for (let k = -R; k <= R; k++) { const j = i + k; if (j < 0 || j >= N) continue; const g = Math.exp(-(k * k) / (2 * (R / 2) ** 2)); s += raw[j] * g; w += g; } return s / w; });
  const cum = [0];
  for (let i = 0; i < N; i++) cum.push(cum[i] + dens[i]);
  const total = cum[N];
  /** scroll progress p -> story time s */
  function story(p: number) {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    const target = p * total;
    let a = 0, b = N;
    while (b - a > 1) { const m = (a + b) >> 1; if (cum[m] < target) a = m; else b = m; }
    return (a + (target - cum[a]) / (cum[b] - cum[a] || 1)) / N;
  }
  /** story time s -> scroll progress p */
  function scroll(s: number) {
    const x = Math.min(N, Math.max(0, s * N)); const i = Math.min(N - 1, Math.floor(x));
    return (cum[i] + (cum[i + 1] - cum[i]) * (x - i)) / total;
  }
  const camera = (p: number) => rawCamera(story(p));

  return { camera, rawCamera, story, scroll, pace, aerial, walk, path, frame0 };
}

export interface Beats {
  cut: number;
  anno: number;
  scan: number;
  sky: number;
  door: number;
  glow: number;
}

/** scalar timeline values for a progress p (cut needs the camera height) */
export function beats(p: number, camHeight: number, wallHeight: number): Beats {
  let cut = lerp(1.2, wallHeight - 0.002, ss(T.cut[0], T.cut[1], p));
  if (camHeight < wallHeight - 0.5) cut = 100; // below the ceiling: nothing is cut any more
  const sweep = ss(T.scan[0], T.scan[1], p);
  // the front moves slowly across the building and quickly through empty ground
  const scan = keyedLinear([[0, -40], [0.22, -2], [0.82, 12.5], [1, 50]], sweep);
  return {
    cut,
    anno: 1 - ss(T.anno[0], T.anno[1], p),
    scan: p >= T.scan[1] ? 1000 : scan,
    sky: ss(T.sky[0], T.sky[1], p),
    door: ss(T.door[0], T.door[1], p),
    glow: sweep > 0 && sweep < 1 ? 1 : 0,
  };
}
