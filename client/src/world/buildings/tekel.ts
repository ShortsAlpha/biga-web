// Tekel Meydanı ve Okul Sokak: Dumlupınar Ortaokulu, çocuk parkı, piramit çeşme, ağaç biçimli lamba (docs/gezi/tekel-meydani.md).
// Bütün yükseklikler araziden okunur; yamaç değişirse duvarlar, çit ve park kendiliğinden oturur.
import { cali, cati, govde, korkuluk, pen, siva, yuzler, boyCam } from './evler';
import { eksen, xy, type P2 } from './dogankent';
import { building } from './facade';
import { Frame, lathe, type Surf, type V3 } from './geo';
import { col } from './kit';
import { board, ring, xz, type Ctx } from './landmarks';
import { bar } from './landmarks2';
import { MODE } from './layers';
import { Rng, type RGB } from './rng';
import { klima } from './sira';
import { FONT, putText, type FontId } from './text';

const KIRMIZI: RGB = [198, 48, 44], SARI: RGB = [238, 166, 44], MAVI: RGB = [34, 70, 160], YESIL: RGB = [24, 74, 54], KARA: RGB = [32, 32, 35], KREM: RGB = [240, 230, 190], MERMER: Surf = { layer: 'PLASTER', col: [212, 212, 209] };
const yaz = (c: Ctx, f: Frame, s: string, u: number, y: number, cap: number, w: number, d: number, cc: RGB, font: FontId = FONT.kalin): void => { if (c.lod < 2) putText(c.o.text, f, s, u, y, cap, w, d, { font, col: cc, lit: 0.004 }); };
/** Yassı şekil: köşeler (u, y), karşıdan bakınca saat yönünün tersine. */
const sekil = (c: Ctx, f: Frame, d: number, s: Surf, p: [number, number][]): void => { const q = (i: number): V3 => f.p(p[i]![0], p[i]![1], d); for (let i = 1; i + 1 < p.length; i += 2) c.o.solid.quad(q(0), q(i), q(i + 1), q(Math.min(i + 2, p.length - 1)), s); };
const disk = (c: Ctx, f: Frame, u: number, y: number, r: number, d: number, s: Surf, n = 10, ry = r): void => sekil(c, f, d, s, Array.from({ length: n }, (_, i): [number, number] => [u + Math.cos((i / n) * 6.2832) * r, y + Math.sin((i / n) * 6.2832) * ry]));
const yer = (c: Ctx, f: Frame, u: number, d: number): number => c.hAt(...xy(f, u, d));
const kati = (c: Ctx, f: Frame, a: number, b: number, d0: number, d1: number, y0?: number, y1?: number): void => c.solidRing(xz(f.p(a, 0, d0), f.p(a, 0, d1), f.p(b, 0, d1), f.p(b, 0, d0)), y0, y1);
/** Okulun arması yerine yalın bir im: beyaz halka, kırmızı göbek, altında lacivert kitap. */
function amblem(c: Ctx, f: Frame, u: number, y: number, r: number, d: number): void {
  disk(c, f, u, y, r, d, board([70, 96, 92]), 18); disk(c, f, u, y, r * 0.95, d + 0.004, board([240, 240, 238]), 18); disk(c, f, u, y + r * 0.06, r * 0.62, d + 0.008, board([214, 58, 60]), 14); if (c.lod) return;
  disk(c, f, u - r * 0.05, y + r * 0.3, r * 0.17, d + 0.012, board([246, 246, 244]), 10); disk(c, f, u + r * 0.03, y + r * 0.3, r * 0.14, d + 0.016, board([214, 58, 60]), 10);
  const b = board([40, 52, 116]); sekil(c, f, d + 0.012, b, [[u - r * 0.44, y - r * 0.34], [u, y - r * 0.5], [u, y - r * 0.1], [u - r * 0.44, y + r * 0.06]]); sekil(c, f, d + 0.012, b, [[u, y - r * 0.5], [u + r * 0.44, y - r * 0.34], [u + r * 0.44, y + r * 0.06], [u, y - r * 0.1]]);
}
/** Panel tel çit: koyu yeşil dikmeler arasında ince tel. */
function panelCit(c: Ctx, f: Frame, a: number, b: number, y: number, h: number): void {
  if (c.lod === 2) return; const g = c.o.solid, n = Math.max(1, Math.round((b - a) / 2.5)), w = (b - a) / n, m = Math.max(1, Math.round(h / 0.5)), s = col(YESIL);
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) f.pic(c.o.cut, a + i * w, a + (i + 1) * w, y + (h * k) / m, y + (h * (k + 1)) / m, 0, { layer: 'GRILLE', mode: MODE.SUBREP, variant: 3, col: YESIL }, Math.max(1, Math.round(w / 0.42)));
  for (let i = 0; i <= n; i++) f.box(g, a + i * w - 0.035, a + i * w + 0.035, y - 0.1, y + h + 0.06, -0.035, 0.035, s, 'uB');
}
/** Yokuşla kademe kademe çıkan mermer kaplı duvar, üstünde panel çit; a'dan b'ye bakınca sağı sokak. Bahçe yanı alçaksa istinat olur. */
function kademeliDuvar(c: Ctx, a: P2, b: P2, n: number, pay = 0.38, tel = 1.5): void {
  const g = c.o.solid, F = eksen(a, b), w = F.len / n;
  for (let i = 0; i < n; i++) {
    const u0 = i * w, u1 = u0 + w, h0 = yer(c, F, u0, 0.4), h1 = yer(c, F, u1, 0.4), top = Math.max(h0, h1) + pay, lo = Math.min(h0, h1, yer(c, F, u0, -2), yer(c, F, u1, -2)) - 0.6;
    F.box(g, u0, u1, lo, top, -0.13, 0.13, MERMER, 'uB'); if (c.lod < 2) F.box(g, u0 - 0.02, u1 + 0.02, top, top + 0.07, -0.19, 0.19, { layer: 'MARBLE', col: [232, 232, 230] }, 'B'); panelCit(c, F, u0, u1, top + 0.07, tel); kati(c, F, u0, u1, -0.15, 0.15);
  }
}
/** Basketbol potası: `f` direğin yerinde, dış yönü sahaya bakar. */
function pota(c: Ctx, x: number, z: number, dx: number, dz: number, direk: RGB): void {
  const g = c.o.solid, y = c.hAt(x, z), f = Frame.at(x, z, dz, -dx), s = col(direk); lathe(g, x, z, [[0.09, y - 0.3], [0.08, y + 2.9]], c.lod ? 5 : 8, s); c.solidRing(ring(x, z, 0.14, 6)); if (c.lod === 2) return;
  bar(c, f.p(0, y + 2.85, 0), f.p(0, y + 3.2, 0.95), 0.05, s); f.box(g, -0.9, 0.9, y + 2.85, y + 3.9, 0.95, 1, col([240, 241, 240]), 'B'); for (const [a, b, p, q] of [[-0.9, 0.9, 2.85, 2.91], [-0.9, 0.9, 3.84, 3.9], [-0.9, -0.84, 2.85, 3.9], [0.84, 0.9, 2.85, 3.9], [-0.3, 0.3, 3.0, 3.05], [-0.3, 0.3, 3.4, 3.45], [-0.3, -0.25, 3.0, 3.45], [0.25, 0.3, 3.0, 3.45]] as const) f.rect(g, a, b, y + p, y + q, 1.01, board([40, 42, 48]));
  const r = f.p(0, 0, 1.27); lathe(g, r[0], r[2], [[0.24, y + 3.0], [0.24, y + 3.04]], 10, col([222, 92, 34]));
}

// ---------------------------------------------------------------- Dumlupınar Ortaokulu
/** Kapı ile kursun köşesi arasındaki duvar çizgisi; sağı sokak. */
const DUVAR: [P2, P2] = [[-131.3, 381.2], [-136.45, 395.2]], KAPI: [P2, P2] = [[-136.45, 395.2], [-138.6, 400.9]], CIT: [P2, P2, number][] = [[[-138.6, 400.9], [-151, 432.1], 3], [[-151, 432.1], [-154.5, 444], 1], [[-154.5, 444], [-155.6, 448.6], 1]];
/** Üç kat, mavi-gri; üst iki katta on sekizer pencere, bir düz bir renkli çerçeveli. Zemin kat bahçelerle aynı düzlükte, sokak yanında yola gömülür. */
function dumlupinar(c: Ctx): void {
  const { f, W, D, bot } = govde(c, -0.9345, -0.356), g = c.o.solid, lod = c.lod, Y = yuzler(f, W, D), y = c.hAt(...xy(f, 5, 1.2)) + 0.12, fh = 3.4, H = 9.85, mv = siva([176, 191, 217]), alin = siva([196, 208, 228]), tas: Surf = { layer: 'ASHLAR', col: [214, 196, 176] }, s = W / 18;
  c.zeminKat(Y.flatMap((e) => [e.ox, e.oz])); for (const e of Y) { e.rect(g, 0, e.len, bot, y + H, 0, mv); if (lod < 2) e.rect(g, 0, e.len, bot, y + 0.92, 0.012, tas); e.box(g, -0.8, e.len + 0.8, y + H, y + H + 0.62, 0, 0.8, alin, ''); }
  cati(c, Y, y + H + 0.45, { egim: 0.27, sacak: 0.1, renk: [204, 116, 88], duvar: mv, alin: [184, 198, 222], tmax: 14 });
  const cerceve = (u: number, v: number, w: number, h: number, cc: RGB): void => { const t = 0.15, q = col(cc); if (lod === 2) { f.rect(g, u - w / 2 - t, u + w / 2 + t, v - t, v + h + t, 0.02, q); return; } for (const [a, b, p, r, k] of [[u - w / 2 - t, u + w / 2 + t, v + h, v + h + t, 'B'], [u - w / 2 - t, u + w / 2 + t, v - t, v, 'B'], [u - w / 2 - t, u - w / 2, v, v + h, 'tuB'], [u + w / 2, u + w / 2 + t, v, v + h, 'tuB']] as const) f.box(g, a, b, p, r, 0, 0.17, q, k.replace('B', '')); };
  for (let k = 0; k < 3; k++) for (let i = k ? 0 : 6; i < 18; i++) {
    const u = (i + 0.5) * s, v = y + 0.96 + k * fh, cc = k === 1 ? (i % 2 ? [MAVI, SARI, KIRMIZI][((i - 1) / 2) % 3] : null) : i % 2 ? null : [KIRMIZI, SARI, MAVI][(i / 2) % 3];
    if (cc) cerceve(u, v, 1.45, 1.4, cc); pen(c, f, u, 1.45, v, 1.4, { esik: [178, 192, 214], lit: 0.2 + ((i * 7 + k * 5) % 11) / 16 }); if (!lod && k) for (const [q, e, w] of [[0.4, [186, 192, 194], 0], [0.36, [208, 208, 208], 0], [0.19, [206, 158, 160], 0.05], [0.1, [156, 166, 194], -0.16]] as const) disk(c, f, u, v + 0.74 + w, q, 0.034 - q * 0.02, col([...e] as RGB), q > 0.3 ? 14 : 9); // tül perdede okulun im'i
  }
  for (const [a, b] of [[0.6, 3.6], [4.3, 7.4]] as const) { f.rect(g, a, b, y + 0.92, y + 2.6, 0.02, siva([116, 128, 150])); for (let i = 0; i < 2; i++) pen(c, Frame.at(f.ox - f.tz * 0.02, f.oz + f.tx * 0.02, f.tx, f.tz), a + ((i + 0.5) * (b - a)) / 2, 1.25, y + 1.02, 1.42, { esik: [178, 192, 214] }); }
  boyCam(c, f, 8.6, 11.7, y, y + 2.5, 0.03, [128, 134, 142], 4, 'S_OFFICE'); for (let i = 0; i < 9 && lod < 2; i++) pen(c, Y[2], ((i + 0.5) * Y[2].len) / 9, 1.9, y + 0.96 + fh, 1.4), pen(c, Y[2], ((i + 0.5) * Y[2].len) / 9, 1.9, y + 0.96 + 2 * fh, 1.4);
  if (lod < 2) { for (const u of [0.22, 15.5, 26.3, W - 0.22]) f.box(g, u - 0.055, u + 0.055, y + 0.2, y + H, 0.02, 0.13, col([172, 188, 214]), 'tu'); klima(c, f, 4, y + 2.78); klima(c, f, 12.6, y + 3.05); }
  // levha
  f.box(g, 8.55, 11.75, y + 2.8, y + 3.78, 0, 0.16, board([38, 104, 190]), ''); f.rect(g, 8.68, 11.62, y + 2.92, y + 3.66, 0.17, board([236, 240, 246])); if (lod < 2) { amblem(c, f, 9.15, y + 3.29, 0.3, 0.175); yaz(c, f, 'DUMLUPINAR', 10.55, y + 3.33, 0.24, 1.95, 0.18, [28, 48, 104]); yaz(c, f, 'ORTAOKULU', 10.55, y + 3.0, 0.24, 1.95, 0.18, [28, 48, 104]); }
  yanginMerdiveni(c, Y[1], y, H); kuzeyBahce(c, y); guneyBahce(c, y);
  for (const [a, b, n] of CIT) kademeliDuvar(c, a, b, n); kapi(c); kulube(c);
}
/** Güney yüzde çatıya kadar siyah lamalı kafes, içinde sarı-siyah dönen merdiven. */
function yanginMerdiveni(c: Ctx, f: Frame, y: number, H: number): void {
  const g = c.o.solid, a = 5.6, b = 12.4, d = 2.3, y1 = y + H - 0.15, lo = Math.min(yer(c, f, a, d), yer(c, f, b, d)), k = col(KARA); kati(c, f, a, b, 0, d, lo - 1, y1); if (c.lod === 2) { f.box(g, a, b, lo, y1, 0, d, siva([84, 90, 100]), 'u'); return; }
  const adim = c.lod ? 0.42 : 0.2; for (let u = a; u <= b + 0.01; u += adim) f.box(g, u - 0.016, u + 0.016, lo, y1, d - 0.03, d, k, 'tuB'); for (const u of [a, b]) for (let q = 0.1; q < d; q += adim) f.box(g, u - 0.016, u + 0.016, lo, y1, q - 0.016, q + 0.016, k, 'tuB');
  for (const v of [lo + 0.1, y + 3.3, y + 6.7, y1]) { f.box(g, a, b, v - 0.05, v + 0.05, d - 0.06, d + 0.02, k, 'B'); for (const u of [a, b]) f.box(g, u - 0.04, u + 0.04, v - 0.05, v + 0.05, 0, d, k, ''); } for (const u of [a, (a + b) / 2, b]) f.box(g, u - 0.05, u + 0.05, lo, y1, d - 0.08, d + 0.02, k, 'tuB');
  const n = 6, sr = col([226, 176, 46]), kr = col([44, 42, 42]); for (let i = 0; i < n; i++) { const v0 = y + (i * (H - 2.6)) / n, v1 = y + ((i + 1) * (H - 2.6)) / n, ge = i % 2 === 1, p = ge ? b - 1 : a + 1, q = ge ? a + 1 : b - 1, e0 = ge ? 1.2 : 0.12, e1 = e0 + 0.95, A = f.p(p, v0, e0), B = f.p(p, v0, e1), C = f.p(q, v1, e1), E = f.p(q, v1, e0), up = (w: V3, t: number): V3 => [w[0], w[1] + t, w[2]];
    if (ge) { g.quad(B, A, E, C, kr); g.quad(A, B, C, E, kr); } else { g.quad(A, B, C, E, kr); g.quad(B, A, E, C, kr); } for (const [P, Q] of [[A, E], [B, C]] as const) { g.quad(P, Q, up(Q, 0.28), up(P, 0.28), sr); g.quad(Q, P, up(P, 0.28), up(Q, 0.28), sr); } f.box(g, Math.min(q, ge ? a : b), Math.max(q, ge ? a : b), v1 - 0.08, v1, 0.12, 2.15, kr, 'B'); }
}
/** Kapı yanındaki bahçe: krem duvarlar, turuncu direkli pota, doğuda komşunun beyaz yan duvarında okulun adı; kuzeyde krem ek yapı. */
function kuzeyBahce(c: Ctx, y: number): void {
  const g = c.o.solid, kr = siva(KREM), D1: P2[] = [[-115.6, 391.6], [-110.6, 394.6], [-109.9, 397], [-114.2, 407.4]];
  for (let i = 0; i + 1 < D1.length; i++) { const F = eksen(D1[i]!, D1[i + 1]!), lo = Math.min(yer(c, F, 0, -1), yer(c, F, F.len, -1), y) - 0.8; F.box(g, 0, F.len, lo, y + 2.3, -0.1, 0.1, kr, 'uB'); if (c.lod < 2) F.box(g, 0, F.len, y + 2.3, y + 2.38, -0.16, 0.16, col([196, 116, 92]), 'B'); kati(c, F, 0, F.len, -0.12, 0.12); }
  pota(c, -113, 399.6, -1, 0.05, [226, 104, 40]); for (const [x, z, r, h] of [[-115.9, 393.4, 0.7, 1.9], [-112.2, 395.4, 1, 2.6]] as const) cali(c, x, z, r, h);
  // ek yapı: kursun güney yanına yaslı tek kat, gri oluklu çatı, demirli pencereler
  const E = eksen([-133.8, 385.8], [-115.6, 391.6]), B = eksen([-131.9, 379.9], [-133.8, 385.8]), S = eksen([-115.6, 391.6], [-113.7, 385.8]), L = E.len, h = y + 2.75, lo = y - 1; for (const F of [E, B, S]) F.rect(g, 0, F.len, lo, h, 0, kr);
  const ust = h + 0.75, P = (u: number, d: number, v: number): V3 => E.p(u, v, d), me: Surf = { layer: 'METAL', col: [134, 134, 130] }; g.quad(P(-0.3, 0.45, h - 0.05), P(L + 0.3, 0.45, h - 0.05), P(L + 0.3, -6.2, ust), P(-0.3, -6.2, ust), me, [0, 0, L / 2, 0, L / 2, 3.4, 0, 3.4]); g.quad(P(L + 0.3, 0.45, h - 0.07), P(-0.3, 0.45, h - 0.07), P(-0.3, -6.2, ust - 0.02), P(L + 0.3, -6.2, ust - 0.02), siva([180, 176, 160]));
  for (const [F, w] of [[B, 1], [S, -1]] as const) sekil(c, F, 0, kr, w > 0 ? [[0, h - 0.01], [F.len, h - 0.01], [0, ust]] : [[0, h - 0.01], [F.len, h - 0.01], [F.len, ust]]); for (const u of [5.2, 10.5, 15.6]) pen(c, E, u, 1.35, y + 0.95, 1.15, { demir: [236, 236, 232] }); pen(c, B, 4, 1.1, y + 0.95, 1.2, { demir: [236, 236, 232] });
  c.solidRing(xz(E.p(0, 0, 0), E.p(L, 0, 0), S.p(S.len, 0, 0), B.p(0, 0, 0)), lo, ust);
}
/** Güney bahçe: yolun dört metre altında, boyalı krem duvar, küçük kale, bank ve köşede sokaktan inen beton basamaklar. */
function guneyBahce(c: Ctx, y: number): void {
  const g = c.o.solid, F = eksen([-131.2, 457.2], [-131.2, 441.2]); // dışı batı: bahçeye bakar
  F.box(g, 0, F.len, Math.min(y, yer(c, F, 0, 0), yer(c, F, F.len, 0)) - 0.8, y + 2.1, -0.1, 0.1, siva(KREM), 'uB'); kati(c, F, 0, F.len, -0.12, 0.12); kademeliDuvar(c, [-155.6, 448.6], [-131.2, 457.2], 4); if (c.lod === 2) return;
  disk(c, F, 8.4, y + 1.25, 0.42, 0.11, col([92, 176, 216]), 9, 0.36); for (let i = 0; i < 5; i++) disk(c, F, 8.4 + Math.cos(i * 1.257) * 0.42, y + 1.25 + Math.sin(i * 1.257) * 0.36, 0.13, 0.112, col([92, 176, 216]), 7); for (const e of [-0.13, 0.13]) disk(c, F, 8.4 + e, y + 1.32, 0.06, 0.118, col([28, 34, 44]), 7); F.rect(g, 8.22, 8.58, y + 1.06, y + 1.1, 0.118, col([28, 34, 44]));
  for (const [u, v] of [[8, 0.62], [8.7, 0.58], [9.5, 1.5]] as const) { disk(c, F, u - 0.055, y + v, 0.075, 0.112, col([206, 60, 66]), 7); disk(c, F, u + 0.055, y + v, 0.075, 0.112, col([206, 60, 66]), 7); sekil(c, F, 0.112, col([206, 60, 66]), [[u - 0.125, y + v - 0.02], [u, y + v - 0.17], [u + 0.125, y + v - 0.02]]); }
  const K = Frame.at(-133, 448.8, 0, -1), v = c.hAt(-133, 448.8), w = col([208, 210, 210]); for (const e of [-1.2, 1.2]) { bar(c, K.p(e, v, 0), K.p(e, v + 1.6, 0), 0.035, w); bar(c, K.p(e, v + 1.6, 0), K.p(e, v, -0.8), 0.03, w); } bar(c, K.p(-1.2, v + 1.6, 0), K.p(1.2, v + 1.6, 0), 0.035, w); kati(c, K, -1.25, 1.25, -0.85, 0.05, v - 0.5, v + 1.6); K.pic(c.o.cut, -1.2, 1.2, v, v + 1.6, -0.3, { layer: 'GRILLE', mode: MODE.SUBREP, variant: 3, col: [214, 216, 214] }, 6);
  pota(c, -133.2, 451.2, -1, 0, [120, 128, 132]); const B = Frame.at(-133.2, 453.3, 0, -1), q = c.hAt(-133.2, 453.3); for (const d of [0, 0.16, 0.32]) B.box(g, -0.8, 0.8, q + 0.42, q + 0.46, d, d + 0.12, { layer: 'WOOD', col: [150, 116, 84] }, 'B'); for (const e of [-0.65, 0.65]) B.box(g, e - 0.03, e + 0.03, q, q + 0.42, 0.04, 0.4, col(KARA), '');
  // basamaklar sokağın köşesinden bahçeye iner
  const M = eksen([-153.3, 446.9], [-146.2, 449.4]), st = yer(c, M, 0, 0), n = Math.max(1, Math.min(10, Math.round((st - y) / 0.42))), bt: Surf = { layer: 'RAW', col: [202, 200, 194] }; for (let i = 0; i < n; i++) { const u = (i * M.len) / n, t = st - ((i + 1) * (st - y)) / (n + 1); M.box(g, u, u + M.len / n, y - 0.8, t, -1.7, 1.7, bt, 'u'); kati(c, M, u, u + M.len / n, -1.7, 1.7, y - 1, t); }
}
/** Yıldız desenli siyah kesme metal sürgülü kapı; içeri girilebilsin diye üçte biri açık durur. */
function kapi(c: Ctx): void {
  const g = c.o.solid, F = eksen(...KAPI), n = 7, a = 2.2, w = 0.87, y = Math.max(yer(c, F, a, 0), yer(c, F, F.len, 0)) + 0.06, h = 1.85, d = -0.3, k = col(KARA), R = Frame.edge(F.p(F.len, 0, 0)[0], F.p(F.len, 0, 0)[2], F.ox, F.oz);
  for (const u of [F.len - 0.05, F.len + 0.35]) F.box(g, u - 0.05, u + 0.05, y - 0.5, y + 2.3, d - 0.05, d + 0.05, col(YESIL), 'uB'); kati(c, F, a, a + n * w, d - 0.06, d + 0.06); if (c.lod === 2) { F.rect(g, a, a + n * w, y, y + h, d, col([92, 92, 92])); return; }
  for (let i = 0; i <= n; i++) F.box(g, a + i * w - 0.03, a + i * w + 0.03, y, y + h, d - 0.03, d + 0.03, k, 'uB'); for (const v of [0, h - 0.06]) F.box(g, a, a + n * w, y + v, y + v + 0.06, d - 0.03, d + 0.03, k, 'B');
  if (c.lod) { for (let i = 0; i < n; i++) F.pic(c.o.cut, a + i * w, a + (i + 1) * w, y, y + h, d, { layer: 'GRILLE', mode: MODE.SUBREP, variant: 2, col: KARA }, 1); }
  else { const r = 0.43, t = 0.015, cz = (u0: number, v0: number, u1: number, v1: number): void => { const du = u1 - u0, dv = v1 - v0, l = Math.hypot(du, dv) || 1, p = (-dv / l) * t, q = (du / l) * t; g.quad(F.p(u0 - p, v0 - q, d), F.p(u1 - p, v1 - q, d), F.p(u1 + p, v1 + q, d), F.p(u0 + p, v0 + q, d), k); g.quad(F.p(u1 - p, v1 - q, d), F.p(u0 - p, v0 - q, d), F.p(u0 + p, v0 + q, d), F.p(u1 + p, v1 + q, d), k); };
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const U = a + (i + 0.5) * w, V = y + 0.06 + ((j + 0.5) * (h - 0.12)) / 2; for (let q = 0; q < 10; q++) { const A = (q * Math.PI) / 5, B = A + Math.PI / 10, C = A + Math.PI / 5, x = (e: number, z: number) => U + Math.cos(e) * r * z, v = (e: number, z: number) => V + Math.sin(e) * r * z * 1.05; cz(x(A, 1), v(A, 1), x(B, 0.52), v(B, 0.52)); cz(x(B, 0.52), v(B, 0.52), x(C, 1), v(C, 1)); cz(x(A, 0.24), v(A, 0.24), x(B, 0.52), v(B, 0.52)); cz(x(B, 0.52), v(B, 0.52), x(C, 0.24), v(C, 0.24)); cz(x(A, 0.24), v(A, 0.24), x(C, 0.24), v(C, 0.24)); } } }
  const u = a + 1.55; for (const [f, m] of [[F, u], [R, F.len - u]] as const) { const e = f === F ? d + 0.04 : -d + 0.04; f.box(g, m - 0.4, m + 0.4, y + 0.75, y + 1.45, e, e + 0.02, board([236, 236, 234]), 'B'); if (c.lod) continue; disk(c, f, m, y + 1.28, 0.12, e + 0.025, board(KIRMIZI), 12); disk(c, f, m, y + 1.28, 0.09, e + 0.028, board([246, 246, 244]), 12); yaz(c, f, 'P', m, y + 1.22, 0.12, 0.2, e + 0.032, [30, 30, 32]); yaz(c, f, 'OKUL ÖNÜDÜR', m, y + 1, 0.085, 0.72, e + 0.03, [30, 30, 32]); yaz(c, f, 'PARK YAPILMAZ', m, y + 0.86, 0.085, 0.72, e + 0.03, [30, 30, 32]); }
}
/** Taş kaplı, yeşil kiremitli nöbetçi kulübesi; önünde mermer duvarda el yazısı üç söz. */
function kulube(c: Ctx): void {
  const g = c.o.solid, L = eksen(...DUVAR), yc = yer(c, L, 11.8, -1.6) + 0.08, H = 2.45, Y = yuzler(L, 2.4, 2.3, 10.7, -0.4), tas: Surf = { layer: 'RUBBLE', col: [214, 172, 128] }, ah: Surf = { layer: 'WOOD', col: [212, 152, 98] };
  for (const e of Y) { e.rect(g, 0, e.len, yc - 1, yc + H, 0, tas); if (c.lod < 2) for (const u of [0.06, e.len - 0.06]) e.box(g, u - 0.09, u + 0.09, yc - 0.5, yc + H, 0, 0.05, ah, 'tu'); } c.solidRing(Y.flatMap((e) => [e.ox, e.oz])); cati(c, Y, yc + H, { egim: 0.52, sacak: 0.6, renk: [84, 104, 92], duvar: tas, alin: [228, 230, 230], alt: [206, 206, 200] });
  const o = Y[0]; if (c.lod < 2) { o.pic(g, 0.25, 1.35, yc + 1.5, yc + 2.24, 0.03, { layer: 'PAPER', mode: MODE.SUB, variant: 2 }); yaz(c, o, 'DUMLUPINAR ORTAOKULU', 1.2, yc + 1.2, 0.18, 2.25, 0.05, [38, 34, 34]); pen(c, Y[1], 1.15, 1.3, yc + 0.95, 1.1, { dog: 'siyah' }); }
  // mermer duvar kursun köşesinden kapıya
  for (const [a, b] of [[0.2, 5], [5, 9.8], [9.8, 14.7]] as const) { const h0 = yer(c, L, a, 0.4), h1 = yer(c, L, b, 0.4), top = Math.max(h0, h1) + (a > 9 ? 0.95 : 0.6), lo = Math.min(h0, h1, yer(c, L, a, -1.5), yer(c, L, b, -1.5)) - 0.6; L.box(g, a, b, lo, top, -0.12, 0.12, MERMER, 'uB'); if (c.lod < 2) L.box(g, a, b, top, top + 0.06, -0.17, 0.17, { layer: 'MARBLE', col: [232, 232, 230] }, 'B'); kati(c, L, a, b, -0.14, 0.14); if (a < 9) panelCit(c, L, a < 1 ? 2.9 : a, b, top + 0.06, 1.4);
    if (a > 9 && c.lod < 2) { const m = (h0 + h1) / 2; yaz(c, L, 'Sevgi,', 10.7, m + 0.42, 0.32, 1.35, 0.13, [156, 44, 50], FONT.elyazi); yaz(c, L, 'Eğitim,', 12.2, m + 0.42, 0.32, 1.45, 0.13, [40, 44, 86], FONT.elyazi); yaz(c, L, 'Başarı', 13.75, m + 0.42, 0.32, 1.4, 0.13, [38, 40, 44], FONT.elyazi); } }
  { const v = Math.max(yer(c, L, 0.3, 0.3), yer(c, L, 2.7, 0.3)) + 0.05; L.box(g, 0.25, 2.75, v - 0.5, v + 1.15, 0.12, 0.17, siva([82, 84, 90]), 'u'); if (c.lod < 2) { yaz(c, L, 'Dumlupınar', 1.5, v + 0.78, 0.2, 2.1, 0.18, [226, 226, 222], FONT.elyazi); yaz(c, L, 'ORTAOKULU', 1.5, v + 0.45, 0.17, 2, 0.18, [226, 226, 222]); yaz(c, L, '1934', 1.5, v + 0.13, 0.17, 1, 0.18, [226, 226, 222]); } }
}
/** Merkez Kur'an Kursu (kayıtla çizilir): okula bakan beyaz kalkan duvarı, 1934 ve okulun im'i, kuzey-güney mahyalı kiremit çatı. */
function kursKalkani(c: Ctx): void {
  const g = c.o.solid, y = c.P.y0 + 0.02 + 6.3, G = eksen([-131, 380], [-110.4, 386.7]), a = -0.3, b = 14.8, m = 7.2, h = 2.6, dr = -7, N = eksen([-115.3, 377.46], [-128.8, 372.87]), M = N.len * 0.503, ki: Surf = { layer: 'TILE', col: [196, 108, 80] }, bz = siva([246, 246, 244]); /** Arka kenar haritadaki izin kuzey yüzüdür; öne koşut değil. */
  const A = (u: number, v: number, d: number): V3 => (d === dr ? N.p(((b - u) / (b - a)) * N.len, v, 0.2) : G.p(u, v, d)), k = (u0: number, v0: number, u1: number, v1: number): void => { const w = Math.hypot(u1 - u0, v1 - v0) / 2.2; g.quad(A(u0, v0, 0.35), A(u1, v1, 0.35), A(u1, v1, dr), A(u0, v0, dr), ki, u0 < u1 ? [0, 0, 0, w, 3.6, w, 3.6, 0] : undefined); };
  sekil(c, G, 0.04, bz, [[a, y - 0.35], [b, y - 0.35], [b, y], [m, y + h], [a, y]]); sekil(c, N, 0, siva([214, 196, 170]), [[0, y], [N.len, y], [M, y + h]]);
  // boş arsaya bakan yüz: yıkılan evlerin sıva ve tuğla izi
  if (c.lod < 2) { const lo = Math.min(yer(c, N, 1, 0.5), yer(c, N, N.len - 1, 0.5)) - 0.4, W = N.len, r = new Rng(1934); N.rect(g, 0, W, lo, y, 0.02, { layer: 'PLASTER_OLD', col: [206, 184, 156] }); sekil(c, N, 0.02, { layer: 'PLASTER_OLD', col: [206, 184, 156] }, [[0, y], [W, y], [M, y + h]]); sekil(c, N, 0.03, { layer: 'BRICK', col: [206, 112, 82] }, [[M - 3.6, y + 0.9], [M - 1.4, y - 1.2], [M + 1.6, y - 1.2], [M + 5.2, y + 0.55], [M, y + h - 0.1]]); for (let i = 0; i < 7; i++) { const u = r.range(0.4, W - 4.4), v = r.range(lo + 0.2, y - 2.6), w = r.range(2, 4), k = r.range(1, 2.2); sekil(c, N, 0.03 + i * 0.001, i % 2 ? { layer: 'PLASTER_OLD', col: [222, 202, 176] } : { layer: 'RUBBLE', col: [206, 180, 152] }, [[u, v + k * 0.3], [u + w * 0.35, v], [u + w * 0.8, v + k * 0.1], [u + w, v + k * 0.45], [u + w * 0.75, v + k], [u + w * 0.3, v + k * 0.9]]); } }
  k(a - 0.25, y - 0.05, m, y + h + 0.06); { const w = Math.hypot(b - m, h) / 2.2; g.quad(A(m, y + h + 0.06, 0.35), A(b + 0.25, y - 0.05, 0.35), A(b + 0.25, y - 0.05, dr), A(m, y + h + 0.06, dr), ki, [0, w, 0, 0, 3.6, 0, 3.6, w]); } if (c.lod === 2) return;
  for (const [p, q] of [[a - 0.25, m], [b + 0.25, m]] as const) bar(c, A(p, y, 0.33), A(q, y + h + 0.1, 0.33), 0.1, col([176, 88, 64])); amblem(c, G, m + 0.1, y + 1.35, 0.72, 0.05); yaz(c, G, '1934', m - 1.75, y + 0.85, 0.5, 1.6, 0.055, [40, 42, 48], FONT.elyazi); for (const e of [-0.2, 0.2]) { disk(c, G, m + 1.75 + e, y + 0.95, 0.22, 0.05, board([44, 46, 52]), 12, 0.15); disk(c, G, m + 1.75 + e, y + 0.95, 0.15, 0.055, board([244, 244, 242]), 12, 0.09); }
}
/** Bahçeye bakan komşu ev: yüksek beyaz yan duvarda okulun im'i ve el yazısı. */
function okulunBeyazDuvari(c: Ctx): void {
  const g = c.o.solid, F = eksen([-107.5, 395.2], [-110.4, 403.9]), y = c.hAt(-116, 397), top = Math.max(y + 6, c.P.y0 + c.P.b.h), bz = siva([246, 247, 248]); for (const e of [F, eksen([-110.4, 403.9], [-112.8, 409.3])]) { e.box(g, 0, e.len, y + 2.6, top, -0.05, 0.05, bz, 'uB'); e.rect(g, 0, e.len, y + 2.1, y + 2.6, 0.05, siva([112, 44, 44])); if (c.lod < 2) e.box(g, 0, e.len, top, top + 0.12, -0.12, 0.14, col([184, 106, 82]), 'B'); }
  if (c.lod === 2) return; amblem(c, F, 5.4, y + 5, 0.7, 0.06); yaz(c, F, 'Dumlupınar Ortaokulu', 5.4, y + 3.75, 0.5, 6.4, 0.06, [44, 46, 54], FONT.elyazi); yaz(c, F, 'Sevgi,', 3.7, y + 3.15, 0.36, 1.6, 0.06, [186, 52, 60], FONT.elyazi); yaz(c, F, 'Eğitim,', 5.35, y + 3.15, 0.36, 1.7, 0.06, [44, 60, 140], FONT.elyazi); yaz(c, F, 'Başarı', 7, y + 3.15, 0.36, 1.6, 0.06, [40, 110, 88], FONT.elyazi);
}

// ---------------------------------------------------------------- Çocuk parkı, çeşme, lamba
/** Üst yolun istinat duvarı (kuzeyden güneye). */
const UST: P2[] = [[-128.2, 317.4], [-132, 335], [-135.2, 353]];
/** Parka bakan açık mavi duvar, üstünde çocuk resimleri; tepesinde siyah ferforje korkuluk. */
function resimliDuvar(c: Ctx): void {
  const g = c.o.solid, toplam = 37, r = new Rng(1923); let gecen = 0;
  for (let i = 0; i + 1 < UST.length; i++) {
    const F = eksen(UST[i + 1]!, UST[i]!), n = Math.round(F.len / 3), w = F.len / n, son = gecen + F.len; // güneyden kuzeye: dışı doğu, parka bakar
    for (let k = 0; k < n; k++) {
      const u0 = k * w, u1 = u0 + w, t = (u: number) => (son - u) / toplam, ic = (u: number) => yer(c, F, u, 0.5), ust = (u: number) => Math.max(ic(u) + 0.35 + 1.45 * t(u), yer(c, F, u, -0.9) + 0.12), a0 = ic(u0) - 0.5, a1 = ic(u1) - 0.5, t0 = ust(u0), t1 = ust(u1), P = (u: number, v: number, d: number): V3 => F.p(u, v, d), mv = col([98, 184, 214]), bt: Surf = { layer: 'RAW', col: [206, 204, 198] };
      g.quad(P(u0, a0, 0.12), P(u1, a1, 0.12), P(u1, t1, 0.12), P(u0, t0, 0.12), mv); g.quad(P(u1, a1, -0.12), P(u0, a0, -0.12), P(u0, t0, -0.12), P(u1, t1, -0.12), bt); g.quad(P(u0, t0, 0.12), P(u1, t1, 0.12), P(u1, t1, -0.12), P(u0, t0, -0.12), bt); kati(c, F, u0, u1, -0.14, 0.14);
      if (c.lod === 2) continue; const m = (t0 + t1) / 2; F.pic(c.o.cut, u0, u1, m, m + 0.92, 0, { layer: 'RAIL', mode: MODE.SUBREP, variant: 1, col: KARA }, 3); F.box(g, u0 - 0.03, u0 + 0.03, m - 0.1, m + 1, -0.03, 0.03, col(KARA), 'uB');
      g.quad(P(u0, ic(u0) - 0.1, 0.125), P(u1, ic(u1) - 0.1, 0.125), P(u1, ic(u1) + 0.16 + r.range(0, 0.16), 0.125), P(u0, ic(u0) + 0.16 + r.range(0, 0.16), 0.125), col([104, 170, 84])); const boy = m - ic((u0 + u1) / 2); if (boy < 0.6) continue; for (const q of [0.17, 0.5, 0.83]) resim(c, F, u0 + w * q, ic(u0 + w * q), Math.min(1.7, boy), r);
    }
    gecen = son;
  }
}
/** Tek bir çocuk resmi: çiçek, güneş, balon, kalp, kelebek, bulut, balık ya da ayıcık. */
function resim(c: Ctx, f: Frame, u: number, y: number, h: number, r: Rng): void {
  const k = r.int(8), R: RGB[] = [[232, 74, 66], [246, 196, 60], [240, 128, 60], [236, 120, 170], [250, 250, 246], [150, 96, 180]], a = col(r.pick(R)), b = col(r.pick(R)), sr = col([246, 200, 56]), d = 0.13, v = y + h * r.range(0.48, 0.58), q = Math.min(0.52, h * 0.36) * r.range(0.85, 1.05), D = (x: number, z: number, e: number, s: Surf, o = 0, ey = e): void => disk(c, f, u + x * q, v + z * q, e * q, d + o, s, c.lod ? 6 : 9, ey * q);
  if (k === 0) { f.rect(c.o.solid, u - 0.02, u + 0.02, y + 0.1, v, d, col([60, 130, 64])); for (let i = 0; i < 6; i++) D(Math.cos(i * 1.047) * 0.62, Math.sin(i * 1.047) * 0.62, 0.4, a); D(0, 0, 0.4, sr, 0.004); }
  else if (k === 1) { for (let i = 0; i < 8 && !c.lod; i++) { const w = i * 0.785, p = (t: number, e: number): [number, number] => [u + Math.cos(w + e) * t * q, v + Math.sin(w + e) * t * q]; sekil(c, f, d, col([240, 128, 50]), [p(0.75, -0.2), p(1.3, 0), p(0.75, 0.2)]); } D(0, 0, 0.8, sr, 0.004); D(-0.28, 0.15, 0.09, col([40, 40, 44]), 0.008); D(0.28, 0.15, 0.09, col([40, 40, 44]), 0.008); }
  else if (k === 2) { for (const [x, z, s] of [[-0.55, 0.3, a], [0.5, 0.55, b]] as const) { D(x, z, 0.44, s, 0, 0.54); f.rect(c.o.solid, u + x * q - 0.008, u + x * q + 0.008, v - q, v + (z - 0.5) * q, d, col([240, 240, 240])); } }
  else if (k === 3) { D(-0.36, 0.2, 0.42, a); D(0.36, 0.2, 0.42, a); sekil(c, f, d, a, [[u - 0.72 * q, v + 0.02 * q], [u, v - 0.85 * q], [u + 0.72 * q, v + 0.02 * q]]); }
  else if (k === 4) { for (const x of [-0.5, 0.5]) { D(x, 0.35, 0.46, a); D(x * 0.85, -0.35, 0.34, b); } D(0, 0, 0.12, col([44, 40, 44]), 0.004, 0.62); }
  else if (k === 5) { for (const [x, z, e] of [[-0.6, 0, 0.42], [0, 0.18, 0.56], [0.62, 0, 0.4]] as const) D(x, z + 0.3, e, col([248, 250, 250])); }
  else if (k === 6) { D(0, 0, 0.75, a, 0, 0.45); sekil(c, f, d, a, [[u + 0.6 * q, v], [u + 1.15 * q, v - 0.4 * q], [u + 1.15 * q, v + 0.4 * q]]); D(-0.4, 0.1, 0.1, col([250, 250, 250]), 0.004); D(0.1, 0, 0.12, b, 0.004, 0.42); }
  else { const br = col([164, 112, 70]); D(-0.42, 0.62, 0.24, br); D(0.42, 0.62, 0.24, br); D(0, -0.55, 0.6, br); D(0, 0.2, 0.56, br, 0.003); D(0, 0.02, 0.24, col([232, 200, 160]), 0.006); D(-0.2, 0.32, 0.07, col([36, 32, 32]), 0.007); D(0.2, 0.32, 0.07, col([36, 32, 32]), 0.007); }
}
/** "Sağından geç": mavi yuvarlak levhada eğik beyaz ok; altında sarı-siyah engel levhası ya da park yasağı. (nx, nz) okuyana bakar. */
function gecLevhasi(c: Ctx, x: number, z: number, nx: number, nz: number, engel: boolean): void {
  if (c.lod === 2) return; const g = c.o.solid, y = c.hAt(x, z), l = Math.hypot(nx, nz), f = Frame.at(x, z, nz / l, -nx / l), b = Frame.at(x, z, -nz / l, nx / l), gri = col([150, 152, 154]); lathe(g, x, z, [[0.035, y - 0.2], [0.035, y + 2.5]], 6, col([60, 62, 66])); c.solidRing(ring(x, z, 0.1, 5));
  disk(c, f, 0, y + 2.25, 0.33, 0.05, board([240, 242, 246]), 18); disk(c, f, 0, y + 2.25, 0.305, 0.055, board([28, 84, 176]), 18); disk(c, b, 0, y + 2.25, 0.33, 0.02, gri, 14); const p = (u: number, v: number): [number, number] => [(u + v) * 0.7071, y + 2.25 + (v - u) * 0.7071], w = board([244, 246, 248]); sekil(c, f, 0.06, w, [p(-0.21, -0.035), p(0.08, -0.035), p(0.08, 0.035), p(-0.21, 0.035)]); sekil(c, f, 0.06, w, [p(0.06, -0.12), p(0.22, 0), p(0.06, 0.12)]);
  if (engel) { f.box(g, -0.25, 0.25, y + 0.95, y + 1.85, 0.03, 0.05, board([244, 184, 36]), ''); for (const v of [1.5, 0.95]) sekil(c, f, 0.055, board([28, 28, 30]), [[-0.25, y + v + 0.35], [-0.25, y + v + 0.12], [0.25, y + v], [0.25, y + v + 0.22]]); b.rect(g, -0.25, 0.25, y + 0.95, y + 1.85, -0.025, gri); }
  else { f.box(g, -0.22, 0.22, y + 1.25, y + 1.85, 0.03, 0.05, board([238, 240, 240]), ''); disk(c, f, 0, y + 1.62, 0.17, 0.055, board(KIRMIZI), 14); disk(c, f, 0, y + 1.62, 0.13, 0.058, board([30, 78, 160]), 14); b.rect(g, -0.22, 0.22, y + 1.25, y + 1.85, -0.025, gri); }
}
/** Alçak siyah ferforje çit, zemini izler. */
function ferforje(c: Ctx, a: P2, b: P2, h = 0.85): void { const F = eksen(a, b), n = Math.max(1, Math.round(F.len / 1.9)), w = F.len / n; kati(c, F, 0, F.len, -0.05, 0.05); if (c.lod === 2) return; for (let i = 0; i <= n; i++) { const y = yer(c, F, i * w, 0); F.box(c.o.solid, i * w - 0.035, i * w + 0.035, y - 0.2, y + h + 0.12, -0.035, 0.035, col(KARA), 'uB'); if (i < n) korkuluk(c, F, i * w, (i + 1) * w, yer(c, F, (i + 0.5) * w, 0) + 0.06, 0, 'ferforje', KARA, h); } }
/** Üç yüzlü sivri piramit çeşme: krem taş kenarlar, bordo granit yüzler, meydana bakan yüzde basamaklı niş ve tekne. */
function piramitCesme(c: Ctx, x: number, z: number): void {
  const g = c.o.solid, y = c.hAt(x, z), ta: Surf = { layer: 'MARBLE', col: [222, 206, 178] }, bo: Surf = { layer: 'MARBLE', col: [120, 62, 54] }, yon = Math.PI / 2 - 0.25 + Math.PI / 3, K = (r: number, i: number, v: number): V3 => [x + Math.cos(yon + (i * TAU3)) * r, v, z - Math.sin(yon + (i * TAU3)) * r];
  c.solidRing([0, 1, 2].flatMap((i) => { const p = K(1.6, i, 0); return [p[0], p[2]]; })); const kat = (r0: number, r1: number, v0: number, v1: number, s: Surf): void => { for (let i = 0; i < 3; i++) { const A = K(r0, i, v0), B = K(r0, i + 1, v0), C = K(r1, i + 1, v1), E = K(r1, i, v1); g.quad(A, B, C, E, s, [0, 0, 1.2, 0, 1.2, 0.4, 0, 0.4]); } g.quad(K(r1, 0, v1), K(r1, 1, v1), K(r1, 2, v1), K(r1, 2, v1), s); };
  kat(1.75, 1.75, y - 0.4, y + 0.22, ta); kat(1.5, 1.42, y + 0.22, y + 0.5, ta); kat(1.24, 0.03, y + 0.5, y + 3.3, ta); if (c.lod === 2) return;
  for (let i = 0; i < 3; i++) { const A = K(1.24, i, y + 0.5), B = K(1.24, i + 1, y + 0.5), T = K(0.03, i, y + 3.3), T2 = K(0.03, i + 1, y + 3.3), F = Frame.edge(A[0], A[2], B[0], B[2]), o = 0.02, P = (s: number, t: number): V3 => { const l: V3 = [A[0] + (T[0] - A[0]) * t, A[1] + (T[1] - A[1]) * t, A[2] + (T[2] - A[2]) * t], q: V3 = [B[0] + (T2[0] - B[0]) * t, B[1] + (T2[1] - B[1]) * t, B[2] + (T2[2] - B[2]) * t]; return [l[0] + (q[0] - l[0]) * s - F.tz * o, l[1] + (q[1] - l[1]) * s, l[2] + (q[2] - l[2]) * s + F.tx * o]; };
    g.quad(P(0.12, 0.03), P(0.88, 0.03), P(0.6, 0.8), P(0.4, 0.8), bo, [0, 0, 0.8, 0, 0.6, 1.2, 0.2, 1.2]); if (i) continue;
    const L = F.len, u = L / 2, yy = y + 0.5, ko: Surf = { layer: 'MARBLE', col: [74, 44, 40] }; for (let k = 0; k < 4; k++) F.box(g, u - 0.46 + k * 0.11, u + 0.46 - k * 0.11, yy + 0.35 + k * 0.17, yy + 0.52 + k * 0.17, -0.5, 0.02 - (yy + 0.52 + k * 0.17 - y - 0.5) * 0.22, ko, 'u'); F.box(g, u - 0.55, u + 0.55, y + 0.22, y + 0.72, -0.05, 0.42, ta, ''); F.box(g, u - 0.42, u + 0.42, y + 0.72, y + 0.73, 0.03, 0.34, col([84, 96, 98]), ''); const p = F.p(u, yy + 0.72, -0.02); bar(c, p, [p[0] - F.tz * 0.16, p[1], p[2] + F.tx * 0.16], 0.02, col([196, 176, 110])); }
}
const TAU3 = (Math.PI * 2) / 3;
/** Sarı-mor kule, düz kırmızı ve dönen mavi kaydırak. */
function kaydirakSeti(c: Ctx, x: number, z: number): void {
  const g = c.o.solid, y = c.hAt(x, z), f = Frame.at(x, z, 0.24, -0.97), sr = col([240, 184, 48]), mo = col([106, 70, 156]), ki = col(KIRMIZI), mv = col([36, 84, 178]), n = c.lod ? 5 : 7, V = 1.45, direk = (u: number, d: number, h: number, s: Surf): void => { const p = f.p(u, 0, d); lathe(g, p[0], p[2], [[0.055, y - 0.25], [0.055, y + h], [0.09, y + h + 0.05], [0.02, y + h + 0.14]], n, s); };
  for (const u of [-0.6, 0.6]) for (const d of [-0.6, 0.6]) direk(u, d, 2.75, sr); f.box(g, -0.66, 0.66, y + V - 0.08, y + V, -0.66, 0.66, col([86, 88, 94]), 'B'); kati(c, f, -0.7, 0.7, -0.7, 0.7); if (c.lod === 2) return;
  f.box(g, -0.62, 0.62, y + V + 0.1, y + V + 0.85, -0.65, -0.6, mo, 'B'); disk(c, Frame.at(...xy(f, 0, 0.62), f.tx, f.tz), 0, y + V + 1.45, 0.42, 0.02, sr, 14); f.box(g, -0.6, 0.6, y + V + 1.05, y + V + 1.3, 0.56, 0.62, sr, 'B'); f.box(g, -0.6, 0.6, y + V + 1.05, y + V + 1.3, -0.62, -0.56, mo, 'B');
  // kırmızı oluk güneye iner
  { const w = 0.27, A = (t: number, e: number, k = 0): V3 => f.p(-0.65 - t * 2.7, y + V - (V - 0.22) * (t < 0.86 ? t / 0.86 : 1) + k, e); for (const [t0, t1] of [[0, 0.43], [0.43, 0.86], [0.86, 1]] as const) { g.quad(A(t0, -w), A(t1, -w), A(t1, w), A(t0, w), ki); g.quad(A(t0, w), A(t1, w), A(t1, -w), A(t0, -w), ki); for (const e of [-w, w]) { g.quad(A(t0, e), A(t1, e), A(t1, e, 0.18), A(t0, e, 0.18), ki); g.quad(A(t1, e), A(t0, e), A(t0, e, 0.18), A(t1, e, 0.18), ki); } } kati(c, f, -3.35, -0.65, -0.32, 0.32); }
  // mavi oluk kuzeye dönerek iner
  { const m = c.lod ? 8 : 14, B = (t: number, r: number, k = 0): V3 => { const a = -Math.PI / 2 + t * 4.4; return f.p(1.55 + Math.cos(a) * r, y + V - (V - 0.2) * t + k, 0.05 + Math.sin(a) * r); }; for (let i = 0; i < m; i++) { const p = i / m, q = (i + 1) / m; g.quad(B(p, 0.5), B(p, 1), B(q, 1), B(q, 0.5), mv); g.quad(B(p, 1), B(p, 0.5), B(q, 0.5), B(q, 1), mv); g.quad(B(p, 1), B(q, 1), B(q, 1.05, 0.26), B(p, 1.05, 0.26), mv); g.quad(B(q, 1), B(p, 1), B(p, 1.05, 0.26), B(q, 1.05, 0.26), mv); } direk(1.55, 0.05, V, sr); }
  // merdiven sokak yanında
  for (const u of [-0.42, 0.42]) { bar(c, f.p(u, y, 2.05), f.p(u, y + V + 0.1, 0.65), 0.045, sr); bar(c, f.p(u, y + 0.75, 2.05), f.p(u, y + V + 0.85, 0.65), 0.03, sr); bar(c, f.p(u, y, 2.05), f.p(u, y + 0.75, 2.05), 0.03, sr); } for (let i = 1; i < 6; i++) f.box(g, -0.42, 0.42, y + (V * i) / 6, y + (V * i) / 6 + 0.04, 2.05 - (1.4 * i) / 6 - 0.14, 2.05 - (1.4 * i) / 6 + 0.12, col([120, 122, 126]), 'B');
}
/** Tahterevalli, döner platform, salıncak, yaylı motor. */
function oyuncaklar(c: Ctx): void {
  if (c.lod === 2) return; const g = c.o.solid, gr = col([176, 180, 182]), ki = col(KIRMIZI), bz = col([238, 238, 234]);
  { const x = -129.9, z = 335.2, y = c.hAt(x, z); lathe(g, x, z, [[0.7, y + 0.1], [0.72, y + 0.16], [0.05, y + 0.17], [0.04, y + 1]], c.lod ? 8 : 14, col([54, 70, 74])); const p = ring(x, z, 0.58, 6); for (let i = 0; i < 6; i++) { const a: V3 = [p[i * 2]!, y + 0.16, p[i * 2 + 1]!], b: V3 = [a[0], y + 0.85, a[2]], q: V3 = [x, y + 0.98, z]; bar(c, a, b, 0.02, col([70, 84, 90])); bar(c, b, q, 0.02, col([70, 84, 90])); } c.solidRing(ring(x, z, 0.72, 8)); }
  { const x = -131.1, z = 344.6, y = c.hAt(x, z), f = Frame.at(x, z, -0.2, 0.98); bar(c, f.p(-1.5, y + 0.32, 0), f.p(1.5, y + 0.86, 0), 0.06, bz); for (const [u, v] of [[-1.35, 0.35], [1.35, 0.83]] as const) { f.box(g, u - 0.22, u + 0.22, y + v, y + v + 0.07, -0.13, 0.13, ki, 'B'); f.box(g, u - Math.sign(u) * 0.32 - 0.02, u - Math.sign(u) * 0.32 + 0.02, y + v, y + v + 0.35, -0.16, 0.16, ki, 'B'); } f.box(g, -0.1, 0.1, y - 0.1, y + 0.56, -0.12, 0.12, ki, 'uB'); kati(c, f, -1.6, 1.6, -0.2, 0.2); }
  { const x = -132.6, z = 349, y = c.hAt(x, z), f = Frame.at(x, z, 0.2, -0.98); for (const u of [-1.45, 1.45]) { bar(c, f.p(u, y - 0.1, -0.75), f.p(u, y + 2.15, 0), 0.05, gr); bar(c, f.p(u, y - 0.1, 0.75), f.p(u, y + 2.15, 0), 0.05, gr); for (const d of [-0.75, 0.75]) f.box(g, u - 0.08, u + 0.08, y - 0.05, y + 0.22, d - 0.08, d + 0.08, col([240, 190, 50]), 'uB'); const p = f.p(u, 0, 0); c.solidRing(ring(p[0], p[2], 0.2, 5)); } bar(c, f.p(-1.45, y + 2.15, 0), f.p(1.45, y + 2.15, 0), 0.05, gr); for (const u of [-0.65, 0.65]) { for (const e of [-0.2, 0.2]) bar(c, f.p(u + e, y + 0.5, 0), f.p(u + e, y + 2.12, 0), 0.01, gr); f.box(g, u - 0.24, u + 0.24, y + 0.46, y + 0.52, -0.14, 0.14, col([40, 142, 96]), 'B'); f.box(g, u - 0.24, u + 0.24, y + 0.52, y + 0.76, -0.16, -0.12, col([40, 142, 96]), 'B'); } }
  { const x = -131.6, z = 340.4, y = c.hAt(x, z), f = Frame.at(x, z, 0.3, -0.95), sr = col([240, 184, 48]); lathe(g, x, z, [[0.1, y], [0.1, y + 0.32]], 6, col(KARA)); f.box(g, -0.38, 0.34, y + 0.34, y + 0.6, -0.1, 0.1, sr, 'B'); f.box(g, 0.2, 0.32, y + 0.6, y + 0.82, -0.2, 0.2, sr, 'B'); f.box(g, -0.4, -0.1, y + 0.6, y + 0.68, -0.13, 0.13, col([90, 60, 40]), 'B'); }
  // duvar dibinde ahşap banklar, mavi çöp kovası
  for (const [x, z] of [[-130.6, 337.4], [-132.2, 343.4], [-133.5, 350.6]] as const) { const y = c.hAt(x, z), f = Frame.at(x, z, 0.19, -0.98), a: Surf = { layer: 'WOOD', col: [176, 146, 104] }; for (const d of [0, 0.15, 0.3]) f.box(g, -0.85, 0.85, y + 0.42, y + 0.46, d, d + 0.12, a, 'B'); for (const v of [0.6, 0.76]) f.box(g, -0.85, 0.85, y + v, y + v + 0.11, -0.06, -0.02, a, 'B'); for (const u of [-0.7, 0.7]) { f.box(g, u - 0.025, u + 0.025, y, y + 0.42, 0, 0.42, col(KARA), ''); f.box(g, u - 0.025, u + 0.025, y + 0.42, y + 0.9, -0.09, -0.05, col(KARA), 'uB'); } kati(c, f, -0.9, 0.9, -0.1, 0.45, y - 0.2, y + 0.46); }
  { const x = -129.2, z = 339.6, y = c.hAt(x, z), f = Frame.at(x, z, 0.19, -0.98); for (const u of [-0.24, 0.24]) f.box(g, u - 0.025, u + 0.025, y, y + 0.95, -0.025, 0.025, col([44, 74, 140]), 'uB'); f.box(g, -0.2, 0.2, y + 0.3, y + 0.85, -0.17, 0.17, col([222, 226, 230]), 'B'); f.box(g, -0.24, 0.24, y + 0.88, y + 0.94, -0.2, 0.2, col([44, 74, 140]), 'B'); }
}
/** Ağaç biçimli siyah süs lambası: üç yanlı kaide, dört boruya ayrılan gövde, dışa kıvrılan kollar, aralarında tel örgü kanat. */
function agacLamba(c: Ctx, x: number, z: number): void {
  const g = c.o.solid, y = c.hAt(x, z), s = col([38, 39, 43]), F = (a: number): Frame => Frame.at(x, z, Math.cos(a), -Math.sin(a)); lathe(g, x, z, [[0.72, y - 0.2], [0.7, y + 0.05], [0.56, y + 1.55], [0.52, y + 1.58], [0.1, y + 1.6]], 6, s, { flat: true }); c.solidRing(ring(x, z, 0.72, 6));
  for (let k = 0; k < 4; k++) {
    const a = 0.5 + (k * Math.PI) / 2, f = F(a), P: [number, number][] = [[0.13, 1.5], [0.12, 4.2], [0.3, 5.3], [0.85, 6.4], [1.6, 7.05], [2.5, 7.2], [3.1, 7.0]], q = (i: number): V3 => f.p(P[i]![0], y + P[i]![1], 0);
    for (let i = 0; i + 1 < P.length; i++) { const w = i < 2 ? 0.125 : 0.115 - i * 0.012; if (c.lod === 2 && i > 0 && i % 2) continue; bar(c, q(i), c.lod === 2 ? q(Math.min(i + 2, P.length - 1)) : q(i + 1), w, s); } if (c.lod === 2) continue;
    f.box(g, 2.75, 3.45, y + 6.93, y + 7.03, -0.13, 0.13, s, 'B'); f.box(g, 2.85, 3.4, y + 6.91, y + 6.93, -0.09, 0.09, { layer: 'WHITE', mode: MODE.SIGN, col: [250, 240, 214], lit: 0.004 }, 'B');
    // iki kol arasında tel örgü
    const h = F(a + Math.PI / 2), tel = col([150, 128, 104]); for (let i = 2; i < 5; i++) for (const t of [0, 0.5]) { const m = P[i]![0] + (P[i + 1]![0] - P[i]![0]) * t, v = y + P[i]![1] + (P[i + 1]![1] - P[i]![1]) * t; bar(c, f.p(m, v, 0), h.p(m, v, 0), 0.012, tel); } if (!c.lod) for (const t of [0.2, 0.4, 0.6, 0.8]) { const mix = (i: number): V3 => { const A = f.p(P[i]![0], y + P[i]![1], 0), B = h.p(P[i]![0], y + P[i]![1], 0); return [A[0] + (B[0] - A[0]) * t, A[1], A[2] + (B[2] - A[2]) * t]; }; for (let i = 2; i < 5; i++) bar(c, mix(i), mix(i + 1), 0.01, tel); }
  }
  if (c.lod) return; for (const a of [2.4, 2.4 + Math.PI]) { const f = F(a), dik = { p: (u: number, v: number, d: number): V3 => f.p(-(v - y - 0.75), y + 0.72 + u, d) } as Frame; putText(c.o.text, dik, 'BİGA BELEDİYESİ', 0, y + 0.7, 0.14, 1.2, 0.6, { font: FONT.kalin, col: [232, 232, 228], lit: 0.004 }); putText(c.o.text, f, '2023', 0, y + 1.38, 0.11, 0.4, 0.53, { font: FONT.kalin, col: [232, 232, 228], lit: 0.004 }); }
}
/** Sokak ağzını boydan kesen demir yağmur ızgarası. */
function izgara(c: Ctx, a: P2, b: P2, w = 0.5): void {
  if (c.lod === 2) return; const g = c.o.solid, F = eksen(a, b), n = Math.ceil(F.len / 1.1), h = (u: number): number => yer(c, F, u, 0) + 0.016, s = col([52, 50, 48]), t = col([104, 100, 94]);
  for (let i = 0; i < n; i++) { const u0 = (i * F.len) / n, u1 = ((i + 1) * F.len) / n, q = (p: number, r: number, d0: number, d1: number, e: number, k: Surf): void => { const v = (u: number) => h(u0) + ((h(u1) - h(u0)) * (u - u0)) / (u1 - u0) + e; g.quad(F.p(p, v(p), d1), F.p(r, v(r), d1), F.p(r, v(r), d0), F.p(p, v(p), d0), k); }; q(u0, u1, -w / 2, w / 2, 0, s); if (!c.lod) for (let k = 0; k < 9; k++) q(u0 + ((k + 0.25) * (u1 - u0)) / 9, u0 + ((k + 0.7) * (u1 - u0)) / 9, -w / 2 + 0.03, w / 2 - 0.03, 0.006, t); q(u0, u0 + 0.05, -w / 2, w / 2, 0.008, t); }
}
/** Parkın güney ucundaki trafo: antrasit çerçeve, beyaz çift kanatlı kapılar, üstünde karalamalar; park, çeşme ve meydanın lambası da buradan çizilir. */
function trafoVePark(c: Ctx): void {
  const { f, W, D, bot } = govde(c, 1, 0), g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.1, H = 2.7, an = siva([66, 72, 82]), bz = col([228, 229, 228]);
  for (const e of Y) { e.rect(g, 0, e.len, bot, y + H, 0, an); const n = e.len > 4 ? 4 : 1, w = e.len / n; for (let i = 0; i < n; i++) { e.box(g, i * w + 0.14, (i + 1) * w - 0.14, y + 0.08, y + H - 0.22, 0, 0.05, bz, 'u'); if (c.lod === 2) continue; if (n > 1) e.rect(g, (i + 0.5) * w - 0.012, (i + 0.5) * w + 0.012, y + 0.1, y + H - 0.24, 0.056, col([120, 122, 124])); if (n > 1 && i > 1) for (const s of [-1, 1]) e.rect(g, (i + 0.5) * w + s * 0.36 - 0.24, (i + 0.5) * w + s * 0.36 + 0.24, y + 0.2, y + 0.6, 0.056, { layer: 'SHUTTER', col: [150, 140, 122] }); } }
  f.box(g, -0.12, W + 0.12, y + H, y + H + 0.14, -D - 0.12, 0.14, siva([54, 58, 66]), 'B'); c.solidRing(Y.flatMap((e) => [e.ox, e.oz]));
  if (!c.lod) { const r = new Rng(77); for (const [w, v0, cc] of [[2, 1.75, [30, 30, 34]], [2, 1.35, [30, 30, 34]], [2.1, 0.95, [30, 30, 34]], [3.7, 1.5, [204, 70, 84]], [3.8, 1.1, [204, 70, 84]]] as const) { let u: number = w, v = y + v0; for (let i = 0; i < 11; i++) { const p = u + r.range(-0.06, 0.18), q = y + v0 + r.range(-0.17, 0.17); bar(c, f.p(u, v, 0.07), f.p(p, q, 0.07), 0.016, col([...cc] as RGB)); u = p; v = q; } } }
  resimliDuvar(c); piramitCesme(c, -127.1, 320.5); kaydirakSeti(c, -129, 326.6); oyuncaklar(c); agacLamba(c, -117.3, 310.9); ferforje(c, [-124.7, 318.7], [-126, 324.6]); ferforje(c, [-127.5, 336.4], [-131.1, 353.4], 0.6);
  gecLevhasi(c, -118.5, 309.6, -0.7, -0.7, true); gecLevhasi(c, -116.6, 320.1, -0.2, -1, false);
  izgara(c, [-124.8, 293.8], [-130.4, 296.9]); izgara(c, [-133.2, 308.7], [-133.2, 313]); izgara(c, [-110, 318.6], [-112.8, 322.2]);
  // yıkılan iki evin yeri: otlar ve moloz öbekleri
  { const r = new Rng(350); for (let i = 0; i < 16; i++) cali(c, r.range(-116.5, -107.5), r.range(353, 376), r.range(0.6, 1.3), r.range(0.7, 1.7)); if (c.lod < 2) for (let i = 0; i < 12; i++) { const x = r.range(-124, -112), z = r.range(354, 371), y = c.hAt(x, z), w = r.range(0.35, 1.1); lathe(g, x, z, [[w, y - 0.1], [w * 0.7, y + w * 0.18], [w * 0.25, y + w * 0.34], [0.02, y + w * 0.38]], 7, { layer: 'RUBBLE', col: i % 3 ? [196, 176, 150] : [178, 124, 100] }, { flat: true }); } }
  // meydan ucundaki elektrik dolapları ve güneydeki çim kaplı kutu
  for (const [x, z, w, h] of [[-127.9, 316.7, 0.42, 1.6], [-125.9, 317.4, 0.36, 1.3]] as const) { const q = c.hAt(x, z), F = Frame.at(x, z, 0.97, 0.2); F.box(g, -w, w, q - 0.2, q + 0.12, -0.3, 0.3, col([172, 172, 168]), 'uB'); F.box(g, -w + 0.04, w - 0.04, q + 0.12, q + h, -0.24, 0.24, col([224, 226, 224]), 'uB'); if (c.lod < 2) F.rect(g, -0.008, 0.008, q + 0.2, q + h - 0.08, 0.245, col([140, 142, 142])); kati(c, F, -w, w, -0.3, 0.3); }
}

/** Yarım kalmış apartman: beton iskelet, tuğla dolgu, kasası takılmamış karanlık pencere boşlukları. */
function iskelet(c: Ctx): void {
  const { f, W, D, y, bot } = govde(c, 0.951, 0.31), g = c.o.solid, Y = yuzler(f, W, D), fh = 2.9, kat = 5, H = kat * fh, bt: Surf = { layer: 'RAW', col: [204, 199, 190] }, tg: Surf = { layer: 'BRICK', col: [222, 122, 88] }, bos = siva([42, 40, 40]);
  Y.forEach((e, q) => {
    const n = Math.max(2, Math.round(e.len / 3.2)), w = e.len / n; e.rect(g, 0, e.len, bot, y + H, 0, tg); for (let i = 0; i <= n; i++) { const u = Math.max(0.17, Math.min(e.len - 0.17, i * w)); e.box(g, u - 0.17, u + 0.17, bot, y + H + 0.1, 0, 0.07, bt, 'u'); } for (let k = 0; k <= kat; k++) e.box(g, 0, e.len, y + k * fh - 0.3, y + k * fh, 0, 0.08, bt, 'lr');
    if (q % 2 === 0) for (let k = 0; k < kat; k++) for (let i = 0; i < n; i++) { const m = (i + 0.5) * w, p = k ? 0.95 : 0.8; e.box(g, m - p, m + p, y + k * fh + (k ? 0.75 : 0.05), y + k * fh + 2.25, -0.3, 0.012, bos, 'lrtu'); if (c.lod < 2) e.box(g, m - p - 0.1, m + p + 0.1, y + k * fh + 2.25, y + k * fh + 2.4, 0, 0.03, bt, ''); }
    if (!c.lod) for (let i = 0; i <= n; i++) for (const d of [-0.1, 0.1]) { const u = Math.max(0.2, Math.min(e.len - 0.2, i * w)) + d; bar(c, e.p(u, y + H, -0.12), e.p(u, y + H + 0.75, -0.12), 0.012, col([128, 78, 54])); }
  });
  const T = Y.flatMap((e) => [e.ox, e.oz]); g.quad([T[6]!, y + H + 0.02, T[7]!], [T[0]!, y + H + 0.02, T[1]!], [T[2]!, y + H + 0.02, T[3]!], [T[4]!, y + H + 0.02, T[5]!], bt, [0, 0, 3, 0, 3, 4, 0, 4]); c.solidRing(T);
}
/** Zemini beyaz levhalarla kapatılmış eski dükkân: önünde boydan ince sac saçak, dibinde tahtalar. */
const kapaliZemin = (c: Ctx, a: P2, b: P2, kapi = 0): void => {
  const g = c.o.solid, F = eksen(a, b), y = c.P.y0 + 0.02, L = F.len, bz = siva([240, 238, 232]), sc: Surf = { layer: 'METAL', col: [226, 226, 222] }; F.box(g, 0.05, L - 0.05 - kapi, y - 0.3, y + 2.62, 0, 0.09, bz, 'u'); if (c.lod === 2) return;
  for (let u = 0.05; u < L - 1 - kapi; u += 1.9) F.box(g, u, u + 1.75, y + 0.02, y + 0.3 + (Math.round(u * 7) % 3) * 0.12, 0.09, 0.13, { layer: 'WOOD', col: Math.round(u * 5) % 2 ? [150, 96, 66] : [188, 160, 124] }, ''); F.box(g, 0.05, L - 0.05 - kapi, y + 1.62, y + 1.67, 0.09, 0.12, col([150, 150, 148]), '');
  const P = (u: number, v: number, d: number): V3 => F.p(u, v, d); g.quad(P(-0.05, y + 2.74, 1.3), P(L + 0.05, y + 2.74, 1.3), P(L + 0.05, y + 2.98, 0), P(-0.05, y + 2.98, 0), sc, [0, 0, L / 2, 0, L / 2, 0.6, 0, 0.6]); g.quad(P(L + 0.05, y + 2.72, 1.3), P(-0.05, y + 2.72, 1.3), P(-0.05, y + 2.96, 0), P(L + 0.05, y + 2.96, 0), siva([170, 168, 162])); F.box(g, -0.05, L + 0.05, y + 2.66, y + 2.76, 1.28, 1.33, sc, 'B');
};
/** Boş arsaya bakan dev sağır duvar: üç sıra aydınlık boşluğu, dibinde beyaz badanalı eski duvar, üstünde siyah naylon şerit. */
function sagirDuvar(c: Ctx): void {
  const g = c.o.solid, F = eksen([-120.5, 352.6], [-109, 356.8]), y = c.P.y0, L = F.len, lo = Math.min(yer(c, F, 0, 0.5), yer(c, F, L, 0.5)) - 0.4, H = 15.6; kati(c, F, 0, L * 0.9, -0.1, 0.33); F.rect(g, 0, L, lo, y + H, 0.02, { layer: 'PLASTER_OLD', col: [186, 182, 172] }); if (c.lod === 2) return;
  for (let k = 0; k < 4; k++) { const v = y + 4.6 + k * 2.95; F.box(g, L * 0.52, L * 0.52 + 2.3, v, v + 1.5, 0.02, 0.05, siva([92, 90, 86]), ''); F.rect(g, L * 0.52 + 0.12, L * 0.52 + 2.18, v + 0.12, v + 1.38, 0.055, siva([54, 54, 54])); }
  F.rect(g, 0, L, y + H - 1.1, y + H, 0.03, { layer: 'BRICK', col: [206, 112, 82] }); F.box(g, 0, L * 0.9, lo, y + 2.5, 0.02, 0.3, { layer: 'PLASTER_OLD', col: [238, 236, 230] }, 'u'); F.box(g, 0, L * 0.9, y + 2.3, y + 2.75, 0.04, 0.33, siva([40, 40, 44]), '');
  if (c.lod) return; const r = new Rng(17), m = col([44, 100, 190]); let u = 1.6, v = y + 1.2; for (let i = 0; i < 22; i++) { const p = u + r.range(-0.12, 0.34), q = y + 1.2 + r.range(-0.42, 0.42); bar(c, F.p(u, v, 0.32), F.p(p, q, 0.32), 0.05, m); u = p; v = q; }
}

/** Belediyenin Bilgi Evi: taksi durağına bakan güney yüz; kahve pencereler, içeride kapı, çocuk kütüphanesi levhası, köşede taksi yazıhanesi. */
function bilgiEvi(c: Ctx): void {
  const g = c.o.solid, y = c.P.y0 + 0.02, F = eksen([-43.7, 382.5], [-30.8, 380.3]), B = eksen([-47.9, 375.2], [-43.7, 382.5]), L = F.len, d = 0.55, K = Frame.at(F.ox - F.tz * d, F.oz + F.tx * d, F.tx, F.tz); F.box(g, 0, L, y - 0.8, y + 9.7, -0.6, d, siva([240, 241, 244]), 'u'); kati(c, F, 0, L, -0.2, d);
  for (const v of [3.3, 6.5]) K.box(g, 0, L, y + v, y + v + 0.35, 0, 0.03, siva([196, 204, 220]), 'lr'); for (let k = 0; k < 3; k++) for (const u of k ? [3.85, 7.4, 11] : [7.4, 11]) pen(c, K, u, 1.05, y + 0.95 + k * 3.2, 1.65, { dog: 'kahve' }); for (const u of [2.4, 5]) pen(c, B, u, 1.05, y + 4.15, 1.65, { dog: 'kahve' });
  boyCam(c, K, 2.6, 5.1, y, y + 2.5, 0.03, [96, 58, 40], 3, 'S_OFFICE'); K.box(g, 1.4, 2.56, y - 0.3, y + 2.85, 0, 0.1, siva([44, 46, 54]), 'u'); if (c.lod === 2) return; K.box(g, 1.52, 2.52, y + 0.95, y + 2.65, 0.1, 0.13, board([246, 200, 44]), '');
  for (const [i, s] of ['TEKEL', 'MEYDAN', 'TAKSİ'].entries()) yaz(c, K, s, 2.09, y + 2.2 - i * 0.48, 0.26, 0.78, 0.14, [24, 24, 26]); yaz(c, K, 'BİLGİ EVİ', 3.85, y + 2.75, 0.34, 2.6, 0.06, [150, 154, 160]);
  disk(c, K, 3.85, y + 3.75, 0.55, 0.05, board([40, 76, 150]), 18); disk(c, K, 3.85, y + 3.75, 0.48, 0.055, board([244, 246, 248]), 18); disk(c, K, 3.85, y + 3.75, 0.26, 0.06, board([40, 76, 150]), 12);
  K.box(g, 5.9, 9.5, y + 2.95, y + 3.95, 0.02, 0.12, board([224, 238, 236]), ''); yaz(c, K, '23 NİSAN ÇOCUK', 7.7, y + 3.52, 0.26, 3.2, 0.13, [70, 150, 130]); yaz(c, K, 'KÜTÜPHANESİ', 7.7, y + 3.12, 0.26, 3.2, 0.13, [70, 150, 130]);
}

/** Binası bu dosyada bütünüyle çizilenler. */
export const TEKEL: Record<string, (c: Ctx) => void> = { w1323974043: dumlupinar, 'tk-trafo': trafoVePark, 'tk-insaat': iskelet, w1323972147: (c) => { building(c.o, c.P, c.lod, c.places); okulunBeyazDuvari(c); } };
/** Cephe kaydıyla çizilen binaya eklenenler (kayitEk.ts). */
export const TEKEL_EK: Record<string, (c: Ctx) => void> = {
  w1323974113: kursKalkani, w1323974180: sagirDuvar, w1323974148: bilgiEvi,
  'tk-eski': (c) => kapaliZemin(c, [-106.6, 271.3], [-104.6, 264.4]), w1323974449: (c) => kapaliZemin(c, [-104.1, 264.3], [-101.1, 257], 1.4),
};
