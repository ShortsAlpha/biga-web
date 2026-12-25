import type { CarSpec } from '../../specs';
import { clamp } from '../../math';

const G = 9.81;

/** What a vehicle's body does on its springs. The car carries these; `stepCar` calls `sway` once per step. */
export interface Swaying {
  spec: CarSpec;
  ax: number;
  ay: number;
  leanP: number;
  leanR: number;
  heave: number;
  /** Rolled onto its outer wheels: angle to that side, 0 when all wheels stand on the road. Positive like `roll`. */
  tip: number;
  /** Speeds of the four above. */
  swing: [number, number, number, number];
}
export const still = (): Pick<Swaying, 'tip' | 'swing'> => ({ tip: 0, swing: [0, 0, 0, 0] });

/**
 * One step of the springs. `bump` is how fast the ground under the car rises or falls, m/s², and lifts the body. Soft ones
 * overshoot; when a swing has built up more side force than the wheels can hold down, the whole vehicle goes onto its outer
 * wheels. It gets heavier to tip the further it leans, so it always comes back: it should tempt, not end the ride.
 */
export function sway(c: Swaying, bump: number, dt: number): void {
  const s = c.spec;
  const w = s.spring.hz * Math.PI * 2;
  const d = 2 * s.spring.damp * w;
  const v = c.swing;
  const to = (x: number, k: 0 | 1 | 2, target: number, ww = w, dd = d) => {
    v[k] += (ww * ww * (target - x) - dd * v[k]) * dt;
    return x + v[k] * dt;
  };
  if (s.leans) {
    // Balance: the body goes to the angle at which weight and bend cancel out, inwards.
    c.leanR = to(c.leanR, 1, -clamp(Math.atan(c.ay / G) * 0.9, -0.75, 0.75));
    c.leanP = to(c.leanP, 0, clamp(c.ax * 0.008, -0.07, 0.07));
  } else {
    c.leanP = clamp(to(c.leanP, 0, c.ax * s.soft), -0.2, 0.2);
    c.leanR = clamp(to(c.leanR, 1, c.ay * s.soft * 1.15), -0.24, 0.24);
  }
  v[2] -= clamp(bump, -30, 30) * 0.35 * dt;
  c.heave = clamp(to(c.heave, 2, 0, w * 1.25, d * 1.1), -0.16, 0.12);

  if (s.leans) return;
  // The side force as the springs feel it, overshoot included.
  const pull = c.leanR / (s.soft * 1.15);
  const half = s.track / 2;
  const side = c.tip ? Math.sign(c.tip) : Math.sign(pull);
  const over = side * pull * s.cg - G * half;
  if (!c.tip && over <= 0) return;
  const up = Math.abs(c.tip);
  const inertia = s.cg * s.cg + half * half + 0.9;
  v[3] += side * ((over - Math.max(0, up - 0.13) * 75) / inertia) * dt;
  v[3] *= Math.exp(-0.9 * dt);
  c.tip += v[3] * dt;
  if (c.tip * side <= 0) {
    // Back on all wheels, with a thump.
    c.heave -= Math.min(0.05, Math.abs(v[3]) * 0.05);
    v[1] -= v[3] * 0.4;
    c.tip = 0;
    v[3] = 0;
  }
}
/** How much the middle of the vehicle rises while it stands on two wheels. */
export const lift = (s: CarSpec, tip: number) => Math.sin(Math.abs(tip)) * (s.track / 2);
