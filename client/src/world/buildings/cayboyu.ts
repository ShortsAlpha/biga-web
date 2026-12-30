// Jandarma'nın eski yeri ve çay kenarı (Yağız'ın çizimi, 30 Aralık 2026; Street View Eylül 2023, eski yapılar Kasım 2014): sağlık ocağı ve bahçe duvarı, çocuk parkı,
// sarı taş köşeli ev, Mevsim Manav, Adaspor Lokali'nin camlı kahvesi.
import { kati, kopruluTakim, tahterevalli, yaz } from './adapark';
import { doseme, eksen, xy, type P2 } from './dogankent';
import { agac, basamak, boyCam, cati, duvarlar, govde, kapi, pen, siva, topCali, yuzler } from './evler';
import { lathe, type Frame, type Surf } from './geo';
import { col } from './kit';
import { board, ring, type Ctx } from './landmarks';
import { bar } from './landmarks2';
import { Rng, type RGB } from './rng';
import { semsiye, tente, teras } from './sira';

const BEYAZ: RGB = [242, 241, 236], MOR: RGB = [150, 112, 148], TAS: Surf = { layer: 'RUBBLE', col: [176, 162, 140] }, AHSAP: Surf = { layer: 'WOOD', col: [132, 88, 58] };

/** Alçak bahçe duvarı, üstünde demir çerçeveli kısa panolar; `bosluk`: kapı aralıkları, metre. */
export function bahceDuvari(c: Ctx, p: P2[], o: { h: number; s: Surf; demir?: RGB; dh?: number; bosluk?: readonly (readonly [number, number])[] }): void {
  const g = c.o.solid; let at = 0;
  for (let i = 0; i + 1 < p.length; i++) {
    const f = eksen(p[i]!, p[i + 1]!), L = f.len, parca: [number, number][] = []; let u = 0;
    for (const [a, b] of o.bosluk ?? []) { const q0 = a - at, q1 = b - at; if (q1 <= 0 || q0 >= L) continue; if (q0 > u + 0.3) parca.push([u, q0]); u = Math.min(L, q1); } if (L - u > 0.3) parca.push([u, L]); at += L;
    for (const [a, b] of parca) { const n = Math.max(1, Math.round((b - a) / 2.4)), w = (b - a) / n; for (let k = 0; k < n; k++) {
      const u0 = a + k * w, u1 = u0 + w, m = xy(f, (u0 + u1) / 2, 0), y = c.hAt(...m), t = y + o.h; f.box(g, u0, u1, y - 0.6, t, -0.12, 0.12, o.s, k ? 'lB' : 'B'); f.box(g, u0, u1, t, t + 0.06, -0.16, 0.16, siva([206, 202, 194]), k ? 'lB' : 'B');
      if (o.demir && c.lod < 2) { const d = col(o.demir), h = o.dh ?? 0.7; for (const v of [0.14, h]) f.box(g, u0, u1, t + v - 0.03, t + v + 0.03, -0.025, 0.025, d, 'B'); f.box(g, u0 - 0.04, u0 + 0.04, t, t + h + 0.05, -0.04, 0.04, d, 'B'); if (!c.lod) for (let q = 1; q < 6; q++) bar(c, f.p(u0 + (w * q) / 6, t + 0.14, 0), f.p(u0 + (w * (q % 2 ? q + 0.5 : q - 0.5)) / 6, t + h, 0), 0.012, d); }
      kati(c, f, u0, u1, -0.14, 0.14, y - 0.6, t + (o.demir ? (o.dh ?? 0.7) : 0.06)); } }
  }
}
const bankKur = (c: Ctx, f: Frame, u: number, d: number): void => { const p = xy(f, u, d), y = c.hAt(...p), g = c.o.solid; if (c.lod < 2) { f.box(g, u - 0.9, u + 0.9, y + 0.4, y + 0.46, d - 0.22, d + 0.22, AHSAP, ''); f.box(g, u - 0.9, u + 0.9, y + 0.52, y + 0.9, d - 0.3, d - 0.24, AHSAP, ''); for (const e of [-0.7, 0.7]) f.box(g, u + e - 0.05, u + e + 0.05, y - 0.05, y + 0.8, d - 0.26, d + 0.18, col([52, 54, 58]), 'B'); } kati(c, f, u - 0.9, u + 0.9, d - 0.3, d + 0.22, y - 0.4, y + 0.9); };

/** Sağlık ocağı: beyaz sıvalı tek kat, geniş saçaklı kahve kiremit çatı, camlı giriş; önünde beyaz alçak duvar, mor demir ve çalılar. */
function saglikOcagi(c: Ctx): void {
  const { f, W, D, bot } = govde(c, 0.72, -0.69), g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.35, H = 3, w = siva(BEYAZ); duvarlar(c, Y, bot, y + H, w); c.solidRing(Y.flatMap((e) => [e.ox, e.oz]));
  for (const e of Y) e.box(g, 0, e.len, bot, y + 0.1, 0, 0.05, siva([168, 160, 150]), '');
  cati(c, Y, y + H, { egim: 0.3, sacak: 0.85, renk: [142, 92, 72], duvar: w, alin: [226, 222, 214] });
  const m = W * 0.58; for (const u of [W * 0.12, W * 0.32, W * 0.86]) pen(c, f, u, 1.7, y + 0.9, 1.35, { soz: [226, 222, 214] }); for (const e of [Y[1], Y[2], Y[3]]) for (const t of [0.2, 0.5, 0.8]) pen(c, e, e.len * t, 1.6, y + 0.9, 1.35, { soz: [226, 222, 214] });
  // camlı giriş
  { const P: P2[] = [xy(f, m - 1.5, 0), xy(f, m - 1.5, 1.5), xy(f, m + 1.5, 1.5), xy(f, m + 1.5, 0)]; for (let i = 0; i < 3; i++) { const q = eksen(P[i]!, P[i + 1]!), r = eksen(P[i + 1]!, P[i]!); for (const e of [q, r]) boyCam(c, e, 0, e.len, y, y + 2.4, 0.01, [236, 238, 238], i === 1 ? 4 : 2, 'S_OFFICE', 0.4); } f.box(g, m - 1.7, m + 1.7, y + 2.4, y + 2.6, -0.1, 1.75, siva([228, 226, 220]), ''); kati(c, f, m - 1.5, m + 1.5, 0, 1.5, y - 1, y + 2.6); basamak(c, f, m - 1.1, m + 1.1, y, 1.5); }
  f.box(g, W * 0.4, W * 0.4 + 1.9, y + 1.15, y + 2.25, 0.02, 0.09, board([246, 247, 248]), ''); yaz(c, f, 'SAĞLIK', W * 0.4 + 0.95, y + 1.78, 0.28, 1.6, 0.1, [176, 34, 40]); yaz(c, f, 'OCAĞI', W * 0.4 + 0.95, y + 1.36, 0.28, 1.6, 0.1, [176, 34, 40]);
  // bahçe: kaldırıma koşut duvar, girişin önünde kapı
  const O = 2.75, a = -3, b = W + 1.2, gir = m - a; bahceDuvari(c, [xy(f, a, -D * 0.75), xy(f, a, O), xy(f, b, O), xy(f, b, -D * 0.75)], { h: 0.75, s: siva([236, 234, 228]), demir: MOR, dh: 0.62, bosluk: [[D * 0.75 + O + gir - 1, D * 0.75 + O + gir + 1]] });
  doseme(c, f, m - 0.9, m + 0.9, 1.9, O + 0.2, 0.04, { layer: 'ASHLAR', col: [182, 176, 168] });
  for (let u = a + 0.8; u < b - 0.5; u += 1.05) if (Math.abs(u - m) > 1.7) topCali(c, ...xy(f, u, O - 0.6), 0.48);
  for (const [u, d, h, r] of [[-1.7, -1.2, 9.5, 3], [W * 0.24, O - 1.1, 10.5, 3.2], [W + 0.2, -D * 0.6, 8.5, 2.6]] as const) if (Math.abs(u - m) > 2) agac(c, 'cam', ...xy(f, u, d), h, r);
}

/** Çocuk parkı: kaydıraklı kule, tahterevalli, salıncak, beton korkuluk, palmiye ve banklar. */
function cocukParki(c: Ctx): void {
  c.zeminKat([]);
  const f = eksen([-143.4, -432.1], [-158.2, -449.8]), g = c.o.solid, y0 = c.hAt(...xy(f, 9, -3)); // f: İnönü boyunca kuzeye, d parkın dışına (caddeye)
  doseme(c, f, 0.8, 17.6, -4.9, -0.6, 0.03, { layer: 'RAW', col: [112, 88, 74] }, 4);
  kopruluTakim(c, ...xy(f, 5, -4), Math.atan2(f.tz, f.tx), 1); tahterevalli(c, ...xy(f, 10.4, -3), Math.atan2(f.tz, f.tx));
  { const sr = col([240, 190, 44]), F = f, u = 15, d = -2.7; for (const e of [-2.2, 0, 2.2]) { for (const q of [-0.8, 0.8]) bar(c, F.p(u + e, y0 - 0.1, d + q), F.p(u + e, y0 + 2.4, d), 0.05, sr); const p = xy(F, u + e, d); c.solidRing(ring(p[0], p[1], 0.15, 4), y0 - 0.5, y0 + 2.4); } bar(c, F.p(u - 2.2, y0 + 2.4, d), F.p(u + 2.2, y0 + 2.4, d), 0.05, col([44, 92, 190])); if (c.lod < 2) for (const e of [-1.1, 1.1]) { for (const q of [-0.22, 0.22]) bar(c, F.p(u + e + q, y0 + 0.5, d), F.p(u + e + q, y0 + 2.38, d), 0.012, col([180, 184, 188])); F.box(g, u + e - 0.26, u + e + 0.26, y0 + 0.45, y0 + 0.51, d - 0.14, d + 0.14, col([204, 40, 44]), ''); } }
  // cadde yanında delikli beton korkuluk
  const s = siva([198, 192, 180]); for (let u = 0.4; u < 21; u += 1.95) { if (u > 8 && u < 10) continue; const m = xy(f, u + 0.95, 0), y = c.hAt(...m); f.box(g, u, u + 0.2, y - 0.4, y + 0.95, -0.1, 0.1, s, 'B'); f.box(g, u + 0.2, u + 1.95, y - 0.3, y + 0.24, -0.06, 0.06, s, 'B'); f.box(g, u + 0.2, u + 1.95, y + 0.74, y + 0.88, -0.07, 0.07, s, ''); if (c.lod < 2) for (let k = 1; k < 5; k++) f.box(g, u + 0.2 + k * 0.35 - 0.05, u + 0.2 + k * 0.35 + 0.05, y + 0.24, y + 0.74, -0.04, 0.04, s, 'tuB'); kati(c, f, u, u + 1.95, -0.1, 0.1, y - 0.4, y + 0.95); }
  bankKur(c, f, 19.3, -3.2); bankKur(c, f, 10.6, -4.4);
  for (const [u, d, h, r] of [[20.6, -1.4, 4.2, 1.7], [21.8, -2.2, 5, 1.9]] as const) agac(c, 'palmiye', ...xy(f, u, d), h, r); agac(c, 'ihlamur', ...xy(f, 0.4, -6.2), 8, 3);
}

/** Köşedeki eski ev: sarı kaplama, taş köşeler ve taş saçak kuşağı, kahve doğrama, kırma çatı. */
function sariEv(c: Ctx): void {
  const { f, W, D, bot } = govde(c, -0.73, 0.68), g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.1, H = 4.7, w: Surf = { layer: 'SIDING', col: [222, 184, 92] }; duvarlar(c, Y, bot, y + H, w); c.solidRing(Y.flatMap((e) => [e.ox, e.oz]));
  cati(c, Y, y + H, { egim: 0.34, sacak: 0.7, renk: [150, 84, 64], duvar: siva([222, 184, 92]), alin: [112, 78, 56] });
  for (const [i, e] of Y.entries()) { for (const u of [0, e.len - 0.6]) e.box(g, u, u + 0.6, bot, y + H, 0, 0.07, TAS, 'tu'); e.box(g, 0, e.len, y + H - 0.55, y + H - 0.05, 0, 0.07, TAS, ''); e.box(g, 0, e.len, bot, y + 0.5, 0, 0.08, TAS, ''); if (i === 2) continue; pen(c, e, e.len * 0.5, 1.5, y + 2.75, 1.05, { dog: 'kahve', soz: [128, 84, 56] }); if (i === 0) { kapi(c, e, e.len * 0.26, y, [96, 60, 42], 1.1, 2.2); kapi(c, e, e.len * 0.74, y, [96, 60, 42], 1.5, 2.2); } else pen(c, e, e.len * 0.5, 1.5, y + 0.85, 1.2, { dog: 'kahve', soz: [128, 84, 56] }); }
}
/** Yanındaki beyaz tek kat: camlı ön, düz dam. */
function beyazDukkan(c: Ctx): void {
  const { f, W, D, bot } = govde(c, -0.72, 0.69), g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.12, H = 3.3, w = siva([236, 232, 224]); duvarlar(c, Y, bot, y + H, w); c.solidRing(Y.flatMap((e) => [e.ox, e.oz])); f.box(g, -0.35, W + 0.35, y + H, y + H + 0.3, -D - 0.35, 0.6, siva([214, 208, 198]), '');
  boyCam(c, f, 0.6, W - 0.6, y + 0.1, y + 2.5, 0.03, [70, 60, 54], 5, 'S_CAFE'); boyCam(c, Y[3], 0.6, Y[3].len - 0.8, y + 0.9, y + 2.4, 0.03, [70, 60, 54], 3, 'S_CAFE'); f.box(g, 0.4, W - 0.4, y + 2.62, y + 3.2, 0.02, 0.14, board([92, 58, 40]), ''); yaz(c, f, 'ÇAY OCAĞI', W / 2, y + 2.76, 0.34, W * 0.6, 0.16, [246, 236, 212]);
  teras(c, f, { a: 0.4, b: W - 0.4, d0: 0.5, d1: 2.4, zemin: null, h: 0.02, cevre: null, ust: null, masa: { ust: [150, 108, 70], san: [116, 78, 52], ara: 2.2, n: 2 } });
}

/** Mevsim Manav: arkada küçük dükkân, önünde mavi branda ve beyaz şemsiye altında kasa kasa meyve sebze; yanında çiçekli bahçe ve banklar. */
function manav(c: Ctx): void {
  const { f, W, D, bot } = govde(c, -0.69, 0.72), g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.08, H = 2.8, w = siva([232, 226, 214]); duvarlar(c, Y, bot, y + H, w); c.solidRing(Y.flatMap((e) => [e.ox, e.oz])); f.box(g, -0.2, W + 0.2, y + H, y + H + 0.16, -D - 0.2, 0.3, { layer: 'METAL', col: [150, 146, 138] }, '');
  boyCam(c, f, 0.4, W - 0.4, y + 0.05, y + 2.1, 0.02, [60, 90, 70], 4, 'S_GENERIC', 0.5); f.box(g, 0.05, W - 0.05, y + 2.15, y + 2.75, 0.03, 0.14, board([246, 214, 70]), ''); yaz(c, f, 'MEVSİM MANAV', W / 2, y + 2.3, 0.38, W * 0.86, 0.16, [196, 30, 36]);
  const br: RGB = [38, 92, 190]; tente(c, f, -1.2, W + 1.2, y + 2.95, 2.7, br); for (const u of [-1.1, W + 1.1]) { const p = xy(f, u, 2.6), h = c.hAt(...p); bar(c, [p[0], h, p[1]], [p[0], y + 2.45, p[1]], 0.035, col([170, 172, 174])); c.solidRing(ring(p[0], p[1], 0.08, 4), h - 0.3, h + 2.4); }
  { const p = xy(f, W + 2.6, 2.1); semsiye(c, p[0], p[1], c.hAt(...p), 1.6, [240, 236, 226]); }
  // tezgâhlar: eğik üç sıra kasa, her kasada bir renk
  const M: RGB[] = [[206, 44, 40], [240, 150, 40], [84, 150, 58], [232, 204, 70], [120, 44, 90], [196, 78, 48], [150, 186, 84], [226, 120, 60]], r = new Rng(611);
  for (const [a, b] of [[-0.9, W * 0.36], [W * 0.64, W + 0.9]] as const) {
    const n = Math.max(2, Math.floor((b - a) / 0.52)), q = c.hAt(...xy(f, (a + b) / 2, 1.2)); f.box(g, a, b, q, q + 0.45, 0.5, 1.9, AHSAP, 'B'); kati(c, f, a, b, 0.5, 1.95, q - 0.4, q + 1.1);
    for (let s = 0; s < 3; s++) for (let i = 0; i < n; i++) { const u = a + ((i + 0.5) * (b - a)) / n, d = 0.74 + s * 0.46, v = q + 0.86 - s * 0.2, cc = M[Math.floor(r.next() * M.length)]!; f.box(g, u - 0.24, u + 0.24, q + 0.45, v, d - 0.21, d + 0.21, { layer: 'WOOD', col: [186, 150, 104] }, 'B'); f.box(g, u - 0.21, u + 0.21, v - 0.01, v + 0.05, d - 0.18, d + 0.18, col(cc), 'B'); if (!c.lod) for (let k = 0; k < 6; k++) { const o = f.p(u - 0.14 + (k % 3) * 0.14, 0, d - 0.08 + Math.floor(k / 3) * 0.16), z = v + 0.05; lathe(g, o[0], o[2], [[0.001, z - 0.03], [0.062, z + 0.03], [0.001, z + 0.1]], 5, col(cc)); } }
  }
  for (const u of [W * 0.4, W * 0.5, W * 0.6]) { const p = xy(f, u, 2.2), q = c.hAt(...p); if (u === W * 0.5) continue; f.box(g, u - 0.24, u + 0.24, q, q + 0.28, 2, 2.4, { layer: 'WOOD', col: [186, 150, 104] }, 'B'); f.box(g, u - 0.2, u + 0.2, q + 0.24, q + 0.32, 2.03, 2.37, col(M[2]!), 'B'); kati(c, f, u - 0.25, u + 0.25, 2, 2.4, q - 0.3, q + 0.32); }
  // bahçe: taş bordürlü çiçeklik, banklar, büyük çamlar, çay yoluna bakan taş duvar
  for (const [a, b] of [[W + 5, W + 10.5], [W + 14, W + 19.5]] as const) { const q = c.hAt(...xy(f, (a + b) / 2, -1.2)); for (const [u0, u1, d0, d1] of [[a, b, 0, 0.16], [a, b, -2.6, -2.44], [a, a + 0.16, -2.5, 0.05], [b - 0.16, b, -2.5, 0.05]] as const) f.box(g, u0, u1, q - 0.9, q + 0.28, d0, d1, siva([190, 184, 172]), 'B'); f.box(g, a + 0.16, b - 0.16, q - 0.3, q + 0.2, -2.44, 0, siva([96, 76, 56]), 'B'); for (let u = a + 0.6; u < b - 0.3; u += 0.85) topCali(c, ...xy(f, u, -0.6 - ((u * 7) % 1.4)), 0.42); }
  for (const u of [W + 12.2, W + 21.2]) bankKur(c, f, u, -1.2);
  for (const [u, d, h] of [[W + 4, -1.6, 12], [W + 12.3, -3.6, 13], [W + 22.6, -2.2, 11]] as const) agac(c, 'fistikcami', ...xy(f, u, d), h, 3.4, true);
  bahceDuvari(c, [xy(f, W + 28, -1.2), xy(f, W + 25, -2.6), xy(f, W + 2.5, -5)], { h: 0.62, s: TAS });
}

/** Adaspor Lokali: apartmana bitişik, boydan camlı tek katlı kahve; içi aydınlık, önünde korkuluklu teras, masalar ve kulüp tabelası. */
function adaspor(c: Ctx): void {
  const { f, W, D, bot } = govde(c, 0.41, 0.91), g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.3, H = 3.2, kr = siva([188, 40, 44]), KOYU: RGB = [44, 46, 52];
  for (const e of Y) { e.rect(g, 0, e.len, bot, y + 0.75, 0, kr); e.rect(g, 0, e.len, y + 2.55, y + H, 0, siva([236, 234, 228])); } c.solidRing(Y.flatMap((e) => [e.ox, e.oz]));
  for (const [i, e] of Y.entries()) { if (i === 2) { e.rect(g, 0, e.len, y + 0.75, y + 2.55, 0, siva([236, 234, 228])); continue; } boyCam(c, e, 0.05, e.len - 0.05, y + 0.75, y + 2.55, 0.02, KOYU, Math.round(e.len / 1.3), 'S_CAFE', 0.8); }
  f.box(g, -0.4, W + 0.4, y + H, y + H + 0.22, -D, 0.8, { layer: 'METAL', col: [206, 204, 198] }, '');
  const u = W * 0.5; f.box(g, u - 0.75, u + 0.75, y, y + 2.45, 0.02, 0.1, siva(KOYU), ''); boyCam(c, f, u - 0.68, u + 0.68, y + 0.03, y + 2.38, 0.11, KOYU, 2, 'S_CAFE', 0.8); basamak(c, f, u - 1.1, u + 1.1, y, 0.1);
  for (const e of [Y[0], Y[3]]) { e.box(g, 0.2, e.len - 0.2, y + 2.62, y + 3.14, 0.02, 0.16, board([196, 32, 38]), ''); yaz(c, e, 'ADASPOR LOKALİ', e.len / 2, y + 2.75, 0.32, e.len * 0.8, 0.18, BEYAZ); }
  teras(c, f, { a: 0.1, b: W - 0.1, d0: 1, d1: 4.2, zemin: null, h: 0.02, cevre: 'lama', cevreR: [188, 40, 44], ust: 'tente', ustR: [236, 232, 222], ustY: 2.6, giris: u, masa: { ust: [84, 128, 92], san: [128, 84, 54], tip: 'ahsap', ara: 2.1, n: 4 }, yazi: ['ADASPOR SPOR KULÜBÜ LOKALİ', [188, 40, 44]] });
}

export const CAYBOYU: Record<string, (c: Ctx) => void> = { w1323976472: saglikOcagi, e219: cocukParki, mb28c773c5e: sariEv, m017ce6515f: beyazDukkan, e220: manav, e221: adaspor };
