import { clamp, ease, lerpAngle, wrap, yawOf } from './math';
import type { Border } from './border';
import type { Ground } from './worldApi';
import type { Obstacle } from './car';

export const WALK = 2.1;
export const RUN = 6.3;
const R = 0.3;

export interface WalkInput { /** Wanted direction in the world, length 0..1. */ dx: number; dz: number; run: boolean; jump: boolean }
export interface Walker {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  /** Seconds since the ground was left, for a jump that comes a moment late. */
  air: number;
  land: number;
  border: boolean;
}
export const makeWalker = (x: number, y: number, z: number, yaw: number): Walker => ({ x, y, z, yaw, vx: 0, vy: 0, vz: 0, grounded: true, air: 0, land: 0, border: false });

/** One fixed step on foot. */
export function stepWalker(w: Walker, input: WalkInput, ground: Ground, obstacles: readonly Obstacle[], border: Border | null, dt: number): void {
  const top = input.run ? RUN : WALK;
  const grip = ease(w.grounded ? (input.dx || input.dz ? 13 : 16) : 2.2, dt);
  w.vx += (input.dx * top - w.vx) * grip;
  w.vz += (input.dz * top - w.vz) * grip;
  if (input.dx || input.dz) w.yaw = wrap(lerpAngle(w.yaw, yawOf(input.dx, input.dz), ease(14, dt)));
  if (border) w.border = border.hold(w, dt);

  if (input.jump && (w.grounded || w.air < 0.1) && w.vy <= 0.5) {
    w.vy = 4.7;
    w.grounded = false;
    w.air = 1;
  }
  let x = w.x + w.vx * dt;
  let z = w.z + w.vz * dt;

  // A wall takes only the speed towards it, so one slides along.
  for (let i = 0; i < 2; i++) {
    const c = ground.collide(x, z, R, w.y);
    if (c.hit) {
      const into = w.vx * c.nx + w.vz * c.nz;
      if (into < 0) {
        w.vx -= c.nx * into;
        w.vz -= c.nz * into;
      }
      x = c.x;
      z = c.z;
    }
    for (const o of obstacles) {
      const dx = x - o.x;
      const dz = z - o.z;
      const d = Math.hypot(dx, dz) || 1e-3;
      const min = R + o.r;
      if (d >= min) continue;
      const nx = dx / d;
      const nz = dz / d;
      x += nx * Math.min(min - d, 0.12);
      z += nz * Math.min(min - d, 0.12);
      // Pushed along by a moving car instead of being run over.
      const into = (w.vx - o.vx) * nx + (w.vz - o.vz) * nz;
      if (into < 0) {
        w.vx -= nx * into;
        w.vz -= nz * into;
      }
    }
  }

  const floor = ground.groundAt(x, z, w.y + 0.5);
  const rise = floor - w.y;
  // Ground that rises faster than a stair is a wall; downhill is always free. Compared with the ground here, not with the feet,
  // so that somebody who is below the ground for some reason can still walk.
  if (w.grounded && rise > 0.55 && floor - ground.groundAt(w.x, w.z, w.y + 0.5) > 0.55) {
    w.vx = w.vz = 0;
    return;
  }
  w.x = x;
  w.z = z;
  if (w.grounded) {
    if (rise < -0.45) {
      w.grounded = false;
      w.air = 0;
      w.vy = 0;
    } else w.y += rise * ease(24, dt);
  }
  if (!w.grounded) {
    w.air += dt;
    w.vy -= 13 * dt;
    w.y += w.vy * dt;
    if (w.y <= floor && w.vy <= 0) {
      w.land = Math.max(w.land, clamp(-w.vy / 10, 0, 1));
      w.y = floor;
      w.vy = 0;
      w.air = 0;
      w.grounded = true;
    }
  }
}
