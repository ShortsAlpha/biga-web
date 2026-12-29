export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Share of the way to go in `dt` when approaching a value at `rate` per second; the same at every frame rate. */
export const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
/** -π..π */
export const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
export const lerpAngle = (a: number, b: number, t: number) => a + wrap(b - a) * t;
/** Moves by at most `step`. */
export const toward = (v: number, to: number, step: number) => (Math.abs(to - v) <= step ? to : v + Math.sign(to - v) * step);
/** Yaw 0 looks along -z and grows counter-clockwise, as three.js `rotation.y` does. */
export const yawOf = (dx: number, dz: number) => Math.atan2(-dx, -dz);

/** mulberry32: the same numbers in every browser. */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = <T>(rnd: () => number, list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;

/** Point and direction at distance `s` along a line x,z,x,z,... */
export function along(p: ArrayLike<number>, s: number, out: { x: number; z: number; dx: number; dz: number }): boolean {
  for (let i = 0; i + 3 < p.length; i += 2) {
    const dx = p[i + 2]! - p[i]!;
    const dz = p[i + 3]! - p[i + 1]!;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) continue;
    if (s <= len || i + 5 >= p.length) {
      const t = Math.min(1, s / len);
      out.x = p[i]! + dx * t;
      out.z = p[i + 1]! + dz * t;
      out.dx = dx / len;
      out.dz = dz / len;
      return s <= len;
    }
    s -= len;
  }
  return false;
}
export function lengthOf(p: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i + 3 < p.length; i += 2) s += Math.hypot(p[i + 2]! - p[i]!, p[i + 3]! - p[i + 1]!);
  return s;
}
export function inside(p: ArrayLike<number>, x: number, z: number): boolean {
  let odd = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const zi = p[i + 1]!;
    const zj = p[j + 1]!;
    if (zi > z !== zj > z && x < ((p[j]! - p[i]!) * (z - zi)) / (zj - zi) + p[i]!) odd = !odd;
  }
  return odd;
}
/** The same for work beside the game: one piece, then the next picture first. A page nobody sees draws none and must not wait for one. */
export function besides(ms = 10): () => Promise<void> | undefined {
  let since = performance.now();
  return () => {
    if (performance.now() - since < ms) return undefined;
    return new Promise((done) => {
      const go = () => {
        clearTimeout(late);
        since = performance.now();
        done();
      };
      const late = setTimeout(go, 150);
      requestAnimationFrame(() => setTimeout(go));
    });
  };
}
/** Runs something that yields between its steps, with a pause whenever `tick` wants one. */
export async function inSteps<T>(work: Generator<void, T>, tick: () => Promise<void> | undefined): Promise<T> {
  for (;;) {
    const r = work.next();
    if (r.done) return r.value;
    await tick();
  }
}
/** Lets the browser breathe: long preparations run in slices. */
export function slicer(ms = 8): () => Promise<void> | undefined {
  let since = performance.now();
  return () => {
    if (performance.now() - since < ms) return undefined;
    return new Promise((done) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => {
        ch.port1.close();
        since = performance.now();
        done();
      };
      ch.port2.postMessage(0);
    });
  };
}
