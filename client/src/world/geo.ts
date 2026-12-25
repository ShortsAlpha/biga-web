/** Plain math shared by the main thread, the worker and the tests. No three.js here. Flat arrays are x,z,x,z,... */
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Repeatable 0..1 value for a place. */
export const hash2 = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };

export function inPoly(x: number, z: number, p: ArrayLike<number>) {
  let c = false;
  for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) {
    const az = p[i + 1]!, bz = p[j + 1]!;
    if (az > z !== bz > z && x < ((p[j]! - p[i]!) * (z - az)) / (bz - az) + p[i]!) c = !c;
  }
  return c;
}
export function segDist(x: number, z: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? clamp(((x - ax) * dx + (z - az) * dz) / l, 0, 1) : 0;
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
/** Distance to the outline, negative inside. */
export function polyDist(x: number, z: number, p: ArrayLike<number>) {
  let d = Infinity;
  for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) d = Math.min(d, segDist(x, z, p[j]!, p[j + 1]!, p[i]!, p[i + 1]!));
  return inPoly(x, z, p) ? -d : d;
}
export function bbox(p: ArrayLike<number>): [number, number, number, number] {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]!); c = Math.max(c, p[i]!); b = Math.min(b, p[i + 1]!); d = Math.max(d, p[i + 1]!); }
  return [a, b, c, d];
}
export function lineLen(p: ArrayLike<number>) { let l = 0; for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!); return l; }
/** Point and unit direction s metres along a line: [x, z, dx, dz]. */
export function lineAt(p: ArrayLike<number>, s: number): [number, number, number, number] {
  for (let i = 2; i < p.length; i += 2) {
    const dx = p[i]! - p[i - 2]!, dz = p[i + 1]! - p[i - 1]!, l = Math.hypot(dx, dz);
    if (s <= l || i === p.length - 2) { const t = l ? s / l : 0; return [p[i - 2]! + dx * t, p[i - 1]! + dz * t, dx / (l || 1), dz / (l || 1)]; }
    s -= l;
  }
  return [p[0]!, p[1]!, 1, 0];
}
/** Points every `step` metres, ends included. */
export function resample(p: ArrayLike<number>, step: number): number[] {
  const L = lineLen(p), n = Math.max(1, Math.round(L / step)), o: number[] = [];
  for (let i = 0; i <= n; i++) { const q = lineAt(p, (L * i) / n); o.push(q[0], q[1]); }
  return o;
}

/** Uniform grid from place to item numbers. */
export class Grid {
  private m = new Map<number, number[]>();
  constructor(readonly c: number) {}
  add(minX: number, minZ: number, maxX: number, maxZ: number, id: number) {
    for (let i = Math.floor(minX / this.c), e = Math.floor(maxX / this.c); i <= e; i++) for (let j = Math.floor(minZ / this.c), f = Math.floor(maxZ / this.c); j <= f; j++) {
      const k = i * 100003 + j, a = this.m.get(k); if (a) a.push(id); else this.m.set(k, [id]);
    }
  }
  at(x: number, z: number): readonly number[] { return this.m.get(Math.floor(x / this.c) * 100003 + Math.floor(z / this.c)) ?? NONE; }
  near(minX: number, minZ: number, maxX: number, maxZ: number): number[] {
    const i0 = Math.floor(minX / this.c), i1 = Math.floor(maxX / this.c), j0 = Math.floor(minZ / this.c), j1 = Math.floor(maxZ / this.c);
    if (i0 === i1 && j0 === j1) return this.m.get(i0 * 100003 + j0) ?? NONE;
    const s = new Set<number>();
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = this.m.get(i * 100003 + j); if (a) for (const v of a) s.add(v); }
    return [...s];
  }
}
const NONE: number[] = [];
