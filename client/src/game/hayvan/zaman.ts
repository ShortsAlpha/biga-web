import { lerpAngle, random, smooth, yawOf } from '../math';
import type { Is } from './durus';
import type { Walker } from './yerler';

/** Where an animal is and what it does at a moment of the server's clock: the same on every screen, nothing goes over the net. */
export interface Now {
  x: number; y: number; z: number; yaw: number;
  is: Is;
  /** Seconds since this began, metres gone on this way, pace. */
  t: number; way: number; v: number;
  step: number;
}
export const nowhere = (): Now => ({ x: 0, y: 0, z: 0, yaw: 0, is: 'dur', t: 0, way: 0, v: 0, step: 0 });

/** Seconds to get going and to stop again. */
const RAMP = 0.7;
export const hopLength = (len: number, v: number) => len / v + RAMP;
/** Metres gone after `t` seconds of a way of `len` metres, and the pace at that moment. */
export function gone(t: number, len: number, v: number): [number, number] {
  const T = hopLength(len, v);
  if (t <= 0) return [0, 0];
  if (t >= T) return [len, 0];
  if (t < RAMP) return [(v * t * t) / (2 * RAMP), (v * t) / RAMP];
  if (t > T - RAMP) { const q = T - t; return [len - (v * q * q) / (2 * RAMP), (v * q) / RAMP]; }
  return [v * (t - RAMP / 2), v];
}
/** Seconds in which one thing goes over into the next; lying down and getting up take longer. */
const LOW = new Set<Is>(['uyu', 'yan', 'yat', 'top']);
export const change = (a: Is, b: Is) => (a === b ? 0.01 : LOW.has(a) !== LOW.has(b) ? 1.3 : 0.7);

export function at(w: Walker, seconds: number, o: Now, dark = false): Now {
  let t = (((seconds + w.shift) % w.total) + w.total) % w.total;
  let i = 0;
  while (i < w.steps.length - 1 && t >= w.steps[i]!.dur) t -= w.steps[i++]!.dur;
  const s = w.steps[i]!;
  const before = w.steps[(i + w.steps.length - 1) % w.steps.length]!;
  const [a, b] = [w.spots[s.from]!, w.spots[s.to]!];
  o.step = i;
  o.is = s.is;
  o.t = t;
  if (s.v > 0) {
    const [d, v] = gone(t, s.len, s.v);
    const f = s.len > 0 ? d / s.len : 0;
    o.x = a.x + (b.x - a.x) * f;
    o.y = a.y + (b.y - a.y) * f;
    o.z = a.z + (b.z - a.z) * f;
    o.way = d;
    o.v = v;
    const go = yawOf(b.x - a.x, b.z - a.z);
    // It turns while it gets going, and into its place while it stops.
    o.yaw = lerpAngle(lerpAngle(a.yaw, go, smooth(-0.1, 0.9, t)), b.yaw, smooth(s.dur - 0.8, s.dur, t));
  } else {
    o.x = a.x;
    o.y = a.y;
    o.z = a.z;
    o.yaw = a.yaw;
    o.way = before.v > 0 ? before.len : 0;
    o.v = 0;
    if (dark && w.cins === 'kopek' && (s.is === 'otur' || s.is === 'dur')) call(w, seconds, o);
  }
  return o;
}

/** Now and then at night a dog that is awake barks, and rarely one howls; which one and when follows from the clock as well. */
const EVERY = 41;
function call(w: Walker, seconds: number, o: Now): void {
  const k = Math.floor((seconds + w.shift) / EVERY);
  const q = seconds + w.shift - k * EVERY;
  const luck = random(Math.imul(k, 2654435761) ^ w.id)();
  const [is, long] = luck < 0.42 ? (['havla', 3.3] as const) : luck < 0.47 ? (['ulu', 5.2] as const) : (['dur', 0] as const);
  if (q < long && o.t > q + 0.5) (o.is = is), (o.t = q);
}
