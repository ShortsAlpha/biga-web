// Karo hâlinde (kenarı sarılan) görüntü işlemleri. Bütün düzlemler N x N Float32Array, renk doğrusal uzayda.
import { existsSync } from 'node:fs';
import sharp from 'sharp';
export const N = 1024;
const PX = N * N;
export const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const toSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const LIN = Float32Array.from({ length: 256 }, (_, i) => toLin(i / 255));
export const hex = (h) => [1, 3, 5].map((i) => toLin(parseInt(h.slice(i, i + 2), 16) / 255));
export const plane = (v = 0) => new Float32Array(PX).fill(v);
const file = (d, k) => ['jpg', 'png'].map((e) => `${d}${k}.${e}`).find(existsSync);
const raw = async (f, ch) => { const s = sharp(f).resize(N, N, { fit: 'fill', kernel: 'lanczos3' }); return (ch === 1 ? s.toColourspace('b-w') : s.removeAlpha().toColourspace('srgb')).raw({ depth: ch === 1 ? 'ushort' : 'uchar' }).toBuffer({ resolveWithObject: true }); };
export async function readGrey(d, k) {
  const f = file(d, k); if (!f) return null;
  const { data, info } = await sharp(f).resize(N, N, { fit: 'fill' }).removeAlpha().raw({ depth: 'float' }).toBuffer({ resolveWithObject: true });
  const a = new Float32Array(data.buffer, data.byteOffset, data.length / 4), c = info.channels, o = plane(); let hi = 0;
  for (let i = 0; i < PX; i++) { o[i] = a[i * c]; if (o[i] > hi) hi = o[i]; }
  const s = hi > 256 ? 1 / 65535 : 1 / 255; for (let i = 0; i < PX; i++) o[i] *= s; return o;
}
export async function readColor(d) {
  const { data, info } = await raw(file(d, 'color'), 3), c = info.channels, o = [plane(), plane(), plane()];
  for (let i = 0; i < PX; i++) for (let k = 0; k < 3; k++) o[k][i] = LIN[data[i * c + (c > 2 ? k : 0)]];
  return o;
}
export async function readNormal(d) {
  const { data } = await raw(file(d, 'normal'), 3), x = plane(), y = plane();
  for (let i = 0; i < PX; i++) { x[i] = data[i * 3] / 127.5 - 1; y[i] = data[i * 3 + 1] / 127.5 - 1; }
  return [x, y];
}
/** Kenarı sarılan bulanıklaştırma: üç geçişli kutu, r piksel. */
export function blur(a, r, ry = r) {
  if (r >= 32 && ry >= 32) return coarse(a, r / 8, ry / 8);
  let s = a;
  for (let pass = 0; pass < 3; pass++) {
    for (const [rad, step, line] of [[r, 1, N], [ry, N, 1]]) {
      if (rad < 1) continue;
      const o = plane(), w = 1 / (2 * rad + 1);
      for (let l = 0; l < N; l++) {
        const b = l * line; let t = 0;
        for (let k = -rad; k <= rad; k++) t += s[b + (k & (N - 1)) * step];
        for (let i = 0; i < N; i++) { o[b + i * step] = t * w; t += s[b + ((i + rad + 1) & (N - 1)) * step] - s[b + ((i - rad) & (N - 1)) * step]; }
      }
      s = o;
    }
  }
  return s === a ? a.slice() : s;
}
/** Büyük yarıçap sekizde bir çözünürlükte hesaplanır. */
function coarse(a, r, ry) {
  const M = N / 8, s = new Float32Array(M * M), o = plane();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) s[(j >> 3) * M + (i >> 3)] += a[j * N + i] / 64;
  let t = s;
  for (let pass = 0; pass < 3; pass++) for (const [rad, step, line] of [[Math.round(r), 1, M], [Math.round(ry), M, 1]]) {
    const q = new Float32Array(M * M), w = 1 / (2 * rad + 1);
    for (let l = 0; l < M; l++) { let v = 0; for (let k = -rad; k <= rad; k++) v += t[l * line + (((k % M) + M) % M) * step]; for (let i = 0; i < M; i++) { q[l * line + i * step] = v * w; v += t[l * line + ((i + rad + 1) % M) * step] - t[l * line + ((((i - rad) % M) + M) % M) * step]; } }
    t = q;
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i - 3.5) / 8, y = (j - 3.5) / 8, X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, A = (Y + M) % M * M, B = (Y + 1) % M * M, C = (X + M) % M, D = (X + 1) % M;
    o[j * N + i] = (t[A + C] * (1 - u) + t[A + D] * u) * (1 - v) + (t[B + C] * (1 - u) + t[B + D] * u) * v;
  }
  return o;
}
export const mean = (a) => { let t = 0; for (let i = 0; i < PX; i++) t += a[i]; return t / PX; };
export function norm01(a, lo = 0.005, hi = 0.995) {
  const s = Float32Array.from({ length: 16384 }, (_, i) => a[(i * 8191) % PX]).sort(), l = s[Math.floor(lo * 16383)], h = s[Math.floor(hi * 16383)], k = 1 / Math.max(h - l, 1e-6);
  return a.map((v) => Math.min(1, Math.max(0, (v - l) * k)));
}
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Yumuşak gürültü, ortalama 0, sapma 1; cells = karodaki dalga sayısı. */
export function noise(seed, cells, cy = cells) {
  const r = rng(seed), a = plane(); for (let i = 0; i < PX; i++) a[i] = r() - 0.5;
  const b = blur(a, Math.max(0, Math.round(N / cells / 5)), Math.max(0, Math.round(N / cy / 5))), m = mean(b); let v = 0; for (let i = 0; i < PX; i++) { b[i] -= m; v += b[i] * b[i]; }
  const k = 1 / Math.sqrt(v / PX); for (let i = 0; i < PX; i++) b[i] *= k; return b;
}
/** Yükseklikten (metre) teğet normal, OpenGL: +Y görüntüde yukarı. */
export function normalOf(h, m) {
  const x = plane(), y = plane(), k = N / m / 2;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const p = j * N + i, dx = (h[j * N + ((i + 1) & 1023)] - h[j * N + ((i - 1) & 1023)]) * k, dy = (h[((j - 1) & 1023) * N + i] - h[((j + 1) & 1023) * N + i]) * k, l = 1 / Math.hypot(dx, dy, 1);
    x[p] = -dx * l; y[p] = -dy * l;
  }
  return [x, y];
}
/** Yükseklikten yaklaşık ortam gölgesi: komşuluğundan alçakta kalan yer kararır. */
export function aoOf(h, m, k = 1) {
  const a = blur(h, 3), b = blur(h, 12), s = N / m, o = plane();
  for (let i = 0; i < PX; i++) o[i] = 1 / (1 + k * (Math.max(0, a[i] - h[i]) * s * 0.5 + Math.max(0, b[i] - h[i]) * s * 0.14));
  return o;
}
/** Dikiş: kenardaki komşu farkının içerideki ortalama komşu farkına oranı (1 = görünmez). */
export function seam(a) {
  let e = 0, f = 0, inn = 0; for (let j = 0; j < N; j++) { e += Math.abs(a[j * N] - a[j * N + N - 1]); f += Math.abs(a[j] - a[(N - 1) * N + j]); }
  const col = []; for (let q = 1; q < 64; q++) { const c = q * 16; let s = 0, t = 0; for (let j = 0; j < N; j++) { s += Math.abs(a[j * N + c] - a[j * N + c - 1]); t += Math.abs(a[c * N + j] - a[(c - 1) * N + j]); } col.push([s, t]); }
  const p90 = (k) => col.map((c) => c[k]).sort((x, y) => x - y)[56]; void inn;
  return [e / (p90(0) || 1), f / (p90(1) || 1)];
}
/** Karşı kenarı yarım karo kaydırılmış kopyayla karıştırarak dikişi kapatır. */
export function heal(a, w = 64) {
  const o = a.slice();
  for (const ax of [0, 1]) { const s = o.slice(); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const c = ax ? j : i, d = Math.min(c, N - 1 - c); if (d >= w) continue; const t = 0.5 + 0.5 * (d / w), q = ax ? (N - 1 - j) * N + i : j * N + N - 1 - i; o[j * N + i] = s[j * N + i] * t + s[q] * (1 - t); } }
  return o;
}
