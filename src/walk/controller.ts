// First-person walking on the plan. Pure state + step(); input and camera live elsewhere.
import type { Derived } from '../plan/derive';
import type { Vec2 } from '../plan/types';
import { buildBlockers, clearance, resolve, segmentsOf, type Blocker } from './collision';

export const WALK = {
  radius: 0.25,
  speed: 1.4, // m/s
  reducedSpeed: 1.0,
  lookSensitivity: 0.002, // rad per pixel
  maxPitch: (80 * Math.PI) / 180,
};

export interface WalkInput { forward: number; right: number; turn?: number }

export class WalkController {
  x = 0; y = 0; heading = Math.PI / 2; pitch = 0;
  vx = 0; vy = 0;
  speed = WALK.speed;
  readonly blockers: Blocker[];
  readonly segs: ReturnType<typeof segmentsOf>;
  constructor(public d: Derived) {
    this.blockers = buildBlockers(d);
    this.segs = segmentsOf(this.blockers);
  }
  place(x: number, y: number, heading: number, pitch = 0) {
    const q = resolve([x, y], WALK.radius, this.segs, this.blockers);
    this.x = q[0]; this.y = q[1]; this.heading = heading; this.pitch = pitch; this.vx = this.vy = 0;
  }
  look(dx: number, dy: number) {
    this.heading -= dx * WALK.lookSensitivity;
    this.pitch = Math.max(-WALK.maxPitch, Math.min(WALK.maxPitch, this.pitch - dy * WALK.lookSensitivity));
  }
  /** advance by dt seconds (clamped to 0.05 and sub-stepped) */
  step(dtIn: number, input: WalkInput) {
    const dt = Math.min(0.05, Math.max(0, dtIn));
    if (!(dt > 1e-6)) return; // a zero-length frame (same timestamp twice) must not divide by zero below
    const sub = 4;
    for (let i = 0; i < sub; i++) this.substep(dt / sub, input);
  }
  private substep(dt: number, input: WalkInput) {
    if (input.turn) this.heading += input.turn * dt;
    const fx = Math.cos(this.heading), fy = Math.sin(this.heading);
    const rx = Math.cos(this.heading - Math.PI / 2), ry = Math.sin(this.heading - Math.PI / 2);
    let mx = fx * input.forward + rx * input.right, my = fy * input.forward + ry * input.right;
    const m = Math.hypot(mx, my);
    if (m > 1) { mx /= m; my /= m; }
    // critically damped velocity toward the wish velocity (no head-bob, no jump)
    const k = 1 - Math.exp(-12 * dt);
    this.vx += (mx * this.speed - this.vx) * k;
    this.vy += (my * this.speed - this.vy) * k;
    const target: Vec2 = [this.x + this.vx * dt, this.y + this.vy * dt];
    const q = resolve(target, WALK.radius, this.segs, this.blockers);
    // slide: drop the velocity component that was removed by the collision
    const ax = (q[0] - this.x) / dt, ay = (q[1] - this.y) / dt;
    this.vx = ax; this.vy = ay;
    this.x = q[0]; this.y = q[1];
  }
  clearance() { return clearance([this.x, this.y], this.segs); }
}
