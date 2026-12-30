// Adapark (docs/gezi/adapark.md): sosyal tesis, kapı, meyve kuleli oyun alanı, parkur, tel sahalar, çiçekli meydanın taş yatağı, halı saha, çizgili çatılı spor binası.
// Zemin, ağaç, bank, lamba ve kazıklı çit adapark.ts'te. Uzakta (lod 2) yalnız büyük parçalar çizilir.
import { ADA_CAGE, ADA_COURSE, ADA_COURT, ADA_FLOWER, ADA_PITCH, ADA_PLAY, ADA_TABLES, ADA_WALK, beside } from '../adapark';
import { inPoly } from '../geo';
import { cati, govde, pen, siva, yuzler, boyCam } from './evler';
import { eksen, xy, type P2 } from './dogankent';
import { building } from './facade';
import { Frame, lathe, type Surf, type V3 } from './geo';
import { col } from './kit';
import { board, ring, xz, type Ctx } from './landmarks';
import { bar } from './landmarks2';
import { type RGB } from './rng';
import { masaTakim } from './sira';
import { FONT, putText, type FontId } from './text';

const SIYAH: RGB = [38, 39, 42], LACI: RGB = [40, 52, 74], SARI: RGB = [240, 186, 44], KIRMIZI: RGB = [206, 44, 46], MAVI: RGB = [44, 116, 198], CIT: RGB = [38, 78, 62], AHSAP: Surf = { layer: 'WOOD', col: [150, 112, 76] }, BETON: Surf = { layer: 'PLASTER', col: [186, 183, 174] };
export const yaz = (c: Ctx, f: Frame, s: string, u: number, y: number, cap: number, w: number, d: number, cc: RGB, font: FontId = FONT.kalin): void => { if (c.lod < 2) putText(c.o.text, f, s, u, y, cap, w, d, { font, col: cc, lit: 0.004 }); };
export const disk = (c: Ctx, f: Frame, u: number, y: number, r: number, d: number, s: Surf, n = 14): void => { const q = (i: number): V3 => f.p(u + Math.cos((i / n) * 6.2832) * r, y + Math.sin((i / n) * 6.2832) * r, d); for (let i = 1; i + 1 < n; i += 2) c.o.solid.quad(q(0), q(i), q(i + 1), q(Math.min(i + 2, n - 1)), s); };
export const kati = (c: Ctx, f: Frame, a: number, b: number, d0: number, d1: number, y0?: number, y1?: number): void => c.solidRing(xz(f.p(a, 0, d0), f.p(a, 0, d1), f.p(b, 0, d1), f.p(b, 0, d0)), y0, y1);
/** İki yüzlü dörtgen: ince levhalar arkadan da görünür. */
export const cift = (c: Ctx, a: V3, b: V3, e: V3, h: V3, s: Surf, t: Surf = s): void => { c.o.solid.quad(a, b, e, h, s); c.o.solid.quad(b, a, h, e, t); };
/** Belediyenin yuvarlak imi: beyaz levha, mavi halka ve göbek. */
export const im = (c: Ctx, f: Frame, u: number, y: number, r: number, d: number): void => { disk(c, f, u, y, r, d, board([244, 245, 246]), 16); if (c.lod) return; disk(c, f, u, y, r * 0.62, d + 0.006, board([44, 78, 152]), 12); disk(c, f, u, y, r * 0.24, d + 0.012, board([244, 245, 246]), 8); };
/** İki nokta arasında boru; `r1` verilirse uca doğru açılır. */
function boru(c: Ctx, a: V3, b: V3, r: number, s: Surf, r1 = r): void {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, up: V3 = Math.abs(d[1]) > l * 0.9 ? [1, 0, 0] : [0, 1, 0], X = (p: V3, q: V3): V3 => { const v: V3 = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], m = Math.hypot(...v) || 1; return [v[0] / m, v[1] / m, v[2] / m]; }, u = X(d, up), v = X(d, u), n = c.lod === 2 ? 4 : c.lod ? 6 : 10;
  const P = (o: V3, k: number, w: number): V3 => { const t = (k / n) * 6.2832, x = Math.cos(t) * w, y = Math.sin(t) * w; return [o[0] + u[0] * x + v[0] * y, o[1] + u[1] * x + v[1] * y, o[2] + u[2] * x + v[2] * y]; };
  for (let k = 0; k < n; k++) cift(c, P(a, k, r), P(a, k + 1, r), P(b, k + 1, r1), P(b, k, r1), s);
}
const kure = (c: Ctx, x: number, y: number, z: number, r: number, s: Surf, ey = 1): void => { const n = c.lod === 2 ? 4 : c.lod ? 6 : 9; lathe(c.o.solid, x, z, Array.from({ length: n + 1 }, (_, i): [number, number] => [Math.max(0.001, Math.sin((i / n) * Math.PI) * r), y - Math.cos((i / n) * Math.PI) * r * ey]), c.lod === 2 ? 6 : c.lod ? 9 : 14, s); };
/** Saha teli: ince ağ uzaktan görünmez, onun için direkler, yatay borular ve yakında seyrek tel çizilir. */
export function tel(c: Ctx, pts: P2[], h: number, step: number): void {
  const g = c.o.solid, s = col(CIT), ip = col([84, 112, 98]); for (let i = 0; i + 1 < pts.length; i++) {
    const f = eksen(pts[i]!, pts[i + 1]!), n = Math.max(1, Math.round(f.len / step)), w = f.len / n, y = (u: number): number => c.hAt(...xy(f, u, 0)), at = (u: number, v: number): V3 => f.p(u, y(u) + v, 0); kati(c, f, 0, f.len, -0.08, 0.08);
    for (let k = 0; k <= n; k++) { const p = f.p(k * w, 0, 0); lathe(g, p[0], p[2], [[0.045, y(k * w) - 0.2], [0.045, y(k * w) + h]], c.lod ? 4 : 6, s); } for (let k = 0; k < n; k++) for (const v of c.lod === 2 ? [h] : [0.08, h / 2, h]) bar(c, at(k * w, v), at((k + 1) * w, v), 0.028, s);
    if (!c.lod) for (let k = 0; k < n; k++) { const m = Math.max(2, Math.round(w / 0.75)), r = Math.max(3, Math.round(h / 0.75)); for (let q = 1; q < m; q++) bar({ ...c, lod: 1 } as Ctx, at((k + q / m) * w, 0.08), at((k + q / m) * w, h), 0.006, ip); for (let q = 1; q < r; q++) bar({ ...c, lod: 1 } as Ctx, at(k * w, (h * q) / r), at((k + 1) * w, (h * q) / r), 0.006, ip); }
  }
}
/** Çay yanındaki alçak beton duvar, z0'dan z1'e; üstündeki korkuluk (adapark.ts, ADA_FENCES) insanı tutar. */
function cayDuvari(c: Ctx, z0: number, z1: number): void {
  const p = beside(ADA_WALK, 3.75, z0, z1, c.lod === 2 ? 24 : 6); for (let i = 0; i + 3 < p.length; i += 2) { const f = eksen([p[i]!, p[i + 1]!], [p[i + 2]!, p[i + 3]!]), y0 = c.hAt(p[i]!, p[i + 1]!), y1 = c.hAt(p[i + 2]!, p[i + 3]!); f.box(c.o.solid, 0, f.len, Math.min(y0, y1) - 0.9, (y0 + y1) / 2 + 0.34, -0.14, 0.14, BETON, 'uB'); }
}

// ---------------------------------------------------------------- Kuzey: tel saha ve parkur
/** Parkurun çerçevesi: u güneye, d çaya doğru. */
const PARKUR = (): Frame => { const { at, u } = ADA_COURSE; return Frame.at(at[0], at[1], u[0], u[1]); };
/** Çerçevenin d ekseni sokağa bakar; parkurda t çaya doğru sayılır. */
const t2d = (t: number): number => -t;
function kuzey(c: Ctx): void {
  const g = c.o.solid, K = ADA_CAGE, k: P2[] = [0, 1, 2, 3].map((i): P2 => [K[i * 2]!, K[i * 2 + 1]!]); cayDuvari(c, -1099, -903);
  { const a = k[2]!, b = k[3]!, m = (t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; tel(c, [m(0.56), b, k[0]!, k[1]!, a, m(0.46)], 4, 3); if (c.lod === 2) return; } // kapı aralığı güneyde
  const F = PARKUR(), P = (s: number, t: number, y: number): V3 => F.p(s, y, t2d(t)), Y = (s: number, t: number): number => c.hAt(...xy(F, s, t2d(t))), dr = col(LACI), direk = (s: number, t: number, h: number, w: number, bas: Surf): void => { const p = P(s, t, 0), y = Y(s, t); lathe(g, p[0], p[2], [[w * 1.7, y], [w * 1.5, y + 0.12], [w, y + 0.2], [w, y + h]], c.lod ? 6 : 9, dr); lathe(g, p[0], p[2], [[w * 1.15, y + h], [w * 1.15, y + h + 0.12], [0.01, y + h + 0.2]], c.lod ? 6 : 9, bas); c.solidRing(ring(p[0], p[2], w * 1.3, 5), y - 0.5, y + h); };
  for (const [t0, renk, tun] of [[0.85, MAVI, MAVI], [4.1, [214, 104, 54] as RGB, [236, 92, 40] as RGB]] as const) {
    const s = col(renk), m = t0 + 0.9; // şeridin ortası
    for (const [q, e] of [[36.8, 0], [37.6, 1], [38.6, 0], [39.4, 1], [40.4, 0], [41.2, 1]] as const) direk(q, t0 + 0.2 + e * 1.4, 1.25, 0.12, s);
    // denge kirişleri: iki düz, bir eğik
    for (const [a, ta, b, tb] of [[31, t0 + 0.2, 33.2, t0 + 1.5], [33.6, t0 + 1.5, 35.8, t0 + 0.4]] as const) { const p = P(a, ta, 0), q = P(b, tb, 0), f = eksen([p[0], p[2]], [q[0], q[2]]), y = Y(a, ta); f.box(g, 0, f.len, y + 0.2, y + 0.3, -0.09, 0.09, s, 'B'); for (const u of [0.25, f.len - 0.25]) f.box(g, u - 0.05, u + 0.05, y - 0.1, y + 0.2, -0.05, 0.05, dr, 'uB'); }
    // ip çerçevesi
    for (const a of [26.4, 29.4]) for (const e of [0, 1.8]) direk(a, t0 + e, 1.5, 0.07, s); { const y = Y(28, m); for (const e of [0, 1.8]) bar(c, P(26.4, t0 + e, y + 1.45), P(29.4, t0 + e, y + 1.45), 0.05, dr); for (let i = 1; i < 6; i++) { bar(c, P(26.4 + i * 0.5, t0, y + 0.3), P(26.4 + i * 0.5, t0 + 1.8, y + 0.3), 0.014, col([196, 190, 176])); } for (const e of [0.45, 0.9, 1.35]) bar(c, P(26.4, t0 + e, y + 0.3), P(29.4, t0 + e, y + 0.3), 0.014, col([196, 190, 176])); }
    // tırmanma çatısı: iki eğik tahta (üstüne çıkılır, adaLift)
    { const y = Y(23.7, m), th: Surf = { layer: 'WOOD', col: [168, 140, 122] }; for (const [a, b] of [[22, 23.7], [25.4, 23.7]] as const) { const A = P(a, t0, y), B = P(a, t0 + 1.8, y), C = P(b, t0 + 1.8, y + 1.9), D = P(b, t0, y + 1.9); cift(c, A, B, C, D, th); if (!c.lod) for (let i = 0; i < 7; i++) { const v = 0.15 + ((i * 3) % 7) * 0.11, w = 0.2 + ((i * 5) % 7) * 0.22, q: V3 = P(a + (b - a) * v, t0 + w, y + 1.9 * v + 0.05); kure(c, q[0], q[1], q[2], 0.06, col([SARI, KIRMIZI, MAVI][i % 3]!)); } } for (const e of [0, 1.8]) for (const a of [22, 25.4]) bar(c, P(a, t0 + e, y), P(23.7, t0 + e, y + 2.05), 0.06, dr); }
    // barfiks sırası
    for (const a of [17, 18.7, 20.4]) for (const e of [0, 1.8]) direk(a, t0 + e, 2.1, 0.07, s); { const y = Y(18.7, m); for (const a of [17, 18.7, 20.4]) bar(c, P(a, t0, y + 2.05), P(a, t0 + 1.8, y + 2.05), 0.04, dr); bar(c, P(17, t0 + 1.8, y + 2.05), P(20.4, t0 + 1.8, y + 2.05), 0.04, dr); }
    // tünel: küp içinde boru
    { const y = Y(12, m), a = P(11.2, m, y + 0.62), b = P(12.8, m, y + 0.62), R = 0.62, tr = col(tun); boru(c, a, b, 0.48, col([28, 30, 34])); for (const q of [11.2, 12.8]) for (let i = 0; i < 4; i++) { const K4: [number, number][] = [[-R, 0], [R, 0], [R, R * 2], [-R, R * 2]], A = K4[i]!, B = K4[(i + 1) % 4]!, H = (v: [number, number]): [number, number] => { const l = Math.hypot(v[0], v[1] - R) || 1; return [(v[0] / l) * 0.48, R + ((v[1] - R) / l) * 0.48]; }, M: [number, number] = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], hA = H(A), hB = H(B), hM = H(M), pt = (v: [number, number]): V3 => P(q, m + v[0], y + v[1]); cift(c, pt(A), pt(M), pt(hM), pt(hA), tr); cift(c, pt(M), pt(B), pt(hB), pt(hM), tr); } for (const e of [-R, R]) cift(c, P(11.2, m + e, y), P(12.8, m + e, y), P(12.8, m + e, y + R * 2), P(11.2, m + e, y + R * 2), tr); cift(c, P(11.2, m - R, y + R * 2), P(12.8, m - R, y + R * 2), P(12.8, m + R, y + R * 2), P(11.2, m + R, y + R * 2), tr); c.solidRing(xz(P(11.2, m - R, 0), P(11.2, m + R, 0), P(12.8, m + R, 0), P(12.8, m - R, 0)), y - 0.5, y + 1.3); }
    // kemerler
    for (const a of [4, 5.6, 7.2]) { const y = Y(a, m); let q = P(a, t0, y); for (let i = 1; i <= 6; i++) { const w = (i / 6) * Math.PI, n = P(a + Math.sin(w) * 0.25, m - Math.cos(w) * 0.9, y + Math.sin(w) * 1.7); bar(c, q, n, 0.05, i % 2 ? dr : s); q = n; } }
  }
}

// ---------------------------------------------------------------- Orta: sosyal tesis, kapı, oyun alanı
/** Tesisin önündeki sundurma: güneybatı kenarı sokağa bakar, çatısı o yöne kalkan verir. */
const ON: [P2, P2] = [[-298, -823.2], [-286.6, -809.6]];
function tesis(c: Ctx): void {
  const { f, W, D, bot } = govde(c, -0.766, 0.642), g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.06, H = 3.3, tas: Surf = { layer: 'BRICK', col: [198, 146, 126] }, an = siva([58, 60, 64]);
  for (const [i, e] of Y.entries()) { e.rect(g, 0, e.len, bot, y + H, 0, i === 0 ? an : tas); if (i === 0) continue; if (i === 3) { pen(c, e, e.len * 0.42, 1, y + 2.1, 0.7, { dog: 'siyah' }); e.rect(g, e.len * 0.26, e.len * 0.26 + 1, y, y + 2.15, 0.03, siva([34, 36, 40])); } else for (const u of [0.25, 0.5, 0.75]) pen(c, e, e.len * u, 1.4, y + 1, 1.3, { dog: 'siyah' }); }
  cati(c, Y, y + H, { egim: 0.3, sacak: 0.55, renk: [196, 108, 82], duvar: tas, alin: [120, 78, 62], tmax: 14 }); c.solidRing(Y.flatMap((e) => [e.ox, e.oz]));
  if (c.lod < 2) for (const [u, d, cc] of [[4, -4, [196, 198, 200]], [9, -5, [196, 198, 200]], [12, -4, [150, 62, 50]]] as const) { const q = f.p(u, 0, d); lathe(g, q[0], q[2], [[0.2, y + H + 0.6], [0.2, y + H + 2.3], [0.3, y + H + 2.35], [0.3, y + H + 2.5], [0.01, y + H + 2.6]], 8, col([...cc] as RGB)); }
  // sundurma: ortası yüksek beyaz sac çatı, siyah direkler, siyah branda bandı
  const K = eksen(...ON), L = K.len, De = 13.4, e0 = y + 3.05, tp = y + 4.35, ust: Surf = { layer: 'METAL', col: [236, 237, 236] }, alt = siva([92, 94, 98]), sy = col(SIYAH), P = (u: number, v: number, d: number): V3 => K.p(u, v, d);
  for (const [a, b, ya, yb] of [[-0.5, L / 2, e0, tp], [L / 2, L + 0.5, tp, e0]] as const) cift(c, P(a, ya, 0.6), P(b, yb, 0.6), P(b, yb, -De), P(a, ya, -De), ust, alt);
  { const a = P(0, e0, 0.3), b = P(L, e0, 0.3), t = P(L / 2, tp - 0.08, 0.3), o = P(L / 2, e0, 0.3), be = siva([226, 228, 226]); cift(c, a, o, t, t, be); cift(c, o, b, t, t, be); bar(c, P(-0.5, e0, 0.62), P(L / 2, tp, 0.62), 0.09, sy); bar(c, P(L / 2, tp, 0.62), P(L + 0.5, e0, 0.62), 0.09, sy); }
  const S = eksen(ON[1], [-277.5, -819.6]), N = eksen([-290.1, -830], ON[0]); for (const [e, a, b] of [[K, 0, L], [S, 0, S.len], [N, 0, N.len]] as const) { e.box(g, a, b, e0 - 0.75, e0, -0.05, 0.12, siva([48, 50, 54]), 'B'); const n = Math.round((b - a) / 4.4); for (let i = 0; i <= n; i++) { const u = a + 0.1 + ((b - a - 0.2) * i) / n, q = e.p(u, 0, -0.1); e.box(g, u - 0.07, u + 0.07, y - 0.4, e0, -0.17, -0.03, sy, 'uB'); c.solidRing(ring(q[0], q[2], 0.14, 4), y - 0.5, e0); } }
  boyCam(c, f, 0.6, W - 0.6, y, y + 2.6, 0.03, SIYAH, 6, 'S_CAFE'); f.box(g, 2, 7, y, y + 1.1, 0.7, 1.4, { layer: 'WOOD', col: [112, 74, 52] }, 'u'); f.box(g, 8.6, 11, y, y + 1, 0.8, 1.5, board([200, 34, 40]), 'u'); kati(c, f, 2, 7, 0.7, 1.4, y - 0.5, y + 1.1); kati(c, f, 8.6, 11, 0.8, 1.5, y - 0.5, y + 1);
  // tabela: güneydoğu yüzünde beyaz bant üstünde beyaz harfler, başında belediye imi
  { const T = eksen(ON[1], [-266.2, -832.4]), v = e0 + 0.02; T.box(g, 5.2, 18.4, v, v + 0.3, 0.05, 0.16, siva([238, 238, 234]), ''); T.box(g, 5.2, 18.4, v + 0.3, v + 1.35, 0.08, 0.12, siva([176, 104, 82]), ''); im(c, T, 5.9, v + 0.75, 0.72, 0.18); yaz(c, T, 'ADAPARK SOSYAL TESİSİ', 12.6, v + 0.42, 0.78, 11.2, 0.2, [250, 250, 248]); }
  if (c.lod === 2) return;
  // sundurmanın altındaki ve kuzeydeki masalar; ikisinden birinde oturan olabilir
  const koyu: RGB = [60, 58, 56], acik: RGB = [232, 232, 228]; for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const [x, z] = xy(K, 2.1 + i * 3.35, -1.9 - j * 2.75); masaTakim({ ...c, dik: (i + j) % 3 === 0 ? c.dik : undefined } as Ctx, x, z, Math.atan2(K.tz, K.tx) + ((i * 3 + j) % 4) * 0.08, c.hAt(x, z) + 0.02, (i + j) % 2 ? acik : [96, 76, 60], (i * 2 + j) % 3 ? acik : koyu, 'metal', 4); }
  const A = eksen([-292.6, -861.4], [-302.2, -847.6]); for (let i = 0; i < 9; i++) for (let j = 0; j < 8; j++) { const [x, z] = xy(A, 1.6 + i * 3.3 - 8, -2 - j * 3.1 + (i % 2) * 0.7); if (![[-0.9, 0], [0.9, 0], [0, -0.9], [0, 0.9]].every(([a, b]) => inPoly(x + a!, z + b!, ADA_TABLES))) continue; masaTakim({ ...c, lod: Math.max(1, c.lod), dik: (i + j) % 4 === 0 ? c.dik : undefined } as Ctx, x, z, 0.6 + ((i * 5 + j) % 4) * 0.06, c.hAt(x, z) + 0.02, [74, 66, 60], koyu, 'metal', 4); }
  // kırmızı kapalı şemsiye
  { const [x, z] = [-284.4, -806.4], q = c.hAt(x, z); lathe(g, x, z, [[0.3, q], [0.3, q + 0.12], [0.04, q + 0.14], [0.04, q + 0.7], [0.2, q + 0.75], [0.15, q + 1.9], [0.02, q + 2.6]], c.lod ? 6 : 9, board([204, 30, 38])); c.solidRing(ring(x, z, 0.3, 5), q - 0.5, q + 2.6); }
}
/** Ana giriş: art arda dört beyaz çerçeve, kirişinde belediye imi; yanında koyu lata üstünde yuvarlak ADAPARK levhası ve belediye panosu. */
function kapi(c: Ctx): void {
  const g = c.o.solid, bz = siva([242, 242, 238]), ux = 0.848, uz = -0.53, o: P2 = [-294.6, -803.3]; for (let i = 0; i < 4; i++) { const x = o[0] + ux * i * 1.2, z = o[1] + uz * i * 1.2, F = Frame.at(x, z, uz, -ux), y = c.hAt(x, z); for (const s of [-1, 1]) { F.box(g, s * 1.75 - 0.24, s * 1.75 + 0.24, y - 0.4, y + 3.15, -0.25, 0.25, bz, 'uB'); kati(c, F, s * 1.75 - 0.26, s * 1.75 + 0.26, -0.27, 0.27); } F.box(g, -1.99, 1.99, y + 3.15, y + 3.65, -0.25, 0.25, bz, 'B'); if (!i) { im(c, F, 0.5, y + 3.42, 0.36, 0.27); } }
  levha(c, -290.4, -799.2, -0.72, 0.69); levha(c, -204.8, -642.6, -0.8, 0.6);
  { const x = -289.4, z = -795.2, y = c.hAt(x, z), F = Frame.at(x, z, 0.62, 0.78); F.box(g, -1.35, 1.35, y + 0.75, y + 2.35, -0.06, 0.06, col([66, 74, 84]), 'B'); if (c.lod === 2) return; for (const u of [-0.8, 0.8]) F.box(g, u - 0.05, u + 0.05, y - 0.3, y + 0.75, -0.04, 0.04, col([110, 86, 62]), 'uB'); F.rect(g, -1.26, 1.26, y + 0.83, y + 2.27, 0.066, board([34, 48, 132])); yaz(c, F, 'BİGALO', 0.2, y + 1.42, 0.42, 1.8, 0.075, [240, 242, 246]); yaz(c, F, 'Sorun, görüş ve önerileriniz için', 0.2, y + 2.02, 0.1, 1.9, 0.075, [226, 230, 240]); F.rect(g, -1.12, -0.82, y + 1.1, y + 1.95, 0.075, board([70, 190, 96])); kati(c, F, -1.35, 1.35, -0.1, 0.1); }
}
function levha(c: Ctx, x: number, z: number, nx: number, nz: number): void {
  const g = c.o.solid, F = Frame.at(x, z, nz, -nx), y = c.hAt(x, z), k: Surf = { layer: 'WOOD', col: [62, 54, 48] }; for (const [u, h] of [[-0.5, 1.75], [-0.17, 1.95], [0.17, 1.95], [0.5, 1.75]] as const) F.box(g, u - 0.13, u + 0.13, y - 0.2, y + h, -0.05, 0.05, k, 'B'); kati(c, F, -0.65, 0.65, -0.1, 0.1, y - 0.5, y + 2); if (c.lod === 2) return; for (const e of [F, Frame.at(x, z, -nz, nx)]) { disk(c, e, 0, y + 1.2, 0.56, 0.07, board([226, 216, 190]), 18); disk(c, e, 0, y + 1.4, 0.2, 0.078, board([98, 88, 70]), 10); e.rect(g, -0.025, 0.025, y + 1.08, y + 1.3, 0.078, board([98, 88, 70])); yaz(c, e, 'ADAPARK', 0, y + 0.9, 0.13, 0.86, 0.08, [70, 62, 50]); }
}
/** Meyve kuleler: sarı zürafa, yeşil ve kırmızı elma; aralarında mavi file tünel, yeşil ve turuncu kaydıraklar. */
function kuleler(c: Ctx): void {
  const g = c.o.solid, [cx, cz] = ADA_PLAY.towers, y = c.hAt(cx, cz), dr = col(LACI), ay = (x: number, z: number, h: number): void => { lathe(g, x, z, [[0.5, y - 0.1], [0.42, y + 0.5], [0.2, y + 0.75], [0.18, y + h]], c.lod ? 6 : 10, dr); c.solidRing(ring(x, z, 0.42, 6), y - 0.5, y + h); };
  const A: V3 = [cx - 3.2, y + 2.55, cz + 1.6], B: V3 = [cx + 0.8, y + 3.9, cz - 2.2], C: V3 = [cx + 4.4, y + 3.9, cz + 1.4], sr = col(SARI), ys = col([92, 184, 70]), kz = col(KIRMIZI); ay(A[0], A[2], 1.6); ay(B[0], B[2], 3); ay(C[0], C[2], 3); kure(c, ...A, 1.3, sr, 0.92); kure(c, ...B, 1.35, ys, 0.92); kure(c, ...C, 1.4, kz, 0.92);
  const file = col([76, 126, 172]); boru(c, [A[0] + 0.9, A[1] + 0.3, A[2] - 0.8], [B[0] - 0.8, B[1] - 0.2, B[2] + 0.8], 0.55, file); boru(c, [B[0] + 1, B[1] - 0.1, B[2] + 0.9], [C[0] - 1, C[1] - 0.1, C[2] - 0.9], 0.55, file);
  { const s = col([122, 200, 64]), m: V3 = [A[0] + 2.2, y + 1.35, A[2] + 1.6]; boru(c, [A[0] + 0.9, A[1] - 0.3, A[2] + 0.6], m, 0.5, s); boru(c, m, [A[0] + 3.7, y + 0.45, A[2] + 2.7], 0.5, s, 0.62); kati(c, eksen([m[0], m[2]], [A[0] + 3.7, A[2] + 2.7]), 0, 1.9, -0.5, 0.5, y - 0.5, y + 1); }
  { const s = col([240, 160, 44]); let q: V3 = [B[0] - 0.8, B[1] - 0.4, B[2] - 0.8]; const n = c.lod === 2 ? 4 : 9; for (let i = 1; i <= n; i++) { const t = i / n, a = 3.9 + t * 5.4, p: V3 = [B[0] - 1.9 + Math.cos(a) * 0.95, y + 3.5 - 3.1 * t, B[2] - 1.6 + Math.sin(a) * 0.95]; boru(c, q, p, 0.42, s); if (p[1] < y + 2) c.solidRing(ring(p[0], p[2], 0.42, 6), y - 0.5, p[1] + 0.42); q = p; } }
  if (c.lod === 2) return;
  for (const [p, cc] of [[A, [226, 150, 40]], [B, [70, 52, 40]], [C, [70, 52, 40]]] as const) { lathe(g, p[0], p[2], [[0.12, p[1] + 1.1], [0.08, p[1] + 1.75], [0.01, p[1] + 1.8]], 7, col([...cc] as RGB)); if (p !== A) for (const s of [-1, 1]) cift(c, [p[0], p[1] + 1.6, p[2]], [p[0] + s * 0.35, p[1] + 1.8, p[2] + 0.16], [p[0] + s * 0.85, p[1] + 1.66, p[2]], [p[0] + s * 0.35, p[1] + 1.62, p[2] - 0.16], col([70, 170, 70])); }
  { const h: V3 = [A[0] - 1.1, A[1] + 1.15, A[2] + 0.5]; kure(c, ...h, 0.42, sr); for (const e of [-0.2, 0.2]) { kure(c, h[0] - 0.3, h[1] + 0.1, h[2] + e + 0.05, 0.13, board([245, 245, 245])); kure(c, h[0] - 0.4, h[1] + 0.1, h[2] + e + 0.05, 0.07, board([30, 30, 34])); lathe(g, h[0] + 0.1, h[2] + e, [[0.04, h[1] + 0.35], [0.04, h[1] + 0.6], [0.09, h[1] + 0.66], [0.01, h[1] + 0.76]], 6, sr); } } // zürafanın başı
  kure(c, B[0] - 0.5, B[1] + 1.15, B[2] + 0.5, 0.33, kz); kure(c, C[0] - 0.3, C[1] + 1.25, C[2] + 0.4, 0.42, sr); // uğur böceği ve arı
  for (const p of [A, B, C]) for (const a of [0.7, 2.9, 5]) kure(c, p[0] + Math.cos(a) * 1.12, p[1], p[2] + Math.sin(a) * 1.12, 0.36, col([46, 50, 54]), 1); // yuvarlak pencereler
  { const f = Frame.at(A[0] - 2.7, A[2] + 0.2, 0, 1), k = col([110, 44, 48]); for (let i = 0; i < 8; i++) f.box(g, -0.5, 0.5, y + 0.2 + i * 0.22, y + 0.26 + i * 0.22, -(i * 0.24) - 0.24, -(i * 0.24), k, 'B'); for (const u of [-0.5, 0.5]) { const a = f.p(u, y + 0.1, 0), b = f.p(u, y + 1.9, -1.95); bar(c, a, b, 0.05, k); bar(c, [a[0], a[1] + 0.8, a[2]], [b[0], b[1] + 0.8, b[2]], 0.03, k); } kati(c, f, -0.55, 0.55, -1.95, 0, y - 0.5, y + 1.4); }
  tahterevalli(c, cx - 6, cz + 4.4, 0.5); tahterevalli(c, cx + 2.4, cz + 6, 2.2);
}
export function tahterevalli(c: Ctx, x: number, z: number, a: number): void { const g = c.o.solid, y = c.hAt(x, z), f = Frame.at(x, z, Math.cos(a), Math.sin(a)); bar(c, f.p(-1.6, y + 0.35, 0), f.p(1.6, y + 0.85, 0), 0.06, col(SIYAH)); f.box(g, -0.12, 0.12, y, y + 0.6, -0.1, 0.1, col(LACI), 'uB'); for (const [u, v] of [[-1.5, 0.38], [1.5, 0.86]] as const) f.box(g, u - 0.2, u + 0.2, y + v, y + v + 0.14, -0.15, 0.15, col(SARI), 'B'); kati(c, f, -1.6, 1.6, -0.15, 0.15, y - 0.5, y + 0.9); }
/** Çizgili arı kovanı ile kaydırağı, ip piramidi, salıncak. */
function kovanlar(c: Ctx): void {
  const g = c.o.solid, [cx, cz] = ADA_PLAY.nest, y = c.hAt(cx, cz), sr = col(SARI), kh = col([72, 52, 36]);
  { const x = cx + 2.6, z = cz - 2.2, R = [0.7, 1.05, 1.2, 1.12, 0.85, 0.45]; for (let i = 0; i < 6; i++) { const r0 = i ? R[i - 1]! : 0.5, r1 = R[i]!; lathe(g, x, z, [[r0, y + 1.2 + i * 0.42], [(r0 + r1) / 2 + 0.1, y + 1.41 + i * 0.42], [r1, y + 1.62 + i * 0.42]], c.lod ? 8 : 13, i % 2 ? kh : sr); } lathe(g, x, z, [[0.45, y + 3.72], [0.01, y + 4]], 8, sr); lathe(g, x, z, [[0.24, y - 0.1], [0.2, y + 1.3]], 8, col(LACI)); boru(c, [x - 0.8, y + 2.2, z + 0.3], [x - 3, y + 0.5, z + 1.2], 0.45, sr, 0.55); kati(c, eksen([x - 1.2, z + 0.46], [x - 3, z + 1.2]), 0, 1.95, -0.5, 0.5, y - 0.5, y + 1.4); c.solidRing(ring(x, z, 0.6, 7), y - 0.5, y + 4); }
  if (c.lod === 2) return;
  { const x = cx - 2.6, z = cz + 1.4, n = 6, ip = col([54, 58, 66]); bar(c, [x, y, z], [x, y + 4.2, z], 0.07, col([150, 154, 158])); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, p = (t: number, w: number): V3 => [x + Math.cos(w) * 2.3 * (1 - t), y + 4.1 * t, z + Math.sin(w) * 2.3 * (1 - t)]; bar(c, p(0, a), p(1, a), 0.022, ip); if (!c.lod) for (const t of [0.15, 0.32, 0.49, 0.66, 0.82]) bar(c, p(t, a), p(t, b), 0.014, ip); } c.solidRing(ring(x, z, 0.2, 5), y - 0.5, y + 4.2); }
  { const f = Frame.at(cx + 1.6, cz + 4.4, 0.8, 0.6), gr = col([222, 224, 224]); for (const u of [-2.4, 0, 2.4]) { for (const d of [-0.8, 0.8]) bar(c, f.p(u, y - 0.1, d), f.p(u, y + 2.3, 0), 0.05, gr); const q = f.p(u, 0, 0); c.solidRing(ring(q[0], q[2], 0.15, 4), y - 0.5, y + 2.3); } bar(c, f.p(-2.4, y + 2.3, 0), f.p(2.4, y + 2.3, 0), 0.05, gr); for (const u of [-1.7, -0.7, 0.7, 1.7]) { for (const e of [-0.2, 0.2]) bar(c, f.p(u + e, y + 0.5, 0), f.p(u + e, y + 2.28, 0), 0.01, gr); f.box(g, u - 0.24, u + 0.24, y + 0.46, y + 0.51, -0.13, 0.13, col(u < 0 ? KIRMIZI : MAVI), 'B'); } }
}
/** Lacivert zeminde iki kuleli ahşap görünümlü takım: turuncu gövde, kahve çatı, kırmızı oluk. */
export function kopruluTakim(c: Ctx, x: number, z: number, a: number, k = 1): void {
  const g = c.o.solid, y = c.hAt(x, z), f = Frame.at(x, z, Math.cos(a), Math.sin(a)), tu = col([206, 110, 58]), ka: Surf = { layer: 'WOOD', col: [116, 76, 54] }, V = 1.4 * k;
  for (const u of k < 1 ? [0] : [-2.2, 2.2]) { for (const p of [-0.65, 0.65]) for (const d of [-0.65, 0.65]) f.box(g, u + p - 0.06, u + p + 0.06, y - 0.2, y + V + 1.9, d - 0.06, d + 0.06, ka, 'uB'); f.box(g, u - 0.7, u + 0.7, y + V - 0.08, y + V, -0.7, 0.7, ka, 'B'); for (const d of [-0.7, 0.66]) f.box(g, u - 0.6, u + 0.6, y + V + 0.1, y + V + 0.8, d, d + 0.04, tu, 'B'); const t = y + V + 1.9, q = (p: number, d: number, v: number): V3 => f.p(u + p, v, d); for (const s of [-1, 1]) cift(c, q(-0.95, s * 0.95, t - 0.1), q(0.95, s * 0.95, t - 0.1), q(0.95, 0, t + 0.75), q(-0.95, 0, t + 0.75), col([150, 62, 46])); kati(c, f, u - 0.75, u + 0.75, -0.75, 0.75, y - 0.5, y + V + 0.8); }
  if (c.lod === 2) return; if (k >= 1) { f.box(g, -1.5, 1.5, y + V - 0.06, y + V, -0.45, 0.45, ka, 'B'); for (const d of [-0.45, 0.45]) bar(c, f.p(-1.5, y + V + 0.75, d), f.p(1.5, y + V + 0.75, d), 0.03, tu); }
  { const u = k < 1 ? 0 : 2.2, kz = col(KIRMIZI), A = (t: number, e: number): V3 => f.p(u + e, y + V - (V - 0.2) * Math.min(1, t / 0.88), 0.7 + t * 2.6 * k); for (const [t0, t1] of [[0, 0.88], [0.88, 1]] as const) cift(c, A(t0, -0.27), A(t0, 0.27), A(t1, 0.27), A(t1, -0.27), kz); for (const e of [-0.27, 0.27]) { const p = A(0, e), q = A(0.88, e); cift(c, p, q, [q[0], q[1] + 0.2, q[2]], [p[0], p[1] + 0.2, p[2]], kz); } kati(c, f, u - 0.32, u + 0.32, 0.7, 0.7 + 2.6 * k, y - 0.5, y + 0.8); }
}

// ---------------------------------------------------------------- Güney: çiçekli meydan, sahalar, halı saha, büfe
/** Çiçeğin ortasındaki taş yatak: on parça koyu taş set, üstüne oturulur (adaLift). */
function yatak(c: Ctx): void { const [x, z] = ADA_FLOWER, n = 12, tas: Surf = { layer: 'ASHLAR', col: [108, 106, 104] }, y = c.hAt(x, z); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 0.86) / n) * 6.2832, p: P2 = [x + Math.cos(b) * 5.25, z + Math.sin(b) * 5.25], q: P2 = [x + Math.cos(a) * 5.25, z + Math.sin(a) * 5.25], f = eksen(p, q); f.box(c.o.solid, 0, f.len, y - 0.5, y + 0.5, -0.24, 0.24, tas, 'uB'); } }
function pota(c: Ctx, f: Frame, u: number, d: number, g1: 1 | -1): void { const g = c.o.solid, p = f.p(u, 0, d), y = c.hAt(p[0], p[2]), s = col([60, 64, 70]); bar(c, [p[0], y - 0.2, p[2]], [p[0], y + 3, p[2]], 0.09, s); c.solidRing(ring(p[0], p[2], 0.14, 5)); if (c.lod === 2) return; bar(c, [p[0], y + 2.95, p[2]], f.p(u, y + 3.25, d + g1 * 1), 0.05, s); const e = d + g1 * 1; f.box(g, u - 0.9, u + 0.9, y + 2.9, y + 3.95, Math.min(e, e + g1 * 0.05), Math.max(e, e + g1 * 0.05), siva([240, 240, 240]), 'B'); const r = f.p(u, 0, e + g1 * 0.32); lathe(g, r[0], r[2], [[0.23, y + 3.03], [0.23, y + 3.07]], 10, col([224, 92, 34])); }
function sahalar(c: Ctx): void {
  const Q = ADA_COURT, F = Frame.at(Q.at[0], Q.at[1], Q.u[0], Q.u[1]), P = (u: number, t: number): P2 => { const p = F.p(u, 0, t); return [p[0], p[2]]; }; // t güneye
  tel(c, [P(8, Q.w), P(0, Q.w), P(0, 0), P(Q.l, 0), P(Q.l, Q.w), P(10.4, Q.w)], 3, 4); pota(c, F, 22.4, 0.7, 1); pota(c, F, 22.4, 28.7, -1);
  if (c.lod < 2) { const y = c.hAt(...P(7, 14.7)); for (const u of [2.2, 12]) { const p = P(u, 14.7); bar(c, [p[0], y, p[1]], [p[0], y + 2.5, p[1]], 0.05, col(SIYAH)); c.solidRing(ring(p[0], p[1], 0.1, 4), y - 0.5, y + 2.5); } const N = eksen(P(2.2, 14.7), P(12, 14.7)); for (let i = 0; i < 4; i++) N.pic(c.o.cut, (i * N.len) / 4, ((i + 1) * N.len) / 4, y + 1.5, y + 2.45, 0, { layer: 'GRILLE', mode: 3 as never, variant: 3, col: [226, 226, 222] }, 6); }
}
function haliSaha(c: Ctx): void {
  const g = c.o.solid, k: P2[] = [0, 1, 2, 3].map((i): P2 => [ADA_PITCH[i * 2]!, ADA_PITCH[i * 2 + 1]!]), dr = col(CIT), W = eksen(k[0]!, k[3]!); tel(c, [k[3]!, k[0]!, k[1]!, k[2]!, [k[3]![0] + (k[2]![0] - k[3]![0]) * 0.1, k[3]![1] + (k[2]![1] - k[3]![1]) * 0.1]], 5.6, 5);
  for (const [a, b] of [[k[0]!, k[3]!], [k[1]!, k[2]!]] as const) { const e = eksen(a, b); for (const t of [0.12, 0.5, 0.88]) { const p = e.p(e.len * t, 0, 0), y = c.hAt(p[0], p[2]); bar(c, [p[0], y, p[2]], [p[0], y + 7.4, p[2]], 0.09, dr); if (c.lod < 2) { e.box(g, e.len * t - 0.7, e.len * t + 0.7, y + 7.2, y + 7.5, -0.12, 0.12, col([200, 204, 206]), 'B'); for (const s of [-1, 1]) bar(c, e.p(e.len * t, y + 5.4, 0), e.p(e.len * t + s * 2.6, y + 2.8, 0), 0.03, dr); } } }
  if (c.lod === 2) return; for (const [a, b, s] of [[k[0]!, k[1]!, 1], [k[3]!, k[2]!, -1]] as const) { const e = eksen(a, b), m = e.len / 2, bz = col([240, 240, 238]), d = s * 1.6, y = c.hAt(...xy(e, m, d)); for (const u of [m - 2.5, m + 2.5]) { bar(c, e.p(u, y, d), e.p(u, y + 2.1, d), 0.05, bz); bar(c, e.p(u, y + 2.1, d), e.p(u, y, d - s * 1.1), 0.03, bz); } bar(c, e.p(m - 2.5, y + 2.1, d), e.p(m + 2.5, y + 2.1, d), 0.05, bz); }
  // batı kenarı boyunca ahşap çardaklar, altlarında ikişer bank
  for (const u of [8, 24, 40]) { const y = c.hAt(...xy(W, u, 3.3)); for (const p of [-2.6, 0, 2.6]) for (const d of [2.4, 4.4]) { W.box(g, u + p - 0.08, u + p + 0.08, y - 0.3, y + 2.35, d - 0.08, d + 0.08, AHSAP, 'uB'); const q = W.p(u + p, 0, d); c.solidRing(ring(q[0], q[2], 0.12, 4), y - 0.5, y + 2.4); } for (const d of [2.4, 4.4]) W.box(g, u - 3.1, u + 3.1, y + 2.35, y + 2.5, d - 0.06, d + 0.06, AHSAP, 'B'); for (let i = 0; i < 9; i++) W.box(g, u - 2.9 + i * 0.72, u - 2.83 + i * 0.72, y + 2.5, y + 2.6, 2, 4.8, AHSAP, 'B'); for (const p of [-1.3, 1.3]) { W.box(g, u + p - 0.85, u + p + 0.85, y + 0.4, y + 0.46, 2.7, 3.15, AHSAP, 'B'); W.box(g, u + p - 0.85, u + p + 0.85, y + 0.46, y + 0.9, 2.62, 2.68, AHSAP, 'B'); kati(c, W, u + p - 0.85, u + p + 0.85, 2.6, 3.15, y - 0.5, y + 0.9); } }
}
/** Koyu ahşap büfe: geniş saçaklı alçak çatı, önünde kırmızı tezgâh; güneyinde altıgen çardak. Parkın güneyi buradan çizilir. */
function bufe(c: Ctx): void {
  const { f, W, D, bot } = govde(c, -1, 0.2), g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.05, H = 2.35, ah: Surf = { layer: 'WOOD', col: [92, 62, 46] }; for (const e of Y) e.rect(g, 0, e.len, bot, y + H, 0, ah); cati(c, Y, y + H, { egim: 0.42, sacak: 0.6, renk: [98, 70, 56], duvar: ah, alin: [78, 54, 42], tmax: 6 }); c.solidRing(Y.flatMap((e) => [e.ox, e.oz]));
  if (c.lod < 2) { f.box(g, 0.2, W - 0.2, y + 0.1, y + 0.95, 0, 0.35, board([196, 30, 36]), 'u'); f.rect(g, 0.3, W - 0.3, y + 1.05, y + 2.1, 0.03, siva([40, 34, 32])); }
  { const x = -207.3, z = -683.6, q = c.hAt(x, z), n = 6, p = (i: number, r: number, v: number): V3 => [x + Math.cos((i / n) * 6.2832) * r, q + v, z + Math.sin((i / n) * 6.2832) * r]; for (let i = 0; i < n; i++) { cift(c, p(i + 1, 2.5, 2.3), p(i, 2.5, 2.3), [x, q + 3.4, z], [x, q + 3.4, z], { layer: 'WOOD', col: [112, 76, 56] }); if (c.lod === 2) continue; bar(c, p(i, 1.9, 0), p(i, 1.9, 2.4), 0.08, ah); if (i !== 2) { cift(c, p(i, 1.9, 0.75), p(i + 1, 1.9, 0.75), p(i + 1, 1.9, 0.9), p(i, 1.9, 0.9), ah); cift(c, p(i, 1.8, 0.42), p(i + 1, 1.8, 0.42), p(i + 1, 1.35, 0.42), p(i, 1.35, 0.42), ah); } const a = p(i, 1.9, 0); c.solidRing(ring(a[0], a[2], 0.12, 4), q - 0.5, q + 2.4); } }
  yatak(c); sahalar(c); haliSaha(c); kopruluTakim(c, ADA_PLAY.small[0], ADA_PLAY.small[1], 0.6, 0.8); cayDuvari(c, -772, -566);
}
/** Beyaz tek kat, kırmızı-beyaz çizgili sac çatılı spor binası: halı sahanın güneyinde, otoparka bakar. */
function sporBinasi(c: Ctx): void {
  const { f, W, D, bot } = govde(c, -1, 0.1), g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.05, H = 2.9, bz = siva([240, 240, 238]); for (const [i, e] of Y.entries()) { e.rect(g, 0, e.len, bot, y + H, 0, bz); const n = Math.max(2, Math.round(e.len / 3)); for (let k = 0; k < n; k++) { const u = ((k + 0.5) * e.len) / n; if (i === 0 && k === (n >> 1)) { if (c.lod < 2) e.rect(g, u - 0.5, u + 0.5, y, y + 2.1, 0.03, siva([70, 72, 76])); } else pen(c, e, u, 1, y + 1.5, 0.7, { dog: 'siyah' }); } }
  const n = c.lod === 2 ? 5 : Math.round(W / 1.05), P = (u: number, d: number, v: number): V3 => f.p(u, v, d); for (let i = 0; i < n; i++) { const a = -0.4 + ((W + 0.8) * i) / n, b = -0.4 + ((W + 0.8) * (i + 1)) / n, s: Surf = { layer: 'METAL', col: i % 2 ? [196, 58, 54] : [238, 238, 236] }; for (const [d0, d1, v0, v1] of [[0.9, -D / 2, y + H, y + H + 1], [-D / 2, -D - 0.5, y + H + 1, y + H]] as const) cift(c, P(a, d0, v0), P(b, d0, v0), P(b, d1, v1), P(a, d1, v1), s, siva([150, 150, 148])); }
  for (const e of [Y[1], Y[3]]) { const m = e.len / 2; cift(c, e.p(0, y + H, 0), e.p(m, y + H, 0), e.p(m, y + H + 0.95, 0), e.p(m, y + H + 0.95, 0), bz); cift(c, e.p(m, y + H, 0), e.p(e.len, y + H, 0), e.p(m, y + H + 0.95, 0), e.p(m, y + H + 0.95, 0), bz); } c.solidRing(Y.flatMap((e) => [e.ox, e.oz]));
}
/** Kuzeydeki beyaz sıvalı, revaklı tek kat. */
function beyazEv(c: Ctx): void {
  const { f, W, D, bot } = govde(c, -0.85, 0.52), g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.05, H = 2.9, bz = siva([240, 239, 234]), G = yuzler(f, W * 0.62, D, W * 0.38); for (const [i, e] of G.entries()) { e.rect(g, 0, e.len, bot, y + H, 0, bz); if (i !== 3) { e.box(g, e.len * 0.32, e.len * 0.32 + 1.7, y, y + H - 0.1, 0, 0.04, { layer: 'WOOD', col: [118, 72, 50] }, 'u'); pen(c, e, e.len * 0.32 + 0.85, 1.1, y + 0.9, 1.3, { dog: 'siyah' }); } } c.solidRing(G.flatMap((e) => [e.ox, e.oz]));
  for (const [u, d] of [[0.2, -0.2], [0.2, -D + 0.2]] as const) { f.box(g, u - 0.2, u + 0.2, bot, y + H, d - 0.2, d + 0.2, bz, 'uB'); const q = f.p(u, 0, d); c.solidRing(ring(q[0], q[2], 0.28, 4)); } cati(c, Y, y + H, { egim: 0.34, sacak: 0.6, renk: [214, 104, 72], duvar: bz, alin: [236, 234, 228], tmax: 12 }); c.zeminKat([]);
}
/** Turuncu yük konteyneri: belediyenin afet deposu. */
function konteyner(c: Ctx): void {
  const { f, W, D, bot } = govde(c, -0.85, 0.52), g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.12, H = 2.6, tu: Surf = { layer: 'METAL', col: [224, 92, 52] }; for (const e of Y) e.rect(g, 0, e.len, bot, y + H, 0, tu); f.box(g, 0, W, y + H - 0.02, y + H, -D, 0, tu, 'B'); c.solidRing(Y.flatMap((e) => [e.ox, e.oz])); if (c.lod === 2) return;
  for (const e of Y) for (const u of [0.05, e.len - 0.05]) e.box(g, u - 0.05, u + 0.05, y, y + H, 0, 0.03, col([196, 74, 42]), 'tu'); const cc: RGB = [236, 214, 150]; im(c, f, W / 2, y + 2.15, 0.24, 0.03); yaz(c, f, 'BİGA', W / 2, y + 1.62, 0.2, 0.9, 0.03, cc); yaz(c, f, 'BELEDİYESİ', W / 2, y + 1.34, 0.18, 1.7, 0.03, cc); yaz(c, f, 'AFET', W / 2, y + 0.78, 0.42, 1.7, 0.03, cc); yaz(c, f, 'KONTEYNERİ', W / 2, y + 0.5, 0.18, 1.7, 0.03, cc);
}

export const ADAPARK: Record<string, (c: Ctx) => void> = {
  'ada-tesis': (c) => { tesis(c); kapi(c); kuleler(c); kovanlar(c); kopruluTakim(c, ADA_PLAY.navy[0], ADA_PLAY.navy[1] - 1.4, 0.4); cayDuvari(c, -905, -768); },
  'ada-ev': beyazEv, 'ada-konteyner': konteyner, 'ada-bufe': bufe, 'ada-spor': sporBinasi,
  w1323977585: (c) => { building(c.o, c.P, c.lod, c.places); kuzey(c); }, // sokağın karşısındaki ev: parkın kuzeyi onunla birlikte yüklenir
};
