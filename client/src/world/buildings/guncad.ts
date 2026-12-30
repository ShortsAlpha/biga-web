// Gün Caddesi, Narin ve Muhtar sokak arası (Yağız'ın çizimi, 30 Aralık 2026; Street View Ağustos 2024). Konutlardır: ad ve kapı numarası yazılmaz.
import { kati } from './adapark';
import { bahceDuvari } from './cayboyu';
import { doseme, xy } from './dogankent';
import { agac, basamak, boyCam, cali, cati, cicek, duvarlar, duz, govde, kapi, korkuluk, pen, siva, topCali, yer, yuzler, SIYAH } from './evler';
import { lathe, type Frame, type Surf } from './geo';
import { col } from './kit';
import type { Ctx } from './landmarks';
import { bar } from './landmarks2';
import { type RGB } from './rng';
import { cephe, klima } from './sira';

const KREM: RGB = [236, 229, 214], KAHVE: RGB = [150, 104, 76], AHSAP: Surf = { layer: 'SIDING', col: [172, 118, 84] }, MOZAIK: Surf = { layer: 'RUBBLE', col: [168, 148, 130] }, KTAS: Surf = { layer: 'BRICK', col: [138, 50, 44] }, BEYAZ: RGB = [244, 243, 238];

/** Yatay ince kahve çizgiler: dış cephe kaplamasının derzleri. */
const derz = (c: Ctx, f: Frame, a: number, b: number, y0: number, y1: number, d: number): void => { if (c.lod === 2) return; for (let y = y0 + 0.42; y < y1 - 0.1; y += 0.48) f.box(c.o.solid, a, b, y - 0.03, y + 0.03, d, d + 0.018, col(KAHVE), 'lr'); };
/** Kahve söveli, içi beyaz doğramalı geniş pencere, çiçekli denizlik. */
const kahvePen = (c: Ctx, f: Frame, u: number, w: number, y: number, h: number, dog: 'beyaz' | 'siyah' = 'beyaz'): void => { pen(c, f, u, w, y, h, { dog, soz: KAHVE, sw: 0.17, esik: BEYAZ, genis: w > 1.8 }); };

/** Ortadaki ev: kırmızı taş kaplı yarı bodrum, krem üstüne kahve çizgili iki kat, ahşap görünümlü çatı katı; önde demir korkuluklu teras, yanda taş garajın üstünde çiçekli kış bahçesi. */
function ortadakiEv(c: Ctx): void {
  const { f, W, D, bot } = govde(c, 0.45, -0.89), g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.05, B = y + 1.45, FH = 2.9, T = B + 3 * FH, w = siva(KREM), O = 1.25;
  // gövde: bodrum, iki krem kat, ahşap üst kat
  for (const [i, e] of Y.entries()) { e.rect(g, 0, e.len, bot, B, 0, i ? siva([176, 126, 98]) : KTAS); e.rect(g, 0, e.len, B, B + 2 * FH, 0, w); e.rect(g, 0, e.len, B + 2 * FH, T, 0, i === 2 ? w : AHSAP); if (i === 0) derz(c, e, 0, e.len, B, B + 2 * FH, 0); }
  c.solidRing(Y.flatMap((e) => [e.ox, e.oz]));
  cati(c, Y, T, { egim: 0.44, sacak: 0.6, renk: [150, 86, 64], duvar: AHSAP, kalkan: [0, 2], alin: [112, 74, 54], baca: [[W * 0.72, D * 0.6]], canak: [[W * 0.3, D * 0.45]], gunes: [[W * 0.62, D * 0.35]] });
  // bodrum pencereleri
  for (const u of [W * 0.3, W * 0.52, W * 0.76]) pen(c, f, u, 1.15, y + 0.62, 0.62, { soz: BEYAZ });
  // birinci kat: boydan teras, kahve alın, siyah ferforje
  f.box(g, -0.1, W + 0.1, B - 0.5, B, 0, O + 0.12, siva([178, 124, 94]), ''); f.box(g, -0.1, W + 0.1, B, B + 0.05, 0, O + 0.12, { layer: 'MARBLE', col: [222, 216, 204] }, ''); korkuluk(c, f, 0, W, B + 0.05, O, 'ferforje', SIYAH, 0.9); for (const e of [0, W]) f.box(g, e - 0.03, e + 0.03, B + 0.05, B + 0.95, 0, O, col(SIYAH), 'B');
  for (const u of [W * 0.29, W * 0.73]) kahvePen(c, f, u, 2.1, B + 0.85, 1.4);
  // ikinci ve üçüncü kat caddeye çıkma yapar; ikincinin solu açık balkon
  const Q = yuzler(f, W, O, 0, O), m = W * 0.55, y2 = B + FH, y3 = B + 2 * FH; f.box(g, 0, W, y2 - 0.18, y2 + 0.08, 0, O, w, ''); f.box(g, 0, m, y2, y2 + 0.72, O - 0.12, O, w, ''); f.box(g, 0, 0.12, y2, y2 + 0.72, 0, O, w, '');
  for (const v of [0.86, 1.02]) bar(c, f.p(0.05, y2 + v, O - 0.06), f.p(m, y2 + v, O - 0.06), 0.022, col([206, 208, 210])); for (let u = 0.1; u < m; u += 1.1) bar(c, f.p(u, y2 + 0.7, O - 0.06), f.p(u, y2 + 1.04, O - 0.06), 0.022, col([206, 208, 210]));
  f.box(g, m, W, y2, y3, 0, O, w, ''); { const F = Q[0]; derz(c, F, m, W, y2, y3, 0); derz(c, F, 0, m, y2 - 0.3, y2 + 0.8, 0); kahvePen(c, F, (m + W) / 2 + 0.1, 1.9, y2 + 0.85, 1.5, 'siyah'); } pen(c, f, m * 0.5, 2.2, y2 + 0.08, 2.1, { dog: 'siyah', genis: true, soz: KAHVE });
  f.box(g, 0, W, y3 - 0.1, T, 0, O, AHSAP, ''); f.box(g, -0.05, W + 0.05, y3 - 0.24, y3 - 0.04, 0, O + 0.05, siva([222, 212, 194]), '');
  { const F = Q[0]; for (const u of [W * 0.36, W * 0.55]) pen(c, F, u, 1.05, y3 + 0.95, 1.35, { soz: BEYAZ, sw: 0.14 }); pen(c, F, W * 0.82, 1.5, y3 + 0.95, 1.35, { soz: BEYAZ, sw: 0.14, dog: 'siyah' }); boyCam(c, F, 0.12, W * 0.24, y3 + 0.75, T - 0.2, 0.03, [196, 200, 202], 3, 'S_GENERIC', 0.3); f.box(g, -0.25, W + 0.25, T, T + 0.14, -0.1, O + 0.35, col([112, 74, 54]), ''); }
  // çıkmanın üstünde küçük üçgen alınlık
  { const a = f.p(W * 0.02, T + 0.14, O + 0.05), b = f.p(W * 0.98, T + 0.14, O + 0.05), t = f.p(W * 0.5, T + 0.14 + W * 0.2, O + 0.05), k = f.p(W * 0.5, T + 0.14 + W * 0.2, -0.4), a2 = f.p(W * 0.02 - 0.25, T + 0.05, O + 0.4), b2 = f.p(W * 0.98 + 0.25, T + 0.05, O + 0.4), t2 = f.p(W * 0.5, T + 0.2 + W * 0.2, O + 0.4), a3 = f.p(W * 0.02 - 0.25, T + 0.05, -0.4), b3 = f.p(W * 0.98 + 0.25, T + 0.05, -0.4), dam: Surf = { layer: 'TILE', col: [150, 86, 64] }; g.quad(a, b, t, t, AHSAP); g.quad(a2, t2, k, a3, dam); g.quad(a3, k, t2, a2, siva([120, 82, 62])); g.quad(t2, b2, b3, k, dam); g.quad(k, b3, b2, t2, siva([120, 82, 62])); }
  // yan ve arka yüzler
  for (const e of [Y[1], Y[3], Y[2]]) for (let k = 0; k < 3; k++) for (const t of [0.24, 0.72]) pen(c, e, e.len * t, k === 1 && t < 0.5 ? 0.8 : 1.3, B + k * FH + 0.95, 1.2, { soz: k < 2 ? KAHVE : BEYAZ }); klima(c, Y[1], Y[1].len * 0.5, B + 1.9); klima(c, f, W * 0.52, B + 2);
  { const p = xy(f, W - 0.06, 0.1); lathe(g, p[0], p[1], [[0.05, y], [0.05, T]], 6, col([224, 222, 214])); }
  // yan giriş: basamaklar ve kapı
  { const e = Y[1]; kapi(c, e, 2.2, B, [92, 58, 42], 1.1, 2.15); e.box(g, 1.3, 3.1, B + 2.4, B + 2.52, 0, 1.2, siva([178, 124, 94]), ''); basamak(c, e, 1.5, 2.9, B, 0.05); kati(c, e, 1.5, 2.9, 0, 0.9, y - 0.5, B); }
  // kış bahçesi: taş garaj, üstünde ahşap doğramalı camlı oda, kenarında saksılar
  { const a = -3.9, b = -0.02, d0 = 0.9, d1 = -3.4, F = yuzler(f, b - a, d0 - d1, a, d0), K = B + 2.25, ah: RGB = [112, 62, 42]; for (const [i, e] of F.entries()) { if (i === 1) continue; e.rect(g, 0, e.len, bot, B - 0.12, 0, i ? siva([170, 122, 96]) : siva([176, 126, 98])); boyCam(c, e, 0.06, e.len - 0.06, B + 0.55, K, 0, ah, Math.round(e.len / 0.95), 'S_GENERIC', 0.45); e.rect(g, 0, e.len, B - 0.12, B + 0.55, 0, { layer: 'WOOD', col: [138, 78, 52] }); }
    c.solidRing(F.flatMap((e) => [e.ox, e.oz]), y - 1, K); f.box(g, a - 0.3, b, B - 0.2, B - 0.06, d1, d0 + 0.35, siva([92, 74, 64]), ''); cati(c, F, K, { egim: 0.28, sacak: 0.35, renk: [142, 84, 62], duvar: siva(ah), alin: ah, tmax: 3 });
    F[0].box(g, 0.7, 3, y, y + 1.12, 0.02, 0.06, siva([84, 62, 52]), ''); if (c.lod < 2) for (let i = 0; i < 9; i++) { const p = f.p(a + 0.25 + i * 0.44, B - 0.06, d0 + 0.18), r = [[206, 44, 52], [236, 120, 60], [232, 90, 130], [240, 206, 80]][i % 4] as RGB; lathe(g, p[0], p[2], [[0.07, p[1]], [0.1, p[1] + 0.17]], 7, col([176, 96, 66])); lathe(g, p[0], p[2], [[0.02, p[1] + 0.16], [0.14, p[1] + 0.28], [0.02, p[1] + 0.42]], 7, col([64, 116, 56])); if (!c.lod) for (let q = 0; q < 4; q++) { const t = q * 1.57 + i, x = p[0] + Math.cos(t) * 0.1, z = p[2] + Math.sin(t) * 0.1; lathe(g, x, z, [[0.001, p[1] + 0.32], [0.045, p[1] + 0.37], [0.001, p[1] + 0.42]], 5, col(r)); } } }
  // bahçe duvarı: mozaik taş, demir kapı, iki beyaz sayaç dolabı
  const dw = 2.5; bahceDuvari(c, [xy(f, -0.2, dw), xy(f, W + 3.6, dw), xy(f, W + 3.6, -D * 0.5)], { h: 0.85, s: MOZAIK, bosluk: [[W + 1, W + 2.3]] }); { const q = c.hAt(...xy(f, W + 1.4, dw)); for (let u = W + 0.86; u < W + 2.08; u += 0.17) f.box(g, u - 0.014, u + 0.014, q + 0.08, q + 1.35, dw - 0.02, dw + 0.02, col(SIYAH), 'B'); for (const v of [0.12, 0.8, 1.3]) f.box(g, W + 0.8, W + 2.1, q + v, q + v + 0.04, dw - 0.025, dw + 0.025, col(SIYAH), ''); }
  for (const u of [0.35, 1.5]) { const q = c.hAt(...xy(f, u, dw + 0.45)); f.box(g, u - 0.36, u + 0.36, q - 0.1, q + 1.15, dw + 0.2, dw + 0.62, siva([232, 230, 224]), 'B'); kati(c, f, u - 0.36, u + 0.36, dw + 0.2, dw + 0.62, q - 0.4, q + 1.15); }
  doseme(c, f, 0, W + 3.4, O + 0.15, dw - 0.15, 0.03, { layer: 'ASHLAR', col: [184, 170, 158] }); for (let u = 2.6; u < W + 0.4; u += 0.9) (u * 10) % 2 < 1 ? cicek(c, ...xy(f, u, dw - 0.5)) : topCali(c, ...xy(f, u, dw - 0.5), 0.36);
  agac(c, 'meyve', ...xy(f, W + 2.6, 0.4), 4.6, 2.2); agac(c, 'meyve', ...xy(f, -6.2, 0), 5.2, 2.9);
  // yandaki incirli bahçe: iki sokağa bakan beton duvar
  bahceDuvari(c, [[-692.4, -612.3], [-674.6, -604.2], [-680.6, -591.6]], { h: 1, s: siva([170, 164, 154]) }); yer(c, [[-692, -611], [-676, -603.6], [-681, -592.6], [-694, -599]], 'cim');
  for (const [x, z, h, r] of [[-689, -608.6, 4.8, 2.7], [-684.4, -606.6, 4.2, 2.3], [-679.6, -604, 5, 2.8], [-678.6, -599.4, 4.4, 2.4], [-681.8, -595.4, 4.6, 2.5], [-688.6, -601.6, 4, 2.2]] as const) agac(c, 'meyve', x, z, h, r); for (const [x, z] of [[-686.6, -603.6], [-683.4, -600.8], [-690.6, -604.6], [-685, -597.8]] as const) cali(c, x, z, 0.7, 0.9);
}

/** Narin Sokak köşesindeki yeni apartman: bej zemin, beyaz kuşak, açık gri katlar, ahşap görünümlü dikey şeritler, antrasit doğrama; geri çekilmiş çatı katı ve siyah sundurmaları. */
function yeniApartman(c: Ctx): void {
  const { f, W, D, bot } = govde(c, 0.6, -0.8), g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.1, G = 3.1, FH = 2.9, T = y + G + 3 * FH, gri = siva([212, 214, 218]), bej = siva([228, 218, 200]);
  for (const [i, e] of Y.entries()) { e.rect(g, 0, e.len, bot, y + G, 0, bej); e.box(g, 0, e.len, bot, y + 0.75, 0, 0.05, { layer: 'ASHLAR', col: [124, 112, 104] }, ''); e.box(g, -0.04, e.len + 0.04, y + G - 0.35, y + G + 0.12, 0, 0.1, siva(BEYAZ), '');
    cephe(c, e, y + G, { desen: i === 0 ? 'PBBGP' : i === 3 ? 'PPBBP' : 'PSPP', kat: 3, fh: FH, duvar: gri, dog: 'siyah', soz: BEYAZ, bk: 'lama', bkR: [150, 154, 158], bd: 1.1 });
    for (const t of i === 0 || i === 3 ? [0.01, 0.2, 0.9] : [0.01, 0.93]) e.box(g, e.len * t, Math.min(e.len, e.len * t + 0.75), y + G, T, 0, 0.07, AHSAP, 'tu'); }
  c.solidRing(Y.flatMap((e) => [e.ox, e.oz]));
  for (const e of [Y[0], Y[3]]) { pen(c, e, e.len * 0.18, 1.9, y + 1.05, 1.45, { dog: 'siyah', soz: BEYAZ, genis: true }); pen(c, e, e.len * 0.84, 0.8, y + 1.2, 1.3, { dog: 'siyah', soz: BEYAZ }); } boyCam(c, f, W * 0.44, W * 0.64, y + 0.1, y + 2.4, 0.03, SIYAH, 2, 'S_OFFICE', 0.5); f.box(g, W * 0.4, W * 0.68, y + 2.5, y + 2.66, 0, 1.2, col([52, 54, 58]), ''); pen(c, Y[3], Y[3].len * 0.5, 1.7, y + 1.05, 1.45, { dog: 'siyah', soz: BEYAZ });
  duz(c, Y, T, 0.95, gri, BEYAZ); const I = yuzler(f, W - 3.4, D - 3.4, 1.7, -1.7), P = T + 2.6; duvarlar(c, I, T, P, siva([104, 106, 112])); for (const e of I) { boyCam(c, e, 0.5, e.len - 0.5, T + 0.2, P - 0.35, 0.02, SIYAH, Math.round(e.len / 1.5), 'S_GENERIC', 0.4); e.box(g, -0.6, e.len + 0.6, P, P + 0.16, -0.4, 1.3, col([58, 60, 66]), ''); } duz(c, I, P + 0.1, 0.1, siva([104, 106, 112]), [58, 60, 66]);
  for (const [e, t, v] of [[Y[1], 0.4, 1], [Y[1], 0.4, 2], [Y[3], 0.88, 1]] as const) klima(c, e, e.len * t, y + G + v * FH - 1.1); { const p = xy(Y[3], 0.2, 0.1); lathe(g, p[0], p[1], [[0.05, y], [0.05, T]], 6, col([206, 204, 198])); }
}

/** Muhtar Sokak köşesindeki alçak ev: tek kat, krem, kahve söveli ve beyaz parmaklıklı pencereler, kahve su basmanı, düz dam. */
function koseEvi(c: Ctx): void {
  const { f, W, D, bot } = govde(c, 0.42, -0.91), g = c.o.solid, Y = yuzler(f, W, D), y = Math.max(...c.P.ground) + 0.25, H = 3.15, w = siva([236, 226, 210]); duvarlar(c, Y, bot, y + H, w); c.solidRing(Y.flatMap((e) => [e.ox, e.oz])); duz(c, Y, y + H, 0.45, w, [214, 204, 188], [206, 200, 188]);
  for (const e of Y) { e.box(g, 0, e.len, bot, y + 0.05, 0, 0.05, siva([132, 88, 70]), ''); e.box(g, 0, 0.24, y, y + H, 0, 0.04, siva(KAHVE), 'tu'); }
  for (const [e, L] of [[Y[3], [0.2, 0.54, 0.84]], [f, [0.18, 0.82]], [Y[1], [0.5]], [Y[2], [0.3, 0.7]]] as const) for (const t of L) pen(c, e, e.len * t, 1.4, y + 0.95, 1.35, { soz: KAHVE, sw: 0.17, demir: BEYAZ });
  kapi(c, f, W * 0.5, y, [104, 66, 48], 1.05, 2.15); f.box(g, W * 0.5 - 0.8, W * 0.5 + 0.8, y + 2.4, y + 2.5, 0, 0.7, siva(KAHVE), ''); basamak(c, f, W * 0.5 - 0.7, W * 0.5 + 0.7, y, 0.03); klima(c, f, W * 0.34, y + 1.75); void D;
}

export const GUNCAD: Record<string, (c: Ctx) => void> = { w1323976816: ortadakiEv, w1323976843: yeniApartman, w1323976790: koseEvi };
