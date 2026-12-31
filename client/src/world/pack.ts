import type { Baked } from './bake';
import type { Shape } from './surface';

/** Objects with typed arrays in one binary file: header length, JSON header, then the arrays. No three.js here. */
const KINDS = { f32: Float32Array, i32: Int32Array, u32: Uint32Array, i16: Int16Array, u16: Uint16Array, i8: Int8Array, u8: Uint8Array } as const;
type Name = keyof typeof KINDS; type Arr = InstanceType<(typeof KINDS)[Name]>;
const nameOf = (a: unknown) => (Object.keys(KINDS) as Name[]).find((k) => a instanceof KINDS[k]);

/**
 * Heights in a grid: every value is written as its difference from what its three neighbours above and to the left let one expect, the
 * small bytes first and the large ones after them. Packed by gzip that is a fifth of the size. Whole numbers of 16 bits, exact.
 */
export function smoothOut(a: Int16Array, w: number): Uint8Array {
  const n = a.length, o = new Uint8Array(n * 2); for (let i = 0; i < n; i++) { const x = i % w, l = x ? a[i - 1]! : 0, t = i >= w ? a[i - w]! : 0, c = x && i >= w ? a[i - w - 1]! : 0, d = ((a[i]! - (l + t - c)) << 16) >> 16, z = ((d << 1) ^ (d >> 15)) & 65535; o[i] = z & 255; o[n + i] = z >> 8; } return o;
}
export function roughen(o: Uint8Array, w: number): Int16Array {
  const n = o.length / 2, a = new Int16Array(n); for (let i = 0; i < n; i++) { const z = o[i]! | (o[n + i]! << 8), d = (z >>> 1) ^ -(z & 1), x = i % w; a[i] = d + (x ? a[i - 1]! : 0) + (i >= w ? a[i - w]! : 0) - (x && i >= w ? a[i - w - 1]! : 0); } return a;
}
/** `grids`: arrays of heights with the length of their rows, see `smoothOut`. */
export function pack(o: unknown, grids?: ReadonlyMap<unknown, number>): Uint8Array {
  const parts: Uint8Array[] = []; let at = 0;
  const walk = (v: unknown): unknown => {
    const row = grids?.get(v); if (row) { const b = smoothOut(v as Int16Array, row), off = at; parts.push(b); at += Math.ceil(b.length / 4) * 4; return { $: 'i16', o: off, n: b.length, w: row }; }
    const n = nameOf(v); if (n) { const a = v as Arr, off = at; parts.push(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); at += Math.ceil(a.byteLength / 4) * 4; return { $: n, o: off, n: a.length }; }
    if (Array.isArray(v)) return v.map(walk); if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([, q]) => q !== undefined).map(([k, q]) => [k, walk(q)])); return v;
  };
  const head = new TextEncoder().encode(JSON.stringify(walk(o))), start = 4 + Math.ceil(head.length / 4) * 4, out = new Uint8Array(start + at); new DataView(out.buffer).setUint32(0, head.length, true); out.set(head, 4); let p = start; for (const q of parts) { out.set(q, p); p += Math.ceil(q.length / 4) * 4; } return out;
}
/** `apart`: every array gets a memory of its own, so that one can be thrown away without the others (phones). */
export function unpack<T>(b: ArrayBuffer, apart = false): T {
  const n = new DataView(b).getUint32(0, true), start = 4 + Math.ceil(n / 4) * 4;
  return JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)), (_, v: unknown) => { const q = v as { $?: Name; o: number; n: number; w?: number }; return q && typeof q === 'object' && q.$ ? q.w ? roughen(new Uint8Array(b, start + q.o, q.n), q.w) : apart ? new KINDS[q.$](b, start + q.o, q.n).slice() : new KINDS[q.$](b, start + q.o, q.n) : v; }) as T;
}
/** Ground tile as kept in a file: places in 4 mm steps from 6 m outside the corner (paint may reach over the edge); the 5 m grid is exact. */
export interface TileFile { p: Uint16Array; y0: number; ys: number; n: Int8Array; l: Uint8Array; r: Float32Array; i: Uint16Array | Uint32Array }
type Flat = { pos: Float32Array; nrm: Int8Array; lay: Uint8Array; run: Float32Array; idx: Uint32Array };
export function squeeze(m: Flat): TileFile {
  const n = m.pos.length / 3, p = new Uint16Array(n * 3); let a = 1e9, b = -1e9; for (let i = 1; i < m.pos.length; i += 3) { a = Math.min(a, m.pos[i]!); b = Math.max(b, m.pos[i]!); } const ys = Math.max(b - a, 0.01) / 65535;
  for (let i = 0; i < n * 3; i += 3) { p[i] = Math.round((m.pos[i]! + 6) * 250); p[i + 1] = Math.round((m.pos[i + 1]! - a) / ys); p[i + 2] = Math.round((m.pos[i + 2]! + 6) * 250); }
  return { p, y0: n ? a : 0, ys, n: m.nrm, l: m.lay, r: Float32Array.from(m.run, (v) => Math.round(v * 200) / 200), i: n < 65536 ? Uint16Array.from(m.idx) : m.idx };
}
export function swell(t: TileFile): Flat { const pos = new Float32Array(t.p.length); for (let i = 0; i < pos.length; i += 3) { pos[i] = t.p[i]! / 250 - 6; pos[i + 1] = t.y0 + t.p[i + 1]! * t.ys; pos[i + 2] = t.p[i + 2]! / 250 - 6; } return { pos, nrm: t.n, lay: t.l, run: t.r, idx: t.i as Uint32Array }; }
/** Short fingerprint of a text. */
export function print(s: string, h = 2166136261) { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
/** Files whose content decides the result; a change in any of them makes the prepared file stale. */
export const SOURCES = ['adapark', 'agiz', 'carsi', 'chunk', 'dikim', 'dogankent', 'entrances', 'geo', 'hamdibey', 'istek', 'sakarya', 'rampa', 'sehitlikmah', 'merdiven', 'mezarlik', 'parksira', 'isiklar', 'kavsak', 'kerbs', 'kibris', 'kit', 'layers', 'layout', 'places', 'polygons', 'sehitlik', 'stadyum', 'structures', 'surface', 'tekel', 'yollar'];
/** Which data the prepared file belongs to. */
export const dataKey = (json: string, heights: number) => `${print(json)}|${json.length}|${heights}`;
/** A plain loop: `Float32Array.from` with a function took a phone a second for the same. */
const metres = (a: Int16Array): Float32Array => { const o = new Float32Array(a.length); for (let i = 0; i < o.length; i++) o[i] = a[i]! / 100; return o; };
/** Heights are kept in centimetres; every thread then works with the same rounded values. */
export const thaw = (b: Baked, small = false): Shape => ({ grid: small ? { ...b.grid, u: 0.01 } : { ...b.grid, a: metres(b.grid.a) }, decks: b.decks, flats: b.flats, ramps: b.ramps });
