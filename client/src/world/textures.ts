import { clamp, rng, smooth } from './geo';

/** Generated ground materials, all tileable. Colour in rgb (sRGB) and height in alpha; the second set holds the slopes. */
export const TILE = 512;
/** Order of the tiles and the metres each one covers. */
export const TILES = ['asphalt', 'blocks', 'slabs', 'concrete', 'grass', 'soil', 'stone', 'setts'] as const;
export const TILE_M = [2.6, 2, 2.4, 5, 2.2, 3, 3.2, 1.6];
export interface Tiles { color: Uint8Array; slope: Uint8Array }

type Px = (x: number, y: number) => [number, number, number, number]; // r,g,b 0..255 and height 0..1
const N = TILE;

function noise(seed: number, cells: number) { // value noise that wraps
  const r = rng(seed), v = new Float32Array(cells * cells); for (let i = 0; i < v.length; i++) v[i] = r();
  const i0 = new Int32Array(N), i1 = new Int32Array(N), f = new Float32Array(N), o = new Float32Array(N * N); for (let x = 0; x < N; x++) { const q = (x / N) * cells, i = Math.floor(q), u = q - i; i0[x] = i; i1[x] = (i + 1) % cells; f[x] = u * u * (3 - 2 * u); }
  for (let y = 0; y < N; y++) { const a = i0[y]! * cells, b = i1[y]! * cells, w = f[y]!; for (let x = 0; x < N; x++) { const p = i0[x]!, q = i1[x]!, u = f[x]!, s = v[a + p]!, t = v[b + p]!; const e = s + (v[a + q]! - s) * u; o[y * N + x] = e + (t + (v[b + q]! - t) * u - e) * w; } }
  return o;
}
/** Reads a picture made on first use; coordinates wrap. */
const lazy = (make: () => Float32Array) => { let a: Float32Array | null = null; return (x: number, y: number) => { a ??= make(); return a[(y & (N - 1)) * N + (x & (N - 1))]!; }; };
const fbm = (seed: number, c: number, o: number) => lazy(() => { const s = new Float32Array(N * N); let a = 0.5, t = 0; for (let k = 0; k < o; k++) { const n = noise(seed + k * 17, c << k); for (let i = 0; i < s.length; i++) s[i]! += n[i]! * a; t += a; a *= 0.55; } for (let i = 0; i < s.length; i++) s[i]! /= t; return s; });
const grey = (v: number, warm = 0): [number, number, number] => [v + warm, v, v - warm];
const h2 = (a: number, b: number, s = 0) => { const v = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };

/** Rectangular blocks in running bond: distance to the joint (0..1 ramp) and two values per block. */
function bond(x: number, y: number, cols: number, rows: number, joint: number, shift = 0.5) {
  const ch = N / rows, cw = N / cols, j = Math.floor(y / ch), ox = (((j % 2) + 2) % 2) * cw * shift, i = Math.floor((x + ox) / cw), u = x + ox - i * cw, v = y - j * ch, a = ((i % cols) + cols) % cols, b = ((j % rows) + rows) % rows;
  return { e: clamp(Math.min(u, cw - u, v, ch - v) / joint, 0, 1), id: h2(a, b), id2: h2(b, a, 3) };
}

function painters(): Px[] {
  const fine = fbm(1, 128, 2), mid = fbm(2, 16, 4), big = fbm(3, 4, 4), spots = fbm(4, 64, 2), grain = lazy(() => noise(5, 256)), dust = lazy(() => noise(9, 512)), veins = fbm(6, 6, 3), blades = fbm(7, 96, 2), specks = lazy(() => noise(8, 200));
  const asphalt: Px = (x, y) => { const g = grain(x, y), f = fine(x, y), b = big(x, y), crack = smooth(0.012, 0, Math.abs(veins(x, y) - 0.5)) * smooth(0.5, 0.62, mid(x, y)); const v = 112 + (f - 0.5) * 9 + (dust(x, y) - 0.5) * 17 + (g - 0.5) * 6 + (b - 0.5) * 16 - crack * 22; return [...grey(v, 1.5), clamp(0.5 + (dust(x, y) - 0.5) * 0.28 + (f - 0.5) * 0.1 - crack * 0.35, 0, 1)]; };
  const blocks: Px = (x, y) => { const q = bond(x, y, 10, 20, 3.2), f = fine(x, y), v = (150 + (q.id - 0.5) * 26 + (f - 0.5) * 22 + (grain(x, y) - 0.5) * 16 + (mid(x, y) - 0.5) * 26) * (0.56 + 0.44 * q.e); return [...grey(v, 2 + q.id2 * 2), q.e * 0.8 + f * 0.2]; };
  const slabs: Px = (x, y) => { const q = bond(x, y, 6, 6, 2.6, 0), f = fine(x, y), v = (161 + (q.id - 0.5) * 16 + (f - 0.5) * 24 + (mid(x, y) - 0.5) * 34) * (0.62 + 0.38 * q.e); return [v + 3, v, v - 5, q.e * 0.8 + f * 0.2]; };
  const concrete: Px = (x, y) => { const f = fine(x, y), v = 166 + (f - 0.5) * 18 + (mid(x, y) - 0.5) * 28 + (big(x, y) - 0.5) * 34; return [v + 4, v, v - 9, clamp(0.5 + (f - 0.5) * 0.4 + (mid(x, y) - 0.5) * 0.3, 0, 1)]; };
  const grass: Px = (x, y) => { const b = mid(x, y), v = 0.45 + (blades(x, y) - 0.5) * 0.9 + (specks(x, y) - 0.5) * 0.5 + (b - 0.5) * 0.4; return [60 + v * 62 + b * 26, 78 + v * 76, 34 + v * 30, clamp(v, 0, 1)]; };
  const soil: Px = (x, y) => { const f = fine(x, y), st = smooth(0.66, 0.74, spots(x, y)), v = 128 + (f - 0.5) * 46 + (mid(x, y) - 0.5) * 46 + st * 34; return [v + 14 - st * 8, v - 2, v - 26 + st * 14, clamp(0.35 + (f - 0.5) * 0.4 + st * 0.5, 0, 1)]; };
  const pts: number[] = [], P = rng(77), C = 7, R = 12; for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) pts.push((i + (j % 2) * 0.5 + (P() - 0.5) * 0.5) / C, (j + 0.5 + (P() - 0.5) * 0.25) / R, P(), P());
  const stone: Px = (x, y) => { // coursed rubble: jittered cells
    const u = x / N + (mid(x, y) - 0.5) * 0.02, v = y / N + (mid(y, x) - 0.5) * 0.016; let a = 9, b = 9, id = 0; const j0 = Math.floor(v * R);
    for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = 0; i < C; i++) { const k = ((((j % R) + R) % R) * C + i) * 4; let dx = Math.abs(u - pts[k]!) % 1; dx = Math.min(dx, 1 - dx) * C; const dy = Math.abs(v - pts[k + 1]! - Math.floor(j / R)) * R, d = Math.max(dx * 0.95, dy * 1.05) * 0.7 + Math.hypot(dx, dy) * 0.3; if (d < a) { b = a; a = d; id = k; } else if (d < b) b = d; }
    const e = smooth(0.02, 0.14, b - a), f = fine(x, y), w = (128 + (pts[id + 2]! - 0.5) * 50 + (f - 0.5) * 34 + (mid(x, y) - 0.5) * 24) * (0.5 + 0.5 * e); return [w + 9, w + 1, w - 14 + pts[id + 3]! * 8, e * 0.8 + f * 0.2];
  };
  const setts: Px = (x, y) => { const q = bond(x + (fine(y, x) - 0.5) * 5, y + (fine(x, y) - 0.5) * 5, 14, 14, 6), f = fine(x, y), v = (126 + (q.id - 0.5) * 44 + (f - 0.5) * 30) * (0.5 + 0.5 * q.e); return [...grey(v, 1), smooth(0, 1, q.e) * 0.85 + f * 0.15]; };
  return [asphalt, blocks, slabs, concrete, grass, soil, stone, setts];
}

/** 256 px of tileable noise: r four octaves on a 16-cell lattice, g one octave of it, b another one, a fine grain. */
export function noisePicture(): Uint8Array {
  const n = 256, o = new Uint8Array(n * n * 4), pick = (f: Float32Array, x: number, y: number) => f[(y * 2) * N + x * 2]!, a = [16, 32, 64, 128].map((c, i) => noise(201 + i * 7, c)), b = noise(301, 16), c = noise(307, 16), d = noise(311, 128);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; o[i] = 255 * (pick(a[0]!, x, y) * 0.5 + pick(a[1]!, x, y) * 0.27 + pick(a[2]!, x, y) * 0.15 + pick(a[3]!, x, y) * 0.08); o[i + 1] = 255 * pick(b, x, y); o[i + 2] = 255 * pick(c, x, y); o[i + 3] = 255 * pick(d, x, y); }
  return o;
}

/** One tile, so that several workers can share the job. */
export function paintTile(k: number): Tiles {
  const f = painters()[k]!, color = new Uint8Array(N * N * 4), slope = new Uint8Array(N * N * 4), hgt = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const p = f(x, y), i = y * N + x; hgt[i] = p[3]; for (let c = 0; c < 3; c++) color[i * 4 + c] = clamp(p[c]!, 0, 255); color[i * 4 + 3] = p[3] * 255; }
  const at = (x: number, y: number) => hgt[((y + N) % N) * N + ((x + N) % N)]!;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; slope[i] = clamp(128 + (at(x - 1, y) - at(x + 1, y)) * 127, 0, 255); slope[i + 1] = clamp(128 + (at(x, y - 1) - at(x, y + 1)) * 127, 0, 255); slope[i + 2] = at(x, y) * 255; slope[i + 3] = 255; }
  return { color, slope };
}
