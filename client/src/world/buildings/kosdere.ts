// Köşdere Otel (Street View Ağustos 2024, data/ref/kosdere): zemin + 5 kat, gri-beyaz oluklu cephe, fıstık yeşili balkon kuleleri, kiremit kırma çatı;
// önünde yeşil alçak kütle, giriş saçağı ve bordo tenteli teras. Yol ağzının karşı yanında mavi levhalı sütun ve kahverengi durak.
// Servi perdesi places.ts PLACED_TREES içinde. Doğu ve güney yüzünün fotoğrafı yok: orada yalnız sade pencere var.
import { cali } from './evler';
import { flatPoly, Frame, lathe, type Surf, type V3 } from './geo';
import { col } from './kit';
import { board, edgesOf, ring as circle, xz, type Ctx } from './landmarks';
import { bar, botOf, flag, grid, sign, vitrin } from './landmarks2';
import { MODE } from './layers';
import type { RGB } from './rng';
import { eaves, slopedRoof, tris } from './roof';
import { klima } from './sira';
import { roofShape } from './skeleton';
import { FONT, putText } from './text';

const YESIL: RGB = [142, 145, 88], ACIK: RGB = [166, 169, 116], KAHVE: RGB = [84, 68, 58], SOVE: RGB = [112, 104, 96], BEYAZ: RGB = [246, 246, 242], MAVI: RGB = [44, 92, 206];
const duvar: Surf = { layer: 'SIDING', col: [204, 204, 198] }, yesil: Surf = { layer: 'PLASTER', col: YESIL }, acik: Surf = { layer: 'PLASTER', col: ACIK };
const ZK = 3.9, KH = 2.95, KAT = 5, SACAK = 0.9, EGIM = 0.3;

/** Balkon kulesi: her katta yan yana iki gömme balkon, korkulukları yamuk gibi dışarı kırılır. */
function kule(c: Ctx, f: Frame, a: number, b: number, y: number): void {
  const g = c.o.solid, R = 1.35, q = f.p(0, 0, -R), F = Frame.at(q[0], q[2], f.tx, f.tz), H = KAT * KH, m = (a + b) / 2, yari: [number, number][] = [[a, m], [m, b]];
  grid(c, F, a, b, y, KH, KAT, { bay: (b - a) / 4, w: 0.95, h: 1.7, sill: 0.35, win: 'WIN_PVC', wall: yesil, seed: Math.round(a * 7) });
  for (const [u, w] of [[a, 0.14], [m, 0.1], [b, 0.14]] as const) f.box(g, u - w, u + w, y, y + H, -R, 0.06, yesil, '');
  for (let i = 0; i < KAT; i++) {
    const yb = y + i * KH, s = i % 2 ? acik : yesil; f.box(g, a, b, yb - 0.14, yb + 0.06, -R, 0.05, yesil, '');
    for (const [u0, u1] of yari) {
      const k = Math.min(0.7, (u1 - u0) * 0.24), P: [number, number][] = [[u0, 0.04], [u0 + k, 0.62], [u1 - k, 0.62], [u1, 0.04]], W = P.map(([u, d]) => f.p(u, 0, d));
      for (let n = 0; n < 3; n++) { const e = Frame.edge(W[n]![0], W[n]![2], W[n + 1]![0], W[n + 1]![2]); e.box(g, 0, e.len, yb - 0.2, yb + 1.02, -0.1, 0, s, 'B'); }
      const T = xz(...W); flatPoly(g, T, [[0, 1, 2], [0, 2, 3]], yb - 0.19, { ...yesil, ao: 0.6 }, false); flatPoly(g, T, [[0, 1, 2], [0, 2, 3]], yb + 0.05, col([176, 172, 164]));
      if (c.lod < 2) klima(c, F, (u0 + u1) / 2, yb + 2.05);
    }
  }
  f.box(g, a - 0.14, b + 0.14, y + H - 0.3, y + H, -R, 0.06, yesil, '');
}
/** Kulelerin üstündeki küçük alınlık: önde üçgen, arkası ana çatıya saplanır. */
function alinlik(c: Ctx, f: Frame, u: number, w: number, h: number, y: number, tile: Surf): void {
  const g = c.o.solid, d = SACAK + 0.06, A = f.p(u - w / 2, y - 0.05, d), B = f.p(u + w / 2, y - 0.05, d), T = f.p(u, y + h, d), Z = f.p(u, y + h, SACAK - h / EGIM), k = 0.4;
  g.quad(A, B, T, T, { layer: 'SIDING', col: [206, 204, 198] }, [0, 0, w * k, 0, (w / 2) * k, h * k, (w / 2) * k, h * k]);
  const l = Math.hypot(w / 2, h) * k, t = (h / EGIM) * k; g.quad(A, T, Z, Z, tile, [0, 0, 0, l, t, l, t, l]); g.quad(B, Z, T, T, tile, [0, 0, t, l, 0, l, 0, l]);
  if (c.lod < 2) for (const [p, q] of [[A, T], [T, B]] as [V3, V3][]) bar(c, p, q, 0.1, col(KAHVE));
}
/** Güneş ışınlı mavi levha, beyaz çerçeveli. */
function levha(c: Ctx, x: number, z: number, y: number): void {
  const g = c.o.solid; lathe(g, x, z, [[0.36, y - 0.4], [0.3, y + 6.6]], c.lod ? 8 : 14, col([232, 234, 234])); c.solidRing(circle(x, z, 0.4, 8));
  for (const [tx, tz, arka] of [[0.677, 0.736, 0], [-0.677, -0.736, 1]] as const) {
    const f = Frame.at(x, z, tx, tz); if (!arka) f.box(g, -2.3, 2.3, y + 6.2, y + 9.1, -0.17, 0.17, board([240, 242, 244]), 'B'); f.rect(g, -2.12, 2.12, y + 6.38, y + 8.92, 0.18, board(MAVI)); if (c.lod === 2) continue;
    for (let i = 0; i < 9; i++) { const a = (Math.PI * (i + 0.5)) / 9, C = Math.cos(a), S = Math.sin(a), p = (r: number, w: number): V3 => f.p(C * r - S * w, y + 7.98 + S * r + C * w, 0.19), r1 = i % 2 ? 0.62 : 0.76; g.quad(p(0.4, -0.045), p(r1, 0), p(r1, 0), p(0.4, 0.045), board(BEYAZ)); }
    for (let i = 0; i < 6; i++) { const a = (Math.PI * i) / 6, b = (Math.PI * (i + 1)) / 6, p = (t: number): V3 => f.p(Math.cos(t) * 0.3, y + 7.98 + Math.sin(t) * 0.3, 0.19); g.quad(f.p(0, y + 7.98, 0.19), p(a), p(b), p(b), board([252, 196, 60])); }
    putText(c.o.text, f, 'KÖŞDERE', 0, y + 7.2, 0.56, 3.7, 0.2, { font: FONT.serif, col: BEYAZ, lit: 0.01 }); putText(c.o.text, f, 'OTEL BİGA', 0, y + 6.66, 0.27, 2.4, 0.2, { font: FONT.kalin, col: BEYAZ, lit: 0.01 });
  }
}
/** Yol kenarındaki kahverengi küçük durak: üç yanı kapalı, içinde bank. */
function durak(c: Ctx, x: number, z: number): void {
  const y = c.hAt(x, z), g = c.o.solid, f = Frame.at(x, z, -0.736, 0.677), s: Surf = { layer: 'PLASTER', col: [136, 104, 82] };
  f.box(g, -1.6, 1.6, y - 0.4, y + 2.4, -1.7, -1.56, s, 'B'); for (const u of [-1.6, 1.46]) f.box(g, u, u + 0.14, y - 0.4, y + 2.4, -1.56, -0.1, s, 'B'); f.box(g, -1.85, 1.85, y + 2.4, y + 2.62, -1.95, 0.2, col([98, 76, 62]), '');
  f.box(g, -1.3, 1.3, y + 0.4, y + 0.48, -1.5, -1.05, { layer: 'WOOD', col: [120, 84, 58] }, ''); for (const u of [-1.1, 1]) f.box(g, u, u + 0.1, y - 0.1, y + 0.4, -1.45, -1.1, col(KAHVE), '');
  if (c.lod < 2) sign(c, f, 'KÖŞDERE', 0, y + 2.43, 0.15, 1.4, 0.22, [240, 230, 210]);
  c.solidRing(xz(f.p(-1.6, 0, -1.7), f.p(1.6, 0, -1.7), f.p(1.6, 0, -1.5), f.p(-1.6, 0, -1.5))); for (const u of [-1.6, 1.46]) c.solidRing(xz(f.p(u, 0, -1.6), f.p(u + 0.14, 0, -1.6), f.p(u + 0.14, 0, -0.1), f.p(u, 0, -0.1)));
}
function otel(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0 + 0.1, bot = botOf(P), E = edgesOf(P), yon = (nx: number, nz: number) => E.reduce((a, e) => (-e.tz * nx + e.tx * nz > -a.tz * nx + a.tx * nz ? e : a)), A = yon(-0.772, 0.636), K = yon(-0.636, -0.772), W = A.len, L = K.len, y1 = y + ZK, ye = y1 + KAT * KH;
  const pen = { w: 1.05, h: 1.35, sill: 0.95, win: 'WIN_PVC' as const, wall: duvar, frame: SOVE };
  for (const e of E) e.rect(g, 0, e.len, bot, y1, 0, yesil);
  // giriş yüzü: ortada geniş kule, iki yanında ikişer pencere
  const a = W / 2 - 3.95, b = W / 2 + 3.95;
  for (const [u0, u1, s] of [[0, a, 1], [b, W, 2]] as const) { const q = grid(c, A, u0, u1, y1, KH, KAT, { ...pen, bay: (u1 - u0) / 2, seed: s }); if (lod < 2) for (let i = 0; i < KAT; i++) for (let k = 0; k < q.n; k++) if ((i + k * 2 + s) % 4) klima(c, A, u0 + (k + 0.5) * q.s + (s === 1 ? -0.25 : 0.25), y1 + i * KH + 0.12); }
  kule(c, A, a, b, y1);
  // caddeye bakan uzun yüz: iki dar kule, aralarında iki sıra pencere, uçlar sağır
  const k0 = L * 0.2, k1 = L * 0.41, k2 = L * 0.53, k3 = L * 0.74; for (const [u0, u1] of [[0, k0], [k3, L]] as const) K.rect(g, u0, u1, y1, ye, 0, duvar);
  grid(c, K, k1, k2, y1, KH, KAT, { ...pen, bay: (k2 - k1) / 2, seed: 5 }); kule(c, K, k0, k1, y1); kule(c, K, k2, k3, y1);
  for (const e of E) if (e !== A && e !== K) grid(c, e, 0, e.len, y1, KH, KAT, { ...pen, bay: 3.4, seed: 9 });
  // çatı: geniş saçak, altında payandalar, kulelerin üstünde alınlık
  const tile: Surf = { layer: 'TILE', col: [150, 84, 66] }, sh = roofShape(P.p, [], SACAK, 14); slopedRoof(o, sh, ye, EGIM, tile, duvar, lod, [120, 70, 56]);
  if (lod < 2) { eaves(o, sh.ring, ye, 0.24, KAHVE, [206, 200, 190]); for (const e of E) for (let u = 0.6; u < e.len; u += 2.1) e.box(g, u - 0.07, u + 0.07, ye - 0.55, ye - 0.02, 0, 0.7, col(KAHVE), ''); }
  alinlik(c, A, W / 2, 9.4, 1.5, ye, tile); alinlik(c, K, (k0 + k1) / 2, 7.6, 1.2, ye, tile); alinlik(c, K, (k2 + k3) / 2, 7.6, 1.2, ye, tile);
  // öndeki alçak kütle: üstü açık bantlı, caddeye doğru üç metre taşar
  const D = 4.2, U0 = -3, U1 = W + 0.8, bant: Surf = { layer: 'PLASTER', col: [226, 226, 204] };
  for (const [u0, u1, d0, d1] of [[U0, U1, 0, D], [U0, 0, -6, 0]] as const) { A.box(g, u0, u1, bot, y + 3.4, d0, d1, yesil, 'uB'); A.box(g, u0 - 0.06, u1 + 0.06, y + 3.4, y + 3.95, d0, d1 + 0.06, bant, 'B'); c.solidRing(xz(A.p(u0, 0, d0), A.p(u1, 0, d0), A.p(u1, 0, d1), A.p(u0, 0, d1))); }
  const m = W / 2 - 2.3; vitrin(c, A, m - 1.75, m + 1.75, y + 0.05, y + 2.7, D + 0.05, 'S_OFFICE', [104, 92, 60], 4);
  A.box(g, m - 2.5, m + 2.5, y + 2.85, y + 4.3, D, D + 2, { layer: 'SIDING', col: [228, 226, 218] }, ''); A.box(g, m - 2.3, m + 2.3, y - 0.5, y + 0.06, D, D + 2.2, { layer: 'MARBLE', col: [198, 190, 178] }, 'u');
  // teras: bordo tente, önünde yuvarlak çalılar
  const t0 = m + 2.9, t1 = U1 - 0.2, te: Surf = { layer: 'MEMBRANE', col: [122, 40, 48] }, q = (u: number, yy: number, d: number): V3 => A.p(u, yy, d), Y1 = y + 3.25, Y0 = y + 2.4, D1 = D + 3.1;
  g.quad(q(t0, Y0, D1), q(t1, Y0, D1), q(t1, Y1, D + 0.02), q(t0, Y1, D + 0.02), te); g.quad(q(t1, Y0 - 0.02, D1), q(t0, Y0 - 0.02, D1), q(t0, Y1 - 0.02, D + 0.02), q(t1, Y1 - 0.02, D + 0.02), { ...te, ao: 0.6 }); A.box(g, t0, t1, Y0 - 0.28, Y0, D1 - 0.02, D1, te, 'B');
  for (const u of [t0, t1]) { const p = [q(u, Y0, D1), q(u, Y1, D + 0.02), q(u, Y0, D + 0.02)] as const; g.quad(p[0], p[1], p[2], p[2], te); g.quad(p[1], p[0], p[2], p[2], te); }
  for (const u of [t0 + 0.1, (t0 + t1) / 2, t1 - 0.1]) { const p = A.p(u, 0, D1 - 0.1); A.box(g, u - 0.04, u + 0.04, c.hAt(p[0], p[2]) - 0.2, Y0, D1 - 0.14, D1 - 0.06, col([214, 212, 206]), ''); c.solidRing(circle(p[0], p[2], 0.08, 5)); }
  if (lod < 2) {
    for (let k = 0; k < 3; k++) { const u = t0 + ((t1 - t0) * (k + 0.5)) / 3; A.pic(g, u - 0.75, u + 0.75, y + 0.95, y + 2.3, D + 0.04, { layer: 'WIN_PVC', col: BEYAZ }, 1); }
    sign(c, A, 'OTEL KÖŞDERE', (U0 + m - 2.6) / 2, y + 1.7, 0.66, m - 2.6 - U0 - 0.5, D + 0.12, BEYAZ);
    { const u = -0.1, yy = y + 2.86, p = (i: number): V3 => { const w = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.1 : 0.26; return A.p(u + Math.cos(w) * r, yy + Math.sin(w) * r, D + 0.12); }; for (let i = 0; i < 10; i++) g.quad(A.p(u, yy, D + 0.12), p(i), p(i + 1), p(i + 1), board(BEYAZ)); }
    for (const u of [m - 2.15, m + 2.15]) { A.box(g, u - 0.1, u + 0.1, y + 1.9, y + 2.35, D, D + 0.24, col([34, 32, 30]), ''); A.box(g, u - 0.07, u + 0.07, y + 1.95, y + 2.25, D + 0.02, D + 0.26, { layer: 'WHITE', mode: MODE.SIGN, col: [255, 226, 160], lit: 0.02 }, ''); }
  }
  for (const [u, d, r] of [[m - 3.4, D + 1.1, 0.75], [m - 4.9, D + 1, 0.6], [m - 6.4, D + 1.1, 0.7], [t0 + 0.9, D1 + 0.75, 0.75], [t0 + 2.7, D1 + 0.7, 0.55], [t0 + 4.4, D1 + 0.75, 0.7], [t0 + 6, D1 + 0.7, 0.6]] as const) { const p = A.p(u, 0, d); if (!c.onRoad(p[0], p[2])) cali(c, p[0], p[2], r, r * 1.5); }
  // cadde boyunca servilerin önündeki alçak yeşil çit
  const h = Frame.edge(1160.5, -576.5, 1187.7, -601.5), n = 9, cit = col([30, 74, 58]);
  for (let i = 0; i < n; i++) { const s0 = (h.len * i) / n, s1 = (h.len * (i + 1)) / n, p = h.p(s0, 0, 0), r = h.p(s1, 0, 0), t = Math.max(c.hAt(p[0], p[2]), c.hAt(r[0], r[2])); h.box(g, s0, s1, t - 0.5, t + 0.95, -0.03, 0.03, cit, 'B'); }
  c.solidRing(xz(h.p(0, 0, -0.08), h.p(h.len, 0, -0.08), h.p(h.len, 0, 0.08), h.p(0, 0, 0.08)));
  levha(c, 1150.8, -566.8, c.hAt(1150.8, -566.8)); durak(c, 1146.6, -563); if (!c.onRoad(1192.4, -605.6)) flag(c, 1192.4, -605.6, 11, 0.736, -0.677);
}
/** Terasın yanındaki açık sundurma: yeşil demir çatkı, beyaz örtü. */
function sundurma(c: Ctx): void {
  const g = c.o.solid, E = edgesOf(c.P), y = c.P.y0, T = y + 3, s = col([58, 122, 74]); c.zeminKat([]);
  E.forEach((e) => { e.box(g, 0, e.len, T - 0.16, T, -0.12, 0, s, 'B'); const n = Math.max(1, Math.round(e.len / 4.5)); for (let i = 0; i < n; i++) { const p = e.p((e.len * i) / n, 0, -0.1); lathe(g, p[0], p[2], [[0.06, c.hAt(p[0], p[2]) - 0.2], [0.06, T]], 6, s); c.solidRing(circle(p[0], p[2], 0.09, 5)); } });
  const t = tris(c.P.p), b: Surf = { layer: 'MEMBRANE', col: [236, 235, 228] }; flatPoly(g, t.pts, t.t, T + 0.06, b); flatPoly(g, t.pts, t.t, T + 0.02, { ...b, ao: 0.7 }, false);
}
/** Otelin güneydoğusundaki iri blok: zemin + 5 kat beyaz-soluk yeşil yalı baskı, küçük ferforje balkonlar, geri çekik kiremitli çatı katı, saçakta harfler (D555'ten ve köprüden ilk görülen yapı). */
function blok(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0 + 0.1, bot = botOf(P), E = edgesOf(P), w: Surf = { layer: 'SIDING', col: [220, 228, 212] }, ye = y + ZK + 5 * KH, ak: Surf = { layer: 'PLASTER', col: [240, 241, 236] };
  E.forEach((e, k) => {
    e.rect(g, 0, e.len, bot, y + 0.9, 0, { layer: 'PLASTER', col: [176, 180, 168] }); const kapi = -e.tz * 0.772 + e.tx * -0.636 > 0.9; // köprüye bakan yüz
    grid(c, e, 0, e.len, y + 0.9, ZK - 0.9, 1, { bay: e.len / 7, w: 1.1, h: 1.5, sill: 0.5, win: 'WIN_PVC', wall: w, seed: k + 3 }); const q = grid(c, e, 0, e.len, y + ZK, KH, 5, { bay: e.len / 7, w: 1, h: 1.3, sill: 0.9, win: 'WIN_PVC', wall: w, frame: [236, 238, 232], seed: k + 11 });
    for (const j of [1, 3, 5]) { const u = (j + 0.5) * q.s; for (let i = 0; i < 5; i++) { const v = y + ZK + i * KH; if (lod < 2) e.pic(g, u - 0.5, u + 0.5, v + 0.08, v + 2.2, 0.06, { layer: 'WIN_PVC', col: BEYAZ }, 1); e.box(g, u - 0.95, u + 0.95, v - 0.1, v + 0.04, 0, 0.85, ak, ''); if (lod < 2) for (const [a, b] of [[e.p(u - 0.95, 0, 0), e.p(u - 0.95, 0, 0.82)], [e.p(u - 0.95, 0, 0.82), e.p(u + 0.95, 0, 0.82)], [e.p(u + 0.95, 0, 0.82), e.p(u + 0.95, 0, 0)]] as [V3, V3][]) { const r = Frame.edge(a[0], a[2], b[0], b[2]); r.pic(o.cut, 0, r.len, v + 0.04, v + 0.95, 0, { layer: 'GRILLE', mode: MODE.SUBREP, variant: 3, col: [84, 90, 88] }, Math.max(1, Math.round(r.len))); } } }
    e.box(g, -0.35, e.len + 0.35, ye - 0.12, ye + 0.16, 0, 0.45, ak, ''); e.box(g, 0, e.len, ye + 0.16, ye + 0.95, -0.2, 0, ak, 'B');
    if (kapi) { vitrin(c, e, e.len * 0.42, e.len * 0.58, y + 0.05, y + 2.6, 0.08, 'S_OFFICE', [70, 72, 70], 3); e.box(g, e.len * 0.38, e.len * 0.62, y + 2.7, y + 3, 0, 1.6, ak, ''); if (lod < 2) { sign(c, e, 'KÖŞDERE', e.len * 0.62, ye + 1, 0.95, 8, 0.05, [196, 200, 198]); for (const u of [0.3, 0.34, 0.66]) { const p = e.p(e.len * u, 0, 4.5); if (!c.onRoad(p[0], p[2])) lathe(g, p[0], p[2], [[0.05, c.hAt(p[0], p[2]) - 0.2], [0.03, c.hAt(p[0], p[2]) + 7]], 6, col([232, 234, 234])); } } }
  });
  { const t = tris(P.p); flatPoly(g, t.pts, t.t, ye + 0.16, { layer: 'FLAT', col: [186, 182, 172] }); }
  // çatı katı: iki metre geri çekik, kiremit kırma çatılı
  const cx = P.cx, cz = P.cz, ic = P.p.map((v, i) => { const m = i % 2 ? cz : cx; return m + (v - m) * 0.8; }), n = ic.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n, e = Frame.edge(ic[i * 2]!, ic[i * 2 + 1]!, ic[j * 2]!, ic[j * 2 + 1]!); grid(c, e, 0, e.len, ye + 0.16, 2.5, 1, { bay: 2.8, w: 1.4, h: 1.5, sill: 0.6, win: 'WIN_PVC', wall: w, seed: i + 21 }); }
  const sh = roofShape(ic, [], 0.7, 12); slopedRoof(o, sh, ye + 2.66, 0.3, { layer: 'TILE', col: [172, 96, 72] }, w, lod, [140, 80, 62]); if (lod < 2) eaves(o, sh.ring, ye + 2.66, 0.2, [236, 236, 230], [214, 212, 204]);
}
export const KOSDERE: Record<string, (c: Ctx) => void> = { e71: otel, e74: blok, mf5d4e9e012: sundurma };
