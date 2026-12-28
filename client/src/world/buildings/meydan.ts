// Kapalı Çarşı meydanı ve çevresi (docs/gezi/meydan.md): saat kuleli iş merkezi, Altınbaş, revaklı çarşı, meydanın saksıları ve eşyası,
// Şadırvan Eczanesi, Yağmur Optik binası, Uludağ Elektrik, İlçe Sağlık Müdürlüğü. Zemin desenleri ve basamak yükseklikleri places.ts `PAVINGS`te.
import { inPoly } from '../geo';
import { PAVINGS, PIDE_TABLES, TEA_TABLES } from '../places';
import { building } from './facade';
import { Frame, flatPoly, lathe, type Geo, type Surf, type V3 } from './geo';
import { col } from './kit';
import { cali, korkuluk } from './evler';
import { board, edgesOf, ring, xz, TAU, type Ctx } from './landmarks';
import { arcText, bar, botOf, flag, glow, sign, vitrin } from './landmarks2';
import { MODE } from './layers';
import { Rng, scale, type RGB } from './rng';
import { roofShape, ringArea } from './skeleton';
import { eaves, slopedRoof, tris } from './roof';
import { planShop } from './shopPlan';
import { shop } from './shops';
import { FONT, putText } from './text';
import { dukkanCiz, type KDukkan } from './kayit';

const GOLD: RGB = [226, 206, 164], SILVER: RGB = [226, 228, 226], TRAV: RGB = [224, 212, 188], BLACK: RGB = [30, 30, 32], WHITE: RGB = [246, 246, 243], KIRMIZI: RGB = [206, 28, 36];
const panel = (c: RGB): Surf => ({ layer: 'PANEL', col: c }), mermer = (c: RGB): Surf => ({ layer: 'PLASTER', col: c }), CAM: RGB = [90, 160, 124];
const lift = (x: number, z: number): number => { for (const q of PAVINGS) if (inPoly(x, z, q.p)) return q.up ? Math.max(0, q.up[0] + q.up[1] * x + q.up[2] * z) : 0; return 0; };
const yer = (c: Ctx, x: number, z: number): number => c.hAt(x, z) + lift(x, z);
/** Kapalı Çarşı'nın duvarlarına koşut eksen: u doğuya, v güneye; başlangıç Altınbaş'ın kuzeybatı köşesi. */
const B = (u: number, v: number): [number, number] => [10.4 + 0.985 * u - 0.172 * v, 56 + 0.172 * u + 0.985 * v];
const kutu = (c: Ctx, x: number, z: number, w: number, d: number, y0: number, y1: number, s: Surf, tx = 1, tz = 0): void => Frame.at(x, z, tx, tz).box(c.o.solid, -w / 2, w / 2, y0, y1, -d / 2, d / 2, s, 'uB');

/** Aynalı cam göz: doku karesinin yalnız cam yeri kullanılır, doğramayı biz çizeriz; (i, j) gece hangi gözün yandığını ayırır. */
const goz = (g: Geo, a: V3, b: V3, e: V3, d: V3, i: number, j: number): void => g.quad(a, b, e, d, { layer: 'CURTAIN', col: CAM, variant: 3 }, [i + 0.1, j + 0.2, i + 0.4, j + 0.2, i + 0.4, j + 0.8, i + 0.1, j + 0.8]);
/** Küçük kareli, altın doğramalı cam giydirme cephe. */
function giydirme(c: Ctx, f: Frame, u0: number, u1: number, y0: number, y1: number, d: number, nu: number, h = 1.35, open: number[] = []): void {
  const g = c.o.solid, fr: Surf = { layer: 'METAL', col: [206, 176, 112] }; if (u1 - u0 < 0.2) return;
  if (c.lod === 2) { goz(g, f.p(u0, y0, d), f.p(u1, y0, d), f.p(u1, y1, d), f.p(u0, y1, d), 1, 1); return; }
  const ny = Math.max(1, Math.round((y1 - y0) / h)), w = (u1 - u0) / nu, s = (y1 - y0) / ny, t = 0.035; f.rect(g, u0, u1, y0, y1, d - 0.03, fr);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nu; i++) {
    const a = u0 + i * w + t, b = u0 + (i + 1) * w - t, p = y0 + j * s + t, q = y0 + (j + 1) * s - t, k = open.includes(j * nu + i) ? 0.42 : 0; if (k) f.rect(g, a, b, p, q, d - 0.02, col([24, 30, 28]));
    goz(g, f.p(a, p + k * 0.12, d + k), f.p(b, p + k * 0.12, d + k), f.p(b, q, d), f.p(a, q, d), i + 3, j + 2); if (k) { g.quad(f.p(b, p + 0.05, d + k), f.p(a, p + 0.05, d + k), f.p(a, q, d - 0.01), f.p(b, q, d - 0.01), fr); }
  }
  if (c.lod) return; for (let i = 0; i <= nu; i++) f.box(g, u0 + i * w - t, u0 + i * w + t, y0, y1, d - 0.02, d + 0.05, fr, 'tu'); for (let j = 0; j <= ny; j++) f.box(g, u0, u1, y0 + j * s - t, y0 + j * s + t, d - 0.02, d + 0.04, fr, 'lr');
}
/** Orta kulenin dar cam şeridi: geniş gözler, altın yatay doğrama; ağaçları değil göğün açık yeşilini verir. */
function serit(c: Ctx, f: Frame, u0: number, u1: number, y0: number, y1: number): void {
  const g = c.o.solid, fr: Surf = { layer: 'METAL', col: [206, 176, 112] }, n = c.lod === 2 ? 1 : 15, s = (y1 - y0) / n; f.rect(g, u0, u1, y0, y1, -0.08, fr);
  for (let i = 0; i < n; i++) f.rect(g, u0 + 0.05, u1 - 0.05, y0 + i * s + 0.05, y0 + (i + 1) * s - 0.05, -0.05, { layer: 'WHITE', mode: MODE.SIGN, variant: 1, col: i % 4 === 2 ? [70, 132, 112] : [88, 154, 130] });
  if (!c.lod) for (let i = 0; i <= n; i++) f.box(g, u0, u1, y0 + i * s - 0.04, y0 + i * s + 0.04, -0.08, 0, fr, 'lr');
}
/** Boydan boya tek parça aynalı cam silindir: ince yatay ve düşey derzler, kat kuşağı yok. */
function silindir(c: Ctx, x: number, z: number, R: number, y0: number, y1: number): void {
  const g = c.o.solid, seg = c.lod === 2 ? 1 : c.lod ? 2 : 4, na = 14, ny = c.lod === 2 ? 1 : Math.round((y1 - y0) / 1.42), s = (y1 - y0) / ny, t = c.lod === 2 ? 0 : 0.022, ta = t / R; if (c.lod < 2) lathe(g, x, z, [[R - 0.02, y0], [R - 0.02, y1]], c.lod ? 20 : 40, { layer: 'METAL', col: [128, 142, 122] });
  for (let j = 0; j < ny; j++) for (let i = 0; i < na; i++) {
    const a0 = (i / na) * TAU + ta, a1 = ((i + 1) / na) * TAU - ta, p = y0 + j * s + t, q = y0 + (j + 1) * s - t, S: Surf = { layer: 'CURTAIN', col: [82, 152, 122], variant: 5 }; let pr = -1;
    for (let k = 0; k <= seg; k++) { const a = a0 + ((a1 - a0) * k) / seg, X = Math.cos(a), Z = -Math.sin(a), u = i + 0.1 + (0.3 * k) / seg, v = g.vert(x + X * R, p, z + Z * R, X, 0, Z, u, j + 0.2, S); g.vert(x + X * R, q, z + Z * R, X, 0, Z, u, j + 0.8, S); if (pr >= 0) { g.tri(pr, v, v + 1); g.tri(pr, v + 1, pr + 1); } pr = v; }
  }
}
/** Kalın panel saçak: üstte geniş, altta biraz içeride; köşeleri çağıran verir. */
function kanat(c: Ctx, pts: V3[], y0: number, y1: number): void {
  const g = c.o.solid; let p = pts.map((q) => [q[0], q[2]] as [number, number]); if (ringArea(p.flat()) * ringArea(c.P.p) < 0) p = p.reverse(); const n = p.length, cx = p.reduce((s, q) => s + q[0], 0) / n, cz = p.reduce((s, q) => s + q[1], 0) / n;
  const low = p.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz); return [x - ((x - cx) / l) * 0.45, z - ((z - cz) / l) * 0.45] as [number, number]; });
  for (let i = 0; i < n; i++) { const a = p[i]!, b = p[(i + 1) % n]!, a2 = low[i]!, b2 = low[(i + 1) % n]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.4, m = y0 + 0.3; g.quad([a[0], m, a[1]], [b[0], m, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], panel([234, 214, 174]), [0, 0, L, 0, L, 0.72, 0, 0.72]); g.quad([a2[0], y0, a2[1]], [b2[0], y0, b2[1]], [b[0], m, b[1]], [a[0], m, a[1]], { ...panel([214, 192, 150]), ao: 0.8 }, [0, 0, L, 0, L, 0.2, 0, 0.2]); }
  const T = tris(p.flat()), T2 = tris(low.flat()); flatPoly(g, T.pts, T.t, y1, { layer: 'MEMBRANE', col: [226, 224, 214] }); flatPoly(g, T2.pts, T2.t, y0, { layer: 'PANEL', col: [206, 186, 146], ao: 0.72 }, false);
}
const cikti = (c: Ctx, f: Frame, e: number, yb: number, yt: number, wall: Surf, d = 0): void => { // verideki dükkânlar: kapıları kişiler kullanır
  for (const s of (c.P.b.shops ?? []).filter((q) => q.edge === e && q.place >= 0)) shop(c.o, { fr: f, plan: planShop(c.P.b.id, s, f.len, c.places[s.place], 9), yb, yt, d, lod: c.lod, room: 3, wall, clear: 9 });
};
/** Basamak dizisi: dış kenar çizgisi boyunca zeminden döşemeye iner. */
function basamaklar(c: Ctx, line: [number, number][], n: number, run: number, s: Surf): void {
  const g = c.o.solid, m = line.map((p, i) => { const N: number[][] = []; for (const [a, b] of [[line[i - 1], p], [p, line[i + 1]]]) if (a && b) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); N.push([(b[1] - a[1]) / -l, (b[0] - a[0]) / l]); } const x = N.reduce((q, v) => q + v[0]!, 0) / N.length, z = N.reduce((q, v) => q + v[1]!, 0) / N.length, k = x * x + z * z; return [x / k, z / k] as const; });
  const at = (i: number, t: number, k: number, up: number): V3 => { const a = line[i]!, b = line[i + 1]!, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, nx = m[i]![0] + (m[i + 1]![0] - m[i]![0]) * t, nz = m[i]![1] + (m[i + 1]![1] - m[i]![1]) * t, X = x + nx * k * run, Z = z + nz * k * run, L = lift(x - nx * 0.05, z - nz * 0.05); return [X, c.hAt(x, z) + L * (1 - up / n) + 0.012, Z]; };
  for (let i = 0; i + 1 < line.length; i++) { const L = Math.hypot(line[i + 1]![0] - line[i]![0], line[i + 1]![1] - line[i]![1]), q = Math.max(1, Math.round(L / 2)); for (let j = 0; j < q; j++) for (let k = 0; k < n; k++) {
    const t0 = j / q, t1 = (j + 1) / q, a = at(i, t0, k, k), b = at(i, t1, k, k), a2 = at(i, t0, k, k + 1), b2 = at(i, t1, k, k + 1); if (k === n - 1) { a2[1] -= 0.5; b2[1] -= 0.5; } g.quad(a2, b2, b, a, { ...s, ao: 0.82 }, [0, 0, 1, 0, 1, 0.1, 0, 0.1]);
    if (k < n - 1) { const e = at(i, t0, k + 1, k + 1), h = at(i, t1, k + 1, k + 1); g.quad(e, h, b2, a2, s, [0, 0, 1, 0, 1, 0.2, 0, 0.2]); } if (k === 0) { const e = at(i, t0, -0.9, 0), h = at(i, t1, -0.9, 0); g.quad(a, b, h, e, s, [0, 0, 1, 0, 1, 0.2, 0, 0.2]); } } }
}
const halka = (g: Geo, f: Frame, u: number, y: number, R: number, w: number, d: number, s: Surf, sx = 1, n = 28, a0 = 0, a1 = TAU): void => { for (let i = 0; i < n; i++) { const a = a0 + ((a1 - a0) * i) / n, b = a0 + ((a1 - a0) * (i + 1)) / n, p = (t: number, r: number) => f.p(u + Math.cos(t) * r * sx, y + Math.sin(t) * r, d); g.quad(p(a, R - w), p(a, R), p(b, R), p(b, R - w), s); } };
const disk = (g: Geo, f: Frame, u: number, y: number, rx: number, ry: number, d: number, s: Surf, n = 20): void => { const o = f.p(u, y, d); for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, p = (t: number) => f.p(u + Math.cos(t) * rx, y + Math.sin(t) * ry, d); g.quad(o, p(a), p(b), p(b), s); } };
/** Çatıda çelik ayaklı reklam panosu; ön yüzün çerçevesini verir. */
export function catiPanosu(c: Ctx, x: number, z: number, tx: number, tz: number, w: number, y0: number, y1: number, bg: RGB, edge: RGB = [236, 236, 232]): Frame {
  const g = c.o.solid, f = Frame.at(x, z, tx, tz); f.box(g, -w / 2, w / 2, y0, y1, -0.12, 0, col(edge), 'B'); f.rect(g, -w / 2 + 0.12, w / 2 - 0.12, y0 + 0.12, y1 - 0.12, 0.01, board(bg)); if (c.lod < 2) for (const u of [-w * 0.4, 0, w * 0.4]) { bar(c, f.p(u, y0 - 1.4, -0.1), f.p(u, y0, -0.1), 0.05, col([92, 92, 94])); bar(c, f.p(u, y0 - 1.4, -1.6), f.p(u, y1 - 0.6, -0.15), 0.05, col([92, 92, 94])); } return f;
}

function kapaliCarsi(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, E = edgesOf(P), [S, D, , kD, kE, kY1, kO, kY2, kK, kN, aE, , , eN, W] = E as Frame[], bot = botOf(P), pg = panel(GOLD), ps = panel(SILVER), GRN: Surf = { layer: 'PLASTER', col: [150, 182, 146] };
  if (!W) { building(o, P, lod, c.places); return; }
  const Y = c.hAt(27, 61.5) + 0.42, yS0 = Y + 19.4, yS1 = Y + 21.4, R = 1.95; // döşeme, saçak altı, saçak üstü, silindir yarıçapı
  // --- kule ve kanatlar
  const NB: V3 = [21.3, 0, 73.4], EB: V3 = [28.4, 0, 83.2], arka = [Frame.edge(aE!.ox, aE!.oz, NB[0], NB[2]), Frame.edge(NB[0], NB[2], EB[0], EB[2]), Frame.edge(EB[0], EB[2], kD!.ox, kD!.oz)];
  arka.forEach((f, k) => { f.rect(g, 0, f.len, Y + 5, yS0 + 0.3, 0, pg); if (lod < 2) for (let q = 0; q < 5; q++) if (k !== 1) f.pic(g, f.len * 0.55, f.len * 0.55 + 0.9, Y + 6.3 + q * 2.8, Y + 7.3 + q * 2.8, 0.03, { layer: 'WIN_ANTH', mode: MODE.SUB, variant: q % 4, lit: 0.3 + q * 0.12 }); });
  const kanatlar = [{ on: kK!, uc: kN!, uK: 2.7, strip: [5.75, kK!.len] as const, gl: [0, 5.75] as const }, { on: kE!, uc: kD!, uK: kD!.len - 2.7, strip: [0, 1.7] as const, gl: [1.7, kE!.len] as const }];
  kanatlar.forEach((k, i) => {
    k.on.rect(g, 0, k.on.len, bot, Y + 0.4, 0, mermer(TRAV)); giydirme(c, k.on, k.gl[0], k.gl[1], Y + 0.4, yS0 + 0.2, 0, 5, 1.36, i ? [33, 52] : [27]);
    k.on.box(g, k.strip[0], k.strip[1], bot, yS0 + 0.2, 0, 0.16, ps, 'tu'); k.uc.rect(g, 0, k.uc.len, Y + 3.9, yS0 + 0.2, 0, ps); if (lod < 2) for (let y = Y + 1.4; y < yS0; y += 1.42) k.on.box(g, k.strip[0], k.strip[1], y - 0.015, y + 0.015, 0.16, 0.172, col([150, 152, 150]), 'lr');
    const p = k.uc.p(k.uK, 0, -0.35); silindir(c, p[0], p[2], R, Y + 3.95, yS0 + 0.1);
  });
  kanat(c, [kK!.p(-2, 0, 1.6), kK!.p(kK!.len + 4.2, 0, 2.6), kK!.p(kK!.len + 2.9, 0, -8.2), kK!.p(-2, 0, -7)], yS0, yS1); kanat(c, [kE!.p(-4.2, 0, 2.6), kE!.p(kE!.len + 2, 0, 1.6), kE!.p(kE!.len + 2, 0, -7), kE!.p(-2.9, 0, -8.2)], yS0, yS1 + 0.02);
  { const t = [NB, EB, kE!.p(3, 0, -2), kK!.p(1, 0, -3)] as V3[], q = xz(...t), T = tris(q); flatPoly(g, T.pts, T.t, yS1 - 0.03, { layer: 'MEMBRANE', col: [222, 220, 210] }); }
  // orta kule: iki kaburga arasında yeşil şerit, üstte pano ve saat
  for (const [f, u0, u1, r0, r1] of [[kY1!, 0, kY1!.len - 0.75, kY1!.len - 0.75, kY1!.len], [kY2!, 0.75, kY2!.len, 0, 0.75]] as const) { giydirme(c, f, u0, u1, Y + 0.4, yS0 + 0.2, 0, 3); f.rect(g, u0, u1, bot, Y + 0.4, 0, mermer(TRAV)); f.rect(g, r0, r1, bot, yS1, 0.02, pg); }
  const T = kO!, tl = T.len; serit(c, T, 0.62, tl - 0.62, Y + 0.4, yS1); T.rect(g, 0.6, tl - 0.6, bot, Y + 0.4, -0.02, mermer(TRAV)); for (const [a, b] of [[0, 0.62], [tl - 0.62, tl]] as const) T.box(g, a, b, bot, yS1, -0.6, 0.34, pg, 'tu');
  const y0 = yS1, y1 = Y + 28; T.box(g, -0.32, tl + 0.32, y0 - 0.35, y1, -4.3, 0.62, panel([232, 212, 172]), 'B');
  T.box(g, 0.32, tl - 0.32, y1 - 4.1, y1 - 1.5, 0.62, 0.7, col([214, 214, 208]), ''); T.rect(g, 0.48, tl - 0.48, y1 - 3.95, y1 - 1.65, 0.71, { layer: 'WHITE', mode: MODE.SIGN, variant: 1, col: [34, 32, 32] });
  if (lod < 2) {
    T.box(g, tl / 2 - 1.12, tl / 2 + 1.12, y1 - 5.6, y1 - 4.75, 0.62, 0.72, col([20, 20, 22])); T.pic(g, tl / 2 - 0.86, tl / 2 + 0.86, y1 - 5.45, y1 - 4.9, 0.725, { layer: 'WHITE', mode: MODE.CLOCK, col: [255, 54, 40] });
    const q = (u: number, d: number, y: number) => T.p(u, y, d), st = col([150, 154, 158]), m = tl / 2; for (const [u, d] of [[0.5, 0.2], [tl - 0.5, 0.2], [m, -3.2]] as const) bar(c, q(u, d, y1), q(m, -0.9, y1 + 3.3), 0.05, st); bar(c, q(m, -0.9, y1 + 0.2), q(m, -0.9, y1 + 6.4), 0.035, st);
    { const p = q(m, 0.45, 0); lathe(g, p[0], p[2], [[0.03, y1 - 1.6], [0.13, y1 - 1.35], [0.09, y1 + 0.4], [0.02, y1 + 3]], 8, st); }
  }
  // cam üstü yazılar
  if (lod < 2) {
    kK!.rect(g, 2.5, 4.9, Y + 14.2, Y + 15.9, 0.07, board([226, 230, 226])); putText(o.text, kK!, 'FİLİZ HUKUK', 3.7, Y + 15, 0.36, 2.2, 0.09, { font: FONT.serif, col: [70, 74, 78] }); putText(o.text, kK!, 'İNCEYHAN', 3.7, Y + 11.7, 0.52, 2.9, 0.09, { font: FONT.kalin, col: [214, 30, 34], lit: 0.01, slant: 0.18 });
    kE!.box(g, 0.45, 1.25, Y + 13.2, Y + 17.2, 0.16, 0.26, board([150, 190, 214])); [...'GEMİCİ'].forEach((t, i) => putText(o.text, kE!, t, 0.85, Y + 16.55 - i * 0.62, 0.42, 0.6, 0.28, { font: FONT.kalin, col: [40, 84, 130] }));
    kK!.box(g, 5.45, 6.85, Y + 2.75, Y + 4.25, 0.16, 0.42, board([230, 0, 0])); halka(g, kK!, 6.15, Y + 3.72, 0.3, 0.15, 0.43, glow(WHITE), 1, 16); putText(o.text, kK!, 'vodafone', 6.15, Y + 2.92, 0.17, 1.1, 0.44, { font: FONT.duz, col: WHITE, lit: 0.01 });
    kK!.rect(g, 5.85, 7.1, Y + 0.7, Y + 2.5, 0.175, board([236, 238, 240])); kK!.rect(g, 5.85, 7.1, Y + 0.7, Y + 1.3, 0.18, board([214, 20, 26]));
  }
  // batı kanadın altındaki giriş: kabartma yazılı koyu bant, otomatik kapı, Elif Çamaşır
  { const f = kN!, p = f.p(2.7, 0, -0.35), n = lod ? 14 : 28, Rb = R + 0.25; lathe(g, p[0], p[2], [[Rb, Y + 3], [Rb, Y + 3.95], [R - 0.1, Y + 4.02]], n, col([52, 48, 46])); lathe(g, p[0], p[2], [[0.05, Y + 3.01], [Rb, Y + 3]], n, { layer: 'WHITE', col: [214, 206, 188] });
    const mid = Math.atan2(-f.tx, -f.tz); arcText(c, p[0], p[2], Rb + 0.03, mid, Y + 3.24, 0.44, 'KAPALI ÇARŞI', [206, 96, 74]);
    f.rect(g, 0, f.len, bot, Y + 0.12, 0, mermer(TRAV)); f.rect(g, 0, f.len, Y + 2.95, Y + 3.95, 0, pg); if (lod < 2) { vitrin(c, f, 0.12, 2.55, Y + 0.1, Y + 2.45, 0.02, 'S_CLOTHES', [226, 228, 228], 2, 0.05, 3); f.box(g, 0.12, 2.55, Y + 2.45, Y + 2.92, 0.02, 0.12, board([188, 26, 44])); putText(o.text, f, 'Elif Çamaşır', 1.34, Y + 2.58, 0.24, 2.2, 0.14, { font: FONT.elyazi, col: WHITE, lit: 0.01 }); vitrin(c, f, 2.7, 5.95, Y + 0.1, Y + 2.9, 0.02, 'S_GENERIC', [232, 234, 234], 4, 0.03, 5); } }
  // doğu kanadın önü: beyaz bantlı ikinci cam giriş; ucunda Bursa Kebap'ın tek katlı yeşil tenteli bölümü
  if (lod < 2) { kE!.box(g, 0.2, 4.7, Y + 2.7, Y + 3.35, 0.05, 0.5, board([240, 240, 238]), ''); putText(o.text, kE!, 'Kapalı Çarşı', 2.45, Y + 2.86, 0.3, 3, 0.52, { font: FONT.duz, col: [110, 114, 120], lit: 0.01 }); vitrin(c, kE!, 0.3, 4.6, yer(c, 34, 76.4), Y + 2.7, 0.2, 'S_GENERIC', [236, 238, 238], 5, 0.03, 2); }
  { const f = kD!, a = -0.4, b = f.len + 0.3, q = f.p(3, 0, 2), yb = c.hAt(q[0], q[2]) + 0.2, yt = Y + 3.05, dK: RGB = [28, 92, 62]; f.box(g, a, b, bot, yt, 0, 2.1, pg, 'u'); f.box(g, a - 0.15, b + 0.15, yt, yt + 0.5, 0, 2.3, col([236, 236, 230]), 'u'); c.solidRing(xz(f.p(a, 0, 0), f.p(a, 0, 2.1), f.p(b, 0, 2.1), f.p(b, 0, 0)));
    if (lod < 2) {
      vitrin(c, f, a + 0.2, b - 0.2, yb, yt - 0.5, 2.12, 'S_FOOD2', [40, 74, 58], 5, 0.02, 4); g.quad(f.p(a, yt - 0.62, 3.5), f.p(b, yt - 0.62, 3.5), f.p(b, yt + 0.05, 2.12), f.p(a, yt + 0.05, 2.12), { layer: 'AWNING', col: dK }, [0, 0, 1, 0, 1, 1, 0, 1]); g.quad(f.p(b, yt - 0.64, 3.5), f.p(a, yt - 0.64, 3.5), f.p(a, yt + 0.03, 2.12), f.p(b, yt + 0.03, 2.12), col(scale(dK, 0.7))); f.box(g, a, b, yt - 1, yt - 0.6, 3.48, 3.51, board(dK)); putText(o.text, f, 'Express servis İskender', (a + b) / 2, yt - 0.92, 0.24, b - a - 0.5, 3.53, { font: FONT.duz, col: WHITE, lit: 0.01 });
      const um = 3.1, ym = yt + 1.12, s = board([244, 244, 238]); for (const [du, dy, rx, ry] of [[0, 0, 1.25, 0.6], [-0.75, 0.12, 0.62, 0.52], [0.75, 0.12, 0.62, 0.52], [0, 0.32, 0.75, 0.5]] as const) { disk(g, f, um + du, ym + dy, rx + 0.06, ry + 0.06, 2.44, col([40, 60, 50])); disk(g, f, um + du, ym + dy, rx, ry, 2.46, s); } putText(o.text, f, 'BURSA', um, ym + 0.12, 0.34, 1.9, 2.49, { font: FONT.serif, col: [36, 48, 42], lit: 0.01 }); putText(o.text, f, 'KEBAP', um, ym - 0.36, 0.34, 1.9, 2.49, { font: FONT.serif, col: [36, 48, 42], lit: 0.01 });
      for (const u of [a + 1, b - 1]) { const p = f.p(u, 0, 4), y = yer(c, p[0], p[2]); f.box(g, u - 0.75, u + 0.75, y - 0.2, y + 0.42, 3.75, 4.2, { layer: 'WOOD', col: [150, 86, 60] }, 'uB'); citle(c, f, u - 0.72, u + 0.72, y + 0.4, 3.98, 0.5); }
    } }

  E[2]!.rect(g, 0, E[2]!.len, bot, Y + 5, 0, pg); // doğu kanat ile revak arasındaki pah
  // --- Altınbaş
  altinbas(c, aE!);
  // --- revaklı alçak çarşı: batı kütlesi yolla birlikte biraz yüksekte
  const yB = Math.max(c.hAt(...xy(S!, 0, 1)), c.hAt(...xy(S!, 7, 1))) + 0.68, slab = [yB + 3.45, Y + 4.2], uB = S!.len * 0.5;
  revak(c, S!, 0, uB, slab[0]!, 1.2, GRN, false); revak(c, S!, uB, S!.len, slab[1]!, 1.2, GRN, true); revak(c, D!, 0, D!.len, slab[1]!, 1.3, GRN, true); revak(c, W, 0, W.len, slab[0]!, 0.7, GRN, false);
  { const kuz = [15.2, 0, 72] as V3, k1 = [D!.p(D!.len, 0, 1.3), S!.p(S!.len + 1.3, 0, 1.2)] as const, batı = [W.p(0, 0, 0.7), W.p(W.len, 0, 0.7), S!.p(uB, 0, 1.2), kuz], dogu = [kuz, S!.p(uB, 0, 1.2), k1[1], k1[0]];
    for (const [r, h] of [[batı, slab[0]! + 4.35], [dogu, slab[1]! + 4.35]] as const) { const q = xz(...(r as V3[])), t = tris(q); flatPoly(g, t.pts, t.t, h, { layer: 'METAL', col: [226, 226, 218] }); }
    const f = Frame.at(...B(12.5, 24), -0.172, 0.985); f.box(g, 0, 23, slab[1]! + 4.3, slab[0]! + 5.6, -4.2, 0.6, { layer: 'METAL', col: [196, 200, 196] }, 'Bu'); f.box(g, 23, 33, slab[1]! + 4.3, slab[0]! + 6.3, -4.2, 0.6, { layer: 'MEMBRANE', col: [250, 250, 248] }, 'Bu'); }
  // güney yüz: basamaklar, Kindermode, ikinci KAPALI ÇARŞI girişi, N&K, mayoral
  guney(c, S!, slab, uB, yB); doguYuz(c, D!, slab[1]!); batiYuz(c, W, eN!, slab[0]!);
  meydanEsyasi(c); if (lod < 2) guremen(c);
}
const xy = (f: Frame, u: number, d: number): [number, number] => { const p = f.p(u, 0, d); return [p[0], p[2]]; };
/** Bodur yeşil çit. */
function citle(c: Ctx, f: Frame, u0: number, u1: number, y: number, d: number, h: number): void { const g = c.o.solid, r = new Rng(Math.round(u0 * 31 + y * 7 + d)), n = Math.max(2, Math.round((u1 - u0) / (c.lod ? 0.5 : 0.24))); for (let i = 0; i < n; i++) { const p = f.p(u0 + ((i + 0.5) * (u1 - u0)) / n, 0, d + r.range(-0.05, 0.05)), R = r.range(0.2, 0.28), k = r.range(0.75, 1.1); lathe(g, p[0], p[2], [[0.05, y - 0.05], [R, y + h * 0.35], [R * 0.85, y + h * 0.75], [0.02, y + h * r.range(0.9, 1.1)]], c.lod ? 5 : 6, col([54 * k, 88 * k, 40 * k]), { smoothY: true }); } }

/** Bir yüzün üst yapısı: döşeme alnı, yuvarlak direkli açık galeri, yeşil arka duvar, kalın bej parapet; doğu kütlesinde camlı çatı terası. */
function revak(c: Ctx, f: Frame, a: number, b: number, s: number, ov: number, grn: Surf, teras: boolean): void {
  const g = c.o.solid, lod = c.lod, be: Surf = panel([230, 206, 156]), e0 = a < 0.1 ? a - ov : a, e1 = b > f.len - 0.1 ? b + ov : b; f.box(g, e0, e1, s - 0.35, s + 0.2, -0.6, ov, be); f.box(g, e0, e1, s + 2.95, s + 4.5, -0.6, ov + 0.12, be); f.rect(g, a, b, s, s + 3, -0.55, grn);
  if (lod < 2) { f.box(g, e0, e1, s + 4.5, s + 4.58, -0.3, ov + 0.2, col([176, 152, 110])); const n = Math.max(1, Math.round((b - a) / 4.4)), w = (b - a) / n; for (let i = 0; i <= n; i++) { const p = f.p(a + i * w, 0, ov - 0.28); lathe(g, p[0], p[2], [[0.17, s + 0.2], [0.17, s + 2.95]], lod ? 8 : 14, col([232, 212, 160])); }
    for (let i = 0; i < n; i++) { const u = a + (i + 0.5) * w; f.pic(g, u - 0.75, u + 0.75, s + 1, s + 2.35, -0.53, { layer: 'WIN_PVC', mode: MODE.SUB, variant: i % 4, lit: 0.2 + ((i * 7) % 10) / 14 }); f.box(g, u + 1.15, u + 1.65, s + 0.35, s + 2.95, -0.55, -0.3, panel([206, 176, 104]), 'tu'); if (!lod && i % 2 === 0) { f.box(g, u - 1.75, u - 1.0, s + 0.3, s + 0.85, -0.5, -0.2, col([232, 232, 228])); halka(g, f, u - 1.45, s + 0.57, 0.2, 0.2, -0.19, col([70, 72, 74]), 1, 12); } } }
  if (!teras) return; const y = s + 4.55, h = 2.05; f.rect(g, e0, e1, y, y + h, ov - 0.25, col([70, 62, 54])); if (lod < 2) { const n = Math.round((e1 - e0) / 1.5), w = (e1 - e0) / n; for (let i = 0; i < n; i++) if (i % 4 !== 3) f.rect(g, e0 + i * w + 0.05, e0 + (i + 1) * w - 0.05, y + 0.1, y + h - 0.35, ov - 0.235, { layer: 'WHITE', mode: MODE.SIGN, variant: 1, col: [96, 100, 104] }); }
  f.box(g, e0 - 0.1, e1 + 0.1, y + h, y + h + 0.22, -5.2, ov + 0.1, { layer: 'WOOD', col: [116, 88, 64] }, 'B');
}
function altinbas(c: Ctx, aE: Frame): void {
  const { o, lod } = c, g = o.solid, F = Frame.edge(...B(11.9, 0), ...B(-0.2, 0)), L = F.len, Y = c.hAt(16.4, 56.6) + 0.42, tr = mermer(TRAV), low = Y - 2, pn = panel([206, 200, 180]), y1 = Y + 3.3, y2 = Y + 4.7, y3 = Y + 8, y4 = Y + 9.3;
  const Wf = Frame.edge(...B(-0.2, 0), ...B(-0.2, 15.2)), Df = Frame.edge(aE.ox, aE.oz, ...B(11.9, 0)); // batı ve doğu yüz
  // taşan üst kütle
  F.box(g, 0, L, y1, y2, -1.3, 0.05, tr, ''); F.box(g, 0, L, y3, y4, -1, -0.12, pn, 'u'); F.rect(g, 0, L, y2, y3, -0.05, pn); Wf.box(g, 0, Wf.len, y1, y2, -2.9, 0.05, tr, ''); Wf.rect(g, 0, Wf.len, y2, y4, -0.05, pn); Df.box(g, 0, Df.len, y1, y2, -1, 0.05, tr, ''); Df.rect(g, 0, Df.len, y2, y4, -0.05, pn);
  { const q = xz([...B(-0.15, 0.1)].reduce<V3>((a, v, i) => (i ? [a[0], 0, v] : [v, 0, 0]), [0, 0, 0]), F.p(0, 0, -0.1), Df.p(0, 0, -0.1), Wf.p(Wf.len, 0, -0.1)), t = tris(q); flatPoly(g, t.pts, t.t, y4, { layer: 'FLAT', col: [196, 192, 180] }); }
  // zemin: geride iki kepenk, traverten ayaklar
  const d = -1.18; F.rect(g, 0, L - 2.7, low, y1, d, tr); for (const [a, b] of [[0.75, 4.75], [5.7, 9.05]] as const) { F.rect(g, a, b, Y - 0.35, y1, d + 0.03, { layer: 'SHUTTER', col: [240, 218, 166] }); if (lod < 2) putText(o.text, F, 'HER GÜN HİZMETİNİZDE', (a + b) / 2, Y + 2.35, 0.17, b - a - 1, d + 0.05, { font: FONT.dar, col: [206, 40, 34] }); }
  for (const [a, b] of [[0, 0.72], [4.78, 5.67], [9.08, 9.95]] as const) { F.box(g, a, b, low, y1, d, -0.35, tr, 'tu'); c.solidRing(xz(F.p(a, 0, d), F.p(a, 0, -0.35), F.p(b, 0, -0.35), F.p(b, 0, d)), low, y1); } const wi = Frame.edge(...B(2.6, 1.2), ...B(2.6, 15)); wi.rect(g, 0, wi.len, low, y1, 0, tr); for (const [a, b] of [[1, 4.4], [5.4, 8.8], [9.8, 13]] as const) wi.rect(g, a, b, c.hAt(...xy(wi, a, 0.5)) + 0.35, y1 - 0.1, 0.03, { layer: 'SHUTTER', col: [222, 200, 152] });
  aE.rect(g, 0, aE.len + 0.05, low, y1, 0, tr); // doğu yanın zemin katı; kapalı köşe, fotoğraflarda görünmüyor
  c.solidRing(xz(F.p(0, 0, 0), F.p(L, 0, 0), Wf.p(Wf.len, 0, 0), Df.p(0, 0, 0)), y1, y4); // haritadaki çevre zaten zemin katınki: batıda ve önde üst kütlenin altından geçilir, kütlenin kendisi ayrıca katı
  // pano: kendi çizimimiz, tek taş yüzük ve ad
  const pano = (f: Frame, a: number, b: number, bg: RGB, big: boolean) => {
    f.box(g, a, b, y2 + 0.02, y3, 0, 0.14, col([226, 230, 232]), ''); f.rect(g, a + 0.1, b - 0.1, y2 + 0.1, y3 - 0.08, 0.15, board(bg)); if (lod === 2) return; const m = (a + b) / 2, w = b - a, yo = (y2 + y3) / 2, wh = glow([250, 252, 252]);
    if (big) for (const [r, cc] of [[2.72, [120, 178, 222]], [2.6, [222, 236, 244]]] as [number, RGB][]) for (let i = 0; i < 32; i++) { const p = (t: number) => f.p(Math.max(a + 0.1, a + 1.95 + Math.cos(t) * r), Math.min(y3 - 0.08, Math.max(y2 + 0.1, y3 - 0.55 + Math.sin(t) * r)), r > 2.65 ? 0.154 : 0.158), o0 = f.p(a + 1.95, y3 - 0.55, r > 2.65 ? 0.154 : 0.158); g.quad(o0, p((i / 32) * TAU), p(((i + 1) / 32) * TAU), p(((i + 1) / 32) * TAU), board(cc)); }
    if (big) { // açık dairenin içinde kendi çizimimiz: kesme pırlanta
      const u0 = a + 1.95, yb = yo - 0.05, W = 1.15, q = (x: number, y: number): V3 => f.p(u0 + x * W, yb + y * W, 0.166), up: [number, number][] = [[-0.55, 0.72], [-0.2, 0.72], [0.2, 0.72], [0.55, 0.72]], mid: [number, number][] = [[-1, 0.3], [-0.5, 0.3], [0, 0.3], [0.5, 0.3], [1, 0.3]], ton: RGB[] = [[132, 184, 218], [176, 214, 236], [104, 160, 204], [198, 228, 244], [146, 196, 228], [118, 172, 212], [186, 220, 240]];
      const uc = (A: [number, number], B2: [number, number], C: [number, number], k: number) => { g.quad(q(...A), q(...B2), q(...C), q(...C), board(ton[k % 7]!)); };
      for (let i = 0; i < 4; i++) { uc(mid[i]!, mid[i + 1]!, up[i]!, i * 2); if (i < 3) uc(mid[i + 1]!, up[i + 1]!, up[i]!, i * 2 + 1); uc([0, -1], mid[i + 1]!, mid[i]!, i * 3 + 2); }
      for (const [x, y, r] of [[1.15, 0.85, 0.26], [-1.1, -0.35, 0.18], [0.75, -0.62, 0.14]] as const) for (const [w, h] of [[r, 0.022], [0.022, r]] as const) f.rect(g, u0 + x * W - w, u0 + x * W + w, yb + y * W - h, yb + y * W + h, 0.17, board([70, 140, 200]));
    }
    putText(o.text, f, 'Altınbaş', big ? m + 0.95 : m - w * 0.16, yo + 0.02, big ? 0.72 : 0.62, big ? 3.3 : w * 0.46, 0.17, { font: FONT.serif, col: [250, 252, 252], lit: 0.01 }); if (big) putText(o.text, f, '#MUTLULUKBENİMLE', m + 0.95, yo - 0.62, 0.15, 3.2, 0.17, { font: FONT.duz, col: [236, 244, 250], lit: 0.01, track: 0.18 });
    for (const [u, y, r, k] of [[b - (big ? 1.98 : 1.35), yo - 0.42, big ? 0.82 : 0.62, 0.82], [b - (big ? 1.12 : 0.85), yo - 0.3, big ? 0.76 : 0.55, 0.78]] as const) { const q = big ? 1 : 0.7; halka(g, f, u, y, r * q, 0.11 * q, 0.165, glow([224, 230, 234]), k, 26); halka(g, f, u, y, r * q * 0.98, 0.035, 0.17, glow([150, 170, 186]), k, 26); const yT = y + r * q + 0.13 * q, s = 0.3 * q; for (const [x0, x1, h0, h1, cc] of [[-s, 0, 0.12, 0.3, [236, 246, 252]], [0, s, 0.12, 0.3, [190, 216, 234]], [-s * 0.62, s * 0.62, 0.3, 0.42, [250, 252, 254]]] as const) g.quad(f.p(u, yT - 0.18 * q, 0.175), f.p(u + x1 * k, yT + h0 * q, 0.175), f.p(u + ((x0 + x1) / 2) * k, yT + h1 * q, 0.175), f.p(u + x0 * k, yT + h0 * q, 0.175), glow(cc as unknown as RGB)); for (const [e, z] of [[-0.42, 0.42], [0.4, 0.3]] as const) { f.rect(g, u + e * q - 0.012, u + e * q + 0.012, yT + z * q - 0.14, yT + z * q + 0.14, 0.18, wh); f.rect(g, u + e * q - 0.14, u + e * q + 0.14, yT + z * q - 0.012, yT + z * q + 0.012, 0.18, wh); } }
  };
  pano(F, 0.05, L - 0.05, [32, 118, 196], true); pano(Df, 0.25, Df.len - 0.2, [44, 122, 142], false);
  if (lod < 2) { sign(c, F, 'Altınbaş', L * 0.47, y1 + 0.36, 0.72, 3.8, 0.06, [178, 146, 88], FONT.serif); sign(c, Df, 'Altınbaş', Df.len / 2, y1 + 0.42, 0.62, 3.4, 0.06, [226, 222, 208], FONT.serif); sign(c, Df, 'Altınbaş Pırlanta', Df.len / 2, y4 + 0.08, 0.6, 4.2, 0, [196, 170, 96], FONT.elyazi);
    F.box(g, 9.38, 9.68, Y + 2.0, Y + 2.2, -0.35, -0.33, board([28, 40, 92])); putText(o.text, F, '10', 9.53, Y + 2.05, 0.1, 0.24, -0.32, { font: FONT.kalin, col: WHITE }); disk(g, F, 9.5, Y + 2.62, 0.17, 0.17, -0.33, board(KIRMIZI)); disk(g, F, 9.5, Y + 2.62, 0.12, 0.09, -0.325, board(WHITE)); }
}
/** Park Sokak yüzü (Ağustos 2024 kareleri): boydan kırmızı kindermode alnı, geride KAPALI ÇARŞI girişi, beyaz köşe bandında N&K, Marka Kids, mayoral. */
const K_KR: RGB = [208, 44, 60], K_TR: RGB = [217, 96, 44], K_BZ: RGB = [244, 244, 242], GUNEY: KDukkan[] = [
  { pay: 10.7, ad: 'Kindermode', tur: 'giyim', tabela: [{ tip: 'bant', yazi: [' '], zemin: [200, 32, 44], harf: K_BZ, h: 0.42 }], vitrin: 'cam', dograma: [150, 152, 154], ayak: { renk: K_TR, en: 0.6, yazi: ['kindermode'], harf: K_BZ }, kapi: 'orta' },
  { pay: 4.5, tur: 'pasaj', tabela: [], vitrin: 'cam', dograma: [206, 208, 206] },
  { pay: 5.6, ad: 'N&K Unsea', tur: 'giyim', tabela: [], vitrin: 'cam', dograma: [36, 36, 38], ayak: { renk: K_BZ, en: 0.4 } },
  { pay: 4.2, ad: 'Marka Kids', tur: 'giyim', tabela: [], vitrin: 'cam', dograma: [150, 152, 154] },
  { pay: 5.5, ad: 'Mayoral', tur: 'giyim', tabela: [], vitrin: 'cam', dograma: [150, 152, 154] }];
function guney(c: Ctx, f: Frame, slab: number[], uB: number, yB: number): void {
  const { o, lod } = c, g = o.solid, be = panel([214, 190, 140]), T = GUNEY.reduce((a, d) => a + d.pay, 0), bot = botOf(c.P); let q = 0; const bol = GUNEY.map((d) => { const a = (q / T) * f.len; q += d.pay; return [a, (q / T) * f.len] as const; });
  const gy = (u: number) => c.hAt(...xy(f, u, 1.4)), D = 1.15, st = mermer([214, 202, 176]); f.rect(g, 0, uB, bot, slab[0]! - 0.3, 0, be); f.rect(g, uB, f.len, bot, slab[1]! - 0.3, 0, be);
  const kat = bol.map((_, i) => (i < 2 ? yB : gy(bol[2]![0]) + 0.68)), r = new Rng(1170);
  bol.forEach(([a, b], i) => { // basamaklar her bölümde zemine göre artar
    const y = kat[i]!, n = Math.max(1, Math.min(6, Math.round((y - Math.min(gy(a), gy(b))) / 0.17))), h = (y - Math.min(gy(a), gy(b)) + 0.02) / n; for (let k = 0; k < n; k++) f.box(g, a, b, bot, y - k * h, 0, 0.42 + ((D - 0.42) * k) / Math.max(1, n - 1), st, 'u');
    const yt = Math.min((i < 2 ? slab[0]! : slab[1]!) - 0.32, y + (i === 1 ? 2.55 : 3.05)); if (lod === 2) { f.rect(g, a + 0.3, b - 0.3, y, y + 2.5, 0.03, glow([120, 118, 108])); return; }
    dukkanCiz(c, f, a + 0.04, b - 0.04, y, yt, GUNEY[i]!, be, r, false);
  });
  const [ka, kb] = bol[0]!, ks = slab[0]! - 0.55; { const F = Frame.at(...xy(f, 0, 1.34), f.tx, f.tz); f.box(g, ka - 0.9, kb + 0.05, ks, ks + 1.75, 0.2, 1.3, board(K_KR), ''); if (lod < 2) { putText(o.text, F, 'kinder', (ka + kb) / 2 - 1.75, ks + 0.55, 0.92, 3.6, 0.02, { font: FONT.kalin, col: K_BZ, lit: 0.01, slant: 0.12 }); putText(o.text, F, 'mode', (ka + kb) / 2 + 1.75, ks + 0.55, 0.92, 3.2, 0.02, { font: FONT.duz, col: K_BZ, lit: 0.01, slant: 0.12 }); } } // üst döşemeyi örten kasa
  if (lod === 2) return; const [ga, gb] = bol[1]!, u = gb; f.box(g, ga + 0.05, gb - 0.05, yB + 2.55, slab[0]! - 0.32, 0, 0.12, panel([128, 104, 66]), ''); sign(c, f, 'KAPALI ÇARŞI', (ga + gb) / 2, yB + 2.66, 0.4, 3.8, 0.13, [212, 206, 190]);
  for (const v of [u - 0.1, u + 0.3]) { const p0 = f.p(v, kat[2]! + 0.95, 0.15), p1 = f.p(v, gy(v) + 0.95, D + 0.1); bar(c, p0, p1, 0.025, col([190, 194, 196])); bar(c, f.p(v, gy(v) - 0.1, D + 0.1), p1, 0.022, col([190, 194, 196])); bar(c, f.p(v, kat[2]!, 0.15), p0, 0.022, col([190, 194, 196])); }
  // beyaz köşe bandı: N&K Unsea (yükseltilmiş), Marka Kids, mayoral
  const a = bol[2]![0] + 0.1, y = slab[1]! - 0.42, F = Frame.at(...xy(f, 0, 1.32), f.tx, f.tz), mk = (bol[3]![0] + bol[3]![1]) / 2; f.box(g, a, f.len + 1.3, y - 0.98, y + 0.25, 0.35, 1.32, board(K_BZ), ''); f.box(g, a - 0.25, a + 4.6, y - 1.02, y + 0.95, 1.2, 1.42, board(K_BZ), '');
  putText(o.text, F, 'N&K', a + 2.1, y - 0.22, 0.78, 2.8, 0.12, { font: FONT.elyazi, col: [196, 66, 96], lit: 0.01 }); putText(o.text, F, 'UNSEA', a + 2.1, y - 0.78, 0.32, 2.2, 0.12, { font: FONT.duz, col: [150, 84, 140], lit: 0.01, track: 0.12 });
  F.rect(g, mk - 1.75, mk + 0.3, y - 0.72, y + 0.12, 0.012, board([86, 40, 104])); F.rect(g, mk + 0.3, mk + 1.75, y - 0.8, y + 0.02, 0.012, board([216, 64, 134])); putText(o.text, F, 'MARKA', mk - 0.72, y - 0.5, 0.42, 1.8, 0.03, { font: FONT.kalin, col: K_BZ, lit: 0.01 }); putText(o.text, F, 'KIDS', mk + 1.02, y - 0.58, 0.42, 1.2, 0.03, { font: FONT.kalin, col: K_BZ, lit: 0.01 });
  putText(o.text, F, 'mayoral', (bol[4]![0] + bol[4]![1]) / 2 + 0.4, y - 0.62, 0.66, 3.8, 0.02, { font: FONT.kalin, col: [37, 96, 160], lit: 0.01 });
  for (let v = 1.4; v < f.len; v += 3.1) { const p = f.p(v, 0, 2.05), Y = c.hAt(p[0], p[2]); lathe(g, p[0], p[2], [[0.13, Y - 0.1], [0.13, Y + 0.1], [0.075, Y + 0.18], [0.07, Y + 0.62], [0.1, Y + 0.68], [0.06, Y + 0.8], [0.01, Y + 0.86]], lod ? 6 : 10, col([34, 34, 36])); }
}
/** Meydana bakan revaklı yüz: Çetinkaya Kırtasiye, Laflafa, Dehliz; beyaz tenteler, köşede otopark ağzı. */
function doguYuz(c: Ctx, f: Frame, slab: number): void {
  const { o, lod } = c, g = o.solid, w: Surf = { layer: 'PLASTER', col: [232, 220, 188] }, bot = botOf(c.P); f.rect(g, 0, f.len, bot, slab - 0.3, 0, w);
  const y = (u: number) => yer(c, ...xy(f, u, 0.8)) + 0.12; if (lod === 2) { f.rect(g, 5, f.len - 1, y(8), y(8) + 2.5, 0.03, glow([120, 116, 104])); putTerasi(c, f, slab); return; }
  for (const s of (c.P.b.shops ?? []).filter((q) => q.edge === 1)) { const a = s.t0 * f.len, b = s.t1 * f.len; if (s.place >= 0) shop(o, { fr: f, plan: planShop(c.P.b.id, s, f.len, c.places[s.place], 9), yb: y((a + b) / 2), yt: slab - 0.32, d: 0.16, lod, room: 4, wall: w, clear: 9 }); else if (a > 10) vitrin(c, f, a + 0.2, b - 0.2, y((a + b) / 2), y((a + b) / 2) + 2.6, 0.03, 'S_CAFE', [44, 42, 42], 4, 0.02, 3); }
  // otopark: bodruma inen ağız, mavi-beyaz etek
  { const Y = y(2); f.rect(g, 0.4, 4.3, Y - 1.2, Y + 1.5, 0.03, col([26, 26, 28])); f.box(g, 0, f.len * 0.3, Y - 0.6, Y + 0.25, 0, 0.07, col([72, 118, 168]), 'u'); f.rect(g, 0.6, 4.1, Y - 0.6, Y + 1.35, 0.08, col([22, 22, 24])); f.box(g, 0, f.len + 1, slab - 1.45, slab - 0.42, 0.3, 0.36, board([244, 244, 242]), 'u'); f.box(g, -1.3, 7.4, slab - 1.4, slab - 0.32, 0.35, 1.42, board([244, 244, 242]), ''); putText(o.text, f, 'N&K', 0.9, slab - 0.92, 0.52, 2, 1.45, { font: FONT.duz, col: [226, 96, 150], lit: 0.01 }); putText(o.text, f, 'UNSEA', 0.9, slab - 1.26, 0.2, 1.6, 1.45, { font: FONT.duz, col: [226, 96, 150], lit: 0.01, track: 0.12 }); putText(o.text, f, 'mayoral', 5, slab - 1.12, 0.5, 3, 1.45, { font: FONT.duz, col: [24, 112, 186], lit: 0.01 });
    const p = f.p(1.4, 0, 6), yy = yer(c, p[0], p[2]); lathe(g, p[0], p[2], [[0.36, yy], [0.4, yy + 0.1], [0.36, yy + 0.22], [0.1, yy + 0.22]], 12, col(BLACK)); kutu(c, p[0], p[2], 0.06, 0.06, yy, yy + 1.6, col([150, 152, 154])); const k = Frame.at(p[0], p[2], 0.8, -0.6), k2 = Frame.at(p[0], p[2], -0.8, 0.6); for (const q of [k, k2]) { q.box(g, -0.5, 0.5, yy + 0.95, yy + 2.35, 0.03, 0.06, board([246, 246, 246]), 'B'); putText(o.text, q, 'OTOPARK', 0, yy + 2.08, 0.15, 0.86, 0.07, { font: FONT.kalin, col: [28, 84, 160] }); putText(o.text, q, 'OTO YIKAMA', 0, yy + 1.84, 0.13, 0.86, 0.07, { font: FONT.kalin, col: [28, 84, 160] }); q.rect(g, -0.28, 0.12, yy + 1.42, yy + 1.52, 0.065, board([28, 84, 160])); g.quad(q.p(0.1, yy + 1.32, 0.066), q.p(0.34, yy + 1.47, 0.066), q.p(0.1, yy + 1.62, 0.066), q.p(0.1, yy + 1.62, 0.066), board([28, 84, 160])); } c.solidRing(ring(p[0], p[2], 0.42, 8)); }
  // beyaz tenteler, teras: masalar, kapalı şemsiyeler, saksılı çit
  for (const [a, b] of [[f.len * 0.31, f.len * 0.46], [f.len * 0.47, f.len * 0.65], [f.len * 0.67, f.len * 0.84]] as const) { const y1 = slab - 0.75, y0 = y1 - 0.75; g.quad(f.p(a, y0, 3), f.p(b, y0, 3), f.p(b, y1, 0.4), f.p(a, y1, 0.4), { layer: 'MEMBRANE', col: [244, 242, 234] }, [0, 0, 1, 0, 1, 1, 0, 1]); g.quad(f.p(b, y0 - 0.02, 3), f.p(a, y0 - 0.02, 3), f.p(a, y1 - 0.02, 0.4), f.p(b, y1 - 0.02, 0.4), col([198, 194, 184])); f.box(g, a, b, y0 - 0.2, y0 + 0.01, 2.98, 3.01, col([238, 236, 228])); }
  const r = new Rng(88); for (let i = 0; i < 7; i++) for (const d of [2.1, 5.2]) { const u = f.len * 0.33 + i * 2.35, p = f.p(u, 0, d + r.range(-0.2, 0.2)); masa(c, p[0], p[2], [58, 54, 52], [[46, 46, 48]], r.range(0, 1.5), 4); }
  for (const [u, d] of [[f.len * 0.42, 6.9], [f.len * 0.58, 7.1], [f.len * 0.76, 6.8]] as const) { const p = f.p(u, 0, d), Y = yer(c, p[0], p[2]); kutu(c, p[0], p[2], 0.6, 0.6, Y - 0.1, Y + 0.12, col([120, 120, 118])); lathe(g, p[0], p[2], [[0.03, Y], [0.03, Y + 0.95], [0.2, Y + 1.05], [0.14, Y + 2.2], [0.04, Y + 2.75], [0.01, Y + 2.85]], lod ? 6 : 10, col([244, 243, 238]), { smoothY: true }); c.solidRing(ring(p[0], p[2], 0.3, 6)); }
  for (let u = f.len * 0.36; u < f.len * 0.88; u += 2.6) { const p = f.p(u, 0, 8.3), Y = yer(c, p[0], p[2]); f.box(g, u - 0.85, u + 0.85, Y - 0.2, Y + 0.45, 8.1, 8.55, { layer: 'WOOD', col: [150, 84, 58] }, 'uB'); citle(c, f, u - 0.8, u + 0.8, Y + 0.42, 8.32, 0.42); c.solidRing(xz(f.p(u - 0.85, 0, 8.1), f.p(u - 0.85, 0, 8.55), f.p(u + 0.85, 0, 8.55), f.p(u + 0.85, 0, 8.1))); }
  putTerasi(c, f, slab);
}
/** Çatıda pembe harfli LAFLAFA. */
function putTerasi(c: Ctx, f: Frame, slab: number): void { const y = slab + 6.9, m = f.len * 0.2; if (c.lod < 2) { f.box(c.o.solid, m - 2.6, m + 2.6, y, y + 1.7, 1.05, 1.15, board([244, 240, 240]), 'B'); putText(c.o.text, f, 'LAFLAFA', m, y + 0.4, 0.95, 4.8, 1.17, { font: FONT.dar, col: [226, 62, 120], lit: 0.01 }); } else f.box(c.o.solid, m - 2.6, m + 2.6, y, y + 1.7, 1.05, 1.15, board([240, 170, 196]), 'B'); }
/** Masa ve çevresinde iskemleler; renkler sırayla. */
function masa(c: Ctx, x: number, z: number, top: RGB, renk: RGB[], rot: number, n: number, ortu?: RGB): void {
  const g = c.o.solid, y = yer(c, x, z), t = Frame.at(x, z, Math.cos(rot), Math.sin(rot)); t.box(g, -0.36, 0.36, y + 0.7, y + 0.74, -0.36, 0.36, { layer: 'WOOD', col: top }, 'B'); for (const a of [-0.3, 0.3]) for (const b of [-0.3, 0.3]) t.box(g, a - 0.025, a + 0.025, y - 0.05, y + 0.7, b - 0.025, b + 0.025, col(top), c.lod ? 'tub' : 'uB');
  if (ortu) { t.box(g, -0.4, 0.4, y + 0.52, y + 0.755, -0.4, 0.4, col(ortu), 'uB'); }
  for (let i = 0; i < n; i++) { const a = rot + (i * TAU) / 4, X = x + Math.cos(a) * 0.68, Z = z + Math.sin(a) * 0.68, f = Frame.at(X, Z, -Math.sin(a), Math.cos(a)), s: Surf = { layer: 'WOOD', col: renk[i % renk.length]! }, k = -1; f.box(g, -0.19, 0.19, y + 0.42, y + 0.46, -0.19, 0.19, s, 'B'); for (const u of [-0.17, 0.17]) for (const d of [-0.17, 0.17]) f.box(g, u - 0.018, u + 0.018, y - 0.05, y + (d * k > 0 ? 0.88 : 0.42), d - 0.018, d + 0.018, s, c.lod ? 'tub' : 'uB'); for (const h of [0.58, 0.76]) f.box(g, -0.17, 0.17, y + h, y + h + 0.07, -0.18, -0.155, s, 'B'); }
  c.solidRing(ring(x, z, 0.45, 6));
}
/** Tevfik Güremen yüzü: kemer altının sonunda Eda Eczanesi, yanında çay ocağı, sonra kepenkler. */
function batiYuz(c: Ctx, f: Frame, n: Frame, slab: number): void {
  const { o, lod } = c, g = o.solid, w: Surf = { layer: 'PLASTER', col: [226, 214, 184] }, bot = botOf(c.P), y = (u: number) => yer(c, ...xy(f, u, 0.6)); f.rect(g, 0, f.len, bot, slab - 0.3, 0, w); n.rect(g, 0, n.len, bot, slab, 0, w); if (lod === 2) return;
  const Yn = yer(c, ...xy(n, 1.2, 0.5)); vitrin(c, n, 0.1, n.len - 0.1, Yn, Yn + 2.35, 0.02, 'S_PHARM', [206, 210, 210], 2, 0.02, 2); n.box(g, -0.15, n.len + 0.5, Yn + 2.42, Yn + 3.02, 0, 0.35, board([200, 24, 38]), ''); putText(o.text, n, 'EDA ECZANESİ', n.len / 2 + 0.17, Yn + 2.55, 0.34, n.len + 0.3, 0.38, { font: FONT.kalin, col: WHITE, lit: 0.01 });
  cikti(c, f, 14, y(3) + 0.02, slab - 0.32, w, 0.16); (c.P.b.shops ?? []).filter((s) => s.edge === 14 && s.place < 0).forEach((s, i) => { const a = s.t0 * f.len + 0.2, b = s.t1 * f.len - 0.2, Y = y((a + b) / 2); if (i === 0) { vitrin(c, f, a, b, Y, Y + 2.5, 0.03, 'S_TEA', [96, 60, 42], 4, 0.02, 1); const y1 = Y + 3, d = 2.3; g.quad(f.p(a, Y + 2.35, d), f.p(b, Y + 2.35, d), f.p(b, y1, 0.05), f.p(a, y1, 0.05), { layer: 'AWNING', col: [176, 34, 38] }, [0, 0, 1, 0, 1, 1, 0, 1]); g.quad(f.p(b, Y + 2.33, d), f.p(a, Y + 2.33, d), f.p(a, y1 - 0.02, 0.05), f.p(b, y1 - 0.02, 0.05), col([120, 26, 28])); } else f.rect(g, a, b, Y, Y + 2.6, 0.03, { layer: 'SHUTTER', col: i % 2 ? [206, 204, 196] : [178, 184, 188] }); });
}

/** Meydanın eşyası: tuğla saksılar, basamaklar, durak, tezgâh, direkler, dubalar, motosiklet parkı. */
function meydanEsyasi(c: Ctx): void {
  const { o, lod } = c, g = o.solid, tugla: Surf = { layer: 'BRICK', col: [166, 96, 80] }, kap: Surf = { layer: 'BRICK', col: [140, 80, 66] };
  basamaklar(c, [[43, 60], [37, 59.38], [31, 58.76], B(11.9, -0.2), B(1.6, -0.2), B(-0.2, 1.6), B(-0.2, 3)], 3, 0.3, mermer([216, 206, 184]));
  { const n = 6; for (let i = 0; i < n; i++) { const v0 = 3 + (12.2 * i) / n, v1 = 3 + (12.2 * (i + 1)) / n, a = B(-0.2, v0), b = B(-0.2, v1), t = (p: [number, number], v: number): V3 => [p[0], c.hAt(p[0], p[1]) + 0.42 + 0.075 - 0.025 * v + 0.01, p[1]]; const A = t(a, v0), C = t(b, v1); g.quad([A[0], A[1] - 0.6, A[2]], [C[0], C[1] - 0.6, C[2]], C, A, mermer([204, 190, 164])); } }
  const saksi = (p: [number, number][], h: number, babalar: number[]) => { // kapalı tuğla çerçeve, içi toprak ve bodur bitki
    const q = ringArea(p.flat()) * ringArea(c.P.p) < 0 ? p.slice().reverse() : p, n = q.length; const T = tris(q.flat());
    for (const t of T.t) { const v = t.map((i) => { const x = T.pts[i! * 2]!, z = T.pts[i! * 2 + 1]!; return [x, c.hAt(x, z) + h - 0.12, z] as V3; }), up = (v[1]![2] - v[0]![2]) * (v[2]![0] - v[0]![0]) - (v[1]![0] - v[0]![0]) * (v[2]![2] - v[0]![2]) > 0; g.quad(v[0]!, up ? v[1]! : v[2]!, up ? v[2]! : v[1]!, up ? v[2]! : v[1]!, { layer: 'RUBBLE', col: [84, 74, 52] }, [0, 0, 1, 0, 1, 1, 1, 1]); }
    for (let i = 0; i < n; i++) { const a = q[i]!, b = q[(i + 1) % n]!, f = Frame.edge(a[0], a[1], b[0], b[1]), m = Math.max(1, Math.round(f.len / 3)); for (let j = 0; j < m; j++) { const u0 = (f.len * j) / m, u1 = (f.len * (j + 1)) / m, h0 = c.hAt(...xy(f, u0, 0)), h1 = c.hAt(...xy(f, u1, 0)), P = (u: number, y: number, d: number) => f.p(u, y, d), L = [u0 / 1.6, u1 / 1.6]; for (const [d, s] of [[0, 1], [-0.26, -1]] as const) { const A = P(u0, h0 - 0.3, d), C = P(u1, h1 - 0.3, d), D = P(u1, h1 + h, d), E = P(u0, h0 + h, d); if (s > 0) g.quad(A, C, D, E, tugla, [L[0]!, 0, L[1]!, 0, L[1]!, (h + 0.3) / 1.6, L[0]!, (h + 0.3) / 1.6]); else g.quad(C, A, E, D, tugla, [L[0]!, 0, L[1]!, 0, L[1]!, (h + 0.3) / 1.6, L[0]!, (h + 0.3) / 1.6]); } g.quad(P(u0, h0 + h, 0.03), P(u1, h1 + h, 0.03), P(u1, h1 + h, -0.29), P(u0, h0 + h, -0.29), kap, [L[0]!, 0, L[1]!, 0, L[1]!, 0.2, L[0]!, 0.2]); }
      if (lod < 2) { const r = new Rng(i * 7 + Math.round(a[0])), w = Math.max(1, Math.floor(f.len / (lod ? 1.3 : 0.62))); for (let j = 0; j < w; j++) { const x = f.p(((j + 0.5) * f.len) / w, 0, -0.6 - r.next() * 0.5), y = c.hAt(x[0], x[2]) + h - 0.15; if (!inPoly(x[0], x[2], q.flat())) continue; const R = r.range(0.22, 0.42), e = r.range(0.75, 1.15), H = r.range(0.35, 0.75); lathe(g, x[0], x[2], [[0.06, y], [R, y + H * 0.4], [R * 0.8, y + H * 0.8], [0.02, y + H]], lod ? 5 : 7, col(r.chance(0.75) ? [58 * e, 92 * e, 42 * e] : [92 * e, 120 * e, 52 * e]), { smoothY: true }); } } }
    for (const i of babalar) { const [x, z] = p[i]!, y = c.hAt(x, z); kutu(c, x, z, 0.52, 0.52, y - 0.3, y + h + 0.22, tugla); kutu(c, x, z, 0.6, 0.6, y + h + 0.22, y + h + 0.29, kap); if (lod < 2) { const Y = y + h + 0.29; lathe(g, x, z, [[0.05, Y], [0.03, Y + 0.12], [0.1, Y + 0.16]], 6, col(BLACK)); lathe(g, x, z, [[0.08, Y + 0.16], [0.12, Y + 0.36]], 6, glow([240, 224, 180])); lathe(g, x, z, [[0.14, Y + 0.36], [0.02, Y + 0.48]], 6, col(BLACK)); } }
    c.solidRing(q.flat());
  };
  saksi([[46.4, 60.9], [57.3, 62.1], [58.4, 63.3], [56.3, 67.8], [54, 66.9], [55.2, 64.7], [46.2, 63.6]], 0.6, [0, 1, 2, 3, 6]); saksi([[54.9, 73.4], [53.7, 88.4], [51.4, 88.2], [52.6, 73.2]], 0.6, [0, 1, 2, 3]); saksi([[52.3, 93.6], [51.7, 100.4], [46, 99.9], [46.2, 97.9], [49.6, 98.1], [49.9, 93.4]], 0.6, [0, 1, 5]); saksi([[45.6, 66.2], [49.4, 67], [49, 68.6], [45.2, 67.8]], 0.5, []);
  // çok yüksek projektör direği
  { const x = 61.2, z = 61.6, y = c.hAt(x, z); lathe(g, x, z, [[0.42, y - 0.3], [0.38, y + 1], [0.2, y + 23]], lod ? 8 : 14, col([176, 182, 186])); if (lod < 2) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; kutu(c, x + Math.cos(a) * 0.9, z + Math.sin(a) * 0.9, 0.5, 0.35, y + 22.6, y + 23.1, col([92, 96, 100]), Math.cos(a), Math.sin(a)); } lathe(g, x, z, [[0.9, y + 22.4], [0.9, y + 22.5], [0.1, y + 22.6]], 10, col([140, 144, 148])); c.solidRing(ring(x, z, 0.45, 8)); }
  { const x = 61.6, z = 87, y = c.hAt(x, z); lathe(g, x, z, [[0.13, y - 0.2], [0.07, y + 8.6]], 8, col([170, 176, 180])); bar(c, [x, y + 8.5, z], [x + 1.7, y + 8.9, z], 0.04, col([170, 176, 180])); if (lod < 2) kutu(c, x + 2, z, 0.7, 0.25, y + 8.84, y + 8.95, col([90, 94, 98])); c.solidRing(ring(x, z, 0.16, 6)); }
  if (lod === 2) return;
  // KÖPRÜ SOKAK levhası tuğla duvarda
  { const f = Frame.edge(57.3, 62.1, 46.4, 60.9), y = c.hAt(...xy(f, 1.6, 0)); f.box(g, 1, 2.1, y + 0.18, y + 0.52, 0, 0.03, board([24, 52, 140])); putText(o.text, f, 'KÖPRÜ', 1.55, y + 0.34, 0.12, 0.9, 0.04, { font: FONT.kalin, col: WHITE }); putText(o.text, f, 'SOKAK', 1.55, y + 0.22, 0.07, 0.6, 0.04, { font: FONT.duz, col: WHITE }); }
  durak(c); tezgah(c);
  // turuncu esnek dubalar: yolun ortasında ve park cebinin önünde
  const yol = (t: number, l: number): [number, number] => [-13.7 + 0.9958 * t - 0.0911 * l, 46.8 + 0.0911 * t + 0.9958 * l], duba = (x: number, z: number, h: number) => { const y = c.hAt(x, z), or = col([238, 84, 44]), wh = col([240, 240, 236]), s = lod ? 6 : 10; lathe(g, x, z, [[0.13, y], [0.12, y + 0.05], [0.055, y + 0.07]], s, or); for (let k = 0; k < 5; k++) lathe(g, x, z, [[0.05 - k * 0.002, y + 0.07 + (k * (h - 0.07)) / 5], [0.048 - k * 0.002, y + 0.07 + ((k + 1) * (h - 0.07)) / 5]], s, k === 2 || k === 4 ? wh : or); lathe(g, x, z, [[0.045, y + h], [0.01, y + h + 0.03]], s, or); };
  for (const t of [18, 21, 24, 27.5, 31, 34.5, 38, 41.5]) duba(...yol(t, 0), 0.5); for (const t of [44, 45.2, 46.4, 47.8]) duba(...yol(t, 0.15), 0.78); for (const t of [22.6, 26, 29.4, 32.8, 36]) duba(...yol(t, 2.45), 0.75);
  // beyaz metal motosiklet parkı ve levhaları
  { const a = yol(24, 4.05), b = yol(37, 4.05), a2 = yol(24, 3.3), b2 = yol(37, 3.3), s = col([232, 234, 236]), Y = (p: [number, number], h: number): V3 => [p[0], c.hAt(p[0], p[1]) + h, p[1]]; for (const [p, q] of [[a, b], [a2, b2]] as const) bar(c, Y(p, 0.06), Y(q, 0.06), 0.022, s); for (let t = 24; t <= 37.05; t += 1.3) { bar(c, Y(yol(t, 4.05), 0.06), Y(yol(t + 0.35, 3.7), 0.42), 0.018, s); bar(c, Y(yol(t + 0.35, 3.7), 0.42), Y(yol(t, 3.3), 0.06), 0.018, s); } }
  const parkLevhasi = (x: number, z: number, tx: number, tz: number) => { const y = yer(c, x, z), f = Frame.at(x, z, tx, tz); lathe(g, x, z, [[0.035, y - 0.1], [0.035, y + 2.5]], 6, col([40, 40, 44])); for (const k of [f, Frame.at(x, z, -tx, -tz)]) { k.box(g, -0.3, 0.3, y + 1.95, y + 2.45, 0.036, 0.05, board([24, 46, 132])); putText(o.text, k, 'P', -0.12, y + 2.03, 0.34, 0.3, 0.06, { font: FONT.kalin, col: WHITE }); halka(g, k, 0.1, y + 2.12, 0.06, 0.02, 0.055, col(WHITE), 1, 8); halka(g, k, 0.22, y + 2.12, 0.05, 0.02, 0.055, col(WHITE), 1, 8); k.box(g, -0.3, 0.3, y + 1.62, y + 1.93, 0.036, 0.05, board([244, 246, 248])); putText(o.text, k, 'MOTOSİKLET', 0, y + 1.8, 0.075, 0.52, 0.06, { font: FONT.kalin, col: [24, 46, 132] }); putText(o.text, k, 'PARK YERİ', 0, y + 1.68, 0.075, 0.52, 0.06, { font: FONT.kalin, col: [24, 46, 132] }); } };
  parkLevhasi(21.6, 56.9, -0.985, -0.172); parkLevhasi(...B(-6.4, 7.6), 0.1, -0.99);
  // uzun, kavisli koyu lambalar: kuzey kaldırımı
  for (const t of [20, 34, 48, 62]) { const l = -5, p = yol(t, l), y = c.hAt(...p), n = lod ? 5 : 10, q = (k: number): V3 => { const a = (k / n) * 1.45, r = 3.3; const e = yol(t, l + r * (1 - Math.cos(a))); return [e[0], y + 5 + Math.sin(a) * r * 0.95, e[1]]; }; lathe(g, p[0], p[1], [[0.11, y - 0.2], [0.1, y + 1.2], [0.06, y + 5.05]], lod ? 6 : 10, col([36, 38, 42])); for (let k = 0; k < n; k++) bar(c, q(k), q(k + 1), 0.04, col([36, 38, 42])); const e = q(n); kutu(c, e[0], e[2] + 0.35, 0.2, 0.75, e[1] - 0.06, e[1] + 0.04, col([36, 38, 42])); kutu(c, e[0], e[2] + 0.38, 0.14, 0.6, e[1] - 0.075, e[1] - 0.06, glow([255, 240, 206])); c.solidRing(ring(p[0], p[1], 0.14, 6)); }
  // tel örgülü köşede sarı trafo kabini
  { const y = c.hAt(57.8, 100.4); kutu(c, 57.9, 100.5, 1.9, 1.3, y - 0.2, y + 2, col([236, 204, 62])); kutu(c, 57.9, 100.5, 2, 1.4, y + 2, y + 2.08, col([210, 180, 50])); Frame.at(58.86, 100.5, 0, -1).rect(g, -0.5, 0.5, y + 0.2, y + 1.7, 0.01, col([120, 176, 206])); const r: [number, number][] = [[55.9, 98.7], [59.7, 98.9], [59.7, 102.3]]; for (let i = 0; i < 2; i++) { const f = Frame.edge(r[i]![0], r[i]![1], r[i + 1]![0], r[i + 1]![1]); const Y = c.hAt(...xy(f, f.len / 2, 0)); f.pic(o.cut, 0, f.len, Y, Y + 1.7, 0, { layer: 'GRILLE', mode: MODE.SUBREP, variant: 3, col: [46, 84, 62] }, Math.round(f.len / 0.9)); for (let u = 0; u <= f.len + 0.01; u += f.len / 2) { const p = f.p(u, 0, 0); kutu(c, p[0], p[2], 0.07, 0.07, Y - 0.2, Y + 1.8, col([40, 74, 54])); } } c.solidRing([56.95, 99.85, 58.85, 99.85, 58.85, 101.15, 56.95, 101.15]); for (let i = 0; i < 2; i++) { const f = Frame.edge(r[i]![0], r[i]![1], r[i + 1]![0], r[i + 1]![1]); c.solidRing(xz(f.p(0, 0, -0.06), f.p(0, 0, 0.06), f.p(f.len, 0, 0.06), f.p(f.len, 0, -0.06))); } }
  { const y = c.hAt(61.2, 65.4); kutu(c, 61.2, 65.4, 1.1, 0.5, y - 0.1, y + 1.25, col([176, 180, 176]), 0, 1); kutu(c, 60.9, 66.5, 0.6, 0.6, y - 0.1, y + 0.95, col([36, 92, 190])); c.solidRing([60.8, 64.8, 61.6, 64.8, 61.6, 66.9, 60.6, 66.9]); }
}
/** Koyu kahve otobüs durağı: kemerli çatı, iki ucunda ışıklı reklam panosu, içinde oturak. */
function durak(c: Ctx): void {
  const g = c.o.solid, f = Frame.at(44.4, 59.1, -0.9958, -0.0911), y = c.hAt(44.4, 58.8), br = col([74, 54, 46]), L = 2.75, n = c.lod ? 5 : 10, D = 1.5; // u batıya, d kuzeye (yola)
  for (const u of [-L, -L / 3, L / 3, L]) { f.box(g, u - 0.05, u + 0.05, y - 0.3, y + 2.3, -0.05, 0.05, br, 'tu'); } for (const u of [-L, L]) f.box(g, u - 0.05, u + 0.05, y - 0.3, y + 2.3, D - 0.1, D, br, 'tu');
  for (let i = 0; i < n; i++) { const h = (t: number) => y + 2.28 + 0.34 * Math.sin((t * 0.9 + 0.1) * Math.PI), d = (t: number) => -0.25 + t * (D + 0.55), a = i / n, b = (i + 1) / n; g.quad(f.p(-L - 0.2, h(b), d(b)), f.p(L + 0.2, h(b), d(b)), f.p(L + 0.2, h(a), d(a)), f.p(-L - 0.2, h(a), d(a)), { layer: 'METAL', col: [96, 72, 62] }); g.quad(f.p(L + 0.2, h(b) - 0.05, d(b)), f.p(-L - 0.2, h(b) - 0.05, d(b)), f.p(-L - 0.2, h(a) - 0.05, d(a)), f.p(L + 0.2, h(a) - 0.05, d(a)), col([150, 130, 116])); }
  f.rect(g, -L / 3, L / 3, y + 0.4, y + 2.1, 0, { layer: 'WHITE', mode: MODE.SIGN, variant: 1, col: [120, 132, 138] }); f.box(g, -L + 0.5, L - 0.5, y + 0.42, y + 0.48, 0.1, 0.5, { layer: 'WOOD', col: [150, 104, 70] }, 'B'); for (const u of [-1.6, 0, 1.6]) f.box(g, u - 0.03, u + 0.03, y - 0.1, y + 0.42, 0.25, 0.35, br, 'tuB');
  const pano = (u: number, bg: RGB, fg: RGB, l: string[]) => { const p = f.p(u, 0, D / 2), k = Frame.at(p[0], p[2], f.tz, -f.tx), b = Frame.at(p[0], p[2], -f.tz, f.tx); for (const q of [k, b]) { q.box(g, -0.68, 0.68, y + 0.25, y + 2.15, 0, 0.07, br); q.rect(g, -0.6, 0.6, y + 0.34, y + 2.06, 0.075, board(bg)); l.forEach((t, i) => putText(c.o.text, q, t, 0, y + 1.7 - i * 0.3, 0.17, 1.05, 0.085, { font: FONT.kalin, col: fg, lit: 0.01 })); } };
  pano(-L, [196, 24, 30], WHITE, ['18 MART\'TAN', '30 AĞUSTOS\'A']); pano(L, [238, 178, 34], [40, 34, 30], ['BİGA', 'BELEDİYESİ']);
  c.solidRing(xz(f.p(-L / 3, 0, -0.08), f.p(L / 3, 0, -0.08), f.p(L / 3, 0, 0.08), f.p(-L / 3, 0, 0.08))); c.solidRing(xz(f.p(-L + 0.5, 0, 0.1), f.p(L - 0.5, 0, 0.1), f.p(L - 0.5, 0, 0.5), f.p(-L + 0.5, 0, 0.5)), y - 1, y + 0.48); for (const u of [-L, L]) c.solidRing(xz(f.p(u - 0.08, 0, -0.05), f.p(u + 0.08, 0, -0.05), f.p(u + 0.08, 0, D), f.p(u - 0.08, 0, D)));
}
/** Sarı arabalı seyyar tezgâh: önü otomobil burnu, kırmızı çatı, siyah tekerler. */
function tezgah(c: Ctx): void {
  const g = c.o.solid, f = Frame.at(60.2, 81.8, 0.1, -0.995), y = c.hAt(60.2, 81.8), yl: Surf = col([246, 200, 70]), pa: Surf = col([248, 226, 120]); // u kuzeye, d doğuya
  f.box(g, -0.45, 1.05, y + 0.38, y + 0.98, -0.55, 0.55, yl, 'B'); f.box(g, -1.2, -0.45, y + 0.38, y + 0.86, -0.5, 0.5, yl, 'B'); f.box(g, -1.28, -1.2, y + 0.4, y + 0.6, -0.45, 0.45, col([232, 232, 226]), 'B'); for (const d of [-0.32, 0.32]) { const p = f.p(-1.21, 0, d); lathe(g, p[0], p[2], [[0.02, y + 0.62], [0.09, y + 0.7], [0.02, y + 0.78]], 8, glow([250, 246, 226])); }
  f.box(g, -0.4, 1, y + 0.98, y + 2, -0.5, 0.45, pa, 'B'); f.rect(g, 0, 0.85, y + 0.5, y + 0.93, 0.56, col([44, 48, 52])); f.rect(g, -0.05, 0.4, y + 1.3, y + 1.8, 0.46, board([246, 246, 240])); for (let i = 0; i < 5; i++) f.rect(g, 0.55, 0.9, y + 1.32 + i * 0.1, y + 1.36 + i * 0.1, 0.46, col([84, 82, 84]));
  f.box(g, -0.95, 1.35, y + 2, y + 2.28, -0.95, 0.95, pa, ''); f.box(g, -1, 1.4, y + 2.28, y + 2.42, -1, 1, col([200, 30, 34]), 'B'); f.box(g, -0.8, 1.2, y + 2.42, y + 2.5, -0.8, 0.8, col([150, 26, 30]), 'B'); const r = new Rng(9); for (let i = 0; i < (c.lod ? 6 : 14); i++) f.rect(g, -0.85 + i * 0.155, -0.77 + i * 0.155, y + 2.06, y + 2.18, 0.96, col(r.pick<RGB>([[206, 40, 40], [70, 150, 200], [250, 250, 244]])));
  for (let i = 0; i < 12; i++) { f.rect(g, -0.95 + i * 0.05, -0.92 + i * 0.05, y + 1.72, y + 2, 0.955, col(i % 2 ? [38, 52, 110] : [240, 240, 240])); }
  for (const u of [-0.85, 0.65]) for (const d of [-0.55, 0.58]) { const q = Frame.at(...xy(f, u, d), f.tx, f.tz); halka(g, q, 0, y + 0.27, 0.27, 0.06, 0, col(BLACK), 1, 16); const b = Frame.at(...xy(f, u, d), -f.tx, -f.tz); halka(g, b, 0, y + 0.27, 0.27, 0.06, 0, col(BLACK), 1, 16); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; bar(c, q.p(Math.cos(a) * 0.22, y + 0.27 + Math.sin(a) * 0.22, 0), q.p(-Math.cos(a) * 0.22, y + 0.27 - Math.sin(a) * 0.22, 0), 0.008, col([190, 192, 194])); } }
  c.solidRing(xz(f.p(-1.3, 0, -0.6), f.p(-1.3, 0, 0.6), f.p(1.1, 0, 0.6), f.p(1.1, 0, -0.6)));
}
/** Tevfik Güremen Sokak'ın eşyası: renkli ahşap iskemleler, kara tahta, bordo iskemleler, bordür. */
function guremen(c: Ctx): void {
  const g = c.o.solid, R: RGB[] = [[190, 40, 34], [232, 186, 44], [52, 154, 170], [70, 146, 84], [214, 120, 140]];
  for (const [u, v0, v1] of [[-2.8, -1.2, 51.5], [-5.6, 0.6, 51.5]] as const) { const n = 18; for (let i = 0; i < n; i++) { const a = B(u, v0 + ((v1 - v0) * i) / n), b = B(u, v0 + ((v1 - v0) * (i + 1)) / n), f = u > -4 ? Frame.edge(...a, ...b) : Frame.edge(...b, ...a), h0 = c.hAt(f.ox, f.oz), h1 = c.hAt(...xy(f, f.len, 0)); const P = (q: number, y: number, d: number) => f.p(q, y, d), s: Surf = col([128, 124, 118]); g.quad(P(0, h0 - 0.1, 0), P(f.len, h1 - 0.1, 0), P(f.len, h1 + 0.115, 0), P(0, h0 + 0.115, 0), s); g.quad(P(0, h0 + 0.115, 0), P(f.len, h1 + 0.115, 0), P(f.len, h1 + 0.115, -0.15), P(0, h0 + 0.115, -0.15), s); } }
  TEA_TABLES.forEach(([x, z, a], i) => masa(c, x, z, [120, 74, 46], [R[i % 5]!, R[(i + 2) % 5]!, R[(i + 1) % 5]!, R[(i + 3) % 5]!], a, 4, i % 2 ? [66, 122, 196] : i % 4 ? [58, 150, 160] : undefined));
  for (const [x, z, a] of PIDE_TABLES) masa(c, x, z, [244, 244, 240], [[128, 26, 44]], a, 4);
  const tahta = (u: number, v: number, bg: RGB, w: number, h: number, l: string[], fg: RGB) => { const p = B(u, v), y = yer(c, ...p); for (const s of [1, -1]) { const f = Frame.at(p[0], p[1], s * -0.985, s * -0.172), a = f.p(-w / 2, y, 0.22), b = f.p(w / 2, y, 0.22), d = f.p(w / 2, y + h, 0.03), e = f.p(-w / 2, y + h, 0.03); g.quad(a, b, d, e, { layer: 'WOOD', col: [104, 70, 44] }); g.quad(f.p(-w / 2 + 0.05, y + 0.16, 0.2), f.p(w / 2 - 0.05, y + 0.16, 0.2), f.p(w / 2 - 0.05, y + h - 0.06, 0.05), f.p(-w / 2 + 0.05, y + h - 0.06, 0.05), board(bg)); l.forEach((t, i) => putText(c.o.text, Frame.at(...xy(f, 0, 0.13), f.tx, f.tz), t, 0, y + h * 0.66 - i * 0.2, 0.13, w - 0.14, 0.05, { font: FONT.kalin, col: fg })); } c.solidRing(ring(p[0], p[1], 0.25, 6)); };
  tahta(-2.3, 14.2, [32, 36, 34], 0.62, 1.05, [], WHITE); tahta(-6.3, 9.8, [236, 236, 232], 0.6, 1, ['YAĞMUR', 'OPTİK'], [40, 42, 46]);
  { const p = B(-6.3, 9.8), y = yer(c, ...p); for (const q of [1, -1]) { const f = Frame.at(p[0], p[1], q * -0.985, q * -0.172); f.rect(g, -0.25, 0.25, y + 0.16, y + 0.4, 0.21, board([206, 34, 40])); f.rect(g, -0.16, 0.06, y + 0.26, y + 0.3, 0.215, board(WHITE)); g.quad(f.p(0.05, y + 0.21, 0.215), f.p(0.17, y + 0.28, 0.215), f.p(0.05, y + 0.35, 0.215), f.p(0.05, y + 0.35, 0.215), board(WHITE)); } }
}
// ---------------------------------------------------------------- Şadırvan Eczanesi: gri-kırmızı panelli tek kat
function sadirvanEczanesi(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, E = edgesOf(P), y = P.y0, bot = botOf(P), H = y + 4.55, gr = panel([188, 190, 192]), N = E[2]!, D = E[1]!, yb = Math.max(P.ground[2]!, P.ground[3]!) + 0.12;
  E.forEach((f, i) => { f.rect(g, 0, f.len, bot, H, 0, i === 2 ? gr : { layer: 'PLASTER', col: [196, 198, 196] }); }); const T = tris(P.p); flatPoly(g, T.pts, T.t, H, { layer: 'FLAT', col: [206, 206, 202] });
  N.box(g, -0.35, N.len + 0.2, yb + 2.62, H + 0.3, -0.3, 0.5, gr, ''); D.box(g, 0, D.len + 0.1, yb + 2.75, H + 0.2, 0, 0.28, panel([196, 40, 58]), ''); if (lod === 2) return;
  const m = N.len / 2; N.box(g, 0.1, 1.5, yb + 3, yb + 4.05, 0.5, 0.55, board([222, 38, 36])); N.box(g, N.len - 1.3, N.len + 0.1, yb + 3, yb + 4.05, 0.5, 0.55, board([222, 38, 36])); N.box(g, m - 1.45, m + 1.65, yb + 2.78, yb + 4.35, 0.5, 0.68, board([232, 234, 234]), ''); sign(c, N, 'ECZANE', m + 0.1, yb + 3.42, 0.62, 2.8, 0.7, [214, 30, 32]); putText(o.text, N, 'ŞADIRVAN', m + 0.1, yb + 2.92, 0.3, 2.3, 0.72, { font: FONT.kalin, col: [44, 46, 50], lit: 0.01 });
  vitrin(c, N, 0.12, N.len - 0.55, yb, yb + 2.6, 0.03, 'S_PHARM', [206, 210, 212], 3, 0.02, 6); N.box(g, N.len - 0.52, N.len, bot, yb + 2.62, 0, 0.12, gr, 'tu'); putText(o.text, N, 'ŞADIRVAN', N.len * 0.62, yb + 1.62, 0.21, 1.7, 0.1, { font: FONT.kalin, col: WHITE, lit: 0.01 }); putText(o.text, N, 'ECZANESİ', N.len * 0.62, yb + 1.32, 0.21, 1.7, 0.1, { font: FONT.kalin, col: WHITE, lit: 0.01 }); g.quad(N.p(0.35, yb + 0.95, 0.1), N.p(1.05, yb + 0.95, 0.1), N.p(1.05, yb + 2.35, 0.1), N.p(0.35, yb + 2.35, 0.1), { layer: 'PAPER', mode: MODE.SUB, variant: 2, lit: 0.01 }, [1, 0, 1, 1, 0, 1, 0, 0]);
  // sokağa bakan gri duvar: düşey ECZANE, sokak levhası, klima
  D.box(g, D.len - 0.72, D.len - 0.02, bot, yb + 2.75, 0, 0.1, gr, 'tu'); [...'ECZANE'].forEach((t, i) => putText(o.text, D, t, D.len - 0.37, yb + 2.3 - i * 0.42, 0.32, 0.5, 0.12, { font: FONT.kalin, col: [214, 40, 38], lit: 0.01 })); D.box(g, D.len - 1.75, D.len - 1.05, yb + 1.4, yb + 1.85, 0, 0.03, board([24, 52, 140])); putText(o.text, D, 'TEVFİK', D.len - 1.4, yb + 1.7, 0.09, 0.6, 0.04, { font: FONT.kalin, col: WHITE }); putText(o.text, D, 'GÜREMEN', D.len - 1.4, yb + 1.57, 0.09, 0.62, 0.04, { font: FONT.kalin, col: WHITE }); putText(o.text, D, 'SOKAĞI', D.len - 1.4, yb + 1.46, 0.06, 0.5, 0.04, { font: FONT.duz, col: WHITE });
  D.box(g, 0.6, 1.4, yb + 2, yb + 2.6, 0.02, 0.34, col([230, 230, 226]), ''); halka(g, D, 0.95, yb + 2.3, 0.22, 0.22, 0.35, col([96, 98, 100]), 1, 14); { const f = N, u = N.len + 0.35; f.box(g, u - 0.28, u + 0.28, yb + 1.9, yb + 2.55, 0.35, 0.5, board([246, 246, 246]), 'B'); f.rect(g, u - 0.23, u + 0.23, yb + 1.95, yb + 2.5, 0.51, board([222, 34, 36])); putText(o.text, f, 'E', u, yb + 2.06, 0.32, 0.3, 0.52, { font: FONT.kalin, col: WHITE, lit: 0.01 }); }
}
/** Uludağ Elektrik: bej sıvalı, demir parmaklıklı tek kat. */
function uludag(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, E = edgesOf(P), y = P.y0, bot = botOf(P), H = y + 4.9, w: Surf = { layer: 'PLASTER', col: [236, 222, 186] };
  E.forEach((f, i) => { f.rect(g, 0, f.len, bot, H, 0, w); f.box(g, -0.12, f.len + 0.12, H - 0.18, H + 0.1, 0, 0.16, col([176, 158, 126])); if (lod === 2 || i === 3) return; const n = Math.max(2, Math.round(f.len / 4.6)), s = f.len / n; for (let k = 0; k < n; k++) { const u = (k + 0.5) * s, b = y + 1.1; f.box(g, u - 0.8, u + 0.8, b - 0.15, b + 1.75, 0, 0.09, mermer([170, 128, 100])); f.pic(g, u - 0.62, u + 0.62, b, b + 1.6, 0.1, { layer: 'WIN_BROWN', mode: MODE.SUB, variant: k % 4, lit: 0.6 }); if (!lod) for (let q = 0; q < 8; q++) f.box(g, u - 0.6 + q * 0.17, u - 0.58 + q * 0.17, b, b + 1.6, 0.12, 0.14, col([52, 44, 40]), 'tu'); } });
  const q = roofShape(P.p, P.blocked, 0.45, 10); slopedRoof(o, q, H, 0.16, { layer: 'METAL', col: [138, 88, 76] }, w, lod, [120, 76, 66]); const f = E[3]!; if (lod === 2) return;
  // Muammer Aksoy yüzü: iki dev bez arasında turuncu-kahve ahşap üç gözlü pencere
  const yb = Math.max(P.ground[3]!, P.ground[0]!) + 0.1, L = f.len, bez = (p: number, q: number, zemin: RGB, ust: string, alt: string): void => { f.box(g, p, q, yb + 0.75, yb + 3.95, 0.02, 0.06, board(zemin)); putText(o.text, f, ust, (p + q) / 2, yb + 3.3, 0.34, (q - p) * 0.8, 0.08, { font: FONT.kalin, col: WHITE, lit: 0.01 }); f.rect(g, p + 0.02, q - 0.02, yb + 0.77, yb + 1.4, 0.065, board([240, 244, 246])); putText(o.text, f, alt, (p + q) / 2, yb + 0.98, 0.22, (q - p) * 0.8, 0.09, { font: FONT.kalin, col: [40, 80, 130], lit: 0.01 }); };
  bez(L * 0.04, L * 0.32, [58, 48, 104], '', ''); bez(L * 0.62, L * 0.93, [108, 190, 206], 'ELEKTRİK ABONELİĞİ', 'ULUDAĞ ELEKTRİK'); // soldaki bezin yazısı okunmadı
  { const p = L * 0.37, q = L * 0.57, ah: Surf = { layer: 'WOOD', col: [206, 134, 84] }; f.box(g, p - 0.12, q + 0.12, yb + 0.7, yb + 3.1, 0, 0.1, ah, ''); f.box(g, p - 0.2, q + 0.2, yb + 0.6, yb + 0.72, 0, 0.18, w, ''); for (let j = 0; j < 3; j++) f.pic(g, p + (j * (q - p)) / 3 + 0.04, p + ((j + 1) * (q - p)) / 3 - 0.04, yb + 0.85, yb + 2.35, 0.11, { layer: 'WIN_BROWN', mode: MODE.SUB, variant: j, lit: 0.5 }); f.rect(g, p, q, yb + 2.45, yb + 3, 0.11, { layer: 'WHITE', mode: MODE.SIGN, variant: 1, col: [120, 104, 92], lit: 0.6 }); }
  { const u = f.len * 0.96; for (const s of [1, -1]) { const p = f.p(u + s * 0.05, 0, 1.4), k = Frame.at(p[0], p[2], s * f.tz * -1, s * f.tx); k.box(g, -1.05, 1.05, yb + 3.1, yb + 4, 0, 0.05, board([226, 234, 242])); putText(o.text, k, 'ULUDAĞ', 0, yb + 3.6, 0.27, 1.8, 0.06, { font: FONT.kalin, col: [34, 74, 140], lit: 0.01 }); putText(o.text, k, 'ELEKTRİK', 0, yb + 3.22, 0.27, 1.8, 0.06, { font: FONT.kalin, col: [34, 74, 140], lit: 0.01 }); } bar(c, f.p(u, yb + 4.08, 0), f.p(u, yb + 4.08, 2.5), 0.03, col([70, 72, 76])); }
  // Park Sokak köşesi: bej alçak duvarın tuttuğu set, üstünde kahverengi trafo kabini, üç gri kapaklı
  const W = [[43.5, 117.3], [59.6, 120.4], [59.7, 113.1], [44, 112.7]] as const, dv: Surf = { layer: 'PLASTER', col: [222, 204, 168] }, us = Math.max(c.hAt(43.5, 117.6), c.hAt(51.5, 119.2), c.hAt(59.7, 120.6)) + 0.75, dip = Math.min(c.hAt(43.5, 117.6), c.hAt(59.7, 120.6)) - 0.5;
  for (let i = 0; i < 4; i++) { const p = W[i]!, q = W[(i + 1) % 4]!; if (i === 2) continue; const k = Frame.edge(p[0], p[1], q[0], q[1]); k.box(g, 0, k.len, dip, us, -0.25, 0, dv, ''); k.box(g, -0.04, k.len + 0.04, us, us + 0.08, -0.3, 0.05, col([196, 184, 160]), 'B'); }
  { const r = W.flatMap((p) => [p[0], p[1]]), t = tris(r); flatPoly(g, t.pts, t.t, us - 0.04, { layer: 'FLAT', col: [138, 124, 96] }); c.solidRing(r); const k = Frame.edge(51, 116.7, 58.4, 117.4), kv: Surf = { layer: 'PLASTER', col: [104, 86, 76] }; k.box(g, 0, k.len, us - 0.1, us + 2.45, -2.4, 0, kv, 'B'); k.box(g, -0.15, k.len + 0.15, us + 2.45, us + 2.62, -2.55, 0.15, col([84, 70, 62]), 'B'); if (!lod) for (let i = 0; i < 3; i++) { const a = 0.35 + i * ((k.len - 0.5) / 3), z = a + (k.len - 0.5) / 3 - 0.2, m = (a + z) / 2; k.box(g, a, z, us + 0.12, us + 2.25, 0, 0.05, col([176, 180, 182]), ''); k.rect(g, m - 0.012, m + 0.012, us + 0.12, us + 2.25, 0.055, col([110, 114, 116])); for (const [x, y] of [[a + 0.15, us + 0.35], [m + 0.15, us + 0.35]] as const) k.rect(g, x, x + (z - a) / 2 - 0.3, y, y + 0.4, 0.055, col([140, 144, 146])); } }
}

// ---------------------------------------------------------------- Biga İlçe Sağlık Müdürlüğü
/** Uzun, iki katlı bej kamu binası: kat arasında düz beton konsol, ayaklı giriş ve basamaklar; önünde taş bahçe duvarı, küre lambalar, ATM kulübesi, simit arabası. */
function ilceSaglik(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, E = edgesOf(P), y = P.y0 + 0.5, bot = botOf(P), H = y + 7.1, y2 = y + 3.5, w: Surf = { layer: 'PLASTER', col: [228, 212, 174] }, be = col([214, 198, 164]), gu = E.filter((f) => f.tx > 0.8);
  E.forEach((f) => { f.rect(g, 0, f.len, bot, H, 0, w); if (lod === 2 || f.len < 3.5) return; const n = Math.max(1, Math.round(f.len / 3.1)), s = f.len / n; for (let k = 0; k < n; k++) for (const b of [y + 0.95, y2 + 1.25]) { const u = (k + 0.5) * s, hw = b < y2 ? 0.95 : 0.72; f.box(g, u - hw - 0.08, u + hw + 0.08, b - 0.12, b, 0, 0.12, be); f.pic(g, u - hw, u + hw, b, b + 1.45, 0.03, { layer: 'WIN_PVC', mode: MODE.SUB, variant: (k * 3) % 4, lit: 0.35 + ((k * 5) % 7) / 12 }); if (!lod && k % 3 === 1 && b > y2) { f.box(g, u + hw + 0.2, u + hw + 1, b + 1.1, b + 1.65, 0.05, 0.35, col([232, 232, 228]), ''); halka(g, f, u + hw + 0.5, b + 1.37, 0.2, 0.2, 0.36, col([90, 92, 94]), 1, 12); } } });
  const q = roofShape(P.p, P.blocked, 0.6, 8); slopedRoof(o, q, H, 0.36, { layer: 'TILE', col: [190, 104, 78] }, w, lod, [160, 88, 66]); if (lod < 2) eaves(o, q.ring, H, 0.22, [216, 202, 170], [196, 182, 150]);
  gu.forEach((f) => { f.box(g, -0.2, f.len + (f.len > 20 ? 0.9 : 0.2), y2 - 0.1, y2 + 0.12, 0, 1.35, be, ''); f.box(g, -0.2, f.len + (f.len > 20 ? 0.9 : 0.2), y2 + 0.12, y2 + 0.95, 1.18, 1.35, { layer: 'PLASTER', col: [218, 202, 164] }, 'B'); });
  const uzun = gu.reduce((a, k) => (k.len > a.len ? k : a), gu[0]!), f = gu.find((k) => k !== uzun && k.len > 6) ?? uzun, m = 7.2, gy = (u: number, d: number) => c.hAt(...xy(f, u, d)); // giriş batıdaki çıkma kütlenin altında
  if (lod < 2) {
    for (const u of [m - 2.7, m - 0.95, m + 1.15, m + 2.7]) f.box(g, u - 0.2, u + 0.2, bot, y2, 0.8, 1.2, be, 'tu'); f.box(g, m - 3, m + 3, bot, y + 0.05, 0, 1.5, mermer([206, 204, 198]), 'u'); c.solidRing(xz(f.p(m - 3, 0, 0), f.p(m - 3, 0, 2.1), f.p(m + 3, 0, 2.1), f.p(m + 3, 0, 0)), bot, y + 0.05); const n = 4; for (let k = 1; k <= n; k++) f.box(g, m - 3, m + 3, bot, y + 0.05 - (k * (y + 0.05 - gy(m, 3))) / (n + 1), 1.5, 1.5 + k * 0.32, mermer([214, 212, 206]), 'u');
    vitrin(c, f, m - 1.5, m + 1.6, y + 0.05, y + 2.75, 0.1, 'S_OFFICE', [206, 208, 204], 4, 0.4, 2); f.box(g, m - 1.75, m + 1.55, y2 - 0.05, y2 + 1.35, 1.36, 1.44, board([28, 28, 32])); ['T.C.', 'SAĞLIK BAKANLIĞI', 'BİGA İLÇE SAĞLIK', 'MÜDÜRLÜĞÜ'].forEach((t, i) => putText(o.text, f, t, m - 0.1, y2 + 1.06 - i * 0.31, 0.19, 2.9, 1.46, { font: FONT.kalin, col: [238, 238, 234] }));
  }
  { // doğu yüz: ortası yüksek, iki yana basamak basamak inen kalkan duvar, basamak üstleri koyu harpuştalı
    const w: Surf = { layer: 'PLASTER', col: [240, 236, 224] }, d = E.reduce((a, e) => (-e.tz * e.len > -a.tz * a.len ? e : a)), m = d.len / 2, hp = col([112, 98, 86]); d.rect(g, 0, d.len, bot, H, 0.012, w); for (let i = 0; i < 7; i++) { const k = 2.2 + (6 - i) * 1.05, a = Math.max(0, m - k), b = Math.min(d.len, m + k), t = H + 0.35 + i * 0.36; d.box(g, a, b, i ? t - 0.36 : H - 0.2, t, -0.24, 0.02, w, 'u'); if (lod < 2) { const n = 2.2 + (5 - i) * 1.05; for (const [p, q] of i < 6 ? [[a, Math.max(0, m - n)], [Math.min(d.len, m + n), b]] : [[a, b]]) if (q! - p! > 0.05) d.box(g, p! - 0.04, q! + 0.04, t, t + 0.08, -0.3, 0.08, hp, 'B'); } }
    if (lod < 2) { const u = m, v = c.hAt(...xy(d, u, 0.5)) + 1.5; d.box(g, u - 1.3, u + 1.3, v, v + 1.15, 0.02, 0.08, board([26, 26, 30])); ['T.C.', 'BİGA İLÇE SAĞLIK', 'MÜDÜRLÜĞÜ'].forEach((t, i) => putText(o.text, d, t, u, v + 0.82 - i * 0.33, 0.19, 2.3, 0.1, { font: FONT.kalin, col: [238, 238, 234] })); }
  }
  if (lod < 2) { // doğu bölümünde beyaz borulu uzun sundurma, çatıya çıkan çelik baca
    const L = uzun.len, a = L * 0.52, v = y + 2.75; uzun.box(g, a, L + 0.2, v, v + 0.12, 0, 2.6, { layer: 'WHITE', col: [226, 224, 216] }, 'B'); uzun.box(g, a, L + 0.2, v - 0.1, v + 0.06, 2.45, 2.62, { layer: 'WHITE', col: [240, 240, 236] }, 'B'); for (let u = a + 0.2; u < L; u += 3.4) { const p = xy(uzun, u, 2.5); lathe(g, p[0], p[1], [[0.09, c.hAt(...p) - 0.1], [0.09, v]], 8, { layer: 'WHITE', col: [240, 240, 236] }); c.solidRing(ring(p[0], p[1], 0.14, 5)); }
    const q = xy(uzun, L * 0.6, 0.3); lathe(g, q[0], q[1], [[0.13, y2 + 1], [0.13, H + 1.1], [0.2, H + 1.12], [0.02, H + 1.4]], 9, { layer: 'METAL', col: [190, 194, 196] }); korkuluk(c, f, f.len - 2.6, f.len - 0.2, gy(f.len - 1.4, 2.2) + 0.1, 2.2, 'demir', BLACK, 0.95);
  }
  // taş bahçe duvarı: kiremit harpuşta, tuğla babalar, küre lambalar
  const L0 = Frame.edge(25.9, 43.6, 55.2, 46.3), L1 = Frame.edge(4.1, 42.7, 10.2, 43.3), L2 = Frame.edge(55.2, 46.3, 56.6, 33), tas: Surf = { layer: 'RUBBLE', col: [194, 182, 158] }, tu: Surf = { layer: 'BRICK', col: [166, 94, 78] }, sun = lod === 2;
  for (const k of [L0, L1, L2]) { const n = Math.max(1, Math.round(k.len / 3.7)); for (let i = 0; i < n; i++) { const a = (k.len * i) / n, b = (k.len * (i + 1)) / n, p = c.hAt(...xy(k, (a + b) / 2, 0)); k.box(g, a, b, p - 0.5, p + 1.05, -0.16, 0.16, tas, 'uB'); k.box(g, a, b, p + 1.05, p + 1.17, -0.24, 0.24, { layer: 'TILE', col: [200, 100, 74] }, 'B'); if (sun) continue; tasOrgu(c, k, a, b, p - 0.1, p + 1.05); for (const u of i ? [b] : [a, b]) { const v = k.p(u, 0, 0), Y = c.hAt(v[0], v[2]); kutu(c, v[0], v[2], 0.46, 0.46, Y - 0.3, Y + 1.35, tu, k.tx, k.tz); kutu(c, v[0], v[2], 0.56, 0.56, Y + 1.35, Y + 1.43, col([196, 178, 146]), k.tx, k.tz); lathe(g, v[0], v[2], [[0.07, Y + 1.43], [0.03, Y + 1.5], [0.03, Y + 1.62], [0.09, Y + 1.66]], 6, col(BLACK)); lathe(g, v[0], v[2], [[0.05, Y + 1.65], [0.14, Y + 1.74], [0.16, Y + 1.83], [0.13, Y + 1.93], [0.02, Y + 1.99]], lod ? 6 : 10, glow([252, 248, 232]), { smoothY: true }); lathe(g, v[0], v[2], [[0.08, Y + 1.97], [0.01, Y + 2.05]], 6, col(BLACK)); } } c.solidRing(xz(k.p(0, 0, -0.18), k.p(0, 0, 0.18), k.p(k.len, 0, 0.18), k.p(k.len, 0, -0.18))); }
  if (sun) return; flag(c, 26.6, 42.9, 7, 0.996, 0.09); cali(c, 40.4, 44.2, 0.4, 1.2); { const u0 = c.hAt(...xy(L1, L1.len / 2, 0)) + 1.17; for (const [q, t] of [[L1, 1], [Frame.edge(10.2, 43.3, 4.1, 42.7), 1]] as const) q.rect(g, 0, L1.len, u0, u0 + 0.85 * t, 0.02, { layer: 'WHITE', col: [34, 92, 66] }); for (let u = 0.7; u < L1.len; u += 1.3) cali(c, ...xy(L1, u, -1.3), 0.8, 2.1); } // eczanenin yanındaki bahçe: yeşil file ve asma
  // çamların altında kırmızı simit arabası
  { const x = 60.4, z = 45.2, Y = c.hAt(x, z), k = Frame.at(x, z, 0.35, 0.94), rd = col([206, 40, 36]); k.box(g, -0.75, 0.75, Y + 0.45, Y + 1.02, -0.4, 0.4, rd, 'B'); k.box(g, -0.72, 0.72, Y + 1.02, Y + 1.55, -0.36, 0.36, { layer: 'WHITE', mode: MODE.SIGN, variant: 1, col: [196, 178, 140] }, 'B'); for (const u of [-0.7, 0.7]) for (const d of [-0.36, 0.36]) k.box(g, u - 0.02, u + 0.02, Y + 1, Y + 2, d - 0.02, d + 0.02, col([226, 226, 222]), 'tuB'); k.box(g, -0.95, 0.95, Y + 2, Y + 2.08, -0.62, 0.62, col([44, 74, 168]), 'B'); for (let i = 0; i < 8; i++) for (const s of [-0.62, 0.62]) k.box(g, -0.95 + i * 0.2375, -0.83 + i * 0.2375, Y + 1.82, Y + 2, s - 0.01, s + 0.01, col(i % 2 ? [240, 240, 238] : [44, 74, 168]), 'B'); for (const u of [-0.5, 0.5]) for (const s of [1, -1]) { const q = Frame.at(...xy(k, u, s * 0.44), s * k.tx, s * k.tz); halka(g, q, 0, Y + 0.3, 0.3, 0.05, 0, col(BLACK), 1, 14); } putText(o.text, k, 'SİMİT', 0, Y + 0.6, 0.24, 1.2, 0.41, { font: FONT.kalin, col: WHITE }); c.solidRing(xz(k.p(-0.8, 0, -0.45), k.p(-0.8, 0, 0.45), k.p(0.8, 0, 0.45), k.p(0.8, 0, -0.45))); }
}

/** Moloz taş örgü: koyu derz üstünde, köşeleri oynatılmış iri taşlar (duvarın sokak yüzü). */
function tasOrgu(c: Ctx, k: Frame, a: number, b: number, y0: number, y1: number): void {
  const g = c.o.solid, r = new Rng(Math.round(k.ox * 7 + a * 31)), n = 4, h = (y1 - y0) / n, T: RGB[] = [[222, 204, 166], [198, 182, 150], [178, 168, 148], [208, 186, 144], [160, 154, 144], [230, 216, 186]]; k.rect(g, a, b, y0, y1, 0.165, { layer: 'WHITE', col: [128, 118, 102] }); if (c.lod) { for (let i = 0; i < n; i++) k.rect(g, a, b, y0 + i * h + 0.02, y0 + (i + 1) * h - 0.02, 0.17, { layer: 'RUBBLE', col: T[i % T.length]! }); return; }
  // ortak köşeleri oynatılmış ağ: komşu taşlar birbirine oturur, köşeler derz payı kadar içeri çekilir
  const m = Math.max(1, Math.round((b - a) / 0.44)), w = (b - a) / m, V = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, q) => [a + q * w + (q && q < m ? (i & 1 ? w * 0.3 : -w * 0.15) + r.range(-0.12, 0.12) : 0), y0 + i * h + (i && i < n ? r.range(-0.1, 0.1) : 0)] as const));
  for (let i = 0; i < n; i++) for (let q = 0; q < m; q++) { const K = [V[i]![q]!, V[i]![q + 1]!, V[i + 1]![q + 1]!, V[i + 1]![q]!], cx = (K[0]![0] + K[1]![0] + K[2]![0] + K[3]![0]) / 4, cy = (K[0]![1] + K[1]![1] + K[2]![1] + K[3]![1]) / 4, P = K.map(([x, y]) => k.p(x + (cx - x) * 0.1, y + (cy - y) * 0.13, 0.18)); g.quad(P[0]!, P[1]!, P[2]!, P[3]!, { layer: 'PLASTER', col: scale(r.pick<RGB>(T), r.range(0.86, 1.05)) }); }
}
/** Taş bahçe duvarının önünde Ziraat para makinesi: beyaz kulübe, kırmızı alın. */
function ziraatAtm(c: Ctx): void {
  const g = c.o.solid, f = Frame.at(11.6, 42.7, 0.996, 0.088), p = f.p(0, 0, 0.4), y = c.hAt(p[0], p[2]), w: Surf = { layer: 'PANEL', col: [240, 240, 238] }, kr: RGB = [206, 28, 36];
  f.box(g, -1.15, 1.15, y - 0.3, y + 2.75, -1.5, 0, w, 'B'); f.box(g, -1.25, 1.25, y + 2.1, y + 2.75, -1.6, 0.14, board(kr), 'B'); f.box(g, -1.3, 1.3, y + 2.75, y + 2.85, -1.65, 0.2, { layer: 'WHITE', col: [236, 236, 234] }, 'B');
  f.box(g, -0.45, 0.45, y + 0.75, y + 1.95, 0, 0.05, { layer: 'WHITE', col: [70, 74, 80] }, ''); f.rect(g, -0.28, 0.2, y + 1.35, y + 1.75, 0.055, board([120, 170, 220])); f.box(g, -0.4, 0.4, y + 0.95, y + 1.05, 0.05, 0.26, { layer: 'WHITE', col: [150, 154, 158] }, 'B'); f.rect(g, -1.05, -0.55, y + 0.3, y + 1.95, 0.012, board(kr)); f.rect(g, 0.55, 1.05, y + 0.3, y + 1.95, 0.012, board(kr));
  c.solidRing(xz(f.p(-1.2, 0, 0.05), f.p(1.2, 0, 0.05), f.p(1.2, 0, -1.55), f.p(-1.2, 0, -1.55))); if (c.lod < 2) putText(c.o.text, f, 'Ziraat Bankası ATM', 0, y + 2.3, 0.24, 2.3, 0.16, { font: FONT.kalin, col: WHITE, lit: 0.01 });
}
export const MEYDAN: Record<string, (c: Ctx) => void> = {
  w1323975170: kapaliCarsi,
  w1323975178: sadirvanEczanesi,


  m658009c1b8: uludag,
  w1258522292: (c) => { ilceSaglik(c); ziraatAtm(c); },
};
