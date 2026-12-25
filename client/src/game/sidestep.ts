import { clamp } from './math';

export interface Threat { x: number; z: number; vx: number; vz: number; r: number }

/**
 * Somebody on foot who makes way. The direction is decided once and kept until everything has gone by; then he walks back. Without that
 * memory he would jump aside and back in every frame while a car passes.
 */
export interface Step {
  /** Metres he is away from his way, all in all. */
  x: number;
  z: number;
  /** Direction he has decided for. */
  nx: number;
  nz: number;
  /** Metres gone that way, speed, and how far he wants to go. */
  o: number;
  s: number;
  want: number;
  /** What is left of an earlier sidestep in another direction. */
  lx: number;
  lz: number;
  /** Seconds he still waits before he goes back. */
  hold: number;
  /** Runs from a car, not only makes room. */
  car: boolean;
}

/** Is a place closed to somebody who stands at (x, z)? Whoever leans on a wall already may still walk along it. */
export function walls(x: number, z: number, collide: (x: number, z: number) => { x: number; z: number; hit: boolean }): (px: number, pz: number) => boolean {
  let deep = -1;
  const into = (px: number, pz: number) => {
    const c = collide(px, pz);
    return c.hit ? Math.hypot(c.x - px, c.z - pz) : 0;
  };
  return (px, pz) => {
    if (deep < 0) deep = into(x, z);
    return into(px, pz) > deep + 0.03;
  };
}

/** Seconds ahead in which a car matters, and the metres kept from it. */
const SOON = 2.4;
const ROOM = 0.75;

/** `x`, `z`, `vx`, `vz`: where he would be without all this. Returns null when nothing is the matter. `blocked`: a wall is there. */
export function sidestep(s: Step | null, x: number, z: number, vx: number, vz: number, dt: number, threats: readonly Threat[], blocked: (x: number, z: number) => boolean): Step | null {
  for (const t of threats) {
    const rx = x - t.x;
    const rz = z - t.z;
    const v = Math.hypot(t.vx, t.vz);
    if (Math.abs(rx) > 45 || Math.abs(rz) > 45) continue;
    if (v < 0.8) {
      // It stands there: go round it, seen along his own way; he stays aside until he is past.
      const w = Math.hypot(vx, vz);
      const room = t.r + 0.4;
      const px = rx + (s?.x ?? 0);
      const pz = rz + (s?.z ?? 0);
      const along = w > 0.1 ? -(rx * vx + rz * vz) / w : 0;
      const reach = room + (w > 0.1 ? 0.7 : 0);
      if (Math.min(Math.hypot(rx, rz), Math.hypot(px, pz)) > reach || (w > 0.1 && along < -room)) continue;
      if (!s) {
        const side = w > 0.1 ? (rx * -vz + rz * vx) / w : 0;
        const g = side < 0 ? -1 : 1;
        const d = Math.hypot(rx, rz);
        let [nx, nz] = w > 0.1 ? [(-vz / w) * g, (vx / w) * g] : d > 0.05 ? [rx / d, rz / d] : [1, 0];
        if (blocked(x + nx * 0.6, z + nz * 0.6) && !blocked(x - nx * 0.6, z - nz * 0.6)) (nx = -nx), (nz = -nz);
        s = { x: 0, z: 0, nx, nz, o: 0, s: 0, want: 0, lx: 0, lz: 0, hold: 0, car: false };
      }
      const q = rx * s.nx + rz * s.nz;
      const need = Math.min(room - q, room * 2);
      if (need > s.want) s.want = need;
      if (need > 0) s.hold = Math.max(s.hold, 0.5);
      continue;
    }
    const ux = t.vx / v;
    const uz = t.vz / v;
    const along = rx * ux + rz * uz;
    // Gone by, or not here for some time yet.
    if (along < -t.r - 1.2 || along > Math.max(6, v * SOON)) continue;
    const room = t.r + ROOM;
    // Where he will be when it comes past.
    const soon = Math.max(0, along) / v;
    const lat = (rx + vx * soon) * -uz + (rz + vz * soon) * ux;
    const now = rx * -uz + rz * ux;
    if (Math.abs(lat) >= room && Math.abs(now) >= room) continue;
    // Only made room so far, or the last car came from another side: this one decides anew.
    if (!s || Math.abs(s.nx * -uz + s.nz * ux) < 0.3) {
      const at = Math.abs(lat) < room ? lat : now;
      const g = at < 0 ? -1 : 1;
      let [nx, nz] = [-uz * g, ux * g];
      const far = room - Math.abs(at) + 0.2;
      if (blocked(x + nx * far, z + nz * far) && !blocked(x - nx * (far + 2 * Math.abs(at)), z - nz * (far + 2 * Math.abs(at)))) (nx = -nx), (nz = -nz);
      s = { x: s?.x ?? 0, z: s?.z ?? 0, nx, nz, o: 0, s: 0, want: 0, lx: s?.x ?? 0, lz: s?.z ?? 0, hold: 0, car: true };
    }
    s.car = true;
    const cos = s.nx * -uz + s.nz * ux;
    // He keeps to his direction even if the car turns; only the distance is made longer.
    if (Math.abs(cos) > 0.3) {
      const g = Math.sign(cos);
      const need = Math.max(room - lat * g, room - now * g) / Math.abs(cos);
      if (need > s.want) s.want = Math.min(need, room * 2 + 0.5);
    }
    s.hold = Math.max(s.hold, 1.1);
  }
  if (!s) return null;
  s.hold -= dt;
  const back = s.hold <= 0;
  const goal = back ? 0 : s.want;
  const top = s.car ? 3.6 : 1.3;
  const wish = back ? Math.max(-1, -s.o * 2.2 - 0.12) : clamp((goal - s.o) * 5, 0, top);
  s.s += clamp(wish - s.s, -5 * dt, 14 * dt);
  const o = Math.max(0, s.o + s.s * dt);
  // Against a wall he stays where he is.
  if (o > s.o && blocked(x + s.nx * o, z + s.nz * o)) (s.s = 0), (s.want = s.o);
  else s.o = o;
  const k = Math.exp(-1.2 * dt);
  s.lx *= k;
  s.lz *= k;
  s.x = s.nx * s.o + s.lx;
  s.z = s.nz * s.o + s.lz;
  if (back) {
    s.want = s.o;
    if (Math.hypot(s.x, s.z) < 0.02) return null;
  }
  return s;
}
