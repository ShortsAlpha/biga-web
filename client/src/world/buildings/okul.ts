// Ortaokul Sitesi: Biga Ortaokulu (D blok), yanındaki mavi-sarı blok, siyah salon ve arkadaki tuğla bina
// (fotoğraflar Ekim 2024 ve Mart 2025, Street View Ağustos 2024, uydu 2 Temmuz 2024). Zemin yamaları: ../kibris.ts YARDS.
import { bayrak } from './carsi-g';
import { kati, tel, yaz } from './adapark';
import { bahceDuvari } from './cayboyu';
import { xy } from './dogankent';
import { agac, basamak, boyCam, govde, pen, siva, yuzler } from './evler';
import { flatPoly, Frame, lathe, type Surf } from './geo';
import { col } from './kit';
import { board, type Ctx } from './landmarks';
import { bar } from './landmarks2';
import { type RGB } from './rng';
import { eaves, slopedRoof, tris } from './roof';
import { roofShape } from './skeleton';

const TAS: Surf = { layer: 'ASHLAR', col: [84, 87, 94] }, KOYU: RGB = [44, 48, 54], AK: RGB = [246, 246, 240], CAM: Surf = { layer: 'CURTAIN', col: [38, 48, 62] };
const GF = 3.7, FH = 3.4, H = GF + 3 * FH;
/** Zemin katın üstünden başlayarak boyalı bantlar: [üst kotu, renk]; en üst kat beyaz. */
type Bant = readonly (readonly [number, RGB])[];
const D_BANT: Bant = [[1.25, [218, 236, 240]], [1.8, [190, 214, 222]], [5.5, [130, 164, 176]], [6.15, [178, 206, 214]], [6.8, [212, 231, 236]]];
const IHO_BANT: Bant = [[1.7, [216, 226, 118]], [2.15, [176, 190, 204]], [5.6, [34, 146, 222]], [6.1, [176, 190, 204]], [6.8, [216, 226, 118]]];

/** Taş zemin kat, boyalı bantlar, beyaz üst kat; altındaki koyu kat silmesi ve dikey koyu dereler. */
function duvar(c: Ctx, e: Frame, bot: number, y: number, B: Bant): void {
  const g = c.o.solid; e.rect(g, 0, e.len, bot, y + GF, 0, TAS); let a = y + GF; for (const [t, cc] of B) { e.rect(g, 0, e.len, a, y + GF + t, 0, siva(cc)); a = y + GF + t; } e.rect(g, 0, e.len, a, y + H, 0, siva(AK));
  if (c.lod < 2) { e.box(g, 0, e.len, a - 0.05, a + 0.12, 0, 0.07, col(KOYU), 'lr'); const n = Math.max(1, Math.round(e.len / 9)); for (let k = 0; k <= n; k++) { const u = Math.min(e.len - 0.08, Math.max(0.08, (k * e.len) / n)); e.box(g, u - 0.05, u + 0.05, y, y + H, 0, 0.09, col(KOYU), 'tu'); } }
}
/** Dört katın pencereleri: `U` ortaları, `w` eni; `kat0` ise zemin kat da. */
const sira = (c: Ctx, e: Frame, y: number, U: readonly number[], w = 1.9, kat0 = true): void => { for (let k = kat0 ? 0 : 1; k < 4; k++) for (const u of U) pen(c, e, u, w, y + (k ? GF + (k - 1) * FH : 0) + 1.05, 1.6, { dog: 'siyah', soz: KOYU, sw: 0.1 }); };
const esit = (a: number, b: number, n: number): number[] => Array.from({ length: n }, (_, i) => a + ((i + 0.5) * (b - a)) / n);
/** Yerden çatıya siyah cam şerit, ızgara doğramalı. */
function camSerit(c: Ctx, e: Frame, a: number, b: number, y0: number, y1: number, d: number): void {
  const g = c.o.solid; e.box(g, a - 0.12, b + 0.12, y0, y1 + 0.12, 0, d, col(KOYU), ''); e.rect(g, a, b, y0, y1, d + 0.015, CAM); if (c.lod === 2) return;
  const n = Math.max(2, Math.round((b - a) / 1.1)), m = Math.round((y1 - y0) / 1.1); for (let k = 0; k <= n; k++) e.box(g, a + ((b - a) * k) / n - 0.03, a + ((b - a) * k) / n + 0.03, y0, y1, d, d + 0.06, col([22, 24, 28]), 'tu'); for (let k = 1; k < m; k++) e.box(g, a, b, y0 + ((y1 - y0) * k) / m - 0.025, y0 + ((y1 - y0) * k) / m + 0.025, d, d + 0.05, col([22, 24, 28]), 'lr');
}
/** Kalın beyaz saçak alnı ve arkasında alçak antrasit kırma çatı. */
function sapka(c: Ctx, Y: readonly Frame[], p: number[], y: number): void {
  const g = c.o.solid, w = siva([248, 247, 240]); for (const e of Y) e.box(g, -0.8, e.len + 0.8, y - 0.1, y + 0.8, 0, 0.85, w, 'B');
  const sh = roofShape(p, [], 0.5, 14); slopedRoof(c.o, sh, y + 0.62, 0.24, { layer: 'TILE', col: [72, 77, 90] }, w, c.lod, [64, 68, 80]); if (c.lod < 2) eaves(c.o, sh.ring, y + 0.62, 0.1, [238, 238, 234], [220, 220, 216]);
}
const kenarlar = (c: Ctx): Frame[] => { const { P } = c, n = P.p.length / 2; return Array.from({ length: n }, (_, i) => { const j = (i + 1) % n; return Frame.edge(P.p[i * 2]!, P.p[i * 2 + 1]!, P.p[j * 2]!, P.p[j * 2 + 1]!); }); };
/** (nx, nz) yönüne bakan, (x, z)'ye en yakın kenar. */
const bul = (Y: readonly Frame[], nx: number, nz: number, x: number, z: number): Frame => [...Y].sort((a, b) => { const s = (e: Frame): number => { const m = e.p(e.len / 2, 0, 0); return (-e.tz * nx + e.tx * nz) * 60 - Math.hypot(m[0] - x, m[2] - z) - (e.len < 6 ? 40 : 0); }; return s(b) - s(a); })[0]!;

/** Bayrak direği ve yanında taş kaideli büst. */
function direk(c: Ctx, x: number, z: number, h: number, f: Frame): void {
  const y = c.hAt(x, z), g = c.o.solid; lathe(g, x, z, [[0.06, y - 0.2], [0.05, y + h]], c.lod ? 5 : 8, col([226, 228, 230])); kati(c, Frame.at(x, z, f.tx, f.tz), -0.1, 0.1, -0.1, 0.1); bayrak(c, Frame.at(x, z, f.tx, f.tz), 1.02, y + h - 1.45, 1.9, 0.02);
  const q = Frame.at(...xy(Frame.at(x, z, f.tx, f.tz), 1.6, -0.3), f.tx, f.tz); q.box(g, -0.55, 0.55, y - 0.2, y + 1.35, -0.4, 0.4, { layer: 'MARBLE', col: [214, 196, 168] }, 'B'); q.box(g, -0.2, 0.2, y + 1.35, y + 1.9, -0.18, 0.18, col([62, 54, 44]), 'B'); kati(c, q, -0.55, 0.55, -0.4, 0.4);
}
function piknik(c: Ctx, x: number, z: number, a: number): void {
  const g = c.o.solid, f = Frame.at(x, z, Math.cos(a), Math.sin(a)), y = c.hAt(x, z), w: Surf = { layer: 'WOOD', col: [176, 124, 74] }; kati(c, f, -0.95, 0.95, -0.85, 0.85, y - 0.3, y + 0.76); if (c.lod === 2) { f.box(g, -0.9, 0.9, y + 0.4, y + 0.74, -0.7, 0.7, w, 'B'); return; }
  f.box(g, -0.95, 0.95, y + 0.68, y + 0.74, -0.38, 0.38, w, 'B'); for (const d of [-0.72, 0.72]) f.box(g, -0.95, 0.95, y + 0.4, y + 0.45, d - 0.14, d + 0.14, w, 'B'); for (const u of [-0.65, 0.65]) for (const s of [-1, 1]) bar(c, f.p(u, y, s * 0.72), f.p(u, y + 0.7, s * 0.2), 0.045, w);
}

/** Biga Ortaokulu: L biçimli dört kat; koyu gri taş zemin, açık mavi-petrol bantlar, beyaz üst kat ve kalın beyaz saçak; güney ucunda ve kuzeydeki merdiven kulesinde siyah cam şerit, iç köşede giriş. */
function bigaOrtaokulu(c: Ctx): void {
  const { P } = c, g = c.o.solid, Y = kenarlar(c), y = P.y0 + 0.2, bot = P.y0 - 1; for (const e of Y) duvar(c, e, bot, y, D_BANT); sapka(c, Y, P.p, y + H);
  const giris = bul(Y, 0, 1, 398, -55), ic = bul(Y, -1, 0, 412, -40), uc = bul(Y, 0, 1, 428, -26), dogu = bul(Y, 1, 0, 433, -55), kuzey = bul(Y, 0, -1, 405, -78), bati = bul(Y, -1, 0, 386, -64);
  // giriş kanadı: solda tek tek, sağa doğru ikili pencereler; köşeye yakın camlı kapı ve tabela
  { const e = giris, L = e.len, U = [L * 0.1, L * 0.29, L * 0.52, L * 0.66, L * 0.77]; for (let k = 0; k < 4; k++) for (const [i, u] of [...U, L * 0.92].entries()) { if (!k && i > 2) continue; pen(c, e, u, i === 5 ? 0.95 : 1.75, y + (k ? GF + (k - 1) * FH : 0) + 1.05, 1.6, { dog: 'siyah', soz: KOYU, sw: 0.1 }); }
    const a = L * 0.6, b = L * 0.9; boyCam(c, e, a, b, y, y + 2.65, 0.05, [40, 44, 50], 6, 'S_OFFICE', 0.5); e.box(g, a - 0.5, b + 0.4, y + 2.72, y + 3.62, 0, 0.5, board([244, 247, 250]), ''); e.box(g, a - 0.56, b + 0.46, y + 2.66, y + 2.72, 0, 0.52, col([40, 116, 196]), ''); e.box(g, a - 0.56, b + 0.46, y + 3.62, y + 3.68, 0, 0.52, col([40, 116, 196]), '');
    yaz(c, Frame.at(...xy(e, 0, 0.5), e.tx, e.tz), 'BİGA ORTAOKULU', (a + b) / 2, y + 2.98, 0.42, b - a - 0.5, 0.02, [28, 66, 128]); basamak(c, e, a - 1.2, b, y, 0.05, { layer: 'RAW', col: [176, 176, 172] }, 0.34);
    const [dx, dz] = xy(e, L * 0.24, 4.2); direk(c, dx, dz, 8.5, e); }
  // batıya bakan uzun iç yüz ve doğu yüzü
  sira(c, ic, y, esit(1.2, ic.len - 1, 10)); sira(c, dogu, y, esit(1.5, dogu.len - 1.5, 15)); sira(c, bati, y, esit(2, bati.len - 2, 4));
  // güney ucu: penceresiz, solda boydan siyah cam, dibinde kapı
  { const L = uc.len, a = L * 0.385, b = L * 0.55; camSerit(c, uc, a, b, y + 0.05, y + H - 0.1, 0.14); uc.box(g, L * 0.285, L * 0.365, y - 0.1, y + 2.5, 0, 0.05, col([30, 32, 36]), 'u'); basamak(c, uc, L * 0.25, L * 0.56, y, 0.05, { layer: 'RAW', col: [186, 186, 182] }, 0.34); }
  // kuzey: çatıyı aşan merdiven kulesi, ortasında siyah cam
  { const e = kuzey, L = e.len, a = L * 0.49, b = L * 0.75, m0 = L * 0.575, m1 = L * 0.655, T = y + H + 3.5, K = yuzler(e, b - a, 13, a, 0.3);
    sira(c, e, y, [L * 0.045, L * 0.135], 2.2); sira(c, e, y, [L * 0.25], 1.7); for (const [u, w] of [[0.345, 0.9], [0.405, 0.75], [0.455, 0.9]] as const) for (let k = 1; k < 4; k++) pen(c, e, L * u, w, y + GF + (k - 1) * FH + 1.5, w > 0.8 ? 1.1 : 0.8, { dog: 'siyah', soz: KOYU, sw: 0.08 });
    sira(c, e, y, [L * 0.795], 1.6); sira(c, e, y, [L * 0.875, L * 0.955], 2.3);
    for (const [i, k] of K.entries()) { if (i === 0) { k.rect(g, 0, k.len, bot, y + GF, 0, TAS); let q = y + GF; for (const [t, cc] of D_BANT) { k.rect(g, 0, k.len, q, y + GF + t, 0, siva(cc)); q = y + GF + t; } k.rect(g, 0, k.len, q, T, 0, siva(AK)); } else k.rect(g, 0, k.len, y + H, T, 0, siva(AK)); k.box(g, -0.15, k.len + 0.15, T - 0.28, T, 0, 0.18, siva([250, 249, 244]), ''); }
    for (const s of [bot, y + H] as const) for (const k of [K[1], K[3]]) if (s === bot) k.rect(g, k === K[1] ? 0 : k.len - 0.3, k === K[1] ? 0.3 : k.len, bot, y + H, 0, siva(AK));
    const q = tris(K.flatMap((k) => [k.ox, k.oz])); flatPoly(g, q.pts, q.t, T - 0.02, { layer: 'FLAT', col: [222, 216, 202] }); camSerit(c, K[0], m0 - a, m1 - a, y + GF - 1.2, T - 0.9, 0.12); for (const u of [(m0 + a) / 2 - a, (m1 + b) / 2 - a]) pen(c, K[0], u, 0.95, T - 2.7, 1.7, { dog: 'siyah', soz: KOYU, sw: 0.08 }); }
  bahceEsyasi(c);
}
/** Beton bahçenin kenarı: yeşil tel çit, kuzeydeki pembe duvarlı araç girişi, ladin, çöp kovası, masalar, jeneratör. */
function bahceEsyasi(c: Ctx): void {
  const g = c.o.solid, ye: RGB = [28, 86, 66];
  tel(c, [[443, -7], [440.8, -28], [434.5, -58], [429.6, -83.5]], 1.7, 2.6); tel(c, [[383.4, -20], [383.4, -46], [386.6, -54]], 1.3, 2.4);
  const pembe = { h: 0.55, s: siva([176, 92, 84]) }; bahceDuvari(c, [[371, -122.4], [393, -122.8]], pembe); bahceDuvari(c, [[404.5, -122.6], [428, -120.2]], pembe);
  agac(c, 'ladin', 386.6, -13.2, 7.5, 2.4); for (const [x, z] of [[442.6, -34], [442.2, -41.5], [440.8, -49]] as const) agac(c, 'servi', x, z, 5.5, 1.1); agac(c, 'fistikcami', 386.5, -109, 7, 3.2); agac(c, 'akasya', 409, -112, 7.5, 2.9);
  for (const [x, z] of [[394.5, 12.6], [433.5, 3.4]] as const) { const y = c.hAt(x, z), f = Frame.at(x, z, 0.94, 0.34); if (c.lod < 2) { f.box(g, -0.32, 0.32, y + 0.12, y + 1, -0.32, 0.32, col(ye), 'B'); f.box(g, -0.36, 0.36, y + 1, y + 1.08, -0.36, 0.38, col([22, 70, 54]), 'B'); } kati(c, f, -0.35, 0.35, -0.35, 0.35, y - 0.2, y + 1.08); }
  piknik(c, 391.5, 4, 0.5); piknik(c, 390.2, -2.5, 1.1); piknik(c, 432, -4.5, 0.2);
  { const [x, z] = [385.6, -38], y = c.hAt(x, z), f = Frame.at(x, z, 0.05, 1); f.box(g, -2.1, 2.1, y - 0.1, y + 1.75, -0.8, 0.8, siva([238, 238, 234]), 'B'); f.box(g, -1.6, -0.3, y + 0.4, y + 1.4, 0.8, 0.83, { layer: 'SIDING', col: [150, 154, 156] }, ''); kati(c, f, -2.1, 2.1, -0.8, 0.8, y - 0.2, y + 1.75); }
}

/** Yandaki blok: sarı-yeşil, gri ve canlı mavi bantlar; ortada geride kalan bölüm, beyaz çerçeveli camlı giriş ve iki satır tabela. */
function imamHatip(c: Ctx): void {
  const { f, W, D, y: y0 } = govde(c, 0, 1), g = c.o.solid, Y = yuzler(f, W, D), y = y0 + 0.2, bot = y0 - 1; for (const e of Y) duvar(c, e, bot, y, IHO_BANT); sapka(c, Y, Y.flatMap((e) => [e.ox, e.oz]), y + H);
  sira(c, f, y, esit(0.8, W * 0.37, 6), 1.9); sira(c, f, y, esit(W * 0.61, W - 0.8, 7), 1.9); for (let k = 1; k < 4; k++) for (const u of [W * 0.42, W * 0.49, W * 0.56]) pen(c, f, u, 1.7, y + GF + (k - 1) * FH + 1.05, 1.6, { dog: 'siyah', soz: KOYU, sw: 0.1 });
  sira(c, Y[2], y, esit(1, W - 1, 17)); for (const e of [Y[1], Y[3]]) { sira(c, e, y, [e.len * 0.16, e.len * 0.84], 1.8); camSerit(c, e, e.len * 0.42, e.len * 0.58, y + GF - 1, y + H - 0.1, 0.14); }
  const m = W * 0.5, w = siva([246, 246, 242]), O = Frame.at(...xy(f, 0, 2.2), f.tx, f.tz); f.box(g, m - 3.1, m + 3.1, y + 2.75, y + 4.2, 0, 2.2, w, ''); for (const s of [-1, 1]) { f.box(g, m + s * 2.9 - 0.2, m + s * 2.9 + 0.2, bot, y + 2.75, 0, 2.2, w, 'tu'); kati(c, f, m + s * 2.9 - 0.2, m + s * 2.9 + 0.2, 0, 2.2); } boyCam(c, f, m - 2.6, m + 2.6, y, y + 2.7, 0.06, [40, 44, 50], 5, 'S_OFFICE', 0.5);
  O.box(g, m - 2.8, m + 2.8, y + 2.95, y + 4, 0, 0.05, board([34, 104, 188]), ''); O.box(g, m - 2.68, m + 2.68, y + 3.06, y + 3.89, 0.05, 0.07, board([246, 249, 252]), ''); yaz(c, O, 'ŞEHİT YARBAY RAİF NECDET HOŞGÖR', m, y + 3.54, 0.24, 4.9, 0.09, [28, 58, 120]); yaz(c, O, 'İMAM HATİP ORTAOKULU', m, y + 3.17, 0.24, 4.2, 0.09, [28, 58, 120]);
  basamak(c, f, m - 3.4, m + 3.4, y, 2.2, { layer: 'RAW', col: [182, 182, 178] }, 0.34);
  { const e = f, a = m - 5.4, b = m + 5.4, T = y + H + 2.6, K = yuzler(e, b - a, D * 0.55, a, -1.6); for (const k of K) k.rect(g, 0, k.len, y + H, T, 0, siva(AK)); const q = tris(K.flatMap((k) => [k.ox, k.oz])); flatPoly(g, q.pts, q.t, T, { layer: 'FLAT', col: [224, 218, 204] }); }
  const [dx, dz] = xy(f, W * 0.29, 3.6); direk(c, dx, dz, 8.5, f); const [px, pz] = xy(f, W * 0.56, 11); piknik(c, px, pz, 0.1); const [qx, qz] = xy(f, W * 0.8, 14); piknik(c, qx, qz, 0.6);
}

/** Salon: altı koyu taş, üstü antrasit oluklu sac; doğu ucunda beyaz, büyük camlı bölüm ve dış merdiven. */
function salon(c: Ctx): void {
  const { f, W, D, y: y0 } = govde(c, 0, 1), g = c.o.solid, Y = yuzler(f, W, D), y = y0 + 0.15, bot = y0 - 1, A = 4.2, T = 10.2, sac: Surf = { layer: 'SIDING', col: [66, 72, 82] }, w = siva(AK);
  for (const e of Y) { e.rect(g, 0, e.len, bot, y + A, 0, TAS); e.rect(g, 0, e.len, y + A, y + T, 0, sac); e.box(g, -0.05, e.len + 0.05, y + T - 0.1, y + T + 0.35, -0.2, 0.08, col([58, 63, 72]), 'B'); }
  { const q = tris(Y.flatMap((e) => [e.ox, e.oz])); flatPoly(g, q.pts, q.t, y + T + 0.05, { layer: 'METAL', col: [104, 122, 148] }); }
  const U = W - 6; for (const [e, a, b] of [[f, U, W], [Y[1], 0, D], [Y[2], 0, 6]] as const) { e.box(g, a, b, bot, y + T + 0.7, 0, 0.3, w, ''); kati(c, e, a, b, -0.1, 0.3); }
  const F1 = Frame.at(...xy(f, 0, 0.3), f.tx, f.tz), E1 = Frame.at(...xy(Y[1], 0, 0.3), Y[1].tx, Y[1].tz); for (const [a, h] of [[0.6, 2.7], [5.6, 2.9]] as const) { boyCam(c, F1, U + 0.9, W - 0.7, y + a, y + a + h, 0.02, [40, 44, 50], 4, 'S_OFFICE', 0.3); boyCam(c, E1, D * 0.18, D * 0.5, y + a, y + a + h, 0.02, [40, 44, 50], 6, 'S_OFFICE', 0.3); }
  for (const u of [W * 0.62, W * 0.7]) for (const v of [1.3, 6]) pen(c, f, u, 1, y + v, 2.1, { dog: 'siyah', soz: KOYU, sw: 0.08 }); for (let k = 0; k < 6; k++) pen(c, f, W * (0.06 + k * 0.09), 1.5, y + 6.4, 1.3, { dog: 'siyah', soz: KOYU, sw: 0.08 }); for (let k = 0; k < 8; k++) pen(c, Y[2], W * (0.2 + k * 0.095), 1.5, y + 6.4, 1.3, { dog: 'siyah', soz: KOYU, sw: 0.08 });
}

/** Ayhan Uysal'daki üç katlı tuğla bina: yuvarlak köşesi boydan cam, yüzünde bayrak. Kamu binası: ad yazılmadı. */
function tuglaBina(c: Ctx): void {
  const { P } = c, g = c.o.solid, Y = kenarlar(c), y = P.y0 + 0.15, bot = P.y0 - 1, F3 = 3.3, T = 3 * F3 + 0.5, tugla: Surf = { layer: 'BRICK', col: [146, 92, 74] };
  for (const e of Y) {
    const m = e.p(e.len / 2, 0, 0), yuvarlak = e.len < 4.5 && m[0] > 454 && m[2] > -66; e.rect(g, 0, e.len, bot, y + 0.5, 0, siva([120, 116, 112])); e.rect(g, 0, e.len, y + 0.5, y + T, 0, yuvarlak ? { layer: 'CURTAIN', col: [58, 92, 110] } : tugla);
    if (yuvarlak) { for (const v of [T - 2.6, T]) e.box(g, -0.05, e.len + 0.05, y + v - 0.35, y + v + 0.15, 0, 0.14, col([228, 230, 230]), ''); continue; } e.box(g, -0.05, e.len + 0.05, y + T - 0.05, y + T + 0.25, -0.2, 0.12, col([196, 188, 178]), 'B');
    if (e.len < 3) continue; const n = Math.max(1, Math.round(e.len / 3)); for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) pen(c, e, ((i + 0.5) * e.len) / n, 1.5, y + 0.5 + k * F3 + 0.85, 1.6, { dog: 'siyah', soz: [96, 128, 158], sw: 0.09 });
  }
  const q = tris(P.p); flatPoly(g, q.pts, q.t, y + T, { layer: 'FLAT', col: [186, 184, 180] }); const gun = bul(Y, 0, 1, 447, -57); bayrak(c, gun, gun.len * 0.55, y + T - 2.9, 4.2, 0.16);
}

export const OKUL: Record<string, (c: Ctx) => void> = { e5: bigaOrtaokulu, e3: imamHatip, e4: salon, w1323975716: tuglaBina };



