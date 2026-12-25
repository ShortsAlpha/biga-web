import type { WorldData } from '@shared/world';
import { clamp, inside } from './math';

/** The polygon in which one may play, x,z,...; the world's rectangle if the data has none. */
export function playArea(data: WorldData): number[] {
  const p = (data.meta as { play?: number[] }).play;
  if (p && p.length >= 6) return p;
  const b = data.meta.bounds;
  return [b.minX, b.minZ, b.minX, b.maxZ, b.maxX, b.maxZ, b.maxX, b.minZ];
}

/** Centre of the most detailed quarter, wherever the data puts it. */
export function heart(data: WorldData): { x: number; z: number } {
  let x = 0;
  let z = 0;
  let n = 0;
  for (const b of data.buildings) if (b.zone === 'carsi') (x += b.p[0]!), (z += b.p[1]!), n++;
  if (n) return { x: x / n, z: z / n };
  const s = data.spawns[0];
  const b = data.meta.bounds;
  return s ? { x: s.x, z: s.z } : { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 };
}

/** Deceleration at the border, m/s²: like lifting off and braking a little. */
const EASE = 5.5;
/** The most it ever takes, when somebody turns towards the edge at the last moment; the rest happens outside. */
const HARD = 14;
/** How fast one is brought back in from outside, m/s. */
const CARRY = 2.5;

/**
 * The end of the town without a wall. The closer to the border, the less speed is left towards it; speed along it or back
 * stays as it is. Whoever got outside is carried back in.
 */
export class Border {
  /** Share of the engine's pull that is left; it fades when the nose points out near the edge, so that nobody drives against it. */
  pull = 1;
  constructor(readonly area: number[]) {}

  /** Distance to the border, negative outside, and the direction that leads inside. */
  at(x: number, z: number, out = { d: 0, nx: 0, nz: 0 }): { d: number; nx: number; nz: number } {
    const p = this.area;
    let best = Infinity;
    let qx = 0;
    let qz = 0;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const ax = p[j]!;
      const az = p[j + 1]!;
      const dx = p[i]! - ax;
      const dz = p[i + 1]! - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const cx = ax + dx * t;
      const cz = az + dz * t;
      const d = (x - cx) ** 2 + (z - cz) ** 2;
      if (d < best) (best = d), (qx = cx), (qz = cz);
    }
    const d = Math.sqrt(best);
    const sign = inside(p, x, z) ? 1 : -1;
    out.d = d * sign;
    out.nx = d > 1e-4 ? ((x - qx) / d) * sign : 0;
    out.nz = d > 1e-4 ? ((z - qz) / d) * sign : 0;
    return out;
  }
  contains = (x: number, z: number, margin = 0) => this.at(x, z).d > margin;

  /** Metres to the border in a direction of length 1, Infinity if there is none within `far`. */
  ahead(x: number, z: number, dx: number, dz: number, far: number): number {
    const p = this.area;
    let best = Infinity;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const ex = p[i]! - p[j]!;
      const ez = p[i + 1]! - p[j + 1]!;
      const det = dx * ez - dz * ex;
      if (Math.abs(det) < 1e-9) continue;
      const wx = p[j]! - x;
      const wz = p[j + 1]! - z;
      const s = (wx * ez - wz * ex) / det;
      const t = (wx * dz - wz * dx) / det;
      if (s >= 0 && s < best && s <= far && t >= 0 && t <= 1) best = s;
    }
    return best;
  }

  /** Works on anything that moves; true while the border is felt. `w` lets a car's nose come round, so that it drives on along the edge. */
  hold(o: { x: number; z: number; vx: number; vz: number; yaw: number; w?: number }, dt: number): boolean {
    const v = Math.hypot(o.vx, o.vz);
    let felt = false;
    this.pull = 1;
    // On the way out: as much braking as it takes to stand a metre before the line, whichever edge that is.
    if (v > 0.2) {
      const s = this.ahead(o.x, o.z, o.vx / v, o.vz / v, (v * v) / (2 * EASE) + 1);
      if (s < Infinity && inside(this.area, o.x, o.z)) {
        const need = (v * v) / (2 * Math.max(0.05, s - 1));
        if (need > EASE) {
          const k = Math.max(0, 1 - (Math.min(need, HARD) * dt) / v);
          o.vx *= k;
          o.vz *= k;
          felt = true;
        }
      }
    }
    const b = this.at(o.x, o.z, near);
    if (felt || b.d < 12) {
      const nose = Math.sin(o.yaw) * b.nx + Math.cos(o.yaw) * b.nz;
      this.pull = clamp(1 - nose * (felt ? 1 : 1 - b.d / 12), 0.12, 1);
    }
    if (b.d > 12) return felt;
    const out = -(o.vx * b.nx + o.vz * b.nz);
    if (b.d < 1 && out > 0) {
      const take = Math.min(out, HARD * dt);
      o.vx += b.nx * take;
      o.vz += b.nz * take;
    }
    if (b.d < 0) {
      // Carried rather than pushed: a parked car's tyres would hold against any small force.
      o.x += b.nx * CARRY * dt;
      o.z += b.nz * CARRY * dt;
    }
    if (o.w !== undefined) {
      // The nose points out: turn it to the side it already leans to, only while the car is moving.
      const fx = -Math.sin(o.yaw);
      const fz = -Math.cos(o.yaw);
      if (-(fx * b.nx + fz * b.nz) > -0.1 && v > 0.3) {
        // Turning left (positive) moves the nose by (fz, -fx).
        const side = fz * b.nx - fx * b.nz >= 0 ? 1 : -1;
        o.w += side * Math.min(1, v / 3) * 2.4 * dt;
      }
    }
    return felt || b.d < 6;
  }
}
const near = { d: 0, nx: 0, nz: 0 };
