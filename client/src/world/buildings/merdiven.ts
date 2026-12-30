// Yeniyol Caddesi'nin Okul Sokak'a çıkan basamakları ve başındaki kiremit çatılı çeşme (Street View, Ağustos 2024; ziyaretçi notları d29f09, bc9803, 41ae38).
// Yerler ve yürünen yükseklikler ../merdiven.ts'te. Çeşmenin duvarındaki yazılar konmadı.
import { bedPieces, BEDS, FLIGHT, stepY } from '../merdiven';
import { kati } from './adapark';
import { eksen, type P2 } from './dogankent';
import { cati, siva } from './evler';
import { Frame, type Surf } from './geo';
import { col } from './kit';
import type { Ctx } from './landmarks';
import { bar } from './landmarks2';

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

export const MERDIVEN: Record<string, (c: Ctx) => void> = { e200: (c) => { cesme(c); basamaklar(c); } };
