// Şehitlik mahallesi (docs/gezi/sehitlik-mahallesi.md): çadırlı sosyal tesis ve kafeteryası, tuğla Ulu Cami ile setli avlusu, yanındaki eski mezarlık, Teşvikiye Camii.
// Yerler ve yürünen yükseklikler ../sehitlikmah.ts'te. Mezar taşlarında yazı yok; Teşvikiye'nin adı yalnız haritada (levhası okunmadı).
import { FACILITY_TREES, HAZIRE, HAZIRE_STONES, PITCH, STAND, STANDS, TENT, ULU_STEPS, ULU_TERRACE, uluFloor, YARD, yardLevel, yardY } from '../sehitlikmah';
import { cift, im, kati, tel, yaz } from './adapark';
import { eksen, xy, type P2 } from './dogankent';
import { boyCam, cati, korkuluk, pen, siva } from './evler';
import { flatPoly, Frame, lathe, type Surf, type V3 } from './geo';
import { archWin, col, dome, minaret } from './kit';
import { board, ring, TAU, type Ctx } from './landmarks';
import { bar, flag } from './landmarks2';
import type { RGB } from './rng';
import { tris } from './roof';

const KIRMIZI: RGB = [204, 40, 48], BEYAZ: RGB = [242, 241, 236], DEMIR: RGB = [32, 32, 34], BETON: Surf = { layer: 'PLASTER', col: [188, 184, 174] }, TAS: Surf = { layer: 'RUBBLE', col: [196, 180, 152] }, AK: Surf = { layer: 'PLASTER', col: [236, 235, 230] };
type Yuzler = [Frame, Frame, Frame, Frame];
/** Köşelerden dört yüz: batı, güney, doğu, kuzey; hepsi dışa bakar. */
const dortYuz = (nw: P2, ne: P2, se: P2, sw: P2): Yuzler => [eksen(nw, sw), eksen(sw, se), eksen(se, ne), eksen(ne, nw)];

// ---------------------------------------------------------------- Yokuşa uyan duvar
/** a'dan b'ye, üstü yerle birlikte eğimli duvar; `ust` verilirse tepesinde ayrı renkte bir sıra. İki yüzü de görünür. */
function egimli(c: Ctx, a: P2, b: P2, h: number, t: number, s: Surf, ust?: { h: number; s: Surf }): void {
  const f = eksen(a, b), n = Math.max(1, Math.round(f.len / (c.lod === 2 ? 6 : 2.5))), w = f.len / n, g = c.o.solid, y = (u: number): number => c.hAt(...xy(f, u, 0));
  for (let i = 0; i < n; i++) {
    const u0 = i * w, u1 = u0 + w, y0 = y(u0), y1 = y(u1), H = h + (ust?.h ?? 0), k = 1 / 3.2, yuz = (d: number, lo0: number, lo1: number, hi0: number, hi1: number, q: Surf): void => { const P = [f.p(u0, lo0, d), f.p(u1, lo1, d), f.p(u1, hi1, d), f.p(u0, hi0, d)] as const, uv = [u0 * k, lo0 * k, u1 * k, lo1 * k, u1 * k, hi1 * k, u0 * k, hi0 * k]; if (d > 0) g.quad(P[0], P[1], P[2], P[3], q, uv); else g.quad(P[1], P[0], P[3], P[2], q, [uv[2]!, uv[3]!, uv[0]!, uv[1]!, uv[6]!, uv[7]!, uv[4]!, uv[5]!]); };
    for (const d of [t, -t]) { yuz(d, y0 - 0.7, y1 - 0.7, y0 + h, y1 + h, s); if (ust) yuz(d, y0 + h, y1 + h, y0 + H, y1 + H, ust.s); }
    g.quad(f.p(u0, y0 + H, t), f.p(u1, y1 + H, t), f.p(u1, y1 + H, -t), f.p(u0, y0 + H, -t), s); kati(c, f, u0, u1, -t, t, Math.min(y0, y1) - 1, Math.max(y0, y1) + H);
  }
  for (const u of [0, f.len]) { const p = f.p(u, 0, 0), q = y(u), e = Frame.at(p[0], p[2], f.tx, f.tz); e.box(g, -0.17, 0.17, q - 0.7, q + h + (ust?.h ?? 0) + 0.06, -0.17, 0.17, s, 'uB'); }
}

// ---------------------------------------------------------------- Eski mezarlık
const YESIL: Surf = { layer: 'PLASTER', col: [92, 146, 114] };
/** Eğik duran, yazısız eski taşlar: yuvarlak tepeli, sivri tepeli ve ince dikme. */
function eskiTaslar(c: Ctx): void {
  const g = c.o.solid; for (const [x, z, yaw, yana, one, h, tip] of HAZIRE_STONES) {
    const f = Frame.at(x, z, Math.cos(yaw), Math.sin(yaw)), y = c.hAt(x, z), w = tip === 2 ? 0.13 : 0.2 + h * 0.06, t = tip === 2 ? 0.1 : 0.05, ton = 0.86 + ((Math.abs(Math.round(x * 13 + z * 7)) % 10) / 10) * 0.16, s: Surf = { layer: 'MARBLE', col: [Math.round(214 * ton), Math.round(212 * ton), Math.round(200 * ton)] };
    const P = (u: number, v: number, d: number): V3 => f.p(u + yana * v, y - 0.12 + v, d + one * v), O: [number, number][] = tip === 1 ? [[-w, 0], [w, 0], [w, h * 0.78], [0, h + 0.1], [-w, h * 0.78]] : c.lod ? [[-w, 0], [w, 0], [w, h], [-w, h]] : [[-w, 0], [w, 0], [w, h * 0.84], [w * 0.62, h * 0.97], [0, h * 1.02], [-w * 0.62, h * 0.97], [-w, h * 0.84]];
    for (let i = 1; i + 1 < O.length; i++) { const [a, b, e] = [O[0]!, O[i]!, O[i + 1]!]; g.quad(P(a[0], a[1], t), P(b[0], b[1], t), P(e[0], e[1], t), P(e[0], e[1], t), s); g.quad(P(b[0], b[1], -t), P(a[0], a[1], -t), P(e[0], e[1], -t), P(e[0], e[1], -t), s); }
    if (c.lod < 2) for (let i = 1; i < O.length; i++) { const a = O[i]!, b = O[(i + 1) % O.length]!; g.quad(P(a[0], a[1], t), P(a[0], a[1], -t), P(b[0], b[1], -t), P(b[0], b[1], t), s); }
  }
}
function hazire(c: Ctx): void {
  const n = HAZIRE.length / 2, v = (i: number): P2 => [HAZIRE[(i % n) * 2]!, HAZIRE[(i % n) * 2 + 1]!]; for (let i = 0; i < n; i++) egimli(c, v(i), v(i + 1), 1.35, 0.11, YESIL, { h: 0.42, s: { layer: 'PERF', col: [74, 124, 96] } });
  eskiTaslar(c);
  // küçük beyaz yapı, beton set üstünde
  const p = c.P.p, k = (i: number): P2 => [p[i * 2]!, p[i * 2 + 1]!], y = Math.max(...c.P.ground) + 0.35, lo = Math.min(...c.P.ground) - 0.6; for (let i = 0; i < c.P.n; i++) { const f = eksen(k(i), k((i + 1) % c.P.n)); f.box(c.o.solid, -0.5, f.len + 0.5, lo, y, 0, 0.5, BETON, 'u'); f.rect(c.o.solid, 0, f.len, y, y + 2.7, 0, AK); f.box(c.o.solid, -0.2, f.len + 0.2, y + 2.7, y + 2.86, -0.1, 0.2, BETON, ''); }
  const T = tris(p); flatPoly(c.o.solid, T.pts, T.t, y + 2.84, { layer: 'FLAT', col: [150, 150, 146] }); for (let i = 0; i < c.P.n; i++) kati(c, eksen(k(i), k((i + 1) % c.P.n)), -0.5, eksen(k(i), k((i + 1) % c.P.n)).len + 0.5, 0, 0.5, lo, y);
}

// ---------------------------------------------------------------- Ulu Cami
const TUGLA: Surf = { layer: 'BRICK', col: [152, 110, 94] };
/** Basık kemerli uzun pencere: ahşap doğrama, altı ferforje. */
function uzunPencere(c: Ctx, f: Frame, u: number, y: number, w = 1.15, h = 2.1): void {
  archWin(c.o, f, u, w, y, y + h, 0, c.lod, { layer: 'WIN_ARCH', variant: 1, arch: 'basik', border: [150, 84, 62], borderLayer: 'BRICK', bw: 0.16, depth: 0.05, sill: [188, 176, 156], lit: 0.25 }); if (c.lod) return;
  for (let i = 0; i <= 6; i++) bar({ ...c, lod: 1 } as Ctx, f.p(u - w / 2 + (w * i) / 6, y + 0.02, 0.1), f.p(u - w / 2 + (w * i) / 6, y + h * 0.62, 0.1), 0.012, col(DEMIR)); for (const v of [0.08, h * 0.3, h * 0.6]) bar({ ...c, lod: 1 } as Ctx, f.p(u - w / 2, y + v, 0.1), f.p(u + w / 2, y + v, 0.1), 0.014, col(DEMIR));
}
function uluCami(c: Ctx): void {
  const { o, lod } = c, g = o.solid, y = uluFloor(c.hAt), lo = Math.min(...c.P.ground) - 0.8, H = 5.7, Y = dortYuz([-326.7, 4.3], [-314.3, 2.3], [-308.2, 24.7], [-321.4, 27.2]), [B, G, D, K] = Y;
  for (const f of Y) { f.rect(g, 0, f.len, lo, y + 1.05, 0, TAS); f.rect(g, 0, f.len, y + 1.05, y + H, 0, TUGLA); if (lod < 2) f.box(g, 0, f.len, y + 1.02, y + 1.1, 0, 0.05, { layer: 'PLASTER', col: [196, 184, 160] }, 'lr'); }
  cati(c, Y, y + H, { egim: 0.44, sacak: 0.95, renk: [186, 102, 76], duvar: TUGLA, alin: [74, 56, 44], alt: [112, 84, 62], tmax: 14 }); c.zeminKat(Y.flatMap((e) => [e.ox, e.oz]));
  // batı yüzü: sokağa bakan sıra pencereler, üstte küçük kareler
  for (let i = 0; i < 7; i++) uzunPencere(c, B, 2.4 + i * 3.1, y + 0.95); if (lod < 2) for (let i = 0; i < 6; i++) pen(c, B, 4 + i * 3.1, 0.55, y + 4.3, 0.55, { dog: 'kahve' });
  for (const u of [2.6, 6.4, 10.4]) uzunPencere(c, G, u, y + 1.2); for (let i = 0; i < 4; i++) uzunPencere(c, D, 2.6 + i * 3.2, y + 1.15); if (lod < 2) pen(c, D, D.len - 3.4, 0.6, y + 4.4, 0.6, { dog: 'kahve' });
  // kuzey yüzü: batı ucunda ahşap sundurmanın altında kapı; doğuda okunmayan kırmızı beyaz levha
  { const u = K.len - 2.6; archWin(o, K, u, 1.5, y + 0.02, y + 2.1, 0, lod, { layer: 'DOOR', variant: 0, arch: 'basik', border: [150, 84, 62], borderLayer: 'BRICK', bw: 0.2, lit: 0.06 }); const ah: Surf = { layer: 'WOOD', col: [96, 70, 52] }, P = (a: number, h: number, d: number): V3 => K.p(a, h, d); cift(c, P(u - 2, y + 2.75, 1.9), P(u + 2, y + 2.75, 1.9), P(u + 2, y + 3.45, 0), P(u - 2, y + 3.45, 0), { layer: 'TILE', col: [176, 98, 74] }, ah); for (const a of [u - 1.85, u + 1.85]) bar(c, P(a, y + 1.9, 0.05), P(a, y + 2.76, 1.75), 0.05, ah); }
  if (lod < 2) { pen(c, K, 3.2, 0.6, y + 4.3, 0.6, { dog: 'kahve' }); D.box(g, D.len - 5.2, D.len - 3.4, y + 1.75, y + 2.2, 0, 0.04, board(KIRMIZI), ''); D.rect(g, D.len - 5.2, D.len - 3.4, y + 1.75, y + 1.9, 0.045, board(BEYAZ)); }
  // minare: doğu duvarının önünde, taş, kalın, tek şerefeli
  { const m = D.p(D.len - 7.8, 0, 1.15); minaret(o, m[0], m[2], y, { r: 0.98, base: 2.3, baseTop: y + 1.7, shaftTop: y + 17.6, balcony: [y + 13], cone: y + 22, s: { layer: 'ASHLAR', col: [220, 206, 178] }, coneCol: [112, 118, 120], sq: Frame.at(m[0], m[2], D.tx, D.tz), lod }); c.solidRing(ring(m[0], m[2], 1.62, 4, Math.atan2(-D.tz, D.tx) + Math.PI / 4)); }
  avlu(c, y); basamaklar(c, y);
  // şadırvan: çokgen, geniş ahşap saçaklı, ortası mermer
  { const [x, z] = [-309, 5.9], ah: Surf = { layer: 'WOOD', col: [104, 72, 52] }, A = { flat: true, a0: TAU / 16, a1: TAU + TAU / 16 }; lathe(g, x, z, [[0.95, y], [0.95, y + 1.05], [0.7, y + 1.12], [0.62, y + 1.7], [0.05, y + 1.8]], 8, { layer: 'MARBLE', col: [222, 218, 208] }, A); c.solidRing(ring(x, z, 1.05, 8), y - 4, y + 1.8); lathe(g, x, z, [[2.55, y + 2.35], [0.004, y + 3.3]], 8, { layer: 'TILE', col: [150, 92, 70] }, A); lathe(g, x, z, [[0.004, y + 2.85], [2.55, y + 2.35]], 8, ah, A); lathe(g, x, z, [[2.55, y + 2.24], [2.57, y + 2.38]], 8, ah, A); for (const p of [0, 2, 4, 6]) { const a = (p / 8) * TAU + TAU / 16, X = x + Math.cos(a) * 1.35, Z = z - Math.sin(a) * 1.35; bar(c, [X, y, Z], [X, y + 2.62, Z], 0.06, ah); } }
}
/** Sokaktan yüksek avlu: taş döşeme, kuzeydoğusu badanalı alt yapı (demir kapı, kemerli pencere), devamı moloz duvar, üstünde beton babalar arasında demir parmaklık. */
function avlu(c: Ctx, y: number): void {
  const { o, lod } = c, g = o.solid, T = tris(ULU_TERRACE), v = (i: number): P2 => [ULU_TERRACE[i * 2]!, ULU_TERRACE[i * 2 + 1]!]; flatPoly(g, T.pts, T.t, y, { layer: 'ASHLAR', col: [182, 176, 162] });
  const duvar = (a: P2, b: P2, s: Surf, bas = 0): Frame => { // a'dan b'ye, dış yüzü sağda; ilk `bas` metre açık (avlunun girişi)
    const f = eksen(a, b), n = Math.max(1, Math.round((f.len - bas) / 2.4)), w = (f.len - bas) / n; for (let i = 0; i < n; i++) { const u0 = bas + i * w, u1 = u0 + w, q = Math.min(c.hAt(...xy(f, u0, 0)), c.hAt(...xy(f, u1, 0))); f.box(g, u0, u1, q - 0.7, y, -0.4, 0, s, 'utB'); f.box(g, u0, u1, y - 0.02, y + 0.14, -0.46, 0.09, BETON, 'B'); f.box(g, u0 - 0.15, u0 + 0.15, y + 0.12, y + 1.15, -0.33, -0.03, BETON, 'uB'); korkuluk(c, f, u0 + 0.18, u1 - 0.18, y + 0.14, -0.18, 'ferforje', DEMIR, 0.95); kati(c, f, u0, u1, -0.4, 0.02, q - 1, y + 1.15); }
    f.box(g, f.len - 0.15, f.len + 0.15, y + 0.12, y + 1.15, -0.33, -0.03, BETON, 'uB'); return f;
  };
  const kose = v(1), E = eksen(v(2), kose), ara: P2 = xy(E, E.len - 7.4, 0); duvar(v(2), ara, TAS); const A = duvar(ara, kose, AK); duvar(kose, [ULU_STEPS.top, 2.2], AK); duvar(v(3), v(2), TAS); duvar(v(4), v(3), TAS);
  if (lod === 2) return; const yer = (u: number): number => c.hAt(...xy(A, u, 0.4)), kapi = 3.1, h = yer(kapi); archWin(o, A, kapi, 1, h, h + 1.65, 0, lod, { layer: 'WHITE', glassCol: [30, 28, 27], border: [206, 204, 198], bw: 0.12, depth: 0.03 }); if (!lod) for (let i = 0; i <= 5; i++) bar({ ...c, lod: 1 } as Ctx, A.p(kapi - 0.45 + i * 0.18, h, 0.06), A.p(kapi - 0.45 + i * 0.18, h + 1.95, 0.06), 0.016, col(DEMIR));
  archWin(o, A, 5.9, 0.85, yer(5.9) + 0.95, yer(5.9) + 1.65, 0, lod, { layer: 'WIN_ARCH', variant: 1, border: [120, 82, 58], bw: 0.09, sill: [170, 164, 152], lit: 0.05 });
}
/** Narlı Sokak yanındaki geniş taş basamaklar: sokaktan batıya, avlunun düzeyine; sokak yanında demir tırabzan. */
function basamaklar(c: Ctx, y: number): void {
  const g = c.o.solid, S = ULU_STEPS, f = Frame.at(S.foot, 1.9, -1, 0), y0 = c.hAt(S.foot, 0.7), n = 14, L = S.foot - S.top, w = L / n, r = (y - y0) / n, tas: Surf = { layer: 'ASHLAR', col: [172, 162, 144] }, d = 2.4, dm = col(DEMIR);
  for (let i = 0; i < n; i++) f.box(g, i * w, (i + 1) * w, y0 - 0.9, y0 + (i + 1) * r, -0.3, d, tas, 'urB');
  const q = [S.top, -0.5, ...S.p.slice(2, 12), S.top, 2.2], T = tris(q); flatPoly(g, T.pts, T.t, y - 0.01, tas); // sahanlık
  for (let i = 0; i < 4; i++) { const a = i * (L / 4), b = a + L / 4, ya = y0 + (a / L) * (y - y0), yb = y0 + (b / L) * (y - y0); bar(c, f.p(a, ya + 0.95, d - 0.06), f.p(b, yb + 0.95, d - 0.06), 0.025, dm); bar(c, f.p(a, ya, d - 0.06), f.p(a, ya + 0.95, d - 0.06), 0.025, dm); kati(c, f, a, b, d - 0.1, d, y0 - 1, yb + 0.95); }
  for (const [a, b] of [[[S.top, -0.5], [-314.4, -0.55]], [[-314.4, -0.55], [-319, 0.15]], [[-319, 0.15], [-326.6, 1.4]]] as const) { const e = eksen(b, a), m = Math.max(1, Math.round(e.len / 1.6)), k = e.len / m; for (let i = 0; i < m; i++) { const [u0, u1] = [i * k, (i + 1) * k], h = Math.min(c.hAt(...xy(e, u0, 0)), c.hAt(...xy(e, u1, 0))); if (y - h < 0.12) continue; e.box(g, u0, u1, h - 0.6, y, -0.3, 0, tas, 'uB'); if (y - h < 0.4) continue; for (const v of [0.5, 0.95]) bar(c, e.p(u0, y + v, -0.08), e.p(u1, y + v, -0.08), 0.022, dm); for (const u of [u0, u1]) bar(c, e.p(u, y, -0.08), e.p(u, y + 0.95, -0.08), 0.025, dm); kati(c, e, u0, u1, -0.14, 0, h - 1, y + 0.95); } }
}

// ---------------------------------------------------------------- Teşvikiye Camii
const FISTIK: RGB = [132, 152, 92], ACIK: RGB = [168, 192, 156];
/** Yarım daire alınlık: beyaz çerçeve, içinde yıldız gibi açılan yeşil ve mavi camlar. */
function yildizli(c: Ctx, f: Frame, u: number, y: number, r: number): void {
  const g = c.o.solid, P = (a: number, q: number, d = 0.05): V3 => f.p(u + Math.cos(a) * q, y + Math.sin(a) * q, d), n = c.lod === 2 ? 6 : 14, kap = (q: number, d: number, s: Surf): void => { for (let i = 0; i < n; i++) g.quad(P(0, 0, d), P((i / n) * Math.PI, q, d), P(((i + 1) / n) * Math.PI, q, d), P(((i + 1) / n) * Math.PI, q, d), s); };
  kap(r + 0.13, 0.03, col(BEYAZ)); kap(r, 0.045, { layer: 'WHITE', col: c.lod === 2 ? [128, 148, 142] : [214, 218, 212] }); if (c.lod === 2) return;
  for (let i = 0; i < 7; i++) { const a = ((i + 0.5) / 7) * Math.PI, e = Math.PI / 15, s: Surf = { layer: 'WHITE', col: i % 2 ? [84, 116, 140] : [98, 134, 104] }; g.quad(P(a, r * 0.14, 0.06), P(a - e, r * 0.5, 0.06), P(a, r * 0.72, 0.06), P(a + e, r * 0.5, 0.06), s); if (i < 6) { const b = a + Math.PI / 14, t: Surf = { layer: 'WHITE', col: i % 2 ? [98, 134, 104] : [84, 116, 140] }; g.quad(P(b, r * 0.56, 0.06), P(b - e * 0.9, r * 0.8, 0.06), P(b, r * 0.94, 0.06), P(b + e * 0.9, r * 0.8, 0.06), t); } }
}
function tesvikiye(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, Y = dortYuz([-343.3, -216.7], [-330.5, -220.8], [-327, -210.7], [-339.8, -206.6]), [B, G, D, K] = Y, y = P.y0 + 0.12, lo = Math.min(...P.ground) - 0.7, H = 7.7, ye = siva(FISTIK), ac = siva(ACIK), kh: RGB = [104, 72, 50];
  for (const f of Y) { f.rect(g, 0, f.len, lo, y + H, 0, AK); f.box(g, 0, f.len, lo, y + 0.75, 0, 0.03, ac, 'lru'); }
  cati(c, Y, y + H, { egim: 0.36, sacak: 0.65, renk: [190, 104, 76], duvar: AK, alin: [206, 188, 170], tmax: 14 }); c.zeminKat(Y.flatMap((e) => [e.ox, e.oz]));
  const uclu = (f: Frame, u: number, w: number, yy: number, h: number): void => { for (let i = 0; i < 3; i++) pen(c, f, u - w / 3 + (i * w) / 3, w / 3 - 0.06, yy, h, { soz: BEYAZ, sw: 0.06 }); };
  // doğu, sokak yüzü (güneyden kuzeye): fıstık yeşili geniş bölme, beyaz bölme, köşede yeşil şerit
  D.box(g, 0.5, 6.5, y + 0.75, y + H, 0, 0.05, ye, 'u'); D.box(g, D.len - 0.55, D.len, y + 0.75, y + H, 0, 0.05, ye, 'u'); { const e = Frame.at(...xy(D, 0, 0.05), D.tx, D.tz); yildizli(c, e, 3.5, y + 5.05, 1.95); uclu(e, 3.5, 3.6, y + 3.25, 1.55); }
  yildizli(c, D, 8.3, y + 5.3, 0.85); pen(c, D, 8.3, 1.6, y + 3.55, 1.45, { soz: BEYAZ }); if (lod < 2) { pen(c, D, 8.3, 1.45, y + 0.95, 1.65, { dog: 'kahve', demir: [150, 120, 84] }); archWin(o, Frame.at(...xy(D, 0, 0.05), D.tx, D.tz), 3.4, 1.9, y + 0.02, y + 2.35, 0, lod, { layer: 'DOOR', variant: 0, arch: 'basik', border: kh, bw: 0.12, lit: 0.06 }); }
  cift(c, D.p(1, y + 2.75, 1.35), D.p(6.2, y + 2.75, 1.35), D.p(6.2, y + 3.12, 0.05), D.p(1, y + 3.12, 0.05), { layer: 'METAL', col: [176, 132, 82] }, siva([150, 120, 84]));
  // öteki yüzler: beyaz üstünde yeşil bantlar, aynı alınlıklar
  for (const [f, n] of [[G, 3], [B, 2], [K, 2]] as const) for (let i = 0; i < n; i++) { const u = (f.len * (i + 0.5)) / n; f.box(g, u - 1.45, u + 1.45, y + 0.75, y + H, 0, 0.04, ye, 'u'); const e = Frame.at(...xy(f, 0, 0.04), f.tx, f.tz); yildizli(c, e, u, y + 5.1, 1.05); pen(c, e, u, 1.9, y + 3.4, 1.45, { soz: BEYAZ }); if (lod < 2) pen(c, e, u, 1.3, y + 1, 1.4, { dog: 'kahve', demir: [150, 120, 84] }); }
  { const [x, z] = [-342.6, -219.2]; minaret(o, x, z, y, { r: 0.76, base: 1.95, baseTop: y + 3.2, shaftTop: y + 18.4, balcony: [y + 11.4, y + 15.2], cone: y + 22, s: { layer: 'PLASTER', col: [243, 243, 239] }, coneCol: [92, 138, 88], sq: Frame.at(x, z, K.tx, K.tz), lod }); c.solidRing(ring(x, z, 1.38, 4, Math.atan2(-K.tz, K.tx) + Math.PI / 4)); }
  // kuzeyindeki alçak ek: beyaz, yeşil etekli, kahverengi pencere
  { const a = K.p(0.2, 0, 0), b = K.p(3.6, 0, 0), e = K.p(3.6, 0, 3), h = K.p(0.2, 0, 3), E: Yuzler = dortYuz([e[0], e[2]], [h[0], h[2]], [a[0], a[2]], [b[0], b[2]]); for (const [i, f] of E.entries()) if (i !== 1) { f.rect(g, 0, f.len, lo, y + 2.6, 0, AK); f.box(g, 0, f.len, lo, y + 0.75, 0, 0.03, ac, 'lru'); } const T = tris(E.flatMap((f) => [f.ox, f.oz])); flatPoly(g, T.pts, T.t, y + 2.62, { layer: 'TILE', col: [180, 104, 80] }); if (lod < 2) { pen(c, E[2]!, 1.5, 0.9, y + 1.15, 1, { dog: 'kahve' }); for (const f of [E[0]!, E[2]!, E[3]!]) f.box(g, -0.15, f.len + 0.15, y + 2.55, y + 2.7, -0.05, 0.2, siva([206, 188, 170]), 'B'); } c.solidRing(E.flatMap((f) => [f.ox, f.oz])); }
  sadirvan(c, -337.4, -230.6);
  // sokak boyunca alçak beyaz duvar, siyah döküm korkuluk; kapısı ekin yanında
  const W: P2[] = [[-331.6, -225.6], [-332, -229.4], [-333.4, -232.2], [-335.6, -234.2], [-340.2, -234.6]]; for (let i = 0; i + 1 < W.length; i++) { const f = eksen(W[i + 1]!, W[i]!), a = c.hAt(...W[i + 1]!), b = c.hAt(...W[i]!), t = Math.max(a, b) + 0.85, l = Math.min(a, b); f.box(g, 0, f.len, l - 0.5, t, -0.11, 0.11, { layer: 'PLASTER', col: [214, 212, 204] }, 'uB'); f.box(g, 0, f.len, t, t + 0.06, -0.16, 0.16, BETON, 'B'); korkuluk(c, f, 0.12, f.len - 0.12, t + 0.06, 0, 'ferforje', DEMIR, 0.72); f.box(g, -0.17, 0.17, l - 0.5, t + 0.85, -0.17, 0.17, AK, 'uB'); kati(c, f, 0, f.len, -0.14, 0.14, l - 1, t + 0.8); }
  { const p = D.p(D.len - 0.3, 0, 0.5); flag(c, p[0], p[2], 6.2, D.tx, D.tz, undefined, 0.6); }
}
/** Kubbeli şadırvan: sekiz krem sütun, kemerler, yeşil silme, dilimli altın bej kubbe, tepesinde hilal. */
function sadirvan(c: Ctx, x: number, z: number): void {
  const { o, lod } = c, g = o.solid, y = Math.max(c.hAt(x - 2, z), c.hAt(x + 2, z), c.hAt(x, z - 2), c.hAt(x, z + 2)) + 0.32, A = { flat: true, a0: TAU / 16, a1: TAU + TAU / 16 }, kr: Surf = { layer: 'PLASTER', col: [232, 222, 196] }, ys = siva([112, 142, 84]), n = lod ? 6 : 10;
  lathe(g, x, z, [[2.45, y - 1.6], [2.45, y], [0.05, y + 0.01]], 8, siva(ACIK), A); lathe(g, x, z, [[0.85, y], [0.85, y + 0.95], [0.6, y + 1.02], [0.55, y + 1.3], [0.05, y + 1.35]], 8, { layer: 'MARBLE', col: [226, 224, 216] }, A); c.solidRing(ring(x, z, 2.35, 8, TAU / 16), y - 2, y + 3.4);
  const R = 2, tepe = y + 2.75; for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU, b = ((i + 1.5) / 8) * TAU, p: P2 = [x + Math.cos(a) * R, z - Math.sin(a) * R], q: P2 = [x + Math.cos(b) * R, z - Math.sin(b) * R]; lathe(g, p[0], p[1], [[0.17, y], [0.13, y + 0.12], [0.12, y + 1.75], [0.18, y + 1.88]], lod ? 6 : 10, kr);
    const f = eksen(p, q), h = f.len / 2, kem = (t: number): [number, number] => [h - Math.cos(t) * (h - 0.14), y + 1.88 + Math.sin(t) * 0.68]; for (let k = 0; k < n; k++) { const [u0, v0] = kem((k / n) * Math.PI), [u1, v1] = kem(((k + 1) / n) * Math.PI); cift(c, f.p(u0, v0, 0), f.p(u1, v1, 0), f.p(u1, tepe, 0), f.p(u0, tepe, 0), kr); }
  }
  lathe(g, x, z, [[2.05, tepe - 0.02], [2.6, tepe], [2.62, tepe + 0.2], [2.2, tepe + 0.28]], 8, ys, A); dome(g, x, tepe + 0.22, z, 2.15, 1.55, lod, [204, 184, 134], 0.95);
}

// ---------------------------------------------------------------- Şehitlik Sosyal Tesisleri
const Yer = (c: Ctx) => (x: number, z: number): number => yardY(x, z, c.hAt);
/** Beton düzlük: sıra sıra dilimler; batı ve kuzeyde yerden yükselir, girişte sokağa iner. */
function duzluk(c: Ctx): void {
  const p = YARD, n = p.length / 2, y = Yer(c), adim = c.lod === 2 ? 6 : c.lod ? 3 : 1.5, en = c.lod === 2 ? 14 : 5, k = 0.4, s: Surf = { layer: 'PLASTER', col: [170, 165, 154] }, kes = (z: number): number[] => { const q: number[] = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n, [ax, az, bx, bz] = [p[i * 2]!, p[i * 2 + 1]!, p[j * 2]!, p[j * 2 + 1]!]; if (az > z !== bz > z) q.push(ax + ((bx - ax) * (z - az)) / (bz - az)); } return q.sort((a, b) => a - b); };
  const Z = [-240.8, -179.7] as const, sinir = [...Array.from({ length: Math.ceil((Z[1] - Z[0]) / adim) }, (_, i) => Z[0] + i * adim), ...Array.from({ length: n }, (_, i) => p[i * 2 + 1]!)].sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1]! > 0.02);
  for (let i = 0; i + 1 < sinir.length; i++) { const z0 = sinir[i]!, z1 = sinir[i + 1]!, a = kes(z0 + 0.005), b = kes(z1 - 0.005); if (a.length !== b.length) continue; for (let j = 0; j + 1 < a.length; j += 2) { const N = Math.max(1, Math.ceil(Math.max(a[j + 1]! - a[j]!, b[j + 1]! - b[j]!) / en)); for (let q = 0; q < N; q++) { const X = (r: number[], t: number): number => r[j]! + ((r[j + 1]! - r[j]!) * t) / N, P = [[X(b, q), z1], [X(b, q + 1), z1], [X(a, q + 1), z0], [X(a, q), z0]].map(([x, z]): V3 => [x!, y(x!, z!), z!]); c.o.solid.quad(P[0]!, P[1]!, P[2]!, P[3]!, s, P.flatMap((v) => [v[0] * k, -v[2] * k])); } } }
}
/** Düzlüğü tutan beton duvar: yalnız yerin düzlükten alçak olduğu yerde; üstünde siyah demir korkuluk. */
function istinat(c: Ctx, a: P2, b: P2): void {
  const f = eksen(a, b), n = Math.max(1, Math.round(f.len / 2.6)), w = f.len / n, g = c.o.solid, y = Yer(c); for (let i = 0; i < n; i++) {
    const [u0, u1] = [i * w, (i + 1) * w], t = Math.max(y(...xy(f, u0, -0.3)), y(...xy(f, u1, -0.3))) + 0.02, h = Math.min(c.hAt(...xy(f, u0, 0)), c.hAt(...xy(f, u1, 0))); if (t - h < 0.25) continue; f.box(g, u0, u1, h - 0.7, t + 0.1, -0.35, 0, { layer: 'PLASTER_OLD', col: [190, 182, 166] }, 'uB');
    if (t - h < 0.5) continue; for (const v of [0.55, 1]) bar(c, f.p(u0, t + v, -0.18), f.p(u1, t + v, -0.18), 0.022, col(DEMIR)); const m = c.lod === 2 ? 1 : c.lod ? 5 : 14; for (let k = 0; k < m; k++) { const u = u0 + (k * w) / m; bar({ ...c, lod: Math.max(1, c.lod) } as Ctx, f.p(u, t + 0.08, -0.18), f.p(u, t + 1, -0.18), k ? 0.011 : 0.025, col(DEMIR)); } kati(c, f, u0, u1, -0.35, 0, h - 1, t + 1);
  }
}
/** Germe çadır: tek tepe, sekiz sivri uç, kenarları içeri kavisli; uçlarda altı kırmızı üstü beyaz kalın kolonlar. */
function cadir(c: Ctx): void {
  const { lod } = c, g = c.o.solid, T = TENT, y = yardLevel(c.hAt), ust: Surf = { layer: 'MEMBRANE', col: [238, 234, 222] }, alt: Surf = { layer: 'MEMBRANE', col: [226, 218, 200], ao: 0.8 }, m = lod === 2 ? 2 : lod ? 4 : 8, hal = lod === 2 ? 3 : lod ? 5 : 8;
  const P = (a: number, t: number, q: number): V3 => { // t: dilim içinde 0..1, q: tepeden kenara 0..1
    const s = Math.sin(t * Math.PI), R = T.r * (1 - 0.17 * s) * q, h = T.eave + (T.top - T.eave) * (1 - q) ** 1.9 + 0.55 * s * q * q; const w = a + (t * TAU) / T.n; return [T.x + Math.sin(w) * R, y + h, T.z - Math.cos(w) * R]; };
  for (let i = 0; i < T.n; i++) { const a = T.turn + (i / T.n) * TAU; for (let k = 0; k < m; k++) for (let j = 0; j < hal; j++) { const A = P(a, k / m, (j + 1) / hal), B = P(a, (k + 1) / m, (j + 1) / hal), C = P(a, (k + 1) / m, j / hal), D = P(a, k / m, j / hal); cift(c, B, A, D, C, ust, alt); } }
  lathe(g, T.x, T.z, [[0.42, y + T.top - 0.35], [0.34, y + T.top + 0.12], [0.05, y + T.top + 0.3]], lod ? 6 : 10, col([214, 210, 200]));
  const gr = col([120, 118, 114]); for (let i = 0; i < T.n; i++) {
    const a = T.turn + (i / T.n) * TAU, r = T.r - 2.1, x = T.x + Math.sin(a) * r, z = T.z - Math.cos(a) * r, h = y + 3.75; lathe(g, x, z, [[0.31, y - 0.2], [0.31, y + 2.5]], lod ? 8 : 14, board(KIRMIZI)); lathe(g, x, z, [[0.31, y + 2.5], [0.31, h], [0.2, h + 0.1]], lod ? 8 : 14, board(BEYAZ)); c.solidRing(ring(x, z, 0.31, 8), y - 1, y + 4);
    const u = P(a, 0, 1); bar(c, [x, h, z], [u[0], u[1] - 0.05, u[2]], 0.08, gr); bar(c, [u[0], u[1] - 0.05, u[2]], [T.x + Math.sin(a) * (T.r + 0.5), y + T.eave + 0.05, T.z - Math.cos(a) * (T.r + 0.5)], 0.03, gr); if (lod < 2) for (const e of [0.86, 1.14]) { const q = P(a, e < 1 ? 0.12 : 0, 0.72); bar(c, [x, h - 0.2, z], [q[0], q[1] - 0.05, q[2]], 0.05, gr); }
  }
  // girişe bakan kırmızı levha, doğudaki iki kolonun arasında
  const k = (i: number): P2 => { const a = T.turn + (i / T.n) * TAU, r = T.r - 1.7; return [T.x + Math.sin(a) * r, T.z - Math.cos(a) * r]; }, f = eksen(k(3), k(2)), L = f.len, v = y + 3.1; f.box(g, 0.3, L - 0.3, v, v + 1.05, 0, 0.1, board(KIRMIZI), 'B'); f.box(g, 0.45, 1.6, v + 0.02, v + 1.03, 0.1, 0.12, board(BEYAZ), ''); im(c, f, 1.02, v + 0.52, 0.42, 0.13); yaz(c, f, 'ŞEHİTLİK SOSYAL TESİSLERİ', L / 2 + 0.75, v + 0.3, 0.5, L - 3, 0.11, [250, 250, 248]);
}
/** Girişteki pano: beyaz levhada kırmızı kutular. */
function pano(c: Ctx): void {
  const g = c.o.solid, [x, z] = [-507.8, -219.4], F = Frame.at(x, z, -0.5, -0.866), y = yardY(x, z, c.hAt), k = Frame.at(x, z, 0.5, 0.866); for (const e of [F, k]) e.rect(g, -0.66, 0.66, y + 0.55, y + 3.2, 0.03, board(BEYAZ)); F.box(g, -0.68, 0.68, y + 0.53, y + 3.22, -0.03, 0.028, col([206, 206, 202]), 'f'); for (const u of [-0.6, 0.6]) F.box(g, u - 0.035, u + 0.035, y - 0.3, y + 0.55, -0.03, 0.03, col([226, 226, 222]), 'B'); kati(c, F, -0.7, 0.7, -0.08, 0.08, y - 0.5, y + 3.2);
  const kutu = (y0: number, y1: number): void => F.rect(g, -0.56, 0.56, y + y0, y + y1, 0.04, board(KIRMIZI)), Z: RGB = [250, 250, 248], s = (t: string, h: number, cap: number, w = 1): void => yaz(c, F, t, 0, y + h, cap, w, 0.05, Z); kutu(1.98, 3.1); im(c, F, 0, y + 2.82, 0.2, 0.05); s('BİGA BELEDİYESİ', 2.5, 0.075); s('ŞEHİTLİK', 2.37, 0.085); s('SOSYAL TESİSLERİ', 2.23, 0.085); s('2021', 2.08, 0.085);
  for (const [i, t] of ['DÜĞÜN SALONU', 'HALI SAHA', 'KAFETERYA', 'ÇOCUK OYUN PARKI'].entries()) { const b = 1.62 - i * 0.33; kutu(b, b + 0.28); s(t, b + (i ? 0.09 : 0.13), 0.09); if (!i) s('(AÇIK HAVA)', b + 0.05, 0.045, 0.5); }
}
/** Kırmızı beyaz oturma basamakları: a'dan b'ye, basamaklar sağa (dışa) doğru yükselir. */
function oturma(c: Ctx, a: P2, b: P2, n: number, y: (x: number, z: number) => number, o: { bas: number; en: number; boy: number; kenar?: number }): void {
  const f = eksen(a, b), g = c.o.solid, e = o.kenar ?? 0, L = f.len - 2 * e, dilim = (boy: number, is: (u0: number, u1: number, d: number, k: number, h: number) => void): void => { const m = Math.max(1, Math.round(L / boy)); for (let i = 0; i < m; i++) for (let k = 0; k < n; k++) { const u0 = e + (i * L) / m, u1 = e + ((i + 1) * L) / m, d = o.bas + k * o.en; is(u0, u1, d, k, Math.max(y(...xy(f, u0, d)), y(...xy(f, u1, d)))); } };
  dilim(c.lod === 2 ? 15 : c.lod ? 6 : 1.5, (u0, u1, d, k, h) => { const t = h + (k + 1) * o.boy; f.box(g, u0, u1, h - 0.8, t, d, d + o.en, board(k % 2 ? BEYAZ : KIRMIZI), 'ufB'); if (k === n - 1) f.rect(g, u0, u1, h - 0.8, t, d + o.en, BETON); });
  dilim(1.5, (u0, u1, d, k, h) => kati(c, f, u0, u1, d, d + o.en, h - 1, h + (k + 1) * o.boy)); // her ayrıntıda aynı parçalar
}
/** Ahşap piknik masası: iki yanı oturaklı. */
function piknik(c: Ctx, x: number, z: number, a: number): void { if (c.lod === 2) return; const g = c.o.solid, f = Frame.at(x, z, Math.cos(a), Math.sin(a)), y = yardY(x, z, c.hAt), s: Surf = { layer: 'WOOD', col: [150, 108, 70] }; f.box(g, -0.9, 0.9, y + 0.7, y + 0.76, -0.38, 0.38, s, 'B'); for (const d of [-0.72, 0.72]) f.box(g, -0.9, 0.9, y + 0.42, y + 0.47, d - 0.14, d + 0.14, s, 'B'); for (const u of [-0.7, 0.7]) { bar(c, f.p(u, y, -0.78), f.p(u, y + 0.7, -0.2), 0.04, s); bar(c, f.p(u, y, 0.78), f.p(u, y + 0.7, 0.2), 0.04, s); bar(c, f.p(u, y + 0.42, -0.8), f.p(u, y + 0.42, 0.8), 0.04, s); } kati(c, f, -0.9, 0.9, -0.86, 0.86, y - 0.5, y + 0.76); }
function tesis(c: Ctx): void {
  const { lod } = c, g = c.o.solid, y = Yer(c), v = (i: number): P2 => [YARD[i * 2]!, YARD[i * 2 + 1]!]; duzluk(c); istinat(c, v(0), v(7)); istinat(c, v(1), v(0)); istinat(c, v(7), v(6)); cadir(c); pano(c);
  // açık yükselti (uydudan): beyaz kenarlı beton; önünde koyu yuvarlak
  { const p = c.P.p, q = yardLevel(c.hAt), k = (i: number): P2 => [p[(i % c.P.n) * 2]!, p[(i % c.P.n) * 2 + 1]!], T = tris(p); flatPoly(g, T.pts, T.t, q + 0.7, { layer: 'PLASTER', col: [206, 200, 186] }); for (let i = 0; i < c.P.n; i++) { const f = eksen(k(i), k(i + 1)); f.box(g, 0, f.len, q - 0.3, q + 0.82, -0.3, 0, AK, 'uB'); } c.zeminKat([]); c.solidRing(p, q - 1, q + 0.82); lathe(g, -542.3, -224, [[1.85, q + 0.02], [1.85, q + 0.07], [0.02, q + 0.075]], lod ? 12 : 24, siva([122, 116, 108])); }
  // tribünler: sahanın iki uzun kenarında
  for (const s of STANDS) oturma(c, s.b, s.a, s.n, STANDS[0] === s ? () => yardLevel(c.hAt) : c.hAt, { bas: STAND.gap, en: STAND.run, boy: STAND.rise, kenar: 0.8 });
  // sahanın teli, doğu ucunda kapı aralığı; iki kale
  const [A, B, C, D] = PITCH as readonly [P2, P2, P2, P2], ara = (p: P2, q: P2, t: number): P2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; tel(c, [ara(B, C, 0.2), C, D, A, B, ara(B, C, 0.1)], 5, 3.4);
  if (lod < 2) for (const [p, q, r] of [[A, D, B], [C, B, D]] as const) { const a = ara(p, q, 0.41), b = ara(p, q, 0.59), F = eksen(a, b), ic = Math.sign((r[0] - p[0]) * -F.tz + (r[1] - p[1]) * F.tx), h = c.hAt(...ara(p, q, 0.5)), bz = col(BEYAZ); for (const u of [0, F.len]) { bar(c, F.p(u, h, ic * 1.1), F.p(u, h + 2, ic * 1.1), 0.05, bz); bar(c, F.p(u, h + 2, ic * 1.1), F.p(u, h, ic * 0.3), 0.025, bz); } bar(c, F.p(0, h + 2, ic * 1.1), F.p(F.len, h + 2, ic * 1.1), 0.05, bz); kati(c, F, 0, F.len, ic * 1.1 - 0.06, ic * 1.1 + 0.06, h + 1.9, h + 2.1); for (const u of [0, F.len]) kati(c, F, u - 0.06, u + 0.06, ic * 1.1 - 0.06, ic * 1.1 + 0.06, h - 0.5, h + 2); }
  // girişin iki yanında alçak basamaklar, dut ağaçlarının altında masalar
  oturma(c, [-512, -199.6], [-507.2, -210.8], 2, y, { bas: -1.4, en: 0.7, boy: 0.42 }); oturma(c, [-513.4, -221.6], [-523.4, -226.3], 2, y, { bas: -1.4, en: 0.7, boy: 0.42 });
  piknik(c, -513.4, -214.8, 0.5); piknik(c, -517.6, -218.4, 0.44); for (const t of FACILITY_TREES.slice(0, 2)) lathe(g, t[1], t[2], [[0.9, y(t[1], t[2]) - 0.1], [0.9, y(t[1], t[2]) + 0.35], [0.7, y(t[1], t[2]) + 0.35], [0.68, y(t[1], t[2]) + 0.22], [0.05, y(t[1], t[2]) + 0.24]], lod ? 8 : 14, BETON);
}
/** Kafeterya: batı yola duvarın üstünden bakan tek katlı beyaz yapı; avlu yüzü tuğla rengi, kırmızı tabelalı; kuzeyinde sac sundurma. */
function kafeterya(c: Ctx): void {
  const { lod } = c, g = c.o.solid, p = c.P.p, k = (i: number): P2 => [p[(i % 4) * 2]!, p[(i % 4) * 2 + 1]!], [G, D, K, B] = [0, 1, 2, 3].map((i) => eksen(k(i), k(i + 1))) as Yuzler, y = yardLevel(c.hAt) + 0.06, H = 3.1, w = siva([224, 227, 232]), t: Surf = { layer: 'BRICK', col: [190, 118, 90] }, lo = Math.min(...c.P.ground) - 0.6;
  for (const f of [G, K, B]) f.rect(g, 0, f.len, lo, y + H, 0, w); D.rect(g, 0, D.len, lo, y + H, 0, t); cati(c, [G, D, K, B], y + H, { egim: 0.34, sacak: 0.95, renk: [188, 102, 76], duvar: w, alin: [226, 222, 212], tmax: 14 }); c.solidRing(p);
  pen(c, B, B.len * 0.52, 2.3, y + 0.85, 1.35, { dog: 'kahve' }); if (lod < 2) { pen(c, B, B.len * 0.24, 0.5, y + 1.7, 0.6, { dog: 'kahve' }); pen(c, G, G.len / 2, 1.5, y + 0.95, 1.25, { dog: 'kahve' }); }
  boyCam(c, D, 1.2, 3.8, y, y + 2.3, 0.03, [236, 236, 232], 2, 'S_CAFE'); boyCam(c, D, 7.4, 10.6, y + 0.8, y + 2.3, 0.03, [236, 236, 232], 3, 'S_CAFE'); D.box(g, 0.8, 7, y + 2.42, y + 3, 0, 0.08, board(KIRMIZI), ''); im(c, D, 1.2, y + 2.71, 0.22, 0.09); yaz(c, D, 'KAFETERYA', 4, y + 2.56, 0.32, 3.6, 0.09, [250, 250, 248]);
  { const m: Surf = { layer: 'METAL', col: [186, 188, 188] }, a = siva([120, 122, 124]), P = (u: number, h: number, d: number): V3 => K.p(u, y + h, d), L = K.len; cift(c, P(0, 2.45, 4.2), P(L, 2.45, 4.2), P(L, 2.95, 0), P(0, 2.95, 0), m, a); for (const u of [0.15, L / 2, L - 0.15]) { const q = K.p(u, 0, 4.05); bar(c, [q[0], y, q[2]], [q[0], y + 2.45, q[2]], 0.05, a); c.solidRing(ring(q[0], q[2], 0.07, 4), y - 1, y + 2.4); } }
}
export const SEHITLIK_MAH: Record<string, (c: Ctx) => void> = { e100: kafeterya, e101: tesis, e102: hazire, w1323975366: uluCami, w1323976116: tesvikiye };
