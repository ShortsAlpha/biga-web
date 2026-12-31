// Çan, Kavaklık ve Muammer Aksoy halkası (Yağız'ın çizimi, 31 Aralık 2026): Alişdede Camii ve Avcılar'ın çay bahçesi; bir de 613. Sokak'taki TOKİ sosyal tesisi.
// Kaynak: Street View Ağustos 2024, uydu. Dükkân cepheleri tools/cepheler/halka.json'da.
import { kati, tel, yaz } from './adapark';
import { doseme, xy, type P2 } from './dogankent';
import { agac, basamak, boyCam, cali, cati, cicek, duvarlar, duz, kapi, korkuluk, pen, siva, yuzler, BEYAZ, SIYAH } from './evler';
import { Frame, lathe, type Surf } from './geo';
import { col, minaret } from './kit';
import { board, type Ctx } from './landmarks';
import { bar } from './landmarks2';
import { type RGB } from './rng';
import { masaTakim, tente } from './sira';

const AK: RGB = [240, 239, 233], KOYU: RGB = [44, 48, 54], TUGLA: Surf = { layer: 'BRICK', col: [92, 96, 102] }, AHSAP: Surf = { layer: 'WOOD', col: [150, 96, 60] }, MAVI: RGB = [36, 92, 178];
const bank = (c: Ctx, f: Frame, u: number, d: number): void => { const p = xy(f, u, d), y = c.hAt(...p), g = c.o.solid; f.box(g, u - 0.95, u + 0.95, y + 0.4, y + 0.46, d - 0.24, d + 0.24, AHSAP, 'B'); f.box(g, u - 0.95, u + 0.95, y + 0.52, y + 0.92, d - 0.3, d - 0.24, AHSAP, 'B'); for (const e of [-0.75, 0.75]) f.box(g, u + e - 0.05, u + e + 0.05, y - 0.05, y + 0.8, d - 0.26, d + 0.2, col(SIYAH), 'B'); kati(c, f, u - 0.95, u + 0.95, d - 0.3, d + 0.24, y - 0.4, y + 0.9); };

/** Üç katlı, düz beyaz sıvalı, koyu doğramalı cami; önünde belediyenin mavi alınlı sundurması, Çan tarafında taş kaideli tek şerefeli minare. */
function alisdede(c: Ctx): void {
  const g = c.o.solid, f = Frame.edge(-0.05, 453.3, -6.3, 440.2), W = f.len, D = 9.8, Y = yuzler(f, W, D), y = c.P.y0 + 0.1, lo = Math.min(...c.P.ground) - 0.8, K = [1.25, 4.55, 7.5], T = y + 10.2, w = siva(AK);
  duvarlar(c, Y, lo, T, w); c.solidRing(Y.flatMap((e) => [e.ox, e.oz]));
  for (const e of Y) { e.box(g, 0, e.len, lo, y + 0.95, 0, 0.06, TUGLA, 'B'); for (const v of [3.95, 6.95]) e.box(g, 0, e.len, y + v, y + v + 0.16, 0, 0.09, siva([226, 226, 220]), 'uB'); for (const u of [0.1, e.len - 0.1]) e.box(g, u - 0.1, u + 0.1, y + 0.95, T, 0, 0.05, col(KOYU), 'tu'); }
  cati(c, Y, T, { egim: 0.4, sacak: 1.05, renk: [186, 98, 66], duvar: w, alin: [236, 236, 230], alt: [220, 220, 214] });
  const cift = (e: Frame, u: number, v: number, h: number): void => { for (const s of [-0.62, 0.62]) pen(c, e, u + s, 0.95, y + v, h, { dog: 'siyah', soz: KOYU, sw: 0.09 }); };
  for (const [i, e] of Y.entries()) { const n = i % 2 ? 2 : 4; for (let k = 0; k < n; k++) { const u = (e.len * (k + 0.5)) / n; for (const [j, v] of K.entries()) { if (i === 1 && !j && k === 0) continue; cift(e, u, v, j ? 1.55 : 1.9); } } }
  // meydana bakan dar yüz: kapı ve adı
  { const e = Y[1], u = e.len * 0.25; kapi(c, e, u, y + 0.05, [70, 52, 40], 1.7, 2.45); e.box(g, u - 1.7, u + 1.7, y + 2.95, y + 3.55, 0, 0.1, board([176, 32, 36]), ''); yaz(c, e, 'ALİŞDEDE CAMİİ', u, y + 3.13, 0.27, 3.1, 0.115, BEYAZ); basamak(c, e, u - 1.3, u + 1.3, y + 0.05, 0.05); }
  // sundurma: ince beyaz direkler, düz çatı, mavi alın
  { const a = 2.4, b = 11.4, d = 2.7, h = y + 2.75; f.box(g, a, b, h, h + 0.08, 0.06, d, { layer: 'PANEL', col: [232, 236, 240] }, 'uB'); f.box(g, a - 0.03, b + 0.03, h - 0.2, h + 0.16, d, d + 0.05, col(MAVI), 'B'); for (const u of [a, b]) f.box(g, u - 0.03, u + 0.03, h - 0.2, h + 0.16, 0.06, d, col(MAVI), 'B'); for (let k = 0; k < 4; k++) { const [x, z] = xy(f, a + 0.15 + ((b - a - 0.3) * k) / 3, d - 0.12), q = c.hAt(x, z); lathe(g, x, z, [[0.05, q - 0.1], [0.05, h]], c.lod ? 5 : 8, col([240, 240, 238])); c.solidRing([x - 0.07, z - 0.07, x + 0.07, z - 0.07, x + 0.07, z + 0.07, x - 0.07, z + 0.07]); }
    for (const u of [a + 1.6, (a + b) / 2, b - 1.6]) yaz(c, f, 'BİGA BELEDİYESİ', u, h - 0.1, 0.17, 2.6, d + 0.055, BEYAZ); for (const u of [a + 1.4, b - 1.4]) bank(c, f, u, 0.5); }
  // minare: moloz görünümlü kesme taş kaide, beyaz gövde, koyu külah
  { const x = -18.7, z = 446.6, q = c.hAt(x, z), sq = Frame.at(x, z, f.tx, f.tz); minaret(c.o, x, z, q, { r: 0.86, base: 2.7, baseTop: q + 4.6, shaftTop: q + 24, balcony: [q + 18.5], cone: q + 30, s: { layer: 'ASHLAR', col: [236, 234, 226] }, coneCol: [66, 78, 96], sq, lod: c.lod }); if (c.lod < 2) sq.box(g, -1.38, 1.38, q + 3.9, q + 4.15, -1.38, 1.38, col([214, 176, 84]), 'B'); kati(c, sq, -1.35, 1.35, -1.35, 1.35); }
  // meydan: iki yuvarlak ıhlamur, bank, çiçeklik
  for (const [x, z] of [[-14.6, 437.2], [-19.4, 434.4]] as P2[]) agac(c, 'ihlamur', x, z, 6.6, 2.5); for (const [x, z] of [[-21.6, 427.4], [-19.6, 426.2], [-20.4, 428.9]] as P2[]) { cali(c, x, z, 0.7, 0.8); cicek(c, x + 0.5, z + 0.3); }
  { const k = Y[1]; for (const u of [k.len * 0.55, k.len * 0.86]) bank(c, k, u, 0.45); }
}

/** Bayram Market'in yanındaki çay bahçesi: ağaçların altında turuncu sandalyeler, yeşil gölgelik, küçük çay ocağı. */
function cayBahcesi(c: Ctx): void {
  const g = c.o.solid, f = Frame.at(58.1, 312.4, 0, -1), Y = yuzler(Frame.edge(59.6, 308.4, 59.6, 313.4), 5, 3), y = c.P.y0 + 0.08, w = siva([226, 218, 200]), T: RGB = [226, 104, 44];
  duvarlar(c, Y, y - 0.8, y + 2.7, w); c.solidRing(Y.flatMap((e) => [e.ox, e.oz])); cati(c, Y, y + 2.7, { egim: 0.28, sacak: 0.6, renk: [170, 84, 60], duvar: w });
  for (const e of [Y[0], Y[3]]) { boyCam(c, e, 0.4, e.len - 0.4, y + 1, y + 2.2, 0.02, [90, 62, 44], 3, 'S_CAFE'); e.box(g, 0.2, e.len - 0.2, y + 0.92, y + 1, 0, 0.3, AHSAP, 'B'); } Y[0].box(g, 0.4, 4.6, y + 2.24, y + 2.62, 0.02, 0.1, board([28, 84, 54]), ''); yaz(c, Y[0], 'ÇAY BAHÇESİ', 2.5, y + 2.32, 0.22, 3.4, 0.115, BEYAZ);
  // masalar: caddeye koşut iki sıra
  for (let k = 0; k < 9; k++) for (const [j, x] of [56.7, 59.4].entries()) { const z = 285.4 + k * 3.1 + j * 1.2; if (z > 306) continue; masaTakim(c, x, z, 0.4 + ((k * 7 + j * 3) % 5) * 0.3, c.hAt(x, z), [236, 236, 230], T, 'plastik', 4); }
  for (const [x, z, h, r] of [[55.7, 287.4, 9.5, 3.2], [61.6, 291.5, 10.5, 3.6], [55.7, 296.8, 9, 3], [61.8, 300.6, 11, 3.8], [55.8, 306.6, 9.6, 3.2]] as const) agac(c, x > 58 ? 'cam' : 'ihlamur', x, z, h, r);
  // yeşil gölgelik ve direkleri
  { const a = 2.6, b = 13.4, h = c.hAt(58, 304) + 2.9, s: Surf = { layer: 'MEMBRANE', col: [44, 110, 84] }; g.quad(f.p(a, h, 2.2), f.p(b, h, 2.2), f.p(b, h + 0.35, -2), f.p(a, h + 0.35, -2), s); g.quad(f.p(a, h + 0.34, -2), f.p(b, h + 0.34, -2), f.p(b, h - 0.01, 2.2), f.p(a, h - 0.01, 2.2), s); for (const u of [a, (a + b) / 2, b]) for (const d of [2.2, -2]) { const [x, z] = xy(f, u, d), q = c.hAt(x, z); bar(c, [x, q, z], [x, h + (d < 0 ? 0.35 : 0), z], 0.035, col([70, 74, 80])); } }
}

/** Biga Belediyesi TOKİ Sosyal Tesisi: ortada caddeye taşan üst katıyla iki katlı beyaz blok, doğusunda TOKİ Market, batısında alçak kafe kanadı ve piknik masaları, arkada tel çevrili halı saha. */
function tokiTesis(c: Ctx): void {
  const g = c.o.solid, y = c.P.y0 + 0.15, lo = Math.min(...c.P.ground) - 0.8, w = siva([241, 241, 237]), gri = siva([214, 216, 216]), H1 = 3.5, H2 = 7.3, O = 1.5;
  const A = Frame.edge(-1334.8, -320.1, -1347.7, -320.6), B = Frame.edge(-1347.7, -317.5, -1361.6, -317.9), M = Frame.edge(-1328.2, -319.8, -1334.8, -320.1), ana = yuzler(A, A.len, 16), bati = yuzler(B, B.len, 18.8), market = yuzler(M, M.len, 10.5), W = A.len;
  for (const Y of [bati, market]) { duvarlar(c, Y, lo, y + H1, w); duz(c, Y, y + H1, 0.35, w, [228, 228, 224]); korkuluk(c, Y[0], 0.1, Y[0].len - 0.1, y + H1 + 0.4, -0.12, 'demir', [66, 74, 86], 0.9); }
  duvarlar(c, ana, lo, y + H1, w); c.zeminKat([-1328.2, -319.8, -1334.8, -320.1, -1347.7, -320.6, -1347.7, -317.5, -1361.6, -317.9, -1362.2, -299.1, -1348.3, -298.7, -1348.3, -304.6, -1335.4, -304.1, -1335.3, -309.6, -1328.7, -309.3]); const U = yuzler(A, W, 16 + O, 0, O); duvarlar(c, U, y + H1 - 0.1, y + H2, w); A.box(g, 0, W, y + H1 - 0.25, y + H1 - 0.05, 0, O, gri, ''); duz(c, U, y + H2, 0.95, w, [226, 226, 222]);
  for (const e of [...ana, bati[0], bati[3], bati[2], market[0], market[1]]) e.box(g, 0, e.len, lo, y + 0.35, 0, 0.05, gri, 'uB'); U[0].box(g, -0.12, W + 0.12, y + H2 + 0.7, y + H2 + 1.02, 0, 0.22, gri, 'uB');
  // üst kat: beş uzun pencere, alçak demirleri, parapette tabela
  for (let k = 0; k < 5; k++) { const u = W * (0.1 + k * 0.2); pen(c, U[0], u, 1.25, y + H1 + 0.45, 2.3, { dog: 'siyah', soz: [206, 208, 210], sw: 0.12 }); korkuluk(c, U[0], u - 0.62, u + 0.62, y + H1 + 0.45, 0.08, 'demir', [66, 74, 86], 0.6); } for (const e of [U[1], U[3]]) for (let k = 0; k < 4; k++) pen(c, e, e.len * (0.14 + k * 0.24), 1.4, y + H1 + 1, 1.5, { dog: 'siyah', soz: [206, 208, 210] });
  { const e = U[0], a = W * 0.2, b = W * 0.8; e.box(g, a, b, y + H2 - 0.55, y + H2 + 0.6, 0, 0.08, board([244, 238, 212]), ''); yaz(c, e, 'BİGA BELEDİYESİ', W / 2, y + H2 + 0.12, 0.32, b - a - 1.6, 0.095, [40, 54, 96]); yaz(c, e, 'TOKİ SOSYAL TESİSİ', W / 2, y + H2 - 0.38, 0.32, b - a - 1.6, 0.095, [40, 54, 96]); }
  // zemin: solda kapı ve camlar, sağda kafe
  boyCam(c, A, W * 0.06, W * 0.3, y + 0.75, y + 2.7, 0.03, [60, 66, 74], 3, 'S_CAFE'); kapi(c, A, W * 0.42, y, [70, 76, 84], 1.7, 2.4); boyCam(c, A, W * 0.55, W * 0.95, y + 0.5, y + 2.8, 0.03, [60, 66, 74], 4, 'S_CAFE'); A.box(g, W * 0.56, W * 0.94, y + 2.84, y + 3.2, 0, 0.06, board([120, 40, 36]), ''); yaz(c, A, 'TOKİ CAFE', W * 0.75, y + 2.91, 0.22, 3.2, 0.075, BEYAZ); basamak(c, A, 0.4, W - 0.4, y, 0.05, { layer: 'RAW', col: [196, 194, 188] });
  // TOKİ Market: kırmızı tabela, geniş camlar, kapı, önünde top sepeti
  { const L = M.len; boyCam(c, M, 0.3, L * 0.6, y + 0.8, y + 2.35, 0.03, [226, 228, 228], 4, 'S_MARKET'); boyCam(c, M, L * 0.64, L * 0.86, y + 0.02, y + 2.45, 0.03, [60, 60, 64], 2, 'S_MARKET2'); M.box(g, L * 0.3, L * 0.98, y + 2.62, y + 3.42, 0, 0.12, board([196, 34, 40]), ''); yaz(c, M, 'TOKİ MARKET', L * 0.64, y + 2.82, 0.4, L * 0.62, 0.135, BEYAZ); for (const u of [L * 0.62, L * 0.93]) M.box(g, u - 0.2, u + 0.2, y + 0.7, y + 2.1, 0.02, 0.05, board([90, 60, 110]), '');
    const p = xy(M, 1.4, 1.1), q = c.hAt(...p), k = Frame.at(p[0], p[1], M.tx, M.tz); for (const v of [0.05, 0.5, 0.95]) k.box(g, -0.6, 0.6, q + v - 0.02, q + v + 0.02, -0.4, 0.4, col([200, 60, 70]), 'B'); for (const u of [-0.6, 0.6]) for (const d of [-0.4, 0.4]) k.box(g, u - 0.02, u + 0.02, q, q + 0.95, d - 0.02, d + 0.02, col([200, 60, 70]), 'B'); if (c.lod < 2) for (let i = 0; i < 7; i++) { const [x, z] = xy(k, -0.4 + (i % 4) * 0.27, -0.18 + Math.floor(i / 4) * 0.32), r = 0.13; lathe(g, x, z, [[0.01, q + 0.1], [r, q + 0.1 + r], [0.01, q + 0.1 + 2 * r]], 8, col(([[236, 120, 40], [60, 140, 70], [230, 200, 60]] as RGB[])[i % 3]!)); } kati(c, k, -0.6, 0.6, -0.4, 0.4); }
  // batı kanadı: afişli camlar, yan pencereler
  { const L = B.len; boyCam(c, B, L * 0.42, L * 0.86, y + 0.6, y + 2.6, 0.03, [206, 208, 210], 5, 'S_CAFE'); pen(c, B, L * 0.14, 1.5, y + 2.1, 0.6, { dog: 'siyah' }); for (let k = 0; k < 5; k++) pen(c, bati[1], bati[1].len * (0.1 + k * 0.2), 1.6, y + 1, 1.5, { dog: 'siyah' }); }
  // önü: gri parke, piknik masaları, plastik takımlar, akasyalar, çamlar, bank
  const m: Surf = { layer: 'ASHLAR', col: [168, 162, 156] }; doseme(c, A, -6.4, W, O * 0, 6.2, 0.03, m); doseme(c, B, 0.02, B.len + 1, 0, 8.6, 0.03, m);
  for (const [u, d] of [[3, 2.6], [7.4, 2.4], [11, 3], [5, 5.8], [9.4, 6.2]] as P2[]) { const [x, z] = xy(B, u, d), q = c.hAt(x, z), k = Frame.at(x, z, Math.cos(0.2 + u), Math.sin(0.2 + u)); k.box(g, -0.95, 0.95, q + 0.68, q + 0.74, -0.38, 0.38, AHSAP, 'B'); for (const s of [-0.72, 0.72]) k.box(g, -0.95, 0.95, q + 0.4, q + 0.45, s - 0.14, s + 0.14, AHSAP, 'B'); if (c.lod < 2) for (const v of [-0.65, 0.65]) for (const s of [-1, 1]) bar(c, k.p(v, q, s * 0.72), k.p(v, q + 0.7, s * 0.2), 0.045, AHSAP); kati(c, k, -0.95, 0.95, -0.85, 0.85, q - 0.3, q + 0.76); }
  for (const [i, u] of [W * 0.7, W * 0.9].entries()) { const [x, z] = xy(A, u, 2.9); masaTakim(c, x, z, i, c.hAt(x, z), [96, 176, 72], i ? [96, 176, 72] : [214, 60, 44], 'plastik', 4); }
  for (const [F, u, d, h, r] of [[A, 2.2, 4.4, 5.2, 2.6], [A, W * 0.55, 4.8, 5.6, 2.8], [B, 1.4, 7.4, 4.6, 2], [B, 6.4, 8, 4.4, 1.9]] as const) agac(c, 'akasya', ...xy(F, u, d), h, r); for (const [x, z, h] of [[-1364, -325.6, 9], [-1366.2, -319.6, 10], [-1364.6, -312, 9], [-1368.6, -326.8, 10.5], [-1371.4, -322, 9.4]] as const) agac(c, 'sedir', x, z, h, 2.6); bank(c, B, B.len + 3.2, 9.4);
  tel(c, [[-1368.4, -275.6], [-1325, -274.6], [-1324.6, -297.3], [-1367.9, -298.3], [-1368.4, -275.6]], 3.4, 4);
  tente(c, market[1], 0.4, 4.4, y + 2.7, 1.4, [44, 92, 160]);
}
export const HALKA_MODEL: Record<string, (c: Ctx) => void> = { w1323973973: alisdede, e231: cayBahcesi, mf1a25e1105: tokiTesis };
