import type { Building } from '@shared/world';
import { OPEN } from './open';
import type { Front, P2, Room, Side, Solid } from './types';

const inside = (p: ArrayLike<number>, x: number, z: number) => { let c = false; for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) if (p[i + 1]! > z !== p[j + 1]! > z && x < ((p[j]! - p[i]!) * (z - p[i + 1]!)) / (p[j + 1]! - p[i + 1]!) + p[i]!) c = !c; return c; };
export { inside };

/** Side `e` of an outline in the order of the contract: u from its first corner, d outwards (`out` 1) or inwards (-1). */
export function sideOf(p: ArrayLike<number>, e: number, out: 1 | -1): Side {
  const n = p.length / 2, j = (e + 1) % n, ax = p[e * 2]!, az = p[e * 2 + 1]!, dx = p[j * 2]! - ax, dz = p[j * 2 + 1]! - az, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, nx = -uz * out, nz = ux * out;
  return { len, yaw: Math.atan2(-nx, -nz), u0: 0, u1: len, at: (u, d) => [ax + ux * u + nx * d, az + uz * u + nz * d] };
}

interface Zone { p: number[]; a: number; gx: number; gz: number }
/** The shape of one shop for feet and camera. */
export class Shell {
  readonly zones: Zone[]; readonly solids: Solid[] = []; readonly box: [number, number, number, number];
  /** Floor at the main door, ceiling, and the top of the ground storey as buildings/ computes it. */
  readonly y: number; readonly ceil: number; readonly top: number;
  constructor(readonly room: Room, readonly building: Building, heightAt: (x: number, z: number) => number) {
    const o = OPEN[building.id]!, p = building.p, n = p.length / 2, f = building.front[0] ?? o.ground[0]!;
    this.top = (heightAt(p[f * 2]!, p[f * 2 + 1]!) + heightAt(p[((f + 1) % n) * 2]!, p[((f + 1) % n) * 2 + 1]!)) / 2 + o.top;
    this.zones = room.floors.map((q) => {
      if ('flat' in q) return { p: q.p, a: Math.max(...q.flat.map(([x, z]) => heightAt(x, z))) + 0.04, gx: 0, gz: 0 };
      const [[ax, az], [bx, bz]] = q.ramp, ya = heightAt(ax, az) + 0.045, yb = heightAt(bx, bz) + 0.045, l = (bx - ax) ** 2 + (bz - az) ** 2, k = (yb - ya) / l;
      return { p: q.p, a: ya - ((ax * (bx - ax) + az * (bz - az)) * k), gx: (bx - ax) * k, gz: (bz - az) * k };
    });
    const b = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i += 2) { b[0] = Math.min(b[0]!, p[i]!); b[1] = Math.min(b[1]!, p[i + 1]!); b[2] = Math.max(b[2]!, p[i]!); b[3] = Math.max(b[3]!, p[i + 1]!); } this.box = b as [number, number, number, number];
    const door = room.fronts[0]!, bay = door.bays.find((q) => q.kind === 'kapi')!, side = sideOf(p, door.edge, -1), [x, z] = side.at((bay.s0 + bay.s1) / 2, 0.3);
    this.y = this.floor(x, z) ?? heightAt(x, z); this.ceil = Math.min(this.y + room.ceil, this.top - 0.12);
    this.walls();
  }
  /** Height of the floor, or null outside. */
  floor(x: number, z: number): number | null {
    if (x < this.box[0] || x > this.box[2] || z < this.box[1] || z > this.box[3]) return null;
    for (const q of this.zones) if (inside(q.p, x, z)) return q.a + q.gx * x + q.gz * z;
    return null;
  }
  /** Same, for furniture that may stand a finger outside the zones. */
  near(x: number, z: number): number {
    const y = this.floor(x, z); if (y !== null) return y;
    for (let r = 0.1; r < 1; r += 0.15) for (let a = 0; a < 6.28; a += 0.785) { const q = this.floor(x + Math.cos(a) * r, z + Math.sin(a) * r); if (q !== null) return q; } return this.y;
  }
  contains(x: number, z: number, m = 0): boolean { return inside(this.room.p, x, z) || (m > 0 && this.floor(x, z) !== null); }

  /** A wall from a to b, `t` thick towards the street. */
  private slab(a: P2, b: P2, nx: number, nz: number, t: number, y0: number, y1: number, walk = true) { this.solids.push({ p: [a[0], a[1], b[0], b[1], b[0] + nx * t, b[1] + nz * t, a[0] + nx * t, a[1] + nz * t], y0, y1, cam: true, walk }); }
  private walls() {
    const { room, building } = this, p = room.p, n = p.length / 2, y0 = this.y - 0.8, used = new Set<number>();
    const fronts: [Front, Side][] = room.fronts.map((f) => [f, sideOf(building.p, f.edge, 1)]);
    for (let e = 0; e < n; e++) { // walls of the room; where a front runs along, the front's own bays take over
      const s = sideOf(p, e, 1), m = s.at(s.len / 2, 0), [ox, oz] = [s.at(0, 1)[0] - s.at(0, 0)[0], s.at(0, 1)[1] - s.at(0, 0)[1]];
      const front = fronts.find(([f, q]) => { const a = q.at(0, 0), b = q.at(0, 1), d = (m[0] - a[0]) * (b[0] - a[0]) + (m[1] - a[1]) * (b[1] - a[1]); return !used.has(f.edge) && Math.abs(d) < 0.45 && (b[0] - a[0]) * ox + (b[1] - a[1]) * oz > 0.9; });
      if (!front) { this.slab(s.at(0, 0), s.at(s.len, 0), ox, oz, 0.1, y0, this.ceil); continue; }
      used.add(front[0].edge); const [f, q] = front, nx = q.at(0, 1)[0] - q.at(0, 0)[0], nz = q.at(0, 1)[1] - q.at(0, 0)[1];
      for (const b of f.bays) if (b.kind === 'kapi') this.slab(q.at(b.s0, -0.12), q.at(b.s1, -0.12), nx, nz, 0.12, this.y + f.head, this.ceil, false); else this.slab(q.at(b.s0, -0.12), q.at(b.s1, -0.12), nx, nz, 0.12, y0, this.ceil);
    }
    // Outer walls of the part of the ground floor that is not the shop's
    for (let e = 0; e < building.p.length / 2; e++) if (!OPEN[building.id]!.ground.includes(e)) { const s = sideOf(building.p, e, -1), a = s.at(0, 0), b = s.at(0, 1); this.slab(a, s.at(s.len, 0), b[0] - a[0], b[1] - a[1], 0.08, y0, this.ceil); }
    // The rest of the building stays one block: the storeys above
    const rest = building.p; this.solids.push({ p: rest, y0: this.ceil + 0.02, y1: this.top - OPEN[building.id]!.top + building.h + 0.6, cam: true, walk: true });
  }
  /** Something solid inside: outline and height over the floor there. */
  add(p: number[], h: number, cam = false) { let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += (p[i]! * 2) / p.length; z += (p[i + 1]! * 2) / p.length; } const y = this.near(x, z); this.solids.push({ p, y0: y - 0.5, y1: y + h, cam, walk: true }); }
}

/** Share of the way from `a` to `b` that is free, for the camera: walls, lintels, floor and the crowd below the ceiling. */
export function clearance(shells: readonly Shell[], a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz); if (L < 1e-4) return 1; let t = 1;
  for (const s of shells) {
    const m = 0.3; if (Math.max(a.x, b.x) < s.box[0] - m || Math.min(a.x, b.x) > s.box[2] + m || Math.max(a.z, b.z) < s.box[1] - m || Math.min(a.z, b.z) > s.box[3] + m) continue;
    for (const q of s.solids) {
      if (!q.cam) continue; const p = q.p;
      for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) {
        const ex = p[i]! - p[j]!, ez = p[i + 1]! - p[j + 1]!, d = dx * ez - dz * ex; if (Math.abs(d) < 1e-9) continue;
        const wx = p[j]! - a.x, wz = p[j + 1]! - a.z, u = (wx * ez - wz * ex) / d, v = (wx * dz - wz * dx) / d; if (u < 0 || u >= t || v < 0 || v > 1) continue; const y = a.y + dy * u; if (y > q.y0 && y < q.y1) t = u;
      }
    }
    const roof = Math.min(s.ceil - 0.12, s.y + s.room.camera); // only for somebody whose head is inside
    if (s.contains(a.x, a.z, 1)) { if (dy > 0 && b.y > roof) t = Math.min(t, Math.max(0, (roof - a.y) / dy)); const f = s.near(a.x, a.z) + 0.15; if (dy < 0 && b.y < f) t = Math.min(t, Math.max(0, (f - a.y) / dy)); }
  }
  return t >= 1 ? 1 : Math.max(0, t - 0.12 / L);
}
