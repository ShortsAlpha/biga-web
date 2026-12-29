import type { WorldData } from '@shared/world';
import { pack, unpack } from '../world/pack';
import { Border, heart, playArea } from './border';
import { buildLines, type Line } from './lines';
import { buildTraffic, newPlan, trafficFor, type Loop } from './traffic';

/** The traffic as the build has worked it out once (world/tools/hazirla.mjs): the same for everybody, and seconds of work. */

/** Steps between two samples instead of places: 2 mm, 1 ms and 2 mm/s are finer than anybody sees. */
type Steps = Int16Array | Uint16Array | Int32Array;
type Flat = Omit<Loop, 't' | 'x' | 'z' | 'v'> & { at: [number, number]; t: Steps; x: Steps; z: Steps; v: Steps };
interface TrafficFile { loops: Flat[]; own: number; lines: Line[] }
export interface Traffic { loops: Loop[]; lines: { loops: Loop[]; lines: Line[] } }
const FINE = 500;
const MS = 1000;

export function flatten({ last: _, ...l }: Loop): Flat {
  /** Two bytes a number, four where one of them is too long (a car that waits for minutes, a long straight). */
  const small = (q: number[]): Steps => {
    const [low, high] = [Math.min(...q), Math.max(...q)];
    return low >= 0 && high < 65536 ? Uint16Array.from(q) : low >= -32768 && high < 32768 ? Int16Array.from(q) : Int32Array.from(q);
  };
  const steps = (from: Float32Array, scale: number, first: number) => {
    let was = Math.round(first * scale);
    return small(Array.from(from, (v) => {
      const now = Math.round(v * scale);
      const step = now - was;
      was = now;
      return step;
    }));
  };
  return { ...l, t: steps(l.t, MS, 0), x: steps(l.x, FINE, l.x[0]!), z: steps(l.z, FINE, l.z[0]!), v: small(Array.from(l.v, (v) => Math.round(v * FINE))), at: [l.x[0]!, l.z[0]!] };
}
export function unfold({ at, ...f }: Flat): Loop {
  const add = (a: ArrayLike<number>, scale: number, first: number) => {
    const out = new Float32Array(a.length);
    let q = Math.round(first * scale);
    for (let i = 0; i < a.length; i++) out[i] = (q += a[i]!) / scale;
    return out;
  };
  const t = add(f.t, MS, 0);
  t[t.length - 1] = f.period;
  return { ...f, t, x: add(f.x, FINE, at[0]), z: add(f.z, FINE, at[1]), v: Float32Array.from(f.v, (q) => q / FINE) };
}

/** Runs in the build. `stride`: numbers per piece of furniture in the prepared ground (STRIDE in world/layout.ts). */
export async function bakeTraffic(json: string, ground: ArrayBuffer, stride: number): Promise<Uint8Array> {
  const data = JSON.parse(json) as WorldData;
  const border = new Border(playArea(data));
  const allowed = (x: number, z: number) => border.contains(x, z, 3);
  const posts = unpack<{ layout: { items: { duraklevha?: Float32Array } } }>(ground).layout.items.duraklevha ?? new Float32Array(0);
  const signs = Array.from({ length: posts.length / stride }, (_, i) => ({ x: posts[i * stride]!, z: posts[i * stride + 2]! }));
  // The lines first: everybody else keeps out of their way at the lights.
  const plan = newPlan(data);
  const lines = buildLines(data, allowed, signs, plan);
  const loops = await buildTraffic(data, trafficFor(data), heart(data), allowed, () => undefined, plan);
  return pack({ loops: [...lines.loops, ...loops].map(flatten), own: lines.loops.length, lines: lines.lines } satisfies TrafficFile);
}

/** Null when there is no such file: then the worker does the work, as while developing. */
export async function readTraffic(url: string, pauses: readonly number[] = [600, 1800]): Promise<Traffic | null> {
  // Without it the cars here are others than everybody else's, so it is worth asking again.
  for (let i = 0; ; i++) {
    const t = await readOnce(url, i > 0);
    if (t || i >= pauses.length) return t;
    await new Promise((go) => setTimeout(go, pauses[i]));
  }
}
async function readOnce(url: string, again: boolean): Promise<Traffic | null> {
  try {
    const r = await fetch(url, again ? { cache: 'reload' } : {});
    if (!r.ok || !r.body || /html/.test(r.headers.get('content-type') ?? '')) throw new Error(`${r.status} ${url}`);
    const f = unpack<TrafficFile>(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const all = f.loops.map(unfold);
    return { loops: all.slice(f.own), lines: { loops: all.slice(0, f.own), lines: f.lines } };
  } catch (e) {
    console.warn('Hazır trafik dosyası okunamadı', e);
    return null;
  }
}
