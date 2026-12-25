// Elle modellenen simge yapılar. Liste dosyanın sonunda; registry.ts bunu LANDMARKS2 ile birleştirir.
// Ctx ve ring/xz/edgesOf/board yardımcıları landmarks2.ts tarafından da kullanılır.
import type { Place } from '@shared/world';
import { building } from './facade';
import { Frame, flatPoly, lathe, type Out, type Surf, type V3 } from './geo';
import { alem, archWin, col, column, dome, drum, minaret, LEAD } from './kit';
import { MODE } from './layers';
import type { Prep } from './prep';
import { mixc, Rng, scale, strHash, hex, type RGB } from './rng';
import { eaves, slopedRoof, tris } from './roof';
import { ringArea, roofShape } from './skeleton';
import { planShop } from './shopPlan';
import { shop } from './shops';
import { signFor } from './signs';
import { FONT, putText } from './text';

export interface Ctx { o: Out; P: Prep; lod: number; places: Place[]; hAt: (x: number, z: number) => number; solidRing: (p: number[]) => void; onRoad: (x: number, z: number) => boolean }
export const TAU = Math.PI * 2;
const HONEY: RGB = [244, 212, 172];
export const IRON: RGB = [34, 33, 32];
export const ring = (cx: number, cz: number, r: number, n: number, rot = 0): number[] => { const p: number[] = []; for (let i = 0; i < n; i++) { const a = rot + (i / n) * TAU; p.push(cx + Math.cos(a) * r, cz - Math.sin(a) * r); } return p; };
export const xz = (...v: V3[]): number[] => v.flatMap((q) => [q[0], q[2]]);
export const edgesOf = (P: Prep) => Array.from({ length: P.n }, (_, i) => { const j = (i + 1) % P.n; return Frame.edge(P.p[i * 2]!, P.p[i * 2 + 1]!, P.p[j * 2]!, P.p[j * 2 + 1]!); });
export const board = (c: RGB): Surf => ({ layer: 'WHITE', mode: MODE.SIGN, col: c, lit: 0.01 });

// ---------------------------------------------------------------- Çarşı Camii (fotoğraf 07, 12, 16, 26)
function carsiCamii(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, [W, S, E, N] = edgesOf(P) as [Frame, Frame, Frame, Frame], bot = Math.min(...P.ground) - 0.6;
  const st: Surf = { layer: 'ASHLAR', col: HONEY }, dk: Surf = { layer: 'ASHLAR', col: scale(HONEY, 0.86) }, rub: Surf = { layer: 'RUBBLE', col: [214, 178, 146] };
  const yM = y + 5.0, yT = y + 8.7;
  for (const [i, f] of [W, S, E, N].entries()) {
    f.rect(g, 0, f.len, bot, yT, 0, st, [0.6, 0.6, 1, 1]);
    // kat silmesi, saçak silmesi, su basmanı
    f.box(g, -0.1, f.len + 0.1, yM - 0.05, yM + 0.12, 0, 0.18, dk); f.box(g, -0.1, f.len + 0.1, yM + 0.12, yM + 0.24, 0, 0.1, dk);
    f.box(g, -0.12, f.len + 0.12, yT - 0.62, yT - 0.48, 0, 0.1, dk); f.box(g, -0.22, f.len + 0.22, yT - 0.24, yT, 0, 0.26, dk); f.box(g, -0.3, f.len + 0.3, yT, yT + 0.07, 0, 0.34, col([112, 74, 60]));
    f.box(g, -0.06, f.len + 0.06, bot, y + 0.75, 0, 0.1, { ...dk, ao: 0.8 });
    if (lod === 2) continue;
    for (const u of [0.35, f.len * 0.34, f.len * 0.66, f.len - 0.35]) { f.box(g, u - 0.3, u + 0.3, y + 0.75, yT - 0.62, 0, 0.12, st, 'tu'); f.box(g, u - 0.38, u + 0.38, yT - 0.86, yT - 0.62, 0, 0.17, dk); f.box(g, u - 0.36, u + 0.36, yM - 0.35, yM - 0.05, 0, 0.18, dk); }
    const n = 3, s = f.len / n;
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) * s;
      if (i === 0 && k === 1) archWin(o, f, u, 1.6, y + 0.1, y + 2.6, 0, lod, { layer: 'DOOR', variant: 0, border: scale(HONEY, 0.95), bw: 0.28, borderLayer: 'ASHLAR', lit: 0.2 });
      else archWin(o, f, u, 2.1, y + 1.55, y + 3.35, 0, lod, { layer: 'WIN_ARCH', variant: 3, arch: 'basik', border: scale(HONEY, 1.03), borderLayer: 'ASHLAR', bw: 0.24, sill: scale(HONEY, 0.9), lit: 0.35 + 0.1 * k });
      archWin(o, f, u, 2.0, yM + 0.75, yM + 1.85, 0, lod, { layer: 'WHITE', mode: MODE.TILE, arch: 'basik', glassCol: [40, 44, 50], border: scale(HONEY, 1.03), borderLayer: 'ASHLAR', bw: 0.2 });
      archWin(o, f, u, 2.0, yM + 0.75, yM + 1.85, 0.03, lod, { layer: 'GRILLE', variant: 2, cut: true, arch: 'basik', glassCol: [238, 236, 230] });
    }
  }
  if (lod < 2) { // onarım izi moloz köşe (kuzeydoğu), yağmur borusu, kayan yazı
    E.rect(g, E.len - 2.6, E.len - 0.65, y + 0.8, yT - 0.65, 0.03, rub); N.rect(g, 0.66, 1.7, y + 0.8, yT - 0.65, 0.02, rub);
    N.box(g, N.len - 4.6, N.len - 4.48, y + 0.2, yT - 0.2, 0.02, 0.14, col([222, 222, 218]), 'tu');
  }
  const roofT = tris(P.p); flatPoly(g, roofT.pts, roofT.t, yT + 0.06, { layer: 'LEAD', col: [150, 158, 162] });
  // yerel düzlem: a = batı kenarı boyunca (güneye), b = kuzey kenarı boyunca (doğuya)
  const O = [P.p[0]!, P.p[1]!] as const, at = (a: number, b: number): [number, number] => [O[0] + W.tx * a - N.tx * b, O[1] + W.tz * a - N.tz * b];
  const La = W.len, Lb = N.len, rot = Math.atan2(-W.tz, W.tx), wh: Surf = { layer: 'PLASTER', col: [214, 220, 226] }, [cx, cz] = at(La / 2 + 0.2, Lb / 2);
  const ros = { layer: 'GRILLE' as const, variant: 2, cut: true, glassCol: [170, 130, 110] as RGB, border: [236, 238, 240] as RGB, bw: 0.1, w: 0.62, h: 0.62 };
  drum(o, cx, yT, yT + 1.5, cz, 6.9, 16, wh, lod, { layer: 'WIN_ARCH', variant: 3, border: [236, 238, 240], bw: 0.1, w: 0.8, h: 1.05, lit: 0.3 }, [198, 206, 212], rot + Math.PI / 16);
  dome(g, cx, yT + 1.55, cz, 6.6, 5.2, lod, LEAD, 1.7);
  for (const [a, b, r] of [[2.35, 3.2, 1.8], [2.35, Lb / 2, 1.8], [2.35, Lb - 2.4, 1.9], [La - 2.35, 2.4, 1.8], [La - 2.35, Lb - 2.4, 1.8]] as const) { const [x, z] = at(a, b); drum(o, x, yT, yT + 1.35, z, r + 0.15, 8, wh, lod, ros, [190, 200, 208], rot + Math.PI / 8); dome(g, x, yT + 1.4, z, r, 1.45, lod, [160, 172, 182], 0.95); }
  // minare: kuzeybatı köşesinde, köşe kulesinin üstünde (uyduda taban köşenin hemen dışında)
  const [mx, mz] = at(0.15, 0.15), sq = Frame.at(mx, mz, -N.tx, -N.tz), brick: Surf = { layer: 'ASHLAR', col: [240, 208, 160] };
  sq.box(g, -1.75, 1.75, bot, yT + 0.3, -1.75, 1.75, st, 'Bu'); sq.box(g, -1.95, 1.95, yT, yT + 0.32, -1.95, 1.95, dk, 'B'); sq.box(g, -1.85, 1.85, bot, y + 0.75, -1.85, 1.85, { ...dk, ao: 0.8 }, 'B');
  const faces = [0, 1, 2, 3].map((k) => { const a = (k * Math.PI) / 2, C = Math.round(Math.cos(a)), Z = Math.round(Math.sin(a)); return Frame.at(mx, mz, sq.tx * C - sq.tz * Z, sq.tz * C + sq.tx * Z); });
  if (lod < 2) for (const f of faces) {
    for (const u of [-1.5, 1.5]) { f.box(g, u - 0.25, u + 0.25, y + 0.75, yT - 0.5, 1.75, 1.87, st, 'tu'); f.box(g, u - 0.32, u + 0.32, yT - 0.75, yT - 0.5, 1.75, 1.93, dk); }
    if (f.tz * 0 + f.tx < -0.5) { f.box(g, -0.85, 0.85, y + 3.9, y + 4.22, 1.75, 1.88, { ...board([30, 12, 12]) }); putText(o.text, f, 'İKİNDİ 15:42', 0, y + 3.99, 0.14, 1.55, 1.9, { font: FONT.duz, col: [255, 60, 40], lit: 0.01 }); f.rect(g, -0.4, 0.4, y + 2.7, y + 3.1, 1.76, col([70, 64, 56])); }
  }
  minaret(o, mx, mz, y, { r: 0.98, base: 2.7, baseTop: yT + 0.75, shaftTop: y + 27.3, balcony: [y + 23.4], cone: y + 32.6, s: brick, coneCol: [104, 114, 124], sq, lod });
  if (lod === 0) for (const k of [0, 1, 2, 3]) { const a = k * 1.57 + 0.6; lathe(g, mx + Math.cos(a) * 1.4, mz - Math.sin(a) * 1.4, [[0.24, y + 24.75], [0.07, y + 25.1]], 8, col([196, 196, 190])); } // hoparlör
  c.solidRing(xz(sq.p(-1.85, 0, -1.85), sq.p(1.85, 0, -1.85), sq.p(1.85, 0, 1.85), sq.p(-1.85, 0, 1.85)).reduce<number[]>((a, v) => (a.push(v), a), []));
  sadirvan(c, -144.4, -77.6); tasCesme(c, -108.4, -52.2);
}

/** Ahşap şadırvan: sekiz kemerli dalgalı saçak, kafesli alınlık, mermer hazne, demir parmaklık. */
function sadirvan(c: Ctx, cx: number, cz: number): void {
  const { o, lod } = c, g = o.solid, y = c.hAt(cx, cz), rot = 0.32, Rp = 4.0, Re = 5.25, yP = y + 0.22, yB = yP + 3.55, wood: RGB = [150, 96, 70], wd: Surf = { layer: 'WOOD', col: wood }, dk: Surf = { layer: 'WOOD', col: scale(wood, 0.72) };
  lathe(g, cx, cz, [[4.75, y - 0.5], [4.75, y + 0.12], [4.55, y + 0.12], [4.55, yP], [0.1, yP]], 24, { layer: 'MARBLE', col: [186, 176, 162] }); c.solidRing(ring(cx, cz, 1.95, 10));
  const pt = (a: number, r: number): [number, number] => [cx + Math.cos(a) * r, cz - Math.sin(a) * r];
  for (let i = 0; i < 8; i++) {
    const a = rot + (i / 8) * TAU, b = rot + ((i + 1) / 8) * TAU, [x0, z0] = pt(a, Rp), [x1, z1] = pt(b, Rp), f = Frame.edge(x0, z0, x1, z1), L = f.len;
    column(g, x0, z0, yP, yB, 0.13, wd, lod); lathe(g, x0, z0, [[0.27, yP], [0.27, yP + 0.24], [0.2, yP + 0.32]], 8, { layer: 'MARBLE', col: [176, 166, 150] }, { flat: true }); c.solidRing(ring(x0, z0, 0.28, 6));
    f.box(g, -0.05, L + 0.05, yB - 0.08, yB + 0.62, -0.1, 0.1, wd, 'B'); f.box(g, -0.08, L + 0.08, yB + 0.62, yB + 0.72, -0.14, 0.16, dk, 'B'); f.box(g, -0.08, L + 0.08, yB - 0.14, yB - 0.06, -0.13, 0.14, dk, 'B');
    if (lod === 2) continue;
    if (lod === 0) for (let k = 0; k < 14; k++) f.box(g, 0.15 + (k * (L - 0.3)) / 14, 0.15 + ((k + 0.72) * (L - 0.3)) / 14, yB + 0.06, yB + 0.5, 0.1, 0.13, col(scale(wood, 1.12)), 'tu');
    for (const s of [0, 1]) for (const d of [0.03, -0.03]) { // köşebentler
      const A = f.p(s ? L : 0, yB - 0.75, d), B = f.p(s ? L - 0.62 : 0.62, yB - 0.1, d), C = f.p(s ? L : 0, yB - 0.1, d); if ((s === 0) === d > 0) g.quad(A, B, C, C, dk); else g.quad(B, A, C, C, dk);
    }
    if (i !== 1 && i !== 5) { f.pic(o.cut, 0.15, L - 0.15, yP + 0.08, yP + 1.45, 0, { layer: 'GRILLE', mode: MODE.SUBREP, variant: 1, col: IRON }, 2); f.box(g, 0.1, L - 0.1, yP + 1.45, yP + 1.5, -0.02, 0.02, col(IRON), 'B'); }
    archWin(o, f, L / 2, L * 0.84, yB + 0.72, yB + 0.74, 0, lod, { layer: 'GRILLE', variant: 0, cut: true, arch: 'kas', glassCol: scale(wood, 1.25) }); // kafes alınlık
  }
  // çatı: yarıçap boyunca sönen dalga; t = 0 alınlık ortası, 1 direk hizası
  const T = (a: number) => Math.abs(((((((a - rot) / TAU) * 8) % 1) + 1) % 1) - 0.5) * 2;
  const wave = (t: number) => 0.7 * Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.1))) + 0.3 * Math.pow(1 - t, 3.2); // kaş kemer: omuzlu, ucu sivri
  const Rad = (a: number) => (Re * Math.cos(Math.PI / 8)) / Math.cos((T(a) * Math.PI) / 8);
  const H = (a: number, q: number) => yB + 2.35 - 1.62 * Math.pow(q, 1.15) + 1.42 * wave(T(a)) * Math.pow(q, 2.2);
  const seg = lod === 2 ? 32 : lod ? 64 : 96, rad = lod === 2 ? 3 : lod ? 5 : 8, s: Surf = { layer: 'LEAD', col: [158, 168, 174] }, und: Surf = { layer: 'WOOD', col: scale(wood, 1.05), ao: 0.72 };
  const P3 = (i: number, j: number): V3 => { const a = rot + (i / seg) * TAU, q = j / rad, r = 0.12 + (Rad(a) - 0.12) * q; return [cx + Math.cos(a) * r, H(a, q), cz - Math.sin(a) * r]; };
  const idx: number[] = [], id2: number[] = [];
  for (let i = 0; i <= seg; i++) for (let j = 0; j <= rad; j++) {
    const p = P3(i, j), a = P3(i + 1, j), b = P3(i - 1, j), d = P3(i, Math.min(rad, j + 0.5)), e = P3(i, Math.max(0, j - 0.5)), ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2], vx = e[0] - d[0], vy = e[1] - d[1], vz = e[2] - d[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    idx.push(g.vert(p[0], p[1], p[2], nx, ny, nz, (i / seg) * 12, (1 - j / rad) * 2, s)); id2.push(g.vert(p[0], p[1] - 0.07, p[2], -nx, -ny, -nz, (i / seg) * 16, (j / rad) * 2.4, und));
  }
  const w = rad + 1;
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * w + j, b = a + w; g.tri(idx[a + 1]!, idx[b + 1]!, idx[b]!); g.tri(idx[a + 1]!, idx[b]!, idx[a]!); g.tri(id2[a + 1]!, id2[b]!, id2[b + 1]!); g.tri(id2[a + 1]!, id2[a]!, id2[b]!); }
  for (let i = 0; i < seg; i++) { const a = P3(i, rad), b = P3(i + 1, rad), e = (p: V3, d: number): V3 => [p[0], p[1] - d, p[2]]; g.quad(e(a, 0.2), e(b, 0.2), e(b, 0.05), e(a, 0.05), { layer: 'WOOD', col: scale(wood, 0.95) }); g.quad(e(a, 0.05), e(b, 0.05), b, a, col([176, 186, 192])); g.quad(e(b, 0.2), e(a, 0.2), a, b, { layer: 'WOOD', col: scale(wood, 0.8) }); }
  if (lod < 2) for (let i = 0; i < 8; i++) { const a = rot + ((i + 0.5) / 8) * TAU, [x, z] = pt(a, Re * Math.cos(Math.PI / 8)), yy = H(a, 1); lathe(g, x, z, [[0.02, yy - 0.75], [0.1, yy - 0.5], [0.05, yy - 0.3], [0.09, yy - 0.05], [0.09, yy + 0.12], [0.03, yy + 0.3], [0.07, yy + 0.42], [0.01, yy + 0.72]], 6, col(scale(wood, 0.75))); }
  alem(g, cx, H(0, 0) - 0.05, cz, 1.05, [120, 128, 134]);
  // mermer hazne ve demir kafesi
  lathe(g, cx, cz, [[1.95, yP], [1.95, yP + 0.2], [1.78, yP + 0.24], [1.78, yP + 1.32], [1.92, yP + 1.4], [1.92, yP + 1.52], [1.5, yP + 1.52], [1.5, yP + 1.2], [0.05, yP + 1.2]], 10, { layer: 'MARBLE', col: [214, 208, 196] }, { flat: true });
  if (lod === 2) return;
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * TAU, r0 = 1.7, f = Frame.at(cx + Math.cos(a) * r0, cz - Math.sin(a) * r0, -Math.sin(a), -Math.cos(a)); f.rect(g, -0.32, 0.32, yP + 0.42, yP + 1.15, 0.02, { layer: 'MARBLE', col: [190, 180, 164] }); f.box(g, -0.03, 0.03, yP + 0.72, yP + 0.78, 0, 0.16, col([176, 146, 70])); f.box(g, -0.22, 0.22, yP, yP + 0.42, 0.75, 1.05, { layer: 'WOOD', col: [96, 72, 54] }, 'Bu');
    alem(g, cx + Math.cos(a + 0.31) * 1.74, yP + 1.5, cz - Math.sin(a + 0.31) * 1.74, 0.3, [206, 200, 188]);
    const p0 = (i / 10) * TAU, p1 = ((i + 1) / 10) * TAU, A = pt(p0, 1.6), B = pt(p1, 1.6), C = pt(p1, 0.25), D = pt(p0, 0.25); o.cut.quad([A[0], yP + 1.5, A[1]], [B[0], yP + 1.5, B[1]], [C[0], yP + 2.75, C[1]], [D[0], yP + 2.75, D[1]], { layer: 'GRILLE', mode: MODE.SUB, variant: 1, col: IRON });
  }
}
/** Yeni taş çeşme (fotoğraf 05, 06): sekizgen kesme taş, sivri kemerli açıklık, geniş ahşap saçak. */
function tasCesme(c: Ctx, cx: number, cz: number): void {
  const { o, lod } = c, g = o.solid, y = c.hAt(cx, cz), R = 3.35, rot = 0.32 + Math.PI / 8, st: Surf = { layer: 'MARBLE', col: [226, 208, 174] }, dk: Surf = { layer: 'MARBLE', col: [206, 186, 150] }, yF = y + 0.45, yT = yF + 3.5, A8 = { flat: true, a0: rot, a1: rot + TAU };
  lathe(g, cx, cz, [[R + 1.0, y - 0.6], [R + 1.0, y + 0.15], [R + 0.65, y + 0.15], [R + 0.65, y + 0.3], [R + 0.35, y + 0.3], [R + 0.35, yF], [0.1, yF]], 8, { layer: 'MARBLE', col: [214, 190, 172] }, A8);
  for (let i = 0; i < 8; i++) {
    const a = rot + (i / 8) * TAU, b = rot + ((i + 1) / 8) * TAU, f = Frame.edge(cx + Math.cos(a) * R, cz - Math.sin(a) * R, cx + Math.cos(b) * R, cz - Math.sin(b) * R), L = f.len, m = L / 2;
    f.rect(g, 0, L, yF, yT, 0, st); f.box(g, -0.05, L + 0.05, yF, yF + 0.3, 0, 0.08, dk); f.box(g, -0.05, L + 0.05, yT - 0.32, yT, 0, 0.12, dk); f.box(g, 0, L, yF + 1.05, yF + 1.15, 0, 0.05, dk);
    column(g, cx + Math.cos(a) * (R + 0.02), cz - Math.sin(a) * (R + 0.02), yF, yT - 0.1, 0.17, st, Math.max(lod, 1));
    if (lod === 2) continue;
    if (i % 2 === 0) { f.box(g, m - 1.08, m + 1.08, yF, yT - 0.35, 0, 0.1, st, 'u'); archWin(o, f, m, 1.35, yF, yF + 1.75, 0.1, lod, { layer: 'S_EMPTY', mode: MODE.TILE, glassCol: [120, 104, 88], arch: 'sivri', border: [232, 214, 182], bw: 0.16, borderLayer: 'MARBLE' }); f.rect(g, m - 0.75, m + 0.75, yT - 0.75, yT - 0.52, 0.11, { layer: 'KILIM', col: [206, 180, 140] }); }
    else for (const u of [m - 0.62, m, m + 0.62]) archWin(o, f, u, u === m ? 0.62 : 0.4, yF + 1.2, yF + (u === m ? 2.3 : 2.15), 0, lod, { layer: 'WIN_BROWN', variant: 3, border: [214, 196, 160], bw: 0.09, borderLayer: 'MARBLE', arch: u === m ? 'yuvarlak' : 'basik', lit: 0.3 });
  }
  const e = 4.75;
  lathe(g, cx, cz, [[R - 0.05, yT - 0.02], [e, yT + 0.34], [e, yT + 0.56]], 8, { layer: 'WOOD', col: [150, 86, 52], ao: 0.85 }, A8);
  lathe(g, cx, cz, [[e + 0.08, yT + 0.5], [e + 0.08, yT + 0.68], [1.7, yT + 1.35], [1.55, yT + 1.4], [1.55, yT + 1.75]], 8, { layer: 'LEAD', col: [120, 128, 134] }, A8);
  dome(g, cx, yT + 1.72, cz, 1.5, 0.95, lod, [176, 186, 188], 0.8); c.solidRing(ring(cx, cz, R + 0.4, 8, rot));
}

// ---------------------------------------------------------------- Belediye (belediye-0..5)
function belediye(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, bot = Math.min(...P.ground) - 1, cx = 308.6, cz = 140, R = 11.1, fh = 3.75, H = fh * 4, zb = 168.2;
  const pan: Surf = { layer: 'PANEL', col: [196, 188, 172] }, cur = (v: number): Surf => ({ layer: 'CURTAIN', variant: v, col: [128, 184, 200] }), gray: RGB = [150, 156, 158];
  const walls: [number, number, number, number][] = [[cx - R, cz, cx - R, zb], [cx - R, zb, 374.9, zb], [374.9, zb, 374.9, 157.6], [374.9, 157.6, 366.9, 157.6], [366.9, 157.6, 366.9, 142.2], [366.9, 142.2, 333.5, 142.2], [333.5, 142.2, 333.5, 148.3], [333.5, 148.3, cx + R, 148.3], [cx + R, 148.3, cx + R, cz]];
  const outline: number[] = [];
  walls.forEach(([ax, az, bx, bz], k) => {
    outline.push(ax, az); const f = Frame.edge(ax, az, bx, bz), L = f.len, u1 = k === 0 ? 7 : L; // drumun arkası düz panel
    f.rect(g, 0, L, bot, y + 0.35, 0, { ...pan, ao: 0.7 });
    for (let i = 0; i < 4; i++) {
      const a = y + i * fh + (i ? 0.62 : 0.35), b = y + (i + 1) * fh - (i === 3 ? 0.1 : 0.42), top = i === 3 ? y + H + 1.75 : y + (i + 1) * fh + 0.62;
      f.rect(g, 0, u1, a, b, -0.12, cur(i * 9 + k)); if (u1 < L) f.rect(g, u1, L, a, b, 0, pan);
      f.box(g, 0, L, b, top, -0.12, 0.03, pan, 'lr');
      if (lod === 0 && k !== 7) for (let q = 1; q < 3; q++) f.box(g, 0, u1, a + (q * (b - a)) / 3 - 0.025, a + (q * (b - a)) / 3 + 0.025, -0.12, -0.04, col(gray), 'lr');
    }
    if (k !== 8) f.box(g, L - 0.32, L, y, y + H + 1.75, -0.2, 0.05, pan, 'tu'); if (k > 0 && k !== 8) f.box(g, 0, 0.32, y, y + H + 1.75, -0.2, 0.05, pan, 'tu');
    const back = Frame.edge(bx, bz, ax, az); back.rect(g, 0, L, y + H + 0.1, y + H + 1.75, -0.14, { ...pan, ao: 0.85 }); g.quad(f.p(0, y + H + 1.75, 0.03), f.p(L, y + H + 1.75, 0.03), f.p(L, y + H + 1.75, -0.14), f.p(0, y + H + 1.75, -0.14), pan);
  });
  for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI; if (i < 16) outline.push(cx + R * Math.cos(a), cz - R * Math.sin(a)); }
  // yarım daire: içeride cam, dışarıda panel korkuluklu balkon halkaları
  const seg = lod === 2 ? 14 : lod ? 24 : 40, A = { a0: 0, a1: Math.PI }, rg = R - 1.25, reps = Math.round((Math.PI * R) / 4);
  lathe(g, cx, cz, [[R - 0.5, bot], [R - 0.5, y + 0.3]], seg, pan, A); lathe(g, cx, cz, [[R - 0.55, y + 0.3], [R - 0.55, y + fh - 0.35]], seg, cur(3), { ...A, ureps: reps });
  for (let i = 1; i <= 4; i++) {
    const yy = y + i * fh, t = i === 4 ? yy + 1.75 : yy + 0.52;
    lathe(g, cx, cz, [[rg, yy - 0.4], [R, yy - 0.4], [R + 0.02, t], [R - 0.14, t], [R - 0.14, i === 4 ? yy + 0.1 : yy], [0.2, i === 4 ? yy + 0.1 : yy]], seg, pan, { ...A, ureps: 14 });
    if (i === 4) continue;
    for (const [a, b] of [[cx - rg, cx - R], [cx + R, cx + rg]] as const) Frame.edge(a, cz, b, cz).rect(g, 0, R - rg, yy, yy + fh - 0.4, 0, pan);
    lathe(g, cx, cz, [[rg, yy], [rg, yy + fh - 0.4]], seg, cur(i * 5), { ...A, ureps: reps });
    if (lod === 2) continue;
    lathe(o.cut, cx, cz, [[R - 0.08, t], [R - 0.08, t + 0.48]], seg, { layer: 'RAIL', mode: MODE.SUBREP, variant: 2, col: [214, 218, 220] }, { ...A, ureps: 30 });
    for (const a of [0.75, 1.5, 2.3]) { const q = a + i * 0.13, f = Frame.at(cx + Math.cos(q) * rg, cz - Math.sin(q) * rg, -Math.sin(q), -Math.cos(q)); f.box(g, -0.5, 0.5, yy, yy + 2.5, 0, 0.05, col([232, 234, 234]), 'u'); f.pic(g, -0.42, 0.42, yy + 0.05, yy + 2.42, 0.06, { layer: 'WIN_ANTH', mode: MODE.SUB, variant: 3 }); }
  }
  const T = tris(outline); flatPoly(g, T.pts, T.t, y + H + 0.1, { layer: 'FLAT', col: [222, 210, 194] });
  for (const [x, z, w, d, h] of [[327, 159, 7, 5, 3.4], [344, 156, 11, 6, 2.6], [358, 160, 6, 5, 3.2], [336, 163, 4, 3, 2]] as const) { const f = Frame.at(x, z, 1, 0); f.box(g, -w / 2, w / 2, y + H, y + H + h, -d / 2, d / 2, { layer: 'PANEL', col: [206, 204, 198] }, 'Bu'); if (lod === 0) { for (let u = -w / 2 + 0.6; u < w / 2 - 1; u += 1.7) f.pic(g, u, u + 1.2, y + H + 0.5, y + H + 1.7, d / 2 + 0.02, { layer: 'PROPS', mode: MODE.SUB, variant: 2 }); f.box(g, -0.04, 0.04, y + H + h, y + H + h + 3.2, -0.04, 0.04, col([170, 172, 172]), 'Bu'); } }
  const dr: number[] = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI; dr.push(cx + (R - 0.4) * Math.cos(a), cz - (R - 0.4) * Math.sin(a)); } c.solidRing(dr);
  mutluBiga(c, 343, 98); otoparkRampasi(c, 382.5, 159);
  if (lod === 2) return;
  // tabelalar: kanat ön yüzü (kuzey); u doğudan batıya
  const F = Frame.edge(366.9, 142.2, 333.5, 142.2), red: RGB = [206, 26, 34], blu: RGB = [30, 74, 158];
  putText(o.text, F, 'TÜRKİYE CUMHURİYETİ', 18.6, y + 3 * fh - 0.18, 0.62, 13, 0.12, { font: FONT.duz, col: red, lit: 0.01, track: 0.06 }); F.pic(g, 9.6, 11.4, y + 3 * fh - 0.42, y + 3 * fh + 0.62, 0.06, { layer: 'PAPER', mode: MODE.SUB, variant: 2 });
  putText(o.text, F, 'BİGA BELEDİYE BAŞKANLIĞI', 18.8, y + 2 * fh - 0.18, 0.6, 15, 0.12, { font: FONT.duz, col: blu, lit: 0.01, track: 0.04 });
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU, yy = y + 2 * fh + 0.12 + Math.sin(a) * 0.36, u = 10.4 + Math.cos(a) * 0.36; F.rect(g, u - 0.13, u + 0.13, yy - 0.13, yy + 0.13, 0.08, col(blu)); } // amblem yerine sade halka
  if (lod === 0) for (const u of [4, 14.5, 25, 30]) { F.box(g, u - 0.5, u + 0.5, y + 3 * fh + 0.62, y + 3 * fh + 3.1, -0.12, -0.02, col([232, 234, 234]), 'u'); F.pic(g, u - 0.42, u + 0.42, y + 3 * fh + 0.7, y + 3 * fh + 3.02, 0, { layer: 'WIN_ANTH', mode: MODE.SUB, variant: 3 }); }
  // giriş ve boydan afiş
  const E = Frame.edge(333.5, 148.3, cx + R, 148.3), m = E.len / 2, y1 = y + fh + 0.3, y2 = y + H + 1.4, hand = { font: FONT.elyazi, col: [250, 244, 226] as RGB, lit: 0.01 };
  E.box(g, m - 5.2, m + 5.2, y1 - 0.1, y2 + 0.1, 0.05, 0.25, col([96, 90, 80])); E.pic(g, m - 5.1, m + 5.1, y1 + 2.4, y2, 0.26, { layer: 'PAPER', mode: MODE.SUB, variant: 1, lit: 0.01 }); E.rect(g, m - 5.1, m + 5.1, y1, y1 + 2.4, 0.26, col([222, 212, 190]));
  putText(o.text, E, 'Tarihi ve Doğal Güzellikleriyle', m, y1 + 3.6, 0.55, 9.4, 0.29, hand); putText(o.text, E, 'Biga', m, y1 + 2.7, 0.62, 9.4, 0.29, hand); putText(o.text, E, 'BİGA BELEDİYESİ', m, y1 + 0.85, 0.75, 8.6, 0.29, { font: FONT.kalin, col: blu, lit: 0.01 });
  E.box(g, m - 3.4, m + 3.4, y + 3.05, y + 3.4, 0, 2.6, pan); for (const u of [m - 3.1, m + 3.1]) { const p = E.p(u, 0, 2.3); column(g, p[0], p[2], y, y + 3.05, 0.14, col([206, 208, 208]), 1); c.solidRing(ring(p[0], p[2], 0.2, 6)); }
  for (let k = 0; k < 4; k++) E.pic(g, m - 2.4 + k * 1.2, m - 1.2 + k * 1.2, y + 0.05, y + 2.95, 0.02, { layer: 'S_OFFICE', mode: MODE.SHOP, col: [70, 74, 78], lit: 0.05, fac: [0.06, 0.03, 0.1, 0.23] });
  putText(o.text, E, 'T.C. BİGA BELEDİYESİ', m, y + 3.12, 0.2, 5, 2.63, { font: FONT.duz, col: blu, lit: 0.01 });
  for (const u of [m - 1.7, m + 1.7]) E.box(g, u - 0.45, u + 0.45, y + 0.03, y + 0.05, 0.1, 5.5, col([176, 24, 34]), 'u');
  E.box(g, m - 4.6, m + 4.6, y - 0.6, y + 0.03, 0, 3, { layer: 'MARBLE', col: [206, 200, 190] });
}
/** "I ♥ MUTLU BİGA" harfleri, çiçekten bayrak ve çevresindeki siyah çit; kuzeye, caddeye bakar. */
function mutluBiga(c: Ctx, x: number, z: number): void {
  const { o, lod } = c, g = o.solid, y = c.hAt(x, z), f = Frame.at(x, z, -1, 0), navy: RGB = [44, 44, 112], n = lod ? 2 : 9, cap = 1.75, yb = y + 0.95;
  f.box(g, -7.4, 7.4, yb - 0.12, yb, -0.35, 0.35, col([210, 212, 212]), 'B'); for (const u of [-6.6, -3.3, 0, 3.3, 6.6]) f.box(g, u - 0.06, u + 0.06, y - 0.3, yb - 0.1, -0.06, 0.06, col([120, 122, 124]), 'Btu');
  for (let k = 0; k < n; k++) { const d = -0.2 + (0.4 * k) / (n - 1), last = k === n - 1, st = { font: FONT.kalin, col: last ? navy : ([206, 208, 214] as RGB), lit: last ? 0.01 : 0 }; putText(o.text, f, 'I', -6.7, yb + 0.04, cap, 2, d, st); putText(o.text, f, 'MUTLU BİGA', 1.5, yb + 0.04, cap, 10.8, d, st); }
  putText(o.text, Frame.at(x, z, 1, 0), 'MUTLU BİGA', -1.5, yb + 0.04, cap, 10.8, 0.21, { font: FONT.kalin, col: navy });
  const h: [number, number][] = []; for (let i = 0; i <= 28; i++) { const t = (i / 28) * TAU; h.push([(16 * Math.sin(t) ** 3) / 17, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17]); }
  const red: Surf = board([214, 22, 36]), hu = -5.2, hy = yb + 1.0, hp = (i: number, d: number) => f.p(hu + h[i]![0] * 0.92, hy + h[i]![1] * 0.95, d);
  for (let i = 0; i < 28; i++) { const F0 = f.p(hu, hy, 0.2), B0 = f.p(hu, hy, -0.2); g.quad(F0, hp(i + 1, 0.2), hp(i, 0.2), hp(i, 0.2), red); g.quad(B0, hp(i, -0.2), hp(i + 1, -0.2), hp(i + 1, -0.2), red); g.quad(hp(i, 0.2), hp(i + 1, 0.2), hp(i + 1, -0.2), hp(i, -0.2), { ...red, col: [150, 14, 24] }); }
  // çiçek yatağı: arkası yüksek eğik düzlem
  const u0 = -5.4, u1 = 5.4, d0 = 0.9, d1 = 6.6; g.quad(f.p(u0, y + 0.12, d1), f.p(u1, y + 0.12, d1), f.p(u1, y + 0.85, d0), f.p(u0, y + 0.85, d0), { layer: 'PAPER', mode: MODE.SUB, variant: 2, col: [238, 226, 226] });
  const rr = new Rng(5); if (!lod) for (let i = 0; i < 420; i++) { const u = rr.range(u0, u1), t = rr.next(), d = d1 + (d0 - d1) * t, yy = y + 0.12 + 0.73 * t, q = 0.07, cu = ((u - u0) / (u1 - u0)) * 1.5, wht = Math.hypot(cu - 0.5, t - 0.5) < 0.25 && Math.hypot(cu - 0.5625, t - 0.5) > 0.2; f.box(g, u - q, u + q, yy, yy + rr.range(0.05, 0.12), d - q, d + q, col(wht ? [240, 240, 236] : [rr.range(170, 226), 18, 34]), 'uB'); }
  const e = 0.5, w = ([[u0 - e, d1 + e], [u1 + e, d1 + e], [u1 + e, -0.9], [u0 - e, -0.9]] as const).map(([u, d]) => f.p(u, 0, d));
  for (let i = 0; i < 4; i++) { const a = w[i]!, b = w[(i + 1) % 4]!, k = Frame.edge(a[0], a[2], b[0], b[2]); k.pic(o.cut, 0, k.len, y + 0.02, y + 0.85, 0, { layer: 'RAIL', mode: MODE.SUBREP, variant: 1, col: IRON }, Math.round(k.len / 1.1)); const s = k.len / Math.round(k.len / 2.2); for (let u = 0; u <= k.len + 0.01; u += s) k.box(g, u - 0.04, u + 0.04, y - 0.2, y + 0.98, -0.04, 0.04, col(IRON), 'Bu'); }
  c.solidRing(xz(...w));
}
/** Doğu yanındaki "KAPALI OTOPARK" rampası; ucu karanlık kapıdır. Doğuya bakar. */
function otoparkRampasi(c: Ctx, x: number, z: number): void {
  const { o } = c, g = o.solid, y = c.hAt(x + 5, z), f = Frame.at(x - 5.4, z, 0, -1), P = f.p.bind(f), wh: Surf = { layer: 'PLASTER', col: [236, 236, 232] }, blu: RGB = [26, 82, 164]; // u kuzeye, d doğuya
  f.box(g, -4.2, 4.2, y - 0.8, y + 4.0, -2.0, 0, wh, 'Bu'); f.rect(g, -3, 3, y - 0.05, y + 2.7, 0.03, col([16, 17, 19])); f.box(g, -3.4, 3.4, y + 2.75, y + 3.55, 0, 0.18, board([244, 246, 248])); putText(o.text, f, 'KAPALI OTOPARK', 0.3, y + 2.95, 0.4, 5.4, 0.2, { font: FONT.kalin, col: blu, lit: 0.01 });
  putText(o.text, f, 'P', -2.95, y + 2.88, 0.5, 0.6, 0.2, { font: FONT.kalin, col: [214, 30, 36], lit: 0.01 });
  for (const u of [-3.35, 3.35]) {
    const a = u - 0.14, b = u + 0.14, L = 11, t0 = y + 2.4, t1 = y + 0.75;
    g.quad(P(b, y - 0.6, L), P(b, y - 0.6, 0), P(b, t0, 0), P(b, t1, L), wh, [0, 0, 3, 0, 3, 1, 0, 0.3]); g.quad(P(a, y - 0.6, 0), P(a, y - 0.6, L), P(a, t1, L), P(a, t0, 0), wh, [0, 0, 3, 0, 3, 0.3, 0, 1]); g.quad(P(a, y - 0.6, L), P(b, y - 0.6, L), P(b, t1, L), P(a, t1, L), wh); g.quad(P(a, t1, L), P(b, t1, L), P(b, t0, 0), P(a, t0, 0), wh);
    const inn = u < 0 ? b + 0.01 : a - 0.01; for (let k = 0; k < 9; k++) { const d = 1 + k * 1.08, q0 = P(inn, y + 0.22, d), q1 = P(inn, y + 0.22, d + 0.55), q2 = P(inn, y + 0.6, d + 0.25), q3 = P(inn, y + 0.6, d - 0.3); if (u < 0) g.quad(q1, q0, q3, q2, col(blu)); else g.quad(q0, q1, q2, q3, col(blu)); }
    c.solidRing(xz(P(a, 0, 0), P(a, 0, L), P(b, 0, L), P(b, 0, 0)));
  }
  f.box(g, 2.5, 2.8, y, y + 1.05, 6, 6.3, col([240, 200, 30]), 'B'); f.box(g, -2.6, 2.6, y + 0.92, y + 1.0, 6.1, 6.18, col([224, 40, 36]), 'B');
  c.solidRing(xz(P(-4.2, 0, -2), P(-4.2, 0, 0.1), P(4.2, 0, 0.1), P(4.2, 0, -2))); c.solidRing(xz(P(-2.7, 0, 6), P(-2.7, 0, 6.3), P(2.8, 0, 6.3), P(2.8, 0, 6)));
}

// ---------------------------------------------------------------- Kaymakamlık (fotoğraf 04, 13, 14)
function kaymakamlik(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, bot = Math.min(...P.ground) - 0.8, t = [0.7034, -0.7108] as const, LEN = 45.4;
  const F = new Frame(-181.7 - t[0] * LEN, -124.7 - t[1] * LEN, t[0], t[1], LEN); // ön yüz; u güneybatıdan kuzeydoğuya
  const st: Surf = { layer: 'ASHLAR', col: [240, 212, 168] }, pk: RGB = [188, 132, 116], ps: Surf = { layer: 'ASHLAR', col: pk }, y1 = y + 2.9, y2 = y + 7.1, yT = y + 11.4, tl: Surf = { layer: 'TILE', col: [176, 98, 74] };
  const wa = { layer: 'WIN_BROWN' as const, variant: 2, border: pk, borderLayer: 'ASHLAR' as const, bw: 0.2, two: [226, 200, 150] as RGB };
  const band = (f: Frame, a: number, b: number): void => { f.box(g, a, b, y1 - 0.12, y1 + 0.12, 0, 0.09, ps); f.box(g, a, b, y2 - 0.1, y2 + 0.1, 0, 0.08, ps); f.box(g, a, b, yT - 1.35, yT - 1.22, 0, 0.06, ps); for (const y3 of [y + 1.95, y1 + 0.62, y1 + 1.75, y1 + 2.72, y2 + 0.4]) f.rect(g, a, b, y3, y3 + 0.17, 0.012, ps); }; // kızıl taş kuşaklar
  const bay = (f: Frame, u: number, k: number): void => {
    archWin(o, f, u, 1.0, y + 0.95, y + 1.95, 0, lod, { ...wa, arch: 'basik', lit: 0.2 + ((k * 37) % 10) / 14 }); archWin(o, f, u, 1.12, y1 + 0.75, y1 + 2.75, 0, lod, { ...wa, variant: k % 4, arch: 'basik', lit: 0.15 + ((k * 53) % 10) / 13 });
    f.box(g, u - 0.72, u + 0.72, y2 + 0.45, y2 + 2.75, 0, 0.05, ps, 'u'); f.pic(g, u - 0.52, u + 0.52, y2 + 0.6, y2 + 2.6, 0.06, { layer: 'WIN_BROWN', mode: MODE.SUB, variant: (k * 3 + 1) % 4, lit: 0.1 + ((k * 29) % 10) / 12 }); f.rect(g, u - 0.55, u + 0.55, yT - 1.0, yT - 0.4, 0.03, { layer: 'PLASTER', col: [230, 200, 140] });
  };
  for (const f of edgesOf(P)) { // gövde: gerçek taban
    f.rect(g, 0, f.len, bot, yT, 0, st, [0.6, 0.6, 1, 1]); if (lod === 2) continue; band(f, 0, f.len);
    if (f.len > 5) { const n = Math.floor(f.len / 2.3), s = f.len / n; for (let k = 0; k < n; k++) { bay(f, (k + 0.5) * s, k); if (k) f.box(g, k * s - 0.24, k * s + 0.24, y2 + 0.1, yT - 0.25, 0, 0.055, ps, 'tu'); } }
  }
  // gövde çatısı: öne çıkan kuleler düz ön çizgiye çekilir, saçak kulelerin yüzünü kesmez
  const flat: number[] = []; for (let i = 0; i < P.n; i++) { const x = P.p[i * 2]! - F.ox, z = P.p[i * 2 + 1]! - F.oz, u = x * t[0] + z * t[1], d = Math.min(0, -x * t[1] + z * t[0]), q = F.p(u, 0, d); flat.push(q[0], q[2]); }
  const body = roofShape(flat, [], 0.68, 12); slopedRoof(o, body, yT, 0.32, tl, st, lod, [150, 88, 68]); if (lod < 2) eaves(o, body.ring, yT, 0.2, [226, 222, 212], [226, 224, 216]);
  // köşe kuleleri ve orta giriş kulesi: öne çıkar, bir boy yüksektir
  const tower = (u0: number, u1: number, d0: number, d1: number, h: number, portal: boolean): void => {
    const T = y + h, p = [F.p(u0, 0, d0), F.p(u0, 0, d1), F.p(u1, 0, d1), F.p(u1, 0, d0)], q = xz(...p), w = u1 - u0;
    for (let i = 0; i < 4; i++) {
      const a = p[i]!, b = p[(i + 1) % 4]!, f = Frame.edge(a[0], a[2], b[0], b[2]), front = i === 1, L = f.len;
      f.rect(g, 0, L, portal && front ? y1 + 3.6 : bot, T, 0, st); if (lod === 2) continue;
      for (const [m, n] of [[0, 0.62], [L - 0.62, L]] as const) f.box(g, m, n, y - 0.5, T, 0, 0.09, ps, 'tu');
      f.box(g, 0, L, T - 1.95, T - 1.82, 0, 0.07, ps); const na = Math.floor((L - 1.6) / 0.62); if (i !== 3) for (let k = 0; k < na; k++) archWin(o, f, 0.8 + (k + 0.5) * ((L - 1.6) / na), 0.34, T - 1.6, T - 0.95, 0, 1, { layer: 'WHITE', mode: MODE.TILE, glassCol: [204, 158, 132] });
      if (front) for (const k of [-1, 0, 1]) archWin(o, f, L / 2 + k * 1.22, 0.92, y2 + 0.75, y2 + 2.35, 0, lod, { ...wa, variant: (k + 5) % 4, arch: 'sivri', lit: 0.3 + k * 0.2, bw: 0.15 });
      if (front && !portal) { band(f, 0.62, L - 0.62); for (const k of [-1, 0, 1]) archWin(o, f, L / 2 + k * 1.35, 1.0, y1 + 0.75, y1 + 2.7, 0, lod, { ...wa, variant: k + 1, arch: 'basik', lit: 0.4 }); }
      if (!front && L > 2.6 && i !== 3) for (let u = 1.5; u < L - 1; u += 2.4) { archWin(o, f, u, 0.95, y1 + 0.75, y1 + 2.6, 0, lod, { ...wa, arch: 'basik', lit: 0.5 }); archWin(o, f, u, 0.9, y2 + 0.75, y2 + 2.3, 0, lod, { ...wa, arch: 'basik', lit: 0.6 }); }
    }
    const s = roofShape(q, [], 1.25, 9); slopedRoof(o, s, T, 0.3, tl, st, lod, [150, 88, 68]);
    if (lod === 2) return;
    eaves(o, s.ring, T, 0.22, [232, 228, 220], [232, 230, 224]); const f = Frame.edge(p[1]![0], p[1]![2], p[2]![0], p[2]![2]), s2 = col([214, 176, 120]);
    for (const u of [0.3, w - 0.3]) { const a = (v: number, yy: number, d: number) => f.p(u + v, yy, d); g.quad(a(-0.11, T - 1.15, 0.09), a(0.11, T - 1.15, 0.09), a(0.11, T - 0.2, 1.0), a(-0.11, T - 0.2, 1.0), s2); for (const m of [-0.11, 0.11]) { const A = a(m, T - 1.15, 0.09), B = a(m, T - 0.2, 1.0), C = a(m, T - 0.2, 0.05); if (m > 0) g.quad(A, C, B, B, s2); else g.quad(A, B, C, C, s2); } } // saçak payandaları
  };
  tower(35.6, 45.6, -8, 0.75, 13.5, false); tower(-0.4, 9.4, -8, 0.75, 13.5, false); tower(18.2, 28.4, -5, 3.4, 13.9, true);
  c.solidRing(xz(F.p(18.2, 0, 0), F.p(18.2, 0, 3.4), F.p(28.4, 0, 3.4), F.p(28.4, 0, 0)));
  const m = 23.3, D = 3.4; c.solidRing(xz(F.p(m - 3, 0, D), F.p(m - 4, 0, D + 4.8), F.p(m + 4, 0, D + 4.8), F.p(m + 3, 0, D)));
  anit(c, -160.5, -97.5);
  const gF = c.hAt(...(([a, , b]) => [a, b] as [number, number])(F.p(m, 0, D + 6))), hS = y1 - gF, n = lod ? 5 : 14; for (let k = 0; k < n; k++) F.box(g, m - 2.6 - (k * 2.2) / n, m + 2.6 + (k * 2.2) / n, gF - 0.5, y1 - ((k + 1) * hS) / (n + 1), D, D + (5 * (k + 1)) / n, { layer: 'MARBLE', col: [k % 2 ? 192 : 176, k % 2 ? 152 : 138, k % 2 ? 140 : 126] });
  if (lod === 2) return;
  // giriş: üç kemerli revak ve yazıt
  F.rect(g, 18.2, 28.4, y1 - 0.2, y1 + 3.7, 1.4, { ...st, ao: 0.6 }); F.pic(g, m - 1, m + 1, y1, y1 + 2.7, 1.45, { layer: 'DOOR', mode: MODE.SUB, variant: 0, lit: 0.1 }); F.rect(g, 18.2, 28.4, bot, y1, D, st, [0.6, 0.6, 1, 1]);
  g.quad(F.p(18.2, y1, D), F.p(28.4, y1, D), F.p(28.4, y1, 1.4), F.p(18.2, y1, 1.4), { layer: 'MARBLE', col: [196, 190, 180] }); g.quad(F.p(18.2, y1 + 3.6, 1.4), F.p(28.4, y1 + 3.6, 1.4), F.p(28.4, y1 + 3.6, D), F.p(18.2, y1 + 3.6, D), { ...st, ao: 0.5 });
  for (const u of [m - 1.75, m + 1.75]) { const p = F.p(u, 0, D - 0.25); column(g, p[0], p[2], y1, y1 + 2.15, 0.26, { layer: 'ASHLAR', col: [198, 150, 134] }, lod); }
  const yS = y1 + 2.1, top = y1 + 3.7;
  for (const [a, b, r] of [[m - 1.75, m + 1.75, 1.6], [18.85, m - 1.75, 0.85], [m + 1.75, 27.75, 0.85]] as const) { const q = 14, hw = (b - a) / 2 - 0.16, mid = (a + b) / 2, h = (u: number) => yS + r * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(u - mid) / hw), 1.7)), 0.62); for (let k = 0; k < q; k++) { const u0 = a + ((b - a) * k) / q, u1 = a + ((b - a) * (k + 1)) / q; g.quad(F.p(u0, h(u0), D), F.p(u1, h(u1), D), F.p(u1, top, D), F.p(u0, top, D), st); const w = 0.34; g.quad(F.p(u0, h(u0), D + 0.03), F.p(u1, h(u1), D + 0.03), F.p(u1 + (u1 - mid) * 0.12, h(u1) + w, D + 0.03), F.p(u0 + (u0 - mid) * 0.12, h(u0) + w, D + 0.03), k % 2 ? ps : { ...st, col: [226, 206, 166] }); g.quad(F.p(u0, h(u0), D - 0.45), F.p(u1, h(u1), D - 0.45), F.p(u1, h(u1), D), F.p(u0, h(u0), D), { ...ps, ao: 0.6 }); } }
  F.rect(g, 18.2, 18.85, y1, top, D, ps); F.rect(g, 27.75, 28.4, y1, top, D, ps);
  F.box(g, m - 2.6, m + 2.6, y2 - 0.55, y2 + 0.4, D, D + 0.12, ps); F.rect(g, m - 2.4, m + 2.4, y2 - 0.42, y2 + 0.27, D + 0.13, { layer: 'MARBLE', col: [232, 214, 172] }); putText(o.text, F, 'T.C.', m, y2 + 0.02, 0.17, 2, D + 0.15, { font: FONT.serif, col: [176, 128, 36], lit: 0.01 }); putText(o.text, F, 'BİGA KAYMAKAMLIĞI', m, y2 - 0.31, 0.24, 4.4, D + 0.15, { font: FONT.serif, col: [176, 128, 36], lit: 0.01 });
}
/** Meydandaki beyaz mermer anıt (fotoğraf 04): kara dairesel kaide, U biçimli gövde, dişli güneş kursu. */
function anit(c: Ctx, x: number, z: number): void {
  const { o, lod } = c, g = o.solid, y = c.hAt(x, z), wh: Surf = { layer: 'MARBLE', col: [240, 240, 238] }, f = Frame.at(x, z, 0.82, -0.57), P = f.p.bind(f), sg = lod ? 24 : 84;
  lathe(g, x, z, [[2.45, y - 0.4], [2.45, y + 0.62], [2.55, y + 0.62], [2.55, y + 0.72], [1.5, y + 0.72]], 32, { layer: 'WHITE', col: [30, 30, 32] }); lathe(g, x, z, [[1.65, y + 0.72], [0.01, y + 0.74]], 24, { layer: 'MARBLE', col: [214, 206, 190] });
  f.box(g, -1.2, 1.2, y + 0.72, y + 1.4, -0.7, 0.7, wh, 'B'); f.box(g, -0.75, 0.75, y + 1.4, y + 1.55, -0.5, 0.5, wh, 'B');
  const slab = (r0: number, r1: (a: number) => number, a0: number, a1: number, cy: number, d: number, n: number) => { for (let i = 0; i < n; i++) { const a = a0 + ((a1 - a0) * i) / n, b = a0 + ((a1 - a0) * (i + 1)) / n, q = (t: number, r: number, e: number) => P(Math.cos(t) * r, cy + Math.sin(t) * r, e); g.quad(q(a, r0, d), q(a, r1(a), d), q(b, r1(b), d), q(b, r0, d), wh); g.quad(q(b, r0, -d), q(b, r1(b), -d), q(a, r1(a), -d), q(a, r0, -d), wh); g.quad(q(a, r1(a), d), q(a, r1(a), -d), q(b, r1(b), -d), q(b, r1(b), d), wh); g.quad(q(b, r0, d), q(b, r0, -d), q(a, r0, -d), q(a, r0, d), { ...wh, ao: 0.6 }); } };
  slab(0.55, () => 1.75, Math.PI, TAU, y + 3.25, 0.28, 24); for (const s of [-1, 1]) f.box(g, s < 0 ? -1.0 : 0.55, s < 0 ? -0.55 : 1.0, y + 3.25, y + 3.75, -0.28, 0.28, wh, 'B');
  slab(0.02, (a) => 1.65 - (Math.sin(a * 14) > 0.72 ? 0.14 : 0), -0.35, Math.PI + 0.35, y + 4.35, 0.24, sg);
  for (const e of [0.24, -0.24]) for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, b = ((i + 1) / 16) * TAU, q = (t: number, r: number, d: number) => P(Math.cos(t) * r, y + 4.45 + Math.sin(t) * r, d); if (e > 0) g.quad(q(a, 0.55, e), q(b, 0.55, e), q(b, 0.02, 0.5), q(a, 0.02, 0.5), wh); else g.quad(q(b, 0.55, e), q(a, 0.55, e), q(a, 0.02, -0.5), q(b, 0.02, -0.5), wh); }
  c.solidRing(ring(x, z, 2.5, 12));
}

// ---------------------------------------------------------------- Pakt Plus AVM (gezi notları): pas kırmızısı delikli panel, eğik koyu yarıklar
function avm(c: Ctx): void {
  const { o, P, lod, places } = c, g = o.solid, y = P.y0, bot = Math.min(...P.ground) - 0.8, H = 15.5, gf = 4.6, lt: Surf = { layer: 'PANEL', col: [92, 90, 90] }, E = edgesOf(P), rust: RGB[] = [[184, 112, 82], [172, 102, 74], [192, 120, 88]];
  E.forEach((f, e) => {
    const L = f.len, slots = (P.b.shops ?? []).filter((s) => s.edge === e);
    f.rect(g, 0, L, bot, y + 0.1, 0, { ...lt, ao: 0.6 }); f.rect(g, 0, L, y + gf, y + H, 0, col([44, 30, 28])); f.box(g, 0, L, y + gf - 0.35, y + gf, 0, 0.2, lt, 'lr');
    if (slots.length && L > 6) for (const s of slots) { const plan = planShop(P.b.id, s, L, s.place >= 0 ? places[s.place] : undefined, 9); if (plan.spec) plan.spec = { ...plan.spec, awning: undefined, blade: null, pier: false }; shop(o, { fr: f, plan, yb: y + 0.1, yt: y + gf - 0.35, d: 0, lod, room: 0, wall: lt, clear: 9, goods: false }); }
    else f.rect(g, 0, L, y + 0.1, y + gf - 0.35, -0.05, { layer: 'CURTAIN', col: [84, 94, 104] });
    // yamuk paneller: aralarında eğik yarık
    const n = Math.max(1, Math.round(L / 5.5)), w = L / n; let t0 = 0, b0 = 0;
    for (let k = 0; k < n; k++) { const last = k === n - 1, lean = ((k * 5 + e * 3) % 5 - 2) * 0.32, b1 = last ? L : (k + 1) * w - lean, t1 = last ? L : (k + 1) * w + lean, gp = 0.14, u = 1 / 2.4; g.quad(f.p(b0 + (k ? gp : 0), y + gf, 0.14), f.p(b1 - (last ? 0 : gp), y + gf, 0.14), f.p(t1 - (last ? 0 : gp), y + H + 0.6, 0.14), f.p(t0 + (k ? gp : 0), y + H + 0.6, 0.14), { layer: 'PERF', col: rust[(k + e) % 3]! }, [b0 * u, 0, b1 * u, 0, t1 * u, (H - gf) * u, t0 * u, (H - gf) * u]); b0 = b1; t0 = t1; }
  });
  const text = (f: Frame, s: string, u: number, yy: number, cap: number, w: number, cc: RGB) => { if (lod === 0) putText(o.text, f, s, u + 0.04, yy - 0.04, cap, w, 0.17, { font: FONT.kalin, col: [70, 30, 24] }); putText(o.text, f, s, u, yy, cap, w, 0.3, { font: FONT.kalin, col: cc, lit: 0.01 }); };
  // kuzeybatı köşesi: PAKT PLUS + MİGROS; giriş batıda, Terminal Caddesi'nde
  const facing = (nx: number, nz: number) => E.filter((f) => -f.tz * nx + f.tx * nz > 0.9).sort((a, b) => b.len - a.len)[0], N = facing(0, -1), W = facing(-1, 0), S = facing(0, 1);
  for (const f of [N, W]) if (f) { const u = f === W ? 6.5 : f.len - 6.5, w = Math.min(11, f.len * 0.8); text(f, 'PAKT PLUS', u, y + H - 2.4, 1.35, w, [250, 250, 248]); f.box(g, u - 2.6, u + 2.6, y + H - 4.7, y + H - 3.2, 0.1, 0.32, board([255, 122, 0])); putText(o.text, f, 'MİGROS', u, y + H - 4.32, 0.75, 4.8, 0.35, { font: FONT.kalin, col: [255, 255, 255], lit: 0.01 }); }
  if (S) text(S, 'PAKT PLUS AVM', S.len / 2, y + H - 2.4, 1, S.len * 0.7, [250, 250, 248]);
  if (W) { const m = W.len * 0.55; W.box(g, m - 5, m + 5, y + gf - 0.75, y + gf + 0.35, 0, 2.6, col([40, 40, 44])); putText(o.text, W, 'PAKT PLUS AVM', m, y + gf - 0.45, 0.5, 8.6, 2.63, { font: FONT.kalin, col: [255, 255, 255], lit: 0.01 }); }
  const T = tris(P.p); flatPoly(g, T.pts, T.t, y + H, { layer: 'MEMBRANE', col: [244, 244, 240] });
  const f = Frame.at(P.cx + 3, P.cz, 1, 0); f.box(g, -9, 9, y + H, y + H + 2.4, -14, 12, { layer: 'METAL', col: [236, 238, 238] }, 'Bu'); if (lod === 0) for (let k = 0; k < 6; k++) f.box(g, -13 + k * 1.8, -11.6 + k * 1.8, y + H, y + H + 1.2, 15, 16.6, col([196, 198, 198]), 'Bu');
}

// ---------------------------------------------------------------- Kapalı pazar yeri: yan yana beyaz beşik tonozlar
function pazar(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, E = edgesOf(P); let N = E[0]!; for (const f of E) if (f.tx < -0.8 && (N.tx > -0.8 || f.len > N.len)) N = f; // tonozlar kuzey kenarına koşut
  const t = [-N.tx, -N.tz] as const, loc: [number, number][] = []; for (let i = 0; i < P.n; i++) { const x = P.p[i * 2]! - N.ox, z = P.p[i * 2 + 1]! - N.oz; loc.push([x * t[0] + z * t[1], -x * t[1] + z * t[0]]); }
  const v1 = Math.max(...loc.map((q) => q[1])), v0 = Math.min(...loc.map((q) => q[1])), n = Math.max(1, Math.round((v1 - v0) / 17.5)), s = (v1 - v0) / n, y = P.y0, yE = y + 5.6, rise = 3.4, seg = lod === 2 ? 5 : 10, W = (u: number, v: number, yy: number): V3 => [N.ox + t[0] * u - t[1] * v, yy, N.oz + t[1] * u + t[0] * v];
  const span = (v: number): [number, number] => { const a: number[] = []; loc.forEach(([x, z], i) => { const [X, Z] = loc[(i + 1) % loc.length]!; if (z > v !== Z > v) a.push(x + ((X - x) * (v - z)) / (Z - z)); }); a.sort((m, k) => m - k); return a.length >= 2 ? [a[0]!, a[a.length - 1]!] : [0, 0]; };
  const mem: Surf = { layer: 'MEMBRANE', col: [255, 255, 255] }, h = (q: number) => yE + rise * Math.sin(q * Math.PI);
  for (let k = 0; k < n; k++) {
    const a = v0 + k * s, Q = [0.2, 0.5, 0.8].map((q) => span(a + s * q)), u0 = Math.max(...Q.map((q) => q[0])) - 0.6, u1 = Math.min(...Q.map((q) => q[1])) + 0.6, L = (u1 - u0) / 6; if (u1 - u0 < 6) continue;
    for (let i = 0; i < seg; i++) { const q0 = i / seg, q1 = (i + 1) / seg, V0 = a + q0 * s, V1 = a + q1 * s; g.quad(W(u0, V1, h(q1)), W(u1, V1, h(q1)), W(u1, V0, h(q0)), W(u0, V0, h(q0)), mem, [0, q1 * 3, L, q1 * 3, L, q0 * 3, 0, q0 * 3]); g.quad(W(u1, V1, yE), W(u1, V0, yE), W(u1, V0, h(q0)), W(u1, V1, h(q1)), mem); g.quad(W(u0, V0, yE), W(u0, V1, yE), W(u0, V1, h(q1)), W(u0, V0, h(q0)), mem); }
    if (k % 2 === 0 && lod < 2) for (let i = 1; i < 5; i++) { const u = u0 + ((u1 - u0) * i) / 5; g.quad(W(u - 5, a + s * 0.62, h(0.62) + 0.3), W(u + 5, a + s * 0.62, h(0.62) + 0.3), W(u + 5, a + s * 0.38, h(0.38) + 0.3), W(u - 5, a + s * 0.38, h(0.38) + 0.3), col([150, 156, 150])); }
  }
  E.forEach((f, i) => { // gri-kahve oluklu sac, altta sarı-gri dönüşümlü şerit
    const m = Math.max(1, Math.round(f.len / 6)), w = f.len / m, ga = P.ground[i]!, gb = P.ground[(i + 1) % P.n]!, yb = Math.min(ga, gb) - 0.5;
    f.rect(g, 0, f.len, yb, yE + 0.1, 0, { layer: 'METAL', col: [150, 138, 126] }); if (lod === 2) return;
    for (let k = 0; k < m; k++) { const gy = ga + ((gb - ga) * (k + 0.5)) / m; f.rect(g, k * w + 0.05, (k + 1) * w - 0.05, gy + 0.25, gy + 1.5, 0.04, { layer: 'PANEL', col: k % 2 ? [226, 178, 44] : [170, 172, 172] }); if (k % 4 === 2 && f.len > 12) { f.box(g, k * w + 0.4, (k + 1) * w - 0.4, gy, gy + 3.7, 0, 0.14, col([84, 82, 80])); f.rect(g, k * w + 0.6, (k + 1) * w - 0.6, gy, gy + 3.5, 0.15, col([26, 27, 29])); } }
    if (f.len > 34) { const q = f.len / 2; f.box(g, q - 9, q + 9, yE - 1.25, yE - 0.1, 0, 0.2, board([30, 84, 160])); putText(o.text, f, 'BİGA BELEDİYESİ KAPALI PAZAR YERİ', q, yE - 0.88, 0.5, 17, 0.23, { font: FONT.kalin, col: [255, 255, 255], lit: 0.01 }); }
  });
}

// ---------------------------------------------------------------- Kıbrıs Şehitleri başındaki iş merkezi (gezi notları)
// Ön kütle: bej taş çerçeveler arasında yere kadar yeşil ayna cam, içeri çekik girişin iki yanında yuvarlak cam kule,
// tepede dijital saatli blok, önde basamak ve tuğla saksı. Arka büyük kısım alçak, sıradan, beyaz düz çatılı binadır.
function isMerkezi(c: Ctx): void {
  const { o, P, lod, places } = c, g = o.solid, E = edgesOf(P), y = P.y0, fh = 3.15, gf = 4.1, NF = 6, HT = gf + fh * (NF - 1);
  const north = E.filter((f) => f.tx < -0.8 && f.len > 8).sort((a, b) => a.oz + a.tz * a.len * 0.5 - (b.oz + b.tz * b.len * 0.5))[0]!, ni = E.indexOf(north), W = north.len, D = 15;
  const gl = (v: number): Surf => ({ layer: 'CURTAIN', variant: v, col: [96, 158, 128] }), st: Surf = { layer: 'MARBLE', col: [222, 200, 164] }, sd: Surf = { layer: 'MARBLE', col: [200, 178, 142] };
  // arka bina: gerçek taban, 3 kat; ön kütlenin kapladığı kenarlar düz bırakılır
  const cover = new Set<number>(); E.forEach((f, i) => { const m = f.p(f.len / 2, 0, 0), dx = m[0] - north.ox, dz = m[2] - north.oz, u = dx * north.tx + dz * north.tz, d = -dx * north.tz + dz * north.tx; if (u > -0.5 && u < W + 0.5 && d > -D * 0.6) cover.add(i); });
  building(o, { ...P, b: { ...P.b, f: 3, h: 9.9, roof: 'flat', rc: '#ecebe6', wc: '#dccbb0', look: 'plaster', kind: 'apt' } as Prep['b'] }, lod, places, undefined, cover);
  const bot = Math.min(...P.ground) - 0.8, box4 = [north.p(0, 0, 0), north.p(W, 0, 0), north.p(W, 0, -D), north.p(0, 0, -D)], R = 2.35, uL = R * 0.92, uR = W - R * 0.92, rec = 2.3;
  for (let i = 0; i < 4; i++) {
    const a = box4[i]!, b = box4[(i + 1) % 4]!, f = Frame.edge(a[0], a[2], b[0], b[2]), L = f.len, front = i === 0, back = i === 2;
    const strip = (u0: number, u1: number, d: number) => { if (u1 - u0 < 0.2) return; for (let k = 0; k < NF; k++) { const a0 = k ? y + gf + (k - 1) * fh : y + 0.15, a1 = y + gf + k * fh; f.rect(g, u0, u1, a0 + 0.02, a1 - 0.42, d, gl(k * 7 + i)); f.box(g, u0, u1, a1 - 0.42, a1 + 0.02, d, d + 0.12, st, 'lr'); } };
    if (back) { f.rect(g, 0, L, y + 9.9, y + HT, 0, { layer: 'PLASTER_OLD', col: [214, 198, 168] }); continue; }
    if (front) { // içeri çekik giriş yüzü ve kulelerin dışındaki dar kenarlar
      strip(uL + R * 0.7, uR - R * 0.7, -rec);
    } else {
      const slots = (P.b.shops ?? []).length > 0, n = Math.max(2, Math.round(L / 3.6)), w = L / n; void slots;
      for (let k = 0; k < n; k++) { strip(k * w + 0.28, (k + 1) * w - 0.28, -0.1); }
      for (let k = 0; k <= n; k++) f.box(g, Math.max(0, k * w - 0.28), Math.min(L, k * w + 0.28), bot, y + HT, -0.1, 0.1, st, 'tu');
      f.rect(g, 0, L, bot, y + 0.17, 0.02, sd);
    }
    f.box(g, -0.15, L + 0.15, y + HT, y + HT + 0.9, -0.2, 0.22, st, 'B');
  }
  const T = tris(xz(...box4)); flatPoly(g, T.pts, T.t, y + HT + 0.05, { layer: 'FLAT', col: [206, 202, 194] });
  // kuleler: zeminden çatının bir kat üstüne kesintisiz cam
  const seg = lod === 2 ? 10 : lod ? 18 : 32;
  for (const u of [uL, uR]) {
    const p = north.p(u, 0, -R * 0.72), x = p[0], z = p[2], top = y + HT + fh * 0.75;
    lathe(g, x, z, [[R + 0.16, bot], [R + 0.16, y + 0.5], [R, y + 0.55]], seg, sd, { ureps: 6 });
    for (let k = 0; k <= NF; k++) { const a = k ? y + gf + (k - 1) * fh : y + 0.55, b = k === NF ? top : y + gf + k * fh; lathe(g, x, z, [[R, a], [R, b - 0.4]], seg, gl(k * 3 + (u === uL ? 0 : 40)), { ureps: 4 }); lathe(g, x, z, [[R, b - 0.42], [R + 0.1, b - 0.38], [R + 0.1, b - 0.02], [R, b]], seg, st, { ureps: 6 }); }
    lathe(g, x, z, [[R + 0.05, top], [R + 0.28, top + 0.08], [R + 0.28, top + 0.45], [R * 0.6, top + 1.1], [0.05, top + 1.45]], seg, { layer: 'LEAD', col: [126, 150, 138] });
    c.solidRing(ring(x, z, R + 0.16, 12));
  }
  // giriş: basamak, saçak, kapı
  const m = W / 2, gw = uR - uL - R * 1.4, gy = c.hAt(north.p(m, 0, 1.4)[0], north.p(m, 0, 1.4)[2]), hs = Math.max(0.1, y + 0.15 - gy);
  for (let k = 0; k < 3; k++) north.box(g, m - gw / 2 - 0.3 - k * 0.3, m + gw / 2 + 0.3 + k * 0.3, gy - 0.5, gy + hs * (1 - k / 3), -rec, 0.35 + k * 0.36, { layer: 'MARBLE', col: [208 - k * 8, 200 - k * 8, 186 - k * 8] });
  if (lod === 2) return;
  north.box(g, m - gw / 2, m + gw / 2, y + 3.15, y + 3.6, -rec, 0.5, st); putText(o.text, north, 'BİGA TİCARET MERKEZİ', m, y + 3.27, 0.22, gw * 0.94, 0.53, { font: FONT.kalin, col: [28, 84, 60], lit: 0.01 });
  for (let k = 0; k < 2; k++) north.pic(g, m - 0.95 + k * 0.95, m + k * 0.95, y + 0.15, y + 2.6, -rec + 0.05, { layer: 'S_OFFICE', mode: MODE.SHOP, col: [60, 62, 62], lit: 0.05, fac: [0.07, 0.04, 0.08, 0.2] });
  // tepedeki saat bloğu
  const yc = y + HT + 0.9; north.box(g, m - 2.1, m + 2.1, y + HT, yc + 2.6, -3.6, -0.6, st, 'Bu'); north.box(g, m - 1.75, m + 1.75, yc + 0.7, yc + 2.2, -0.6, -0.5, col([22, 24, 26])); north.pic(g, m - 1.45, m + 1.45, yc + 1.0, yc + 1.9, -0.49, { layer: 'WHITE', mode: MODE.CLOCK, col: [255, 60, 36] });
  for (const u of [m - gw / 2 - 1.5, m + gw / 2 + 1.5]) { // tuğla saksılar
    const q = north.p(u, 0, 1.55), yy = c.hAt(q[0], q[2]); north.box(g, u - 0.95, u + 0.95, yy - 0.4, yy + 0.55, 1.15, 1.95, { layer: 'BRICK', col: [184, 104, 78] }, 'B'); north.box(g, u - 1.0, u + 1.0, yy + 0.55, yy + 0.62, 1.1, 2.0, st, 'B'); const rr = new Rng(77 + Math.round(u)); for (let k = 0; k < 16; k++) { const a = u + rr.range(-0.8, 0.8), d = rr.range(1.25, 1.85); north.box(g, a - 0.09, a + 0.09, yy + 0.6, yy + 0.75 + rr.next() * 0.25, d - 0.09, d + 0.09, col([60 + rr.int(40), 110 + rr.int(50), 50]), 'uB'); }
    c.solidRing(xz(north.p(u - 1, 0, 1.1), north.p(u - 1, 0, 2), north.p(u + 1, 0, 2), north.p(u + 1, 0, 1.1)));
  }
  // yan kanattaki dükkânlar (kuzeye bakan ikinci basamak ve cadde yüzündeki veri dükkânları arka binada çizilir)
  const sl = (P.b.shops ?? []).filter((s) => s.edge === ni && s.place >= 0).slice(0, 2);
  sl.forEach((s, k) => { const spec = signFor(places[s.place]!, new Rng(k + 5)), u = k ? uR : uL, q = north.p(u, 0, -R * 0.72), f = Frame.at(q[0], q[2], north.tx, north.tz); f.box(g, -1.5, 1.5, y + gf - 1.1, y + gf - 0.42, R - 0.9, R + 0.14, { layer: 'WHITE', mode: MODE.SIGN, col: spec.bg, lit: 0.2 }); putText(o.text, f, spec.text, 0, y + gf - 0.88, 0.26, 2.7, R + 0.16, { font: spec.font, col: spec.fg, lit: 0.2 }); });
}

// ---------------------------------------------------------------- 1873 tarihli Eşelekli evi: iki kat, yeşil doğrama ve saçak
function eselekli(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, bot = Math.min(...P.ground) - 0.6, y1 = y + 3.5, yT = y + 6.9, E = edgesOf(P), green: RGB = [38, 98, 68], wall: Surf = { layer: 'PLASTER_OLD', col: [240, 232, 212] }, gs = col(green);
  // cadde yüzü: İstiklal'e (batıya) bakan en uzun kenar
  const f = E.filter((_, i) => !P.blocked[i]).sort((a, b) => b.tz * b.len - a.tz * a.len)[0] ?? E[0]!, FE = E.indexOf(f);
  E.forEach((k, i) => {
    k.rect(g, 0, k.len, bot, yT, 0, P.blocked[i] ? { layer: 'BRICK', col: [186, 112, 86] } : wall, [0.6, 0.6, 1, 1]); if (P.blocked[i] || lod === 2) return;
    k.box(g, 0, k.len, y1 - 0.1, y1 + 0.12, 0, 0.12, gs, 'lr'); const n = Math.max(0, Math.floor(k.len / 1.8)); for (let q = 0; q < n; q++) { const u = ((q + 0.5) * k.len) / n; k.box(g, u - 0.55, u + 0.55, y1 + 0.75, y1 + 2.75, 0, 0.08, gs, 'u'); k.pic(g, u - 0.45, u + 0.45, y1 + 0.85, y1 + 2.65, 0.085, { layer: 'WIN_BROWN', mode: MODE.SUB, variant: q % 4, lit: 0.3 + q * 0.1 }); if (lod === 0) for (const v of [u - 1.0, u + 0.56]) if (v > 0 && v + 0.44 < k.len) k.box(g, v, v + 0.44, y1 + 0.75, y1 + 2.7, 0.02, 0.07, { layer: 'SIDING', col: green }); }
  });
  const sh = roofShape(P.p, P.blocked, 0.7, 6); const at = slopedRoof(o, sh, yT, 0.42, { layer: 'TILE', col: [186, 98, 70] }, { layer: 'BRICK', col: [186, 112, 86] }, lod, [150, 84, 62]); void at; if (lod < 2) eaves(o, sh.ring, yT, 0.2, green, [46, 108, 78]);
  const L = f.len, m = L / 2, yb = Math.max(P.ground[FE]!, P.ground[(FE + 1) % P.n]!) + 0.03;
  const w = Math.min(3, L * 0.6); g.quad(f.p(m - w / 2, yT - 0.05, 0.1), f.p(m + w / 2, yT - 0.05, 0.1), f.p(m, yT + 1.35, 0.1), f.p(m, yT + 1.35, 0.1), wall); for (const s of [-1, 1]) g.quad(...(s < 0 ? [f.p(m - w / 2 - 0.15, yT - 0.05, 0.25), f.p(m, yT + 1.35, 0.25), f.p(m, yT + 1.6, 0.25), f.p(m - w / 2 - 0.4, yT - 0.05, 0.25)] : [f.p(m, yT + 1.35, 0.25), f.p(m + w / 2 + 0.15, yT - 0.05, 0.25), f.p(m + w / 2 + 0.4, yT - 0.05, 0.25), f.p(m, yT + 1.6, 0.25)]) as [V3, V3, V3, V3], gs); // alınlık
  if (lod < 2) putText(o.text, f, '1873', m, yT + 0.25, 0.42, 1.6, 0.13, { font: FONT.serif, col: green });
  const plan = planShop(P.b.id, { edge: FE, t0: 0.01, t1: 0.99, place: 0 }, L, { name: 'Eşelekli Hırdavat', cat: 'hirdavat', x: 0, z: 0, conf: 1 }, P.clear[FE]!);
  plan.spec = { ...plan.spec!, text: 'EŞELEKLİ HIRDAVAT', sub: undefined, frame: green, bg: green, fg: [250, 246, 226], accent: undefined, awning: undefined, style: 'letters', blade: null, pier: false, goods: 'kova' }; plan.goods = true;
  shop(o, { fr: f, plan, yb, yt: y1 - 0.1, d: 0.06, lod, room: 0, wall, clear: P.clear[FE]!, goods: true });
}

// ---------------------------------------------------------------- Diğer camiler: parametrik
export function camii(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, r = new Rng(strHash(P.b.id)), y = P.y0, bot = Math.min(...P.ground) - 0.6, area = Math.abs(ringArea(P.p)), E = edgesOf(P), big = E.reduce((a, f) => (f.len > a.len ? f : a), E[0]!), h = Math.max(5.5, Math.min(8, P.b.h * 0.8)), yT = y + h;
  const wall: RGB = r.chance(0.45) ? [232, 226, 212] : mixc(hex(P.b.wc), [236, 230, 218], 0.55), s: Surf = { layer: r.chance(0.4) ? 'ASHLAR' : 'PLASTER', col: wall }, tr: Surf = { layer: 'PLASTER', col: scale(wall, 0.84) }, wt: RGB = [240, 238, 232];
  const lc = r.pick<RGB>([[150, 162, 170], [120, 150, 150], [162, 166, 168]]), fe = P.b.front[0] ?? 0;
  E.forEach((f, i) => {
    if (f.len < 0.05) return; f.rect(g, 0, f.len, bot, yT, 0, s, [0.6, 0.6, 1, 1]); f.box(g, -0.1, f.len + 0.1, yT - 0.3, yT + 0.05, 0, 0.22, tr); if (lod === 2 || P.blocked[i] || f.len < 2.4) return;
    f.box(g, 0, f.len, bot, y + 0.5, 0, 0.06, { ...tr, ao: 0.8 }, 'lr');
    const n = Math.max(1, Math.floor(f.len / 3)), w = f.len / n, dr = fe === i ? n >> 1 : -1;
    for (let k = 0; k < n; k++) { const u = (k + 0.5) * w; if (k === dr) archWin(o, f, u, 1.6, y + 0.05, y + 2.2, 0, lod, { layer: 'DOOR', variant: 0, arch: 'sivri', border: scale(wall, 0.9), bw: 0.3, lit: 0.1 }); else archWin(o, f, u, 1.15, y + 1.1, y + 2.6, 0, lod, { layer: 'WIN_ARCH', variant: 3, border: wt, bw: 0.14, sill: [220, 216, 208], lit: 0.3 }); if (h > 5.8) archWin(o, f, u, 0.9, y + 3.9, y + 4.6, 0, lod, { layer: 'WIN_ARCH', variant: 0, border: wt, bw: 0.12, lit: 0.4 }); }
  });
  const rot = Math.atan2(-big.tz, big.tx); let ap = 1e9; E.forEach((f) => { ap = Math.min(ap, Math.abs((P.cx - f.ox) * f.tz - (P.cz - f.oz) * f.tx)); }); // merkezden en yakın duvara
  if (area > 110 && ap > 3.2) {
    const T = tris(P.p); flatPoly(g, T.pts, T.t, yT, { layer: 'LEAD', col: [168, 178, 184] }); const R = Math.min(ap - 0.7, 8), dh = 1.3 + R * 0.1, cn: RGB = [214, 212, 206];
    drum(o, P.cx, yT, yT + dh, P.cz, R * 1.04, 8, s, lod, { layer: 'WIN_ARCH', variant: 3, border: wt, bw: 0.1, w: 0.7, h: 1.1, lit: 0.3 }, cn, rot + Math.PI / 8); dome(g, P.cx, yT + dh + 0.05, P.cz, R, R * 0.8, lod, lc, 1.5);
    if (R > 4.5) for (let i = 0; i < P.n; i++) { const a = E[i]!, b = E[(i + P.n - 1) % P.n]!; if (a.len < 7 || b.len < 7 || Math.abs(a.tx * b.tx + a.tz * b.tz) > 0.3) continue; const q = 1.7, X = a.ox + (a.tx - b.tx) * q, Z = a.oz + (a.tz - b.tz) * q; drum(o, X, yT, yT + 0.7, Z, 1.35, 8, s, 2, undefined, cn, rot + Math.PI / 8); dome(g, X, yT + 0.72, Z, 1.27, 1.1, Math.max(1, lod), lc, 0.7); }
  } else { const q = roofShape(P.p, P.blocked, 0.7, 10, false); slopedRoof(o, q, yT, 0.42, { layer: 'TILE', col: [196, 104, 74] }, s, lod, [170, 96, 70]); if (lod < 2) eaves(o, q.ring, yT, 0.16, [232, 228, 220], [214, 204, 190]); alem(g, P.cx, yT + q.sk.maxT * 0.42 - 0.1, P.cz, 1.1); }
  // minare: kapı yüzünün ucunda, duvarın içinden yükselir
  const f = E[fe]!, H = area > 260 ? r.range(27, 33) : area > 110 ? r.range(20, 25) : r.range(14, 18), mr = area > 110 ? 0.95 : 0.72, u = r.chance(0.5) ? mr * 1.25 : f.len - mr * 1.25, m = f.p(u, 0, -mr * 1.25), two = H > 28 && r.chance(0.5);
  minaret(o, m[0], m[2], y, { r: mr, base: mr * 2.5, baseTop: yT + 0.4, shaftTop: y + H * 0.84, balcony: two ? [y + H * 0.52, y + H * 0.71] : [y + H * 0.7], cone: y + H, s: { layer: 'ASHLAR', col: r.chance(0.6) ? [236, 230, 216] : [226, 200, 160] }, coneCol: scale(lc, 0.7), sq: Frame.at(m[0], m[2], f.tx, f.tz), lod });
  // avlu: önü açıksa ve yola taşmıyorsa alçak duvar, parmaklık, kapı boşluğu
  const D = 5.2; let free = P.clear[fe]! >= 8.9 && f.len > 7; for (let a = 0; a <= f.len && free; a += 1.5) for (const d of [1.5, 3.5, D + 0.6]) { const p = f.p(a, 0, d); if (c.onRoad(p[0], p[2])) free = false; }
  if (!free) return;
  const wl: Surf = { layer: 'PLASTER', col: [226, 220, 206] }, mid = f.len / 2, seg = (a: V3, b: V3) => { const k = Frame.edge(a[0], a[2], b[0], b[2]), yy = c.hAt((a[0] + b[0]) / 2, (a[2] + b[2]) / 2); k.box(g, 0, k.len, yy - 0.7, yy + 0.75, -0.1, 0.1, wl, 'B'); k.box(g, -0.04, k.len + 0.04, yy + 0.75, yy + 0.83, -0.15, 0.15, col([190, 184, 172]), 'B'); if (lod < 2) k.pic(o.cut, 0, k.len, yy + 0.83, yy + 1.4, 0, { layer: 'RAIL', mode: MODE.SUBREP, variant: 0, col: IRON }, Math.max(1, Math.round(k.len))); c.solidRing(xz(k.p(0, 0, -0.15), k.p(0, 0, 0.15), k.p(k.len, 0, 0.15), k.p(k.len, 0, -0.15))); };
  seg(f.p(0.1, 0, 0), f.p(0.1, 0, D)); seg(f.p(0.1, 0, D), f.p(mid - 1.4, 0, D)); seg(f.p(mid + 1.4, 0, D), f.p(f.len - 0.1, 0, D)); seg(f.p(f.len - 0.1, 0, D), f.p(f.len - 0.1, 0, 0));
}

/** Yapı kimliği → model. `w` = OSM way. */
export const LANDMARKS: Record<string, (c: Ctx) => void> = {
  w1233285104: carsiCamii,
  w1323974911: belediye,
  w1323975883: kaymakamlik,
  w1323975031: avm,
  w114125782: pazar,
  w1323975170: isMerkezi,
  w1323975566: eselekli,
};
