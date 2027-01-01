// Biga Atatürk Anadolu Lisesi (BAAL), Kıbrıs Şehitleri: krem sıvalı, kırmızı çatılı iki blok, aralarında beton bahçe ve sahalar, siyah yangın merdivenleri. Bir de Bademlik Camii. Street View Ağustos 2024, uydu, ziyaretçi notları.
import { kati, yaz } from './adapark';
import { bahceDuvari } from './cayboyu';
import { doseme, eksen, xy } from './dogankent';
import { agac, basamak, boyCam, cali, cati, duvarlar, govde, kapi, pen, siva, topCali, yuzler, BEYAZ, SIYAH } from './evler';
import { Frame, lathe, type Surf } from './geo';
import { col, minaret } from './kit';
import { board, type Ctx, ring } from './landmarks';
import { bar } from './landmarks2';
import { type RGB } from './rng';

type P2 = [number, number];
const KREM: RGB = [238, 222, 206], KIREMIT: RGB = [188, 92, 66], FH = 3.3;
/** Dört katlı okul bloğu: sık sıralı üçlü pencereler, beyaz kat çizgisi, kısa yüzlerde küçük pencereler ve siyah yangın merdiveni. `mer`: merdivenin yüzü. */
function blok(c: Ctx, f: Frame, W: number, D: number, bot: number, kat: number, mer: number): { Y: [Frame, Frame, Frame, Frame]; y: number; T: number } {
  const g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.5, T = y + kat * FH + 0.3, w = siva(KREM); duvarlar(c, Y, bot, T, w); c.solidRing(Y.flatMap((e) => [e.ox, e.oz]));
  cati(c, Y, T, { egim: 0.2, sacak: 0.55, renk: KIREMIT, duvar: w, alin: [244, 242, 236] }); for (const e of Y) { e.box(g, 0, e.len, bot, y - 0.05, 0, 0.05, siva([176, 160, 148]), 'B'); e.box(g, 0, e.len, T - 0.3, T - 0.02, 0, 0.1, col(BEYAZ), 'B'); }
  Y.forEach((e, i) => { const uzun = e.len > 20, n = uzun ? Math.floor((e.len - 1.6) / 2.55) : 2; for (let k = 0; k < kat; k++) for (let j = 0; j < n; j++) { const u = uzun ? 0.8 + ((e.len - 1.6) * (j + 0.5)) / n : e.len * (j ? 0.78 : 0.22); if (i === 0 && !k && Math.abs(u - e.len / 2) < 1.7) continue; if (uzun) pen(c, e, u, 1.95, y + k * FH + 0.95, 1.75, { genis: true, sw: 0.06, soz: [246, 244, 238] }); else pen(c, e, u, 1.1, y + k * FH + 1.3, 0.8, { sw: 0.05 }); } });
  { const e = Y[mer]!, a = e.len * 0.32, b = e.len * 0.68, s = col([44, 42, 42]), dd = 2.9, top = y + (kat - 1) * FH + 2.5; for (const u of [a, b]) for (const d of [0.2, dd]) { const p = e.p(u, 0, d); bar(c, [p[0], c.hAt(p[0], p[2]) - 0.3, p[2]], e.p(u, top, d), 0.07, s); } for (let k = 1; k < kat; k++) e.box(g, a, b, y + k * FH - 0.1, y + k * FH, 0.1, dd, s, 'B'); e.box(g, a - 0.1, b + 0.1, top, top + 0.12, 0, dd + 0.1, s, 'B');
    if (c.lod < 2) for (let k = 0; k < kat - 1; k++) { const y1 = y + k * FH, yon = k % 2; bar(c, e.p(yon ? b - 0.3 : a + 0.3, y1, dd - 0.6), e.p(yon ? a + 0.3 : b - 0.3, y1 + FH, dd - 0.6), 0.09, s); bar(c, e.p(yon ? b - 0.3 : a + 0.3, y1 + 1, dd - 0.1), e.p(yon ? a + 0.3 : b - 0.3, y1 + FH + 1, dd - 0.1), 0.035, s); } if (c.lod < 2) { for (let q = 0; q <= 8; q++) { const u = a + ((b - a) * q) / 8; bar(c, e.p(u, y - 0.9, dd), e.p(u, top, dd), 0.022, s); } for (const u of [a, b]) for (let q = 1; q < 6; q++) bar(c, e.p(u, y - 0.9, (dd * q) / 6), e.p(u, top, (dd * q) / 6), 0.022, s); } kati(c, e, a, b, 0, dd); }
  return { Y, y, T };
}
const direk = (c: Ctx, x: number, z: number, h: number, bayrak: RGB): void => { const y = c.hAt(x, z), g = c.o.solid; lathe(g, x, z, [[0.06, y - 0.2], [0.04, y + h]], 7, col([226, 228, 230])); c.solidRing(ring(x, z, 0.1, 5)); const k = Frame.at(x, z, 0.7, 0.71); k.box(g, 0.05, 1.5, y + h - 1.1, y + h - 0.1, -0.01, 0.01, board(bayrak), 'B'); };
/** Ön blok, caddeye bakan yüzünde okulun adı; bahçe, sahalar, çevre duvarı, kapı ve nöbetçi kulübesi. */
function baal(c: Ctx): void {
  const { f, W, D, bot } = govde(c, -0.726, -0.688), g = c.o.solid, { y } = blok(c, f, W, D, bot, 4, 3); c.zeminKat([]);
  yaz(c, f, 'BİGA ATATÜRK ANADOLU LİSESİ', W / 2, y + 2 * FH + 2.8, 0.66, W * 0.94, 0.09, [36, 38, 44]); kapi(c, f, W / 2, y, [70, 74, 82], 2.4, 2.5); f.box(g, W / 2 - 2, W / 2 + 2, y + 2.7, y + 2.9, 0, 1.8, siva([206, 200, 190]), 'B'); basamak(c, f, W / 2 - 2, W / 2 + 2, y, 0.1);
  { const o = f.p(W / 2, y + 2 * FH - 0.35, 0.08), n = 14, s = board([30, 84, 150]), t = board(BEYAZ); for (const [R, e, q] of [[0.55, 0, t], [0.44, 0.01, s]] as const) for (let i = 0; i < n; i++) { const p = (k: number) => f.p(W / 2 + Math.cos((k / n) * 6.2832) * R, o[1] + Math.sin((k / n) * 6.2832) * R, 0.08 + e); g.quad([o[0], o[1], o[2]], p(i), p(i + 1), p(i + 1), q); } }
  // çevre: beyaz duvarda koyu tel; ön yüzde araç ve yaya kapısı
  const K: P2[] = [[1777.6, -1120.4], [1814.2, -1155.2], [1863.2, -1104.2], [1826.6, -1069.4], [1777.6, -1120.4]]; bahceDuvari(c, K, { h: 0.8, s: siva([232, 230, 224]), demir: [40, 42, 46], dh: 1.2, bosluk: [[9, 15]] });
  { const k = eksen(K[0]!, K[1]!), [x, z] = xy(k, 7, -2.4), q = Frame.at(x, z, k.tx, k.tz), yk = c.hAt(x, z), Y = yuzler(q, 2.6, 2.2, -1.3, 1.1), w = siva([240, 236, 226]); duvarlar(c, Y, yk - 0.4, yk + 2.5, w); cati(c, Y, yk + 2.5, { egim: 0.4, sacak: 0.45, renk: KIREMIT, duvar: w }); boyCam(c, Y[0], 0.4, 2.2, yk + 0.95, yk + 2.05, 0.03, SIYAH, 1, 'S_OFFICE'); c.solidRing(Y.flatMap((e) => [e.ox, e.oz])); }
  // beton bahçe: iki saha, çizgiler, potalar
  const s = Frame.at(1846.6, -1122.4, 0.68, 0.733), ak: Surf = { layer: 'WHITE', col: [236, 236, 232] }, mv: Surf = { layer: 'WHITE', col: [70, 104, 168] }, q = (a: number, b: number, d0: number, d1: number, r = ak): void => doseme(c, s, a, b, d0, d1, 0.035, r, 4);
  for (const u0 of [-11, 5]) { q(u0, u0 + 0.1, 1, 24); q(u0 + 13.9, u0 + 14, 1, 24); q(u0, u0 + 14, 1, 1.1); q(u0, u0 + 14, 23.9, 24); q(u0, u0 + 14, 12.45, 12.55); for (const d of [1, 19.4]) q(u0 + 4.6, u0 + 9.4, d, d + 4.6, mv); for (const [d, yon] of [[0.7, 1], [24.3, -1]] as const) { const p = xy(s, u0 + 7, d), yy = c.hAt(...p), m = col([66, 70, 78]); lathe(g, p[0], p[1], [[0.09, yy - 0.3], [0.08, yy + 3.1]], 7, m); c.solidRing(ring(p[0], p[1], 0.15, 5)); const k = Frame.at(...xy(s, u0 + 7, d + yon * 1), s.tx * yon, s.tz * yon); bar(c, s.p(u0 + 7, yy + 3, d), s.p(u0 + 7, yy + 3.2, d + yon), 0.05, m); k.box(g, -0.9, 0.9, yy + 2.85, yy + 3.9, -0.03, 0.03, board([244, 244, 242]), 'B'); } }
  direk(c, ...xy(f, W / 2 - 6, 4.6), 8, [206, 30, 36]); direk(c, ...xy(f, W / 2 + 6, 4.6), 7, [246, 246, 244]); { const [x, z] = xy(f, W / 2, 6.2), yy = c.hAt(x, z), k = Frame.at(x, z, f.tx, f.tz), m: Surf = { layer: 'MARBLE', col: [226, 222, 212] }; k.box(g, -0.5, 0.5, yy - 0.3, yy + 1.5, -0.4, 0.4, m, 'B'); lathe(g, x, z, [[0.16, yy + 1.5], [0.3, yy + 1.62], [0.3, yy + 1.8], [0.1, yy + 1.92], [0.13, yy + 2.0], [0.16, yy + 2.14], [0.13, yy + 2.3], [0.02, yy + 2.36]], 12, col([150, 122, 64])); c.solidRing(ring(x, z, 0.7, 6)); } // Atatürk büstü
  for (const [u, d, h, r] of [[2, 6, 7, 2.6], [W - 2, 6.4, 7.5, 2.8], [-8, -2, 8, 3]] as const) agac(c, 'ihlamur', ...xy(f, u, d), h, r); for (let i = 0; i < 9; i++) cali(c, ...xy(f, 1.4 + i * 1.2, 1.2), 0.45, 0.7); for (const [x, z] of [[1782, -1113], [1787, -1107.6], [1792, -1102.4], [1856, -1107], [1850, -1101.4]] as P2[]) agac(c, 'akcaagac', x, z, 8, 3);
}
/** Arka blok: uzun yüzü bahçeye bakar. */
function baalArka(c: Ctx): void { const { f, W, D, bot } = govde(c, 0.733, -0.68), { Y, y } = blok(c, f, W, D, bot, 4, 3); kapi(c, f, W / 2, y, [70, 74, 82], 2.4, 2.5); f.box(c.o.solid, W / 2 - 2, W / 2 + 2, y + 2.7, y + 2.9, 0, 1.6, siva([206, 200, 190]), 'B'); basamak(c, f, W / 2 - 2, W / 2 + 2, y, 0.1); void Y; }

/** Bademlik Camii: krem sıvalı, yeşil süpürgelikli, kiremit kırma çatılı ev gibi cami; camlı son cemaat yeri, turkuaz şerefeli beyaz minare. */
function bademlik(c: Ctx): void {
  const { f, W, D, bot } = govde(c, 0, 1), g = c.o.solid, Y = yuzler(f, W, D - 1.7, 0, -1.7) /* önü yola yakın: giriş gövdenin içinden başlar */, y = c.P.y0 + 0.35, T = y + 7.3, w = siva([240, 234, 206]), yesil = siva([120, 156, 104]); c.zeminKat([]); duvarlar(c, Y, bot, T, w); c.solidRing(Y.flatMap((e) => [e.ox, e.oz]));
  for (const e of Y) { e.box(g, 0, e.len, bot, y + 1, 0, 0.05, yesil, 'B'); e.box(g, 0, e.len, y + 1, y + 1.1, 0, 0.07, siva([224, 218, 196]), 'B'); } cati(c, Y, T, { egim: 0.42, sacak: 0.7, renk: [126, 74, 58], duvar: w, alin: [104, 70, 52], baca: [[W * 0.18, D * 0.7]] });
  Y.forEach((e, i) => { const n = Math.max(2, Math.round(e.len / 3)); for (let j = 0; j < n; j++) { const u = (e.len * (j + 0.5)) / n; if (i) pen(c, e, u, 0.95, y + 1.5, 1.7, { dog: 'beyaz', soz: [250, 248, 240], sw: 0.08 }); pen(c, e, u, 0.95, y + 4.4, 1.5, { dog: 'beyaz', soz: [250, 248, 240], sw: 0.08 }); } });
  // son cemaat yeri: yeşil etekli, çepeçevre camlı, alçak çatılı ek
  { const X = yuzler(f, W * 0.72, 3, W * 0.1, 1.3), h = y + 3.3; duvarlar(c, X, bot, y + 0.95, yesil); duvarlar(c, X, y + 0.95, h, w); for (const e of [X[0], X[1], X[3]]) boyCam(c, e, 0.25, e.len - 0.25, y + 1.05, y + 2.75, 0.03, [244, 244, 240], Math.max(2, Math.round(e.len / 1.1)), 'S_FURN', 0.5); cati(c, X, h, { egim: 0.3, sacak: 0.55, renk: [86, 110, 92], layer: 'METAL', duvar: w, alin: [70, 96, 78] }); c.solidRing(X.flatMap((e) => [e.ox, e.oz]));
    const k = X[0]; kapi(c, k, k.len * 0.5, y, [104, 66, 44], 1.5, 2.4); k.box(g, k.len * 0.5 - 2.1, k.len * 0.5 + 2.1, y + 2.78, y + 3.28, 0.03, 0.12, board([24, 92, 78]), 'B'); yaz(c, k, 'BADEMLİK CAMİİ', k.len * 0.5, y + 2.91, 0.25, 3.7, 0.135, BEYAZ); basamak(c, k, k.len * 0.5 - 1.3, k.len * 0.5 + 1.3, y, 0.05); for (const u of [0.7, k.len - 0.7]) topCali(c, ...xy(k, u, 0.9), 0.5); }
  { const [x, z] = xy(f, W - 1.1, -0.4), q = c.hAt(x, z), b: RGB = [72, 178, 168]; minaret(c.o, x, z, q, { r: 0.78, base: 2.2, baseTop: q + 4.2, shaftTop: q + 20.4, balcony: [q + 15.4], cone: q + 25.6, s: { layer: 'PLASTER', col: [246, 246, 242] }, coneCol: [86, 120, 118], sq: Frame.at(x, z, f.tx, f.tz), lod: c.lod }); if (c.lod < 2) for (const h of [14.2, 16.9, 19.8]) lathe(c.o.solid, x, z, [[0.84, q + h], [0.84, q + h + 0.28]], 16, siva(b)); c.solidRing(ring(x, z, 1.5, 8)); }
}
export const BAAL: Record<string, (c: Ctx) => void> = { w1420705750: baal, e257: baalArka, w1323973843: bademlik };
