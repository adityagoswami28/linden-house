// First-person walking on the plan. Pure state + step(); input and camera live elsewhere.
import type { Derived } from '../plan/derive';
import { buildBlockers, clearance, resolve, segmentsOf } from './collision';

export const WALK = {
  radius: 0.25,
  speed: 1.4, // m/s
  reducedSpeed: 1.0,
  lookSensitivity: 0.002, // rad per pixel
  maxPitch: (80 * Math.PI) / 180,
};

export class WalkController {
  x = 0; y = 0; heading = Math.PI / 2; pitch = 0;
  private vx = 0; private vy = 0;
  speed = WALK.speed;
  private blockers; private segs;
  constructor(d: Derived) {
    this.blockers = buildBlockers(d);
    this.segs = segmentsOf(this.blockers);
  }
  place(x: number, y: number, heading: number, pitch = 0) {
    [this.x, this.y] = resolve([x, y], WALK.radius, this.segs, this.blockers);
    this.heading = heading; this.pitch = pitch; this.vx = this.vy = 0;
  }
  look(dx: number, dy: number) {
    this.heading -= dx * WALK.lookSensitivity;
    this.pitch = Math.max(-WALK.maxPitch, Math.min(WALK.maxPitch, this.pitch - dy * WALK.lookSensitivity));
  }
  /** advance by dt seconds (clamped to 0.05 and split into four sub-steps) */
  step(dtIn: number, input: { forward: number; right: number }) {
    const dt = Math.min(0.05, Math.max(0, dtIn)) / 4;
    if (!(dt > 2.5e-7)) return; // a zero-length frame (same timestamp twice) must not divide by zero below
    for (let i = 0; i < 4; i++) {
      const fx = Math.cos(this.heading), fy = Math.sin(this.heading);
      const rx = Math.cos(this.heading - Math.PI / 2), ry = Math.sin(this.heading - Math.PI / 2);
      let mx = fx * input.forward + rx * input.right, my = fy * input.forward + ry * input.right;
      const m = Math.hypot(mx, my);
      if (m > 1) { mx /= m; my /= m; }
      // critically damped velocity toward the wish velocity (no head-bob, no jump)
      const k = 1 - Math.exp(-12 * dt);
      this.vx += (mx * this.speed - this.vx) * k;
      this.vy += (my * this.speed - this.vy) * k;
      const q = resolve([this.x + this.vx * dt, this.y + this.vy * dt], WALK.radius, this.segs, this.blockers);
      // slide: keep only the velocity the collision left
      this.vx = (q[0] - this.x) / dt; this.vy = (q[1] - this.y) / dt;
      [this.x, this.y] = q;
    }
  }
  clearance() { return clearance([this.x, this.y], this.segs); }
}
