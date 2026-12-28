// Köşe yazıcı: bütün binalar tek köşe düzenini paylaşır (36 bayt), malzeme başına tek çizim.
import { LAYER, MODE, SIZE, type LayerName } from './layers';
import { SAVING } from '../ufuk';
/** In the workers the page has to say so: they do not know what they run on. */
let split = SAVING; export const splitFaces = (on: boolean): void => { split = on; };
import type { RGB } from './rng';

export type V3 = [number, number, number];
export interface Surf {
  layer: LayerName;
  col?: RGB;
  mode?: number;
  variant?: number;   // alt kare (SUB) ya da tohum (FACADE)
  lit?: number;       // 0 = gece sönük; >0 = yanma eşiği (küçük önce yanar)
  ao?: number;        // 0..1
  fac?: [number, number, number, number];
}
export interface RawGeo {
  position: Float32Array<ArrayBuffer>; normal: Int8Array<ArrayBuffer>; uv: Float32Array<ArrayBuffer>;
  aColor: Uint8Array<ArrayBuffer>; aData: Uint8Array<ArrayBuffer>; aFac: Uint8Array<ArrayBuffer>; index: Uint32Array<ArrayBuffer>;
  rows?: Float32Array<ArrayBuffer>; // bina (yakın) ya da hücre (uzak) başına bir satır: `arrange`; uzakta sonuna hücre numarası eklenir
}
const WHITE: RGB = [255, 255, 255];
/** Baktığı yöne göre öbek sayısı ve `arrange` satırının boyu. */
export const GROUPS = 9, ROW = 1 + GROUPS * 2 + 5;

export class Geo {
  private cap = 4096; private icap = 8192;
  n = 0; ni = 0;
  private p = new Float32Array(this.cap * 3); private nn = new Int8Array(this.cap * 4); private t = new Float32Array(this.cap * 2);
  private c = new Uint8Array(this.cap * 4); private d = new Uint8Array(this.cap * 4); private f = new Uint8Array(this.cap * 4);
  private ix = new Uint32Array(this.icap);

  private grow(): void {
    this.cap *= 2;
    const g = <T extends Float32Array | Int8Array | Uint8Array>(a: T, k: number): T => { const b = new (a.constructor as new (n: number) => T)(this.cap * k); b.set(a as never); return b; };
    this.p = g(this.p, 3); this.nn = g(this.nn, 4); this.t = g(this.t, 2); this.c = g(this.c, 4); this.d = g(this.d, 4); this.f = g(this.f, 4);
  }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, s: Surf, ao = s.ao ?? 1): number {
    if (this.n >= this.cap) this.grow();
    const i = this.n++, c = s.col ?? WHITE;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z;
    this.nn[i * 4] = Math.round(nx * 127); this.nn[i * 4 + 1] = Math.round(ny * 127); this.nn[i * 4 + 2] = Math.round(nz * 127);
    this.t[i * 2] = u; this.t[i * 2 + 1] = v;
    this.c[i * 4] = c[0]; this.c[i * 4 + 1] = c[1]; this.c[i * 4 + 2] = c[2]; this.c[i * 4 + 3] = s.lit ? Math.max(1, Math.min(255, s.lit * 255)) : 0;
    this.d[i * 4] = LAYER[s.layer]; this.d[i * 4 + 1] = s.mode ?? MODE.TILE; this.d[i * 4 + 2] = s.variant ?? 0; this.d[i * 4 + 3] = Math.max(0, Math.min(255, ao * 255));
    const f = s.fac;
    if (f) for (let k = 0; k < 4; k++) this.f[i * 4 + k] = Math.max(0, Math.min(255, Math.round(f[k]! * 255)));
    return i;
  }
  tri(a: number, b: number, c: number): void {
    if (this.ni + 3 > this.icap) { this.icap *= 2; const b2 = new Uint32Array(this.icap); b2.set(this.ix); this.ix = b2; }
    this.ix[this.ni++] = a; this.ix[this.ni++] = b; this.ix[this.ni++] = c;
  }
  /** a,b,c,d dışarıdan bakınca saat yönünün tersi (sol alt, sağ alt, sağ üst, sol üst). uv verilmezse 0..1. */
  quad(a: V3, b: V3, c: V3, d: V3, s: Surf, uv?: number[], ao?: [number, number, number, number]): void {
    let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]; const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    if (Math.abs(ux) + Math.abs(uy) + Math.abs(uz) < 1e-6) { ux = c[0] - d[0]; uy = c[1] - d[1]; uz = c[2] - d[2]; }
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-12) { const wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2]; nx = uy * wz - uz * wy; ny = uz * wx - ux * wz; nz = ux * wy - uy * wx; }
    const l = Math.hypot(nx, ny, nz); if (!(l > 1e-9)) return;
    nx /= l; ny /= l; nz /= l;
    const t = uv ?? [0, 0, 1, 0, 1, 1, 0, 1], o = ao ?? [s.ao ?? 1, s.ao ?? 1, s.ao ?? 1, s.ao ?? 1];
    const i = this.vert(a[0], a[1], a[2], nx, ny, nz, t[0]!, t[1]!, s, o[0]);
    this.vert(b[0], b[1], b[2], nx, ny, nz, t[2]!, t[3]!, s, o[1]);
    this.vert(c[0], c[1], c[2], nx, ny, nz, t[4]!, t[5]!, s, o[2]);
    this.vert(d[0], d[1], d[2], nx, ny, nz, t[6]!, t[7]!, s, o[3]);
    this.tri(i, i + 1, i + 2); this.tri(i, i + 2, i + 3);
  }
  /**
   * `from`dan sonraki üçgenleri öbekler ve yazdığı satırı döndürür: [ilk dizin, öbek boyları..., x0, z0, x1, z1, üst] (ROW).
   * Öbekler: önce gölge düşürecek kadar büyük yüzler, sonra ince iş; ikisi de baktığı yöne göre (8 yön, sonra yatay ve eğik yüzler).
   */
  arrange(from: number): number[] {
    const n = this.ni - from, { ix, p, nn } = this, old = ix.slice(from, this.ni), at = new Uint8Array(n / 3), size = new Array<number>(GROUPS * 2).fill(0); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, top = -1e9;
    for (let i = 0; i < n; i += 3) {
      const a = old[i]!, b = old[i + 1]!, c = old[i + 2]!, ax = p[a * 3]!, ay = p[a * 3 + 1]!, az = p[a * 3 + 2]!, bx = p[b * 3]!, by = p[b * 3 + 1]!, bz = p[b * 3 + 2]!, cx = p[c * 3]!, cy = p[c * 3 + 1]!, cz = p[c * 3 + 2]!;
      x0 = Math.min(x0, ax, bx, cx); x1 = Math.max(x1, ax, bx, cx); z0 = Math.min(z0, az, bz, cz); z1 = Math.max(z1, az, bz, cz); top = Math.max(top, ay, by, cy);
      const nx = nn[a * 4]! + nn[b * 4]! + nn[c * 4]!, ny = nn[a * 4 + 1]! + nn[b * 4 + 1]! + nn[c * 4 + 1]!, nz = nn[a * 4 + 2]! + nn[b * 4 + 2]! + nn[c * 4 + 2]!, ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, wx = cx - bx, wy = cy - by, wz = cz - bz;
      const long = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, wx * wx + wy * wy + wz * wz), kx = uy * vz - uz * vy, ky = uz * vx - ux * vz, kz = ux * vy - uy * vx, twice = kx * kx + ky * ky + kz * kz; // boyun karesi; alanın iki katının karesi
      const g = (ny * ny > 0.0025 * (nx * nx + ny * ny + nz * nz) + 1e-9 ? GROUPS - 1 : (Math.round((Math.atan2(nz, nx) / Math.PI) * 4) + 8) % 8) + (long >= 0.64 && twice >= 0.0256 * long ? 0 : GROUPS); const q = split ? g : GROUPS - 1; at[i / 3] = q; size[q] = size[q]! + 3; // off: one group that is always drawn and always casts, in the old order
    }
    const to = size.map((_, g) => from + size.slice(0, g).reduce((q, v) => q + v, 0)); for (let i = 0; i < n; i += 3) { const g = at[i / 3]!, t = to[g]!; ix[t] = old[i]!; ix[t + 1] = old[i + 1]!; ix[t + 2] = old[i + 2]!; to[g] = t + 3; }
    return [from, ...size, x0, z0, x1, z1, top];
  }
  /** Baştan yazılabilir; ölçümde aynı yer yeniden kullanılır. */
  clear(): void { this.n = this.ni = 0; }
  /** Kopyalamadan bakmak için; yalnız ilk `n` köşe ve `ni` dizin geçerlidir. */
  view(): { position: Float32Array; normal: Int8Array; index: Uint32Array; n: number; ni: number } { return { position: this.p, normal: this.nn, index: this.ix, n: this.n, ni: this.ni }; }
  raw(): RawGeo {
    return {
      position: this.p.slice(0, this.n * 3), normal: this.nn.slice(0, this.n * 4), uv: this.t.slice(0, this.n * 2),
      aColor: this.c.slice(0, this.n * 4), aData: this.d.slice(0, this.n * 4), aFac: this.f.slice(0, this.n * 4), index: this.ix.slice(0, this.ni),
    };
  }
}
export function buffersOf(g: RawGeo): ArrayBuffer[] { return [g.position.buffer, g.normal.buffer, g.uv.buffer, g.aColor.buffer, g.aData.buffer, g.aFac.buffer, g.index.buffer, ...(g.rows ? [g.rows.buffer] : [])]; }

/** Bir hücrenin çıktısı: dolu yüzler, kesik (alfa sınamalı) yüzler, yazılar. */
export interface Out { solid: Geo; cut: Geo; text: Geo }
export const newOut = (): Out => ({ solid: new Geo(), cut: new Geo(), text: new Geo() });

/** Dikey düzlem çerçevesi: u kenar boyunca, d dışarı. Duvardaki her şey bununla yerleşir. */
export class Frame {
  constructor(readonly ox: number, readonly oz: number, readonly tx: number, readonly tz: number, readonly len: number) {}
  static edge(ax: number, az: number, bx: number, bz: number): Frame { const l = Math.hypot(bx - ax, bz - az) || 1e-6; return new Frame(ax, az, (bx - ax) / l, (bz - az) / l, l); }
  /** Merkez + yön (t, sağa doğru birim vektör) */
  static at(cx: number, cz: number, tx: number, tz: number): Frame { return new Frame(cx, cz, tx, tz, 0); }
  p(u: number, y: number, d: number): V3 { return [this.ox + this.tx * u - this.tz * d, y, this.oz + this.tz * u + this.tx * d]; }

  /** Duvara paralel dikdörtgen; doku metre ölçekli. */
  rect(g: Geo, u0: number, u1: number, y0: number, y1: number, d: number, s: Surf, ao?: [number, number, number, number]): void {
    if (u1 - u0 < 1e-3 || y1 - y0 < 1e-3) return;
    const k = 1 / (SIZE[s.layer] ?? 1);
    g.quad(this.p(u0, y0, d), this.p(u1, y0, d), this.p(u1, y1, d), this.p(u0, y1, d), s, [u0 * k, y0 * k, u1 * k, y0 * k, u1 * k, y1 * k, u0 * k, y1 * k], ao);
  }
  /** 0..1 dokulu dikdörtgen (pencere, vitrin). */
  pic(g: Geo, u0: number, u1: number, y0: number, y1: number, d: number, s: Surf, reps = 1): void {
    if (u1 - u0 < 1e-3 || y1 - y0 < 1e-3) return;
    g.quad(this.p(u0, y0, d), this.p(u1, y0, d), this.p(u1, y1, d), this.p(u0, y1, d), s, [0, 0, reps, 0, reps, 1, 0, 1]);
  }
  /** d0 (duvar) → d1 (dış) kutu. skip: 'b' arka hep atlanır; istenmeyen yüzler harfle: l r t u(alt) f */
  box(g: Geo, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, s: Surf, skip = ''): void {
    const k = 1 / (SIZE[s.layer] ?? 1), P = this.p.bind(this);
    if (!skip.includes('f')) this.rect(g, u0, u1, y0, y1, d1, s);
    const w = (d1 - d0) * k, h0 = y0 * k, h1 = y1 * k;
    if (!skip.includes('l')) g.quad(P(u0, y0, d0), P(u0, y0, d1), P(u0, y1, d1), P(u0, y1, d0), s, [0, h0, w, h0, w, h1, 0, h1]);
    if (!skip.includes('r')) g.quad(P(u1, y0, d1), P(u1, y0, d0), P(u1, y1, d0), P(u1, y1, d1), s, [0, h0, w, h0, w, h1, 0, h1]);
    if (!skip.includes('t')) g.quad(P(u0, y1, d1), P(u1, y1, d1), P(u1, y1, d0), P(u0, y1, d0), s, [u0 * k, 0, u1 * k, 0, u1 * k, w, u0 * k, w]);
    if (!skip.includes('u')) g.quad(P(u0, y0, d0), P(u1, y0, d0), P(u1, y0, d1), P(u0, y0, d1), { ...s, ao: (s.ao ?? 1) * 0.6 }, [u0 * k, 0, u1 * k, 0, u1 * k, w, u0 * k, w]);
    if (skip.includes('B')) g.quad(P(u1, y0, d0), P(u0, y0, d0), P(u0, y1, d0), P(u1, y1, d0), s, [u0 * k, h0, u1 * k, h0, u1 * k, h1, u0 * k, h1]);
  }
}

/** Dönel gövde: profil [yarıçap, y] listesi, alttan üste. a0..a1 yay (0 = +x, saat yönü -z). */
export function lathe(g: Geo, cx: number, cz: number, prof: [number, number][], seg: number, s: Surf, o: { a0?: number; a1?: number; flat?: boolean; ureps?: number; smoothY?: boolean } = {}): void {
  const a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, k = 1 / (SIZE[s.layer] ?? 1);
  let vlen = 0;
  const maxR = Math.max(...prof.map((q) => q[0]));
  const reps = o.ureps ?? Math.max(1, Math.round((maxR * (a1 - a0)) * k));
  const slope = (i: number): [number, number] => { const a = prof[Math.max(0, i - 1)]!, b = prof[Math.min(prof.length - 1, i + 1)]!; const dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; };
  for (let i = 0; i + 1 < prof.length; i++) {
    const [r0, y0] = prof[i]!, [r1, y1] = prof[i + 1]!, sl = Math.hypot(r1 - r0, y1 - y0); if (sl < 1e-5) continue;
    const fl: [number, number] = [(y1 - y0) / sl, -(r1 - r0) / sl], n0 = o.smoothY ? slope(i) : fl, n1 = o.smoothY ? slope(i + 1) : fl;
    let prev = -1;
    for (let j = 0; j <= seg; j++) {
      const a = a0 + ((a1 - a0) * j) / seg, x = Math.cos(a), z = -Math.sin(a), u = (j / seg) * reps;
      if (o.flat) {
        if (j === seg) break;
        const b = a0 + ((a1 - a0) * (j + 1)) / seg, x2 = Math.cos(b), z2 = -Math.sin(b), w = 2 * maxR * Math.sin((b - a) / 2) * k;
        g.quad([cx + x * r0, y0, cz + z * r0], [cx + x2 * r0, y0, cz + z2 * r0], [cx + x2 * r1, y1, cz + z2 * r1], [cx + x * r1, y1, cz + z * r1], s,
          [w * (0.5 - r0 / maxR / 2), vlen * k, w * (0.5 + r0 / maxR / 2), vlen * k, w * (0.5 + r1 / maxR / 2), (vlen + sl) * k, w * (0.5 - r1 / maxR / 2), (vlen + sl) * k]);
        continue;
      }
      const v0 = g.vert(cx + x * r0, y0, cz + z * r0, x * n0[0], n0[1], z * n0[0], u, vlen * k, s);
      g.vert(cx + x * r1, y1, cz + z * r1, x * n1[0], n1[1], z * n1[0], u, (vlen + sl) * k, s);
      if (prev >= 0) { g.tri(prev, v0, v0 + 1); g.tri(prev, v0 + 1, prev + 1); }
      prev = v0;
    }
    vlen += sl;
  }
}
/** Yatay çokgen (düz çatı, döşeme) — üçgenler dışarıdan verilir. */
export function flatPoly(g: Geo, pts: number[], tris: number[][], y: number, s: Surf, up = true): void {
  const k = 1 / (SIZE[s.layer] ?? 1); const base: number[] = [];
  for (let i = 0; i < pts.length; i += 2) base.push(g.vert(pts[i]!, y, pts[i + 1]!, 0, up ? 1 : -1, 0, pts[i]! * k, -pts[i + 1]! * k, s));
  for (const t of tris) {
    const [a, b, c] = t as [number, number, number];
    const ar = (pts[b * 2]! - pts[a * 2]!) * (pts[c * 2 + 1]! - pts[a * 2 + 1]!) - (pts[c * 2]! - pts[a * 2]!) * (pts[b * 2 + 1]! - pts[a * 2 + 1]!);
    if ((ar < 0) === up) g.tri(base[a]!, base[b]!, base[c]!); else g.tri(base[a]!, base[c]!, base[b]!);
  }
}
