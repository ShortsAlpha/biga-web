// 100. Yıl (Garaj) Parkı'nın çay evi ve bahçesi, belediyenin önündeki çeşme; kaymakamlık göbeğindeki Huzur Taksi (Street View Ağustos 2024, uydu; ziyaretçi notları 31 Aralık 2026).
import { kati, yaz } from './adapark';
import { doseme, xy } from './dogankent';
import { agac, boyCam, cali, cati, duvarlar, govde, kapi, siva, yuzler, BEYAZ, SIYAH } from './evler';
import { Frame, lathe, type Surf } from './geo';
import { col } from './kit';
import { board, type Ctx } from './landmarks';
import { bar } from './landmarks2';
import { type RGB } from './rng';
import { masaTakim } from './sira';

const KIZIL: RGB = [150, 62, 48];
/** Çay evi: kızıl kiremitli, çepeçevre camlı tek kat; önünde direkli saçak, ağaçların altında masalar. Yanında basket sahasının çizgileri ve sarı-lacivert çeşme. */
function cayEvi(c: Ctx): void {
  const { f, W, D, bot } = govde(c, 0, 1), g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.2, w = siva([232, 220, 196]);
  duvarlar(c, Y, bot, y + 0.9, { layer: 'ASHLAR', col: [178, 160, 136] }); duvarlar(c, Y, y + 0.9, y + 3, w); c.solidRing(Y.flatMap((e) => [e.ox, e.oz])); cati(c, Y, y + 3, { egim: 0.42, sacak: 1.1, renk: KIZIL, duvar: w, alin: [96, 60, 44], baca: [[W * 0.7, D * 0.5]] });
  for (const [i, e] of Y.entries()) { boyCam(c, e, 0.7, e.len - 0.7, y + 0.95, y + 2.6, 0.03, [104, 66, 46], Math.round(e.len / 1.5), 'S_CAFE'); if (!(i % 2)) kapi(c, e, e.len / 2, y, [104, 66, 46], 1.5, 2.3); }
  f.box(g, W * 0.2, W * 0.8, y + 2.66, y + 3, 0.05, 0.14, board([38, 92, 62]), ''); yaz(c, f, '100. YIL PARKI ÇAY BAHÇESİ', W / 2, y + 2.74, 0.2, W * 0.56, 0.155, BEYAZ);
  // masalar: evin güneyinde ve batısında, renkli plastik sandalyeler
  const san: RGB[] = [[206, 48, 44], [38, 104, 176], [236, 236, 230]]; for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const [x, z] = xy(f, 0.8 + i * 2.7, 2.6 + j * 2.5); if (c.onRoad(x, z)) continue; masaTakim(c, x, z, 0.3 + ((i * 5 + j * 3) % 4) * 0.35, c.hAt(x, z), [226, 220, 206], san[(i + j) % 3]!, 'plastik', 4); }
  for (const [x, z, h, r] of [[221.6, 139.6, 11, 4.4], [243.4, 131, 12, 4.8], [256.6, 128.4, 11, 4.4], [246, 111, 10, 4], [226.6, 106.6, 10, 4], [272, 124, 12, 4.8], [276.6, 112.4, 10, 3.8], [254, 146.6, 10.4, 4.2], [240.4, 149.6, 11, 4.4], [283.6, 134, 10, 4]] as const) agac(c, h > 11 ? 'akcaagac' : (x | 0) % 3 ? 'ihlamur' : 'cam', x, z, h, r);
  // basket sahası: beyaz çizgiler
  { const s = Frame.edge(200.8, 176, 199.2, 161.2), ln: Surf = { layer: 'WHITE', col: [240, 238, 232] }, q = (a: number, b: number, d0: number, d1: number): void => doseme(c, s, a, b, d0, d1, 0.04, ln, 4), L = 14.4, B = 30.4; for (const u of [0.5, L - 0.6]) q(u, u + 0.09, 0.6, B - 0.6); for (const d of [0.6, B / 2, B - 0.7]) q(0.5, L - 0.5, d, d + 0.09); for (const d of [0.6, B - 5.6]) { q(L / 2 - 2.4, L / 2 - 2.31, d, d + 5); q(L / 2 + 2.31, L / 2 + 2.4, d, d + 5); } for (const d of [5.6, B - 5.7]) q(L / 2 - 2.4, L / 2 + 2.4, d, d + 0.09); }
  // çeşme: sarı-lacivert çinili, iki musluklu
  { const k = Frame.at(287.6, 94.6, -1, 0), q = c.hAt(287.6, 94.6), m: Surf = { layer: 'MARBLE', col: [222, 218, 206] }; k.box(g, -1.1, 1.1, q - 0.3, q + 2.3, -0.35, 0.1, m, 'B'); for (let i = 0; i < 6; i++) k.box(g, -0.9 + i * 0.3, -0.6 + i * 0.3, q + 0.8, q + 1.9, 0.1, 0.13, board(i % 2 ? [246, 206, 44] : [24, 40, 96]), ''); k.box(g, -1.25, 1.25, q + 2.3, q + 2.5, -0.5, 0.35, col([24, 40, 96]), 'uB'); k.box(g, -0.9, 0.9, q - 0.1, q + 0.5, 0.1, 0.75, m, 'B'); k.box(g, -0.78, 0.78, q + 0.44, q + 0.51, 0.2, 0.65, col([74, 98, 108]), 'B'); if (c.lod < 2) for (const u of [-0.4, 0.4]) bar(c, k.p(u, q + 1, 0.12), k.p(u, q + 0.97, 0.34), 0.024, col([190, 160, 90])); kati(c, k, -1.1, 1.1, -0.35, 0.75, q - 0.3, q + 2.4); }
}

/** Huzur Taksi: sarı seramik kaplı kulübe, turuncu alın, siyah yazı; üstünde sarmaşık, yanında bayrak. */
function huzurTaksi(c: Ctx): void {
  const { f, W, D, bot } = govde(c, -0.65, 0.76), g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.12, sari = siva([246, 198, 48]), T = y + 2.75; duvarlar(c, Y, bot, T, sari); c.solidRing(Y.flatMap((e) => [e.ox, e.oz]));
  for (const e of Y) { e.box(g, 0, e.len, bot, y + 0.75, 0, 0.04, { layer: 'BRICK', col: [214, 120, 52] }, ''); e.box(g, -0.55, e.len + 0.55, T, T + 0.42, 0, 0.55, col([232, 122, 40]), 'uB'); if (c.lod < 2) for (let i = 0, n = Math.round(e.len / 0.3); i < n; i++) if (i % 2) e.box(g, (e.len * i) / n, (e.len * (i + 1)) / n, y + 2.28, y + 2.44, 0, 0.02, board(SIYAH), ''); }
  cati(c, Y, T + 0.4, { egim: 0.34, sacak: 0.6, renk: [178, 88, 60], duvar: sari, alin: [232, 122, 40] });
  for (const e of [Y[0], Y[1], Y[3]]) { boyCam(c, e, e.len * 0.42, e.len * 0.92, y + 0.95, y + 2.15, 0.04, [240, 240, 236], 2, 'S_OFFICE', 0.4); } kapi(c, f, W * 0.2, y, [236, 236, 232], 0.95, 2.1);
  f.box(g, W * 0.06, W * 0.94, T + 0.36, T + 1.12, 0.34, 0.5, board([250, 214, 40]), 'B'); yaz(c, f, 'HUZUR TAKSİ', W / 2, T + 0.58, 0.36, W * 0.8, 0.515, [22, 22, 26]); for (const [k, u] of [0.4, 1.3, 2.3, 3.3, 4.2].entries()) if (u < W) { const [x, z] = xy(f, u, 0.95); cali(c, x, z, 0.4 + (k % 2) * 0.1, 0.8); }
  { const p = xy(f, W + 0.7, 0.6), q = c.hAt(...p); lathe(g, p[0], p[1], [[0.05, q - 0.1], [0.04, q + 4.2]], 7, col([224, 226, 228])); const k = Frame.at(p[0], p[1], f.tx, f.tz); k.box(g, 0.05, 1.35, q + 3.2, q + 4.1, -0.01, 0.01, board([206, 32, 38]), ''); }
}
export const PARK100: Record<string, (c: Ctx) => void> = { w1590127599: cayEvi, m08c747cacb: huzurTaksi };

/** Lato'nun sokağı: Rafet Gürkaynak'ın arabaya kapalı başı. İki parça, güneydoğuya; `n` sokağın çay bahçesi yanına (kuzeydoğu) bakar. Street View girmemiş: iki ucundan görülen kadarı (Eylül 2023, Ağustos 2024) ve uydu. */
const LATO = [{ x: 54, z: 351, tx: 0.653, tz: 0.757 }, { x: 79, z: 380, tx: 0.768, tz: 0.64 }] as const;
/** Kaynanalar ve Avcılar'ın çardakları: çamların altında kızıl çatılı, ince direkli uzun sundurmalar, beyaz ve turuncu plastik sandalyeler. */
function latoSokagi(c: Ctx): void {
  const { f: k, W, D, bot } = govde(c, -0.76, 0.65), g = c.o.solid, Y = yuzler(k, W, D), y0 = c.P.y0 + 0.1, w = siva([214, 196, 164]); duvarlar(c, Y, bot, y0 + 2.5, w); c.solidRing(Y.flatMap((e) => [e.ox, e.oz])); cati(c, Y, y0 + 2.5, { egim: 0.32, sacak: 0.4, renk: KIZIL, duvar: w }); boyCam(c, k, 0.3, W - 0.3, y0 + 0.95, y0 + 2.1, 0.02, [104, 66, 46], 2, 'S_CAFE');
  const demir: Surf = col([226, 226, 222]), cat: Surf = { layer: 'TILE', col: [156, 74, 56] }, san: RGB[] = [[240, 240, 236], [232, 110, 44], [240, 240, 236]];
  for (const [s, a, b, ad] of [[0, 19.5, 36.5, 'KAYNANALAR AİLE ÇAY BAHÇESİ'], [1, 2.4, 12.4, ''], [1, 15, 26, 'AVCILAR ÇAY BAHÇESİ']] as const) {
    const q = LATO[s], f = Frame.at(q.x, q.z, q.tx, q.tz), d0 = 2.3, d1 = 5.3, h = (u: number): number => c.hAt(...xy(f, u, -(d0 + d1) / 2)), H = Math.max(h(a), h((a + b) / 2), h(b)) + 2.55, n = Math.max(2, Math.round((b - a) / 2.8));
    // f sokağa bakar; `d` sokağın ortasından çamlara doğru
    const P = (u: number, d: number, y: number) => f.p(u, y, -d); g.quad(P(a, d0 - 0.35, H - 0.05), P(b, d0 - 0.35, H - 0.05), P(b, d1 + 0.3, H + 0.75), P(a, d1 + 0.3, H + 0.75), cat); g.quad(P(b, d0 - 0.35, H - 0.1), P(a, d0 - 0.35, H - 0.1), P(a, d1 + 0.3, H + 0.7), P(b, d1 + 0.3, H + 0.7), { layer: 'WOOD', col: [120, 82, 58] });
    f.box(g, a, b, H - 0.28, H, -d0 + 0.28, -d0 + 0.36, { layer: 'WOOD', col: [126, 78, 54] }, 'B'); if (ad) yaz(c, f, ad, (a + b) / 2, H - 0.22, 0.17, 5.6, -d0 + 0.375, BEYAZ);
    for (let i = 0; i <= n; i++) for (const d of [d0, d1]) { const u = a + ((b - a) * i) / n, [x, z] = xy(f, u, -d), y = c.hAt(x, z); lathe(g, x, z, [[0.045, y - 0.1], [0.045, d === d0 ? H - 0.1 : H + 0.68]], c.lod ? 5 : 8, demir); c.solidRing([x - 0.06, z - 0.06, x + 0.06, z - 0.06, x + 0.06, z + 0.06, x - 0.06, z + 0.06]); }
    for (let i = 0; i < n; i++) { const [x, z] = xy(f, a + ((b - a) * (i + 0.5)) / n, -(d0 + d1) / 2); masaTakim(c, x, z, 0.4 + (i % 3) * 0.3, c.hAt(x, z), [230, 228, 220], san[i % 3]!, 'plastik', 4); }
  }
  for (const [x, z, h, r] of [[72.6, 360.4, 13, 4.2], [80.6, 368.8, 14, 4.6], [88.4, 377, 13, 4.4], [101.6, 389.6, 14.5, 4.8], [78, 360, 11, 3.8]] as const) agac(c, x > 100 ? 'sedir' : 'fistikcami', x, z, h, r);
}
PARK100['e242'] = latoSokagi;
