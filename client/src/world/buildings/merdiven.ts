// Yeniyol Caddesi'nin Okul Sokak'a çıkan basamakları ve başındaki kiremit çatılı çeşme (Street View, Ağustos 2024; ziyaretçi notları d29f09, bc9803, 41ae38).
// Yerler ve yürünen yükseklikler ../merdiven.ts'te. Çeşmenin duvarındaki yazılar konmadı.
import { bedPieces, BEDS, FLIGHT, GIRIS, girisY, MAVI, PATIKA, stepY, type Flight } from '../merdiven';
import { kati } from './adapark';
import { eksen, type P2 } from './dogankent';
import { cati, siva } from './evler';
import { Frame, lathe, type Surf } from './geo';
import { col } from './kit';
import type { Ctx } from './landmarks';
import { bar } from './landmarks2';
import { type RGB } from './rng';

const BETON: Surf = { layer: 'PLASTER', col: [176, 170, 158] }, KENAR: Surf = { layer: 'PLASTER', col: [150, 145, 134] }, TOPRAK: Surf = { layer: 'PLASTER', col: [92, 74, 56] }, KREM = col([206, 196, 174]);

function basamaklar(c: Ctx): void {
  const g = c.o.solid, F = FLIGHT, f = Frame.at(F.x, F.z, F.tx, F.tz), w = F.len / F.n, Y = Array.from({ length: F.n }, (_, k) => stepY(k, c.hAt));
  for (let k = 0; k < F.n; k++) {
    const y = Y[k]!, alt = k ? Math.min(Y[k - 1]!, y) - 0.12 : y - 0.6;
    f.box(g, k * w, F.len, alt, y, -F.half, F.half, BETON, 'r');
    if (c.lod === 0) f.box(g, k * w - 0.03, k * w + 0.05, y - 0.05, y + 0.008, -F.half, F.half, KENAR, 'rb'); // aşınmış basamak burnu
  }
  // ortadaki korkuluk; dört yerde geçit var
  if (c.lod < 2) for (let a = 0; a < 5; a++) {
    const u0 = a * (F.len / 5) + 0.5, u1 = (a + 1) * (F.len / 5) - 0.7, n = 4, y = (u: number): number => Y[Math.min(F.n - 1, Math.floor(u / w))]!;
    for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n; bar(c, f.p(u, y(u) - 0.05, 0), f.p(u, y(u) + 0.92, 0), 0.03, KREM); if (i === n) break; const v = u0 + ((u1 - u0) * (i + 1)) / n; for (const q of [0.45, 0.92]) bar(c, f.p(u, y(u) + q, 0), f.p(v, y(v) + q, 0), 0.026, KREM); kati(c, f, u, v, -0.05, 0.05, y(u) - 0.3, y(v) + 0.95); }
  }
  // okulun duvarı: çiçekliğin ardında, uzaktan görünen soluk turkuaz
  { const D = 3.5, n = 9, a = 4, L = 22, t: Surf = { layer: 'PLASTER', col: [126, 186, 180] }; for (let i = 0; i < n; i++) { const u = a + (i * L) / n, v = a + ((i + 1) * L) / n, m = f.p(v, 0, D), y = c.hAt(m[0], m[2]); f.box(g, u, v, y - 2, y + 2.3, D, D + 0.2, t); kati(c, f, u, v, D, D + 0.2, y - 2, y + 2.3); } }
  // çiçeklikler: basamakla birlikte çıkan alçak beton kasalar
  for (const [j, [, , p, q]] of BEDS.entries()) for (const [a, b, y] of bedPieces(j, c.hAt)) {
    f.box(g, a, b, y - 1.3, y, p, q, BETON, 'b'); if (c.lod < 2) f.box(g, a + 0.16, b - 0.02, y - 0.05, y + 0.02, p + 0.16, q - 0.16, TOPRAK, 'b'); kati(c, f, a, b, p, q, y - 1.4, y + 0.1);
  }
}

/** Çeşme: önü açık, yanları ve arkası duvar; basamak yanında ferforje pencere, koyu kahve saçaklı kırma çatı. */
function cesme(c: Ctx): void {
  const g = c.o.solid, p = c.P.p, k = (i: number): P2 => [p[(i % 4) * 2]!, p[(i % 4) * 2 + 1]!], Y = [0, 1, 2, 3].map((i) => eksen(k(i), k(i + 1))) as [Frame, Frame, Frame, Frame];
  const y = Math.max(...[0, 1, 2, 3].map((i) => c.hAt(...k(i)))) + 0.08, lo = y - 1.4, H = 2.35, duvar = siva([198, 206, 214]), ic = siva([128, 124, 118]), top = y + H + 0.2;
  // hangi yüz yokuşun başına (Okul Sokak'a), hangisi basamaklara bakar
  const yon = (f: Frame, a: number, b: number): number => { const o = f.p(0, 0, 0), n = f.p(0, 0, 1); return (n[0] - o[0]) * a + (n[2] - o[2]) * b; };
  const en = (a: number, b: number): number => Y.reduce((m, f, i) => (yon(f, a, b) > yon(Y[m]!, a, b) ? i : m), 0), on = en(FLIGHT.tx, FLIGHT.tz), yan = en(FLIGHT.tz, -FLIGHT.tx);
  for (const [i, f] of Y.entries()) {
    const L = f.len, t = 0.22;
    if (i === on) { f.box(g, 0, 0.7, lo, y + H, -0.5, 0, duvar); f.box(g, L - 0.7, L, lo, y + H, -0.5, 0, duvar); f.box(g, 0, L, y + H, top, -t, 0, duvar); f.box(g, 0, L, lo, y, -0.6, 0, BETON); continue; }
    if (i !== yan) { f.box(g, 0, L, lo, top, -t, 0, duvar); f.box(g, t, L - t, y, y + H, -t - 0.02, -t, ic, 'f'); continue; }
    const a = L * 0.3, b = L * 0.75; f.box(g, 0, a, lo, top, -t, 0, duvar); f.box(g, b, L, lo, top, -t, 0, duvar); f.box(g, a, b, lo, y + 0.8, -t, 0, duvar); f.box(g, a, b, y + 1.9, top, -t, 0, duvar);
    if (c.lod < 2) for (let n = 0; n <= 5; n++) bar(c, f.p(a + ((b - a) * n) / 5, y + 0.8, -t / 2), f.p(a + ((b - a) * n) / 5, y + 1.9, -t / 2), 0.016, KREM);
  }
  // arkada ayna taşı, musluk ve yalak
  const A = Y[(on + 2) % 4]!, m = A.len / 2, tas: Surf = { layer: 'MARBLE', col: [206, 200, 188] };
  A.box(g, m - 0.45, m + 0.45, y + 0.3, y + 1.6, -0.3, -0.22, tas); A.box(g, m - 0.55, m + 0.55, y, y + 0.42, -0.85, -0.3, tas); A.box(g, m - 0.45, m + 0.45, y + 0.36, y + 0.43, -0.76, -0.38, col([70, 92, 98]));
  if (c.lod < 2) bar(c, A.p(m, y + 0.95, -0.3), A.p(m, y + 0.93, -0.44), 0.022, col([178, 150, 84]));
  A.box(g, 0, A.len, y - 0.3, y, -3, 0, BETON); cati(c, Y, top, { egim: 0.5, sacak: 0.5, renk: [178, 98, 72], duvar, alin: [92, 56, 42] }); c.solidRing(p, lo, top);
}

/** Merdivenli Sokak'ın boydan boya boyalı mavi basamakları: açıklı koyulu maviler üstünde büyük çiçekler, balıklar ve dalgalar; yanda iki kıvrık direk. */
const MAVILER: RGB[] = [[62, 138, 208], [92, 172, 226], [48, 116, 192], [128, 200, 234], [72, 152, 216]];
/** Boyalı çiçekler: basamak, yan (m), yarıçap (m), renk, orta. */
const CICEK: readonly (readonly [number, number, number, RGB, RGB])[] = [[3, -1.9, 1.1, [238, 128, 96], [250, 214, 90]], [5, 1.6, 0.95, [240, 196, 72], [226, 92, 60]], [10, -0.4, 1.25, [232, 110, 140], [252, 230, 120]], [13, 2.3, 0.85, [244, 244, 240], [240, 180, 60]], [16, -2.2, 1.1, [244, 170, 66], [214, 72, 62]], [21, 0.9, 1.2, [226, 96, 84], [250, 220, 110]], [25, -1.6, 1, [246, 214, 96], [226, 110, 70]], [29, 1.7, 1.15, [236, 120, 150], [250, 236, 160]]];
function mavi(c: Ctx): void {
  const g = c.o.solid, F = MAVI, f = Frame.at(F.x, F.z, F.tx, F.tz), w = F.len / F.n, Y = Array.from({ length: F.n }, (_, k) => stepY(k, c.hAt, F)), m = c.lod === 2 ? 1 : c.lod ? 9 : 22, e = (2 * F.half) / m;
  const renk = (k: number, d: number): RGB => {
    for (const [k0, d0, r, a, b] of CICEK) { const x = d - d0, z = (k - k0) * 0.62, q = Math.hypot(x, z), yaprak = r * (0.72 + 0.28 * Math.cos(Math.atan2(z, x) * 6)); if (q < r * 0.28) return b; if (q < yaprak) return a; }
    const dalga = Math.sin(d * 1.5 + k * 0.7) + Math.sin(d * 0.6 - k * 0.45); return dalga > 1.35 ? [226, 240, 246] : dalga < -1.5 ? [36, 92, 168] : MAVILER[(k * 3 + Math.floor((d + 9) / 2.2)) % 5]!;
  };
  for (let k = 0; k < F.n; k++) {
    const y = Y[k]!, alt = k ? Math.min(Y[k - 1]!, y) - 0.1 : y - 0.7; f.box(g, k * w, F.len, alt, y - 0.012, -F.half, F.half, BETON, 'r');
    for (let i = 0; i < m; i++) { const a = -F.half + i * e; f.box(g, k * w - 0.012, (k + 1) * w, alt + 0.04, y, a, a + e, { layer: 'PLASTER', col: renk(k, a + e / 2) }, 'rB'); }
  }
  for (let i = 0; i < GIRIS.n; i++) { const y = girisY(i, c.hAt), u = -(GIRIS.n - i) * GIRIS.w; for (let j = 0; j < m; j++) { const a = -F.half + j * e; f.box(g, u, u + GIRIS.w, y - (i ? 0.3 : 0.6), y, a, a + e, { layer: 'PLASTER', col: renk(i - GIRIS.n, a + e / 2) }, 'rB'); } }
  pano(c);
  // iki yanda beton kenar; solda direkler
  for (const s of [-1, 1]) for (let k = 0; k < F.n; k += 2) { const y = Y[Math.min(F.n - 1, k + 1)]!, a = s > 0 ? F.half : -F.half - 0.22; f.box(g, k * w, Math.min(F.len, (k + 2) * w), Y[k]! - 1, y + 0.1, a, a + 0.22, KENAR, 'B'); }
  for (const u of [5, 16, 26]) { const y = Y[Math.floor(u / w)]!, p = f.p(u, y, -F.half + 0.35), d: Surf = col([44, 46, 52]); lathe(g, p[0], p[2], [[0.1, y - 0.1], [0.09, y + 0.5], [0.05, y + 0.6], [0.045, y + 4.4]], c.lod ? 6 : 10, d); bar(c, [p[0], y + 4.35, p[2]], f.p(u, y + 4.75, -F.half + 1.3), 0.035, d); f.box(g, u - 0.12, u + 0.12, y + 4.66, y + 4.76, -F.half + 1.2, -F.half + 1.75, d, ''); kati(c, f, u - 0.1, u + 0.1, -F.half + 0.25, -F.half + 0.45, y - 0.3, y + 4); }
}
/** Kaldırımda duran gri dağıtım kutusu: haritadaki küçük çevrenin üstünde. */
function pano(c: Ctx): void { const p = c.P.p, k = (i: number): P2 => [p[(i % 4) * 2]!, p[(i % 4) * 2 + 1]!], y = c.P.y0, s: Surf = { layer: 'PLASTER', col: [168, 172, 172] }; for (let i = 0; i < 4; i++) { const f = eksen(k(i), k(i + 1)); f.rect(c.o.solid, 0, f.len, y - 0.6, y + 1.35, 0, s); f.rect(c.o.solid, 0.08, f.len - 0.08, y + 0.2, y + 1.2, 0.006, { layer: 'PLASTER', col: [150, 154, 156] }); } const [a, b, d, e] = [k(0), k(1), k(2), k(3)]; c.o.solid.quad([a[0], y + 1.35, a[1]], [b[0], y + 1.35, b[1]], [d[0], y + 1.35, d[1]], [e[0], y + 1.35, e[1]], s); c.solidRing(p, y - 0.6, y + 1.35); }
/** Yamaçta kırık dökük, yer yer eğri duran beton basamaklar. */
function patika(c: Ctx): void {
  const g = c.o.solid, F: Flight = PATIKA, f = Frame.at(F.x, F.z, F.tx, F.tz), w = F.len / F.n; pano(c); for (let k = 0; k < F.n; k++) { const y = stepY(k, c.hAt, F), a = ((k * 7) % 5) * 0.035 - 0.07, b = ((k * 11) % 7) * 0.03 - 0.09; f.box(g, k * w, k * w + Math.min(w, 0.62 + ((k * 5) % 4) * 0.09), y - 0.42, y, -F.half + a, F.half + b, k % 6 === 4 ? KENAR : BETON, 'B'); f.box(g, k * w + 0.3, (k + 1) * w, y - 0.5, y - 0.02, -F.half + 0.06, F.half - 0.06, TOPRAK, 'B'); }
}
export const MERDIVEN: Record<string, (c: Ctx) => void> = { e200: (c) => { cesme(c); basamaklar(c); }, e240: mavi, e241: patika };
