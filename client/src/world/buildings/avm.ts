// Pakt Plus AVM ve çevresi (6.19): bakır rengi delikli yamuk paneller, zemin kattan taşan gövde, basamaklı saçaklı giriş, yeşil tenteli kahveci, köşede ATM'ler, güneyde şarj yeri.
// Karşısında belediye bahçesinin tekerlek desenli çiti ve BİGALO panosu; güneyinde beyaz kanatlı öğrenci yurdu, altında kafeler. Street View Ağustos 2024, oyuncu notları.
import { disk, kati, yaz } from './adapark';
import { doseme, eksen, xy, type P2 } from './dogankent';
import { agac, basamak, boyCam, cali, cicek, pen, siva, topCali, yer, BEYAZ, SIYAH } from './evler';
import { flatPoly, Frame, lathe, type Surf } from './geo';
import { col } from './kit';
import { board, type Ctx, edgesOf, ring } from './landmarks';
import { bar } from './landmarks2';
import { MODE } from './layers';
import { type RGB } from './rng';
import { tris } from './roof';
import { masaTakim, semsiye } from './sira';
import { FONT } from './text';

const PAS: RGB[] = [[166, 92, 74], [152, 82, 66], [176, 102, 84], [160, 88, 72]], KARO: Surf = { layer: 'PANEL', col: [84, 86, 90] }, CAM: Surf = { layer: 'WHITE', mode: MODE.SIGN, variant: 1, col: [34, 42, 50], lit: 0.12 };
/** Köşede birleşen cepheler: `d` kadar dışarıdaki yüz iki uçta ne kadar uzar (içbükey köşede kısalır). */
const uzat = (E: Frame[], d: number): [number, number][] => E.map((f, i) => { const on = E[(i + E.length - 1) % E.length]!, son = E[(i + 1) % E.length]!, k = (a: Frame, b: Frame) => { const s = a.tx * b.tz - a.tz * b.tx, q = a.tx * b.tx + a.tz * b.tz; return (-d * s) / (1 + q); }; return [k(on, f), k(f, son)]; });
/** Dalgalı etekli körüklü tente. */
function dalga(c: Ctx, f: Frame, a: number, b: number, y: number, d0: number, d1: number, dus: number, cc: RGB): void {
  const g = c.o.solid, m: Surf = { layer: 'MEMBRANE', col: cc }, k: Surf = { layer: 'MEMBRANE', col: [cc[0] * 0.62, cc[1] * 0.62, cc[2] * 0.62] }, n = c.lod === 2 ? 1 : Math.max(2, Math.round((b - a) / 0.55)), Y = (t: number) => y - dus * t * t, kat = c.lod ? 1 : 3;
  for (let i = 0; i < kat; i++) { const t0 = i / kat, t1 = (i + 1) / kat, e0 = d0 + (d1 - d0) * t0, e1 = d0 + (d1 - d0) * t1; g.quad(f.p(a, Y(t1), e1), f.p(b, Y(t1), e1), f.p(b, Y(t0), e0), f.p(a, Y(t0), e0), m); g.quad(f.p(b, Y(t1) - 0.02, e1), f.p(a, Y(t1) - 0.02, e1), f.p(a, Y(t0) - 0.02, e0), f.p(b, Y(t0) - 0.02, e0), k); }
  const yb = y - dus; for (let i = 0; i < n; i++) { const u0 = a + ((b - a) * i) / n, u1 = a + ((b - a) * (i + 1)) / n, o = (u0 + u1) / 2, h = 0.3; g.quad(f.p(u0, yb - h * 0.6, d1), f.p(o, yb - h, d1), f.p(o, yb, d1), f.p(u0, yb, d1), m); g.quad(f.p(o, yb - h, d1), f.p(u1, yb - h * 0.6, d1), f.p(u1, yb, d1), f.p(o, yb, d1), m); g.quad(f.p(u1, yb, d1 - 0.02), f.p(u1, yb - h * 0.6, d1 - 0.02), f.p(u0, yb - h * 0.6, d1 - 0.02), f.p(u0, yb, d1 - 0.02), k); }
}
/** PAKT ✚LUS AVM: artı ile P birleşik. */
function logo(c: Ctx, f: Frame, u: number, y: number, s: number, d: number): void {
  if (c.lod === 2) return; const g = c.o.solid, w = board([250, 250, 248]), B = (a: number, b: number, p: number, q: number) => f.box(g, u + a * s, u + b * s, y + p * s, y + q * s, d - 0.1, d + 0.06, w, 'B');
  yaz(c, f, 'PAKT', u - 2.35 * s, y, 0.72 * s, 2.9 * s, d + 0.05, BEYAZ); yaz(c, f, 'LUS AVM', u + 2.85 * s, y, 0.72 * s, 4.3 * s, d + 0.05, BEYAZ);
  B(-0.5, -0.1, 0, 2.1); B(-0.9, 0.3, 0.72, 1.1); B(-0.1, 0.55, 1.75, 2.1); B(0.3, 0.68, 0.72, 2); B(-0.1, 0.55, 0.72, 1.05);
}
function atm(c: Ctx, f: Frame, u: number, d: number, bg: RGB, ust: RGB, ad: string, w = 1.5): void {
  const p = xy(f, u, d), y = c.hAt(...p), g = c.o.solid, F = Frame.at(p[0], p[1], f.tx, f.tz), a = -w / 2, b = w / 2; F.box(g, a, b, y - 0.3, y + 2.3, -0.9, 0, board([226, 228, 230]), 'B'); F.rect(g, a + 0.06, b - 0.06, y + 0.06, y + 2.24, 0.012, board(bg));
  F.box(g, a - 0.08, b + 0.08, y + 2.3, y + 2.82, -0.98, 0.5, board(ust), 'B'); yaz(c, F, ad, 0, y + 2.45, 0.24, w * 0.86, 0.53, BEYAZ); if (c.lod < 2) { F.box(g, -0.42, 0.42, y + 0.9, y + 1.75, 0, 0.05, col([196, 200, 204])); F.rect(g, -0.28, 0.16, y + 1.28, y + 1.66, 0.056, { layer: 'WHITE', mode: MODE.SIGN, col: [70, 130, 196], lit: 0.3 }); F.box(g, -0.4, 0.4, y + 0.98, y + 1.06, 0, 0.16, col([70, 74, 80])); }
  kati(c, F, a, b, -0.9, 0.05);
}
/** Alçak demir çit: her gözünde tekerlek. */
function tekerlekCit(c: Ctx, P: P2[], bos: [number, number][] = []): void {
  const g = c.o.solid, s = col(SIYAH); let at = 0; for (let i = 0; i + 1 < P.length; i++) { const f = eksen(P[i]!, P[i + 1]!), n = Math.max(1, Math.round(f.len / 1.5)), w = f.len / n;
    for (let k = 0; k < n; k++) { const u0 = k * w, u1 = u0 + w, m = (u0 + u1) / 2, q = xy(f, m, 0), y = c.hAt(...q); if (c.onRoad(...q) || bos.some(([a, b]) => at + m > a && at + m < b)) continue; f.box(g, u0, u1, y - 0.3, y + 0.12, -0.08, 0.08, { layer: 'RAW', col: [176, 170, 160] }, 'B'); for (const v of [0.2, 0.82]) f.box(g, u0, u1, y + v, y + v + 0.04, -0.02, 0.02, s, 'B'); f.box(g, u0 - 0.03, u0 + 0.03, y, y + 0.94, -0.03, 0.03, s, 'B');
      if (c.lod === 0) { const N = 10, p = (j: number, R: number) => f.p(m + Math.cos((j / N) * 6.2832) * R, y + 0.52 + Math.sin((j / N) * 6.2832) * R, 0); for (let j = 0; j < N; j++) bar(c, p(j, 0.25), p(j + 1, 0.25), 0.014, s); for (let j = 0; j < N; j += 2) bar(c, p(j, 0), p(j, 0.25), 0.01, s); for (const e of [-1, 1]) for (const t of [0.42, 0.56]) { const x = m + e * (w / 2) * (t + 0.28); f.box(g, x - 0.01, x + 0.01, y + 0.22, y + 0.82, -0.01, 0.01, s, 'tuB'); } }
      else if (c.lod === 1) for (let j = 1; j < 4; j++) f.box(g, u0 + (w * j) / 4 - 0.012, u0 + (w * j) / 4 + 0.012, y + 0.2, y + 0.82, -0.012, 0.012, s, 'tuB');
      kati(c, f, u0, u1, -0.08, 0.08, y - 0.3, y + 0.95); } at += f.len; }
}
/** Camekânlı kafe eki: etek, boydan cam, dikmeler, alınlık. */
function camekan(c: Ctx, f: Frame, a: number, b: number, d: number, y: number, o: { etek: Surf; dog: RGB; h: number; alin: Surf; alinH: number; oda?: 'S_CAFE' | 'S_CAFE2'; yan?: boolean }): void {
  const g = c.o.solid, yz = Math.min(c.hAt(...xy(f, a, d)), c.hAt(...xy(f, b, d))) - 0.4, yd = y + 0.75, T = y + o.h, o0 = f.p(a, 0, d), o1 = f.p(b, 0, d), on = Frame.edge(o0[0], o0[2], o1[0], o1[2]), i0 = f.p(a, 0, 0), i1 = f.p(b, 0, 0), Y = o.yan === false ? [on] : [on, Frame.edge(o1[0], o1[2], i1[0], i1[2]), Frame.edge(i0[0], i0[2], o0[0], o0[2])];
  for (const e of Y) { e.rect(g, 0, e.len, yz, yd, 0, o.etek); e.box(g, 0, e.len, yd - 0.06, yd, 0, 0.06, o.alin, 'B'); const n = Math.max(1, Math.round(e.len / 4)); for (let k = 0; k < n; k++) boyCam(c, e, (e.len * k) / n, (e.len * (k + 1)) / n, yd, T, 0, o.dog, 2, o.oda ?? 'S_CAFE2', 0.35); for (let k = 0; k <= n; k++) { const u = (e.len * k) / n; e.box(g, Math.max(0, u - 0.1), Math.min(e.len, u + 0.1), yz, T, 0, 0.1, col(o.dog), 'tu'); } e.box(g, 0, e.len, T, T + o.alinH, -0.1, 0.12, o.alin, 'B'); }
  const q = [f.p(a, T + o.alinH - 0.05, d), f.p(b, T + o.alinH - 0.05, d), f.p(b, T + o.alinH - 0.05, 0), f.p(a, T + o.alinH - 0.05, 0)] as const; g.quad(q[0], q[1], q[2], q[3], { layer: 'METAL', col: [120, 122, 124] }); kati(c, f, a, b, 0, d);
}
/** Şarj dolabı. */
function sarj(c: Ctx, f: Frame, u: number, d: number, cc: RGB, h = 1.7): void { const g = c.o.solid, y = c.hAt(...xy(f, u, d)); f.box(g, u - 0.3, u + 0.3, y - 0.2, y + h, d - 0.25, d + 0.15, board(cc), 'B'); if (c.lod < 2) { f.rect(g, u - 0.2, u + 0.2, y + h * 0.62, y + h * 0.86, d + 0.16, { layer: 'WHITE', mode: MODE.SIGN, col: [60, 168, 210], lit: 0.4 }); bar(c, f.p(u + 0.32, y + h * 0.7, d), f.p(u + 0.42, y + 0.35, d + 0.15), 0.025, col(SIYAH)); } kati(c, f, u - 0.3, u + 0.3, d - 0.25, d + 0.15); }

export function avm(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, bot = Math.min(...P.ground) - 0.8, H = 15.5, gf = 4.6, E = edgesOf(P), TA = 0.9, X = uzat(E, TA), [S, , , , , , N, NW, W] = E as Frame[];
  E.forEach((f, e) => {
    const L = f.len, [x0, x1] = X[e]!, a0 = -x0, b1 = L + x1; f.rect(g, 0, L, bot, y + gf, 0, KARO); f.box(g, 0, L, bot, y + 0.3, 0, 0.06, { layer: 'RAW', col: [182, 178, 170] }, 'B'); f.rect(g, 0, L, y + gf, y + H, 0.02, col([92, 94, 96]));
    if (lod < 2) for (let v = gf + 1; v < H; v += 1.15) f.box(g, 0, L, y + v, y + v + 0.07, 0.02, 0.12, col([150, 152, 154]), 'B'); // yarıkların arasında görünen yatay çıtalar
    g.quad(f.p(a0, y + gf, TA), f.p(0, y + gf, 0), f.p(L, y + gf, 0), f.p(b1, y + gf, TA), { layer: 'PERF', col: [120, 66, 54] }); // taşan gövdenin altı
    const n = Math.max(1, Math.round((b1 - a0) / 4.3)), w = (b1 - a0) / n; let b0 = a0, t0 = a0;
    for (let k = 0; k < n; k++) { const last = k === n - 1, r = ((k * 7 + e * 5 + 2) % 9) / 8 - 0.5, q = ((k * 5 + e * 3) % 7) / 6 - 0.5, lean = last ? 0 : r * 1.9, son = a0 + (k + 1) * w, B1 = last ? b1 : son + q * 0.8 - lean, T1 = last ? b1 : son + q * 0.8 + lean, gp = 0.16, d = TA + ((k * 3 + e) % 3) * 0.07, yb = y + gf - ((k + e) % 3 === 0 ? 0.45 : 0.08), yt = y + H + 0.5 + ((k * 2 + e) % 3) * 0.14, u = 1 / 2.4, A = b0 + (k ? gp : 0), Z = B1 - (last ? 0 : gp), C = T1 - (last ? 0 : gp), D = t0 + (k ? gp : 0), s: Surf = { layer: 'PERF', col: PAS[(k * 3 + e) % 4]! };
      g.quad(f.p(A, yb, d), f.p(Z, yb, d), f.p(C, yt, d), f.p(D, yt, d), s, [A * u, 0, Z * u, 0, C * u, (yt - yb) * u, D * u, (yt - yb) * u]); if (lod < 2) { const k2: Surf = { layer: 'METAL', col: [112, 60, 50] }; g.quad(f.p(A, yb, d - 0.25), f.p(A, yb, d), f.p(D, yt, d), f.p(D, yt, d - 0.25), k2); g.quad(f.p(Z, yb, d), f.p(Z, yb, d - 0.25), f.p(C, yt, d - 0.25), f.p(C, yt, d), k2); g.quad(f.p(A, yb, d - 0.25), f.p(Z, yb, d - 0.25), f.p(Z, yb, d), f.p(A, yb, d), k2); } b0 = B1; t0 = T1; }
  });
  const T = tris(P.p); flatPoly(g, T.pts, T.t, y + H, { layer: 'MEMBRANE', col: [244, 244, 240] }); { const f = Frame.at(P.cx + 3, P.cz, 1, 0); f.box(g, -9, 9, y + H, y + H + 2.4, -14, 12, { layer: 'METAL', col: [236, 238, 238] }, 'Bu'); if (!lod) for (let k = 0; k < 6; k++) f.box(g, -13 + k * 1.8, -11.6 + k * 1.8, y + H, y + H + 1.2, 15, 16.6, col([196, 198, 198]), 'Bu'); }
  if (!S || !N || !NW || !W) return;
  const yz = TA + 0.24, ek = (f: Frame, a: number, b: number, v: number, h: number, bg: RGB): void => f.box(g, a, b, v, v + h, yz - 0.1, yz + 0.1, board(bg), 'B');
  { // kavşağa bakan köşe: logo, MİGROS, markalar
    const f = NW, u = f.len / 2, s = 0.98; logo(c, f, u - 0.35, y + H - 3.1, s, yz); ek(f, u - 4.1, u + 4.1, y + H - 5.5, 1.9, [250, 250, 248]); yaz(c, f, 'MİGROS', u, y + H - 5.15, 1.2, 7.2, yz + 0.14, [246, 126, 32]);
    if (lod < 2) { disk(c, f, u - 2.3, y + H - 6.6, 0.72, yz, board([242, 236, 214]), 16); disk(c, f, u - 2.3, y + H - 6.6, 0.6, yz + 0.012, board([32, 78, 156]), 16); ek(f, u - 2.84, u - 1.76, y + H - 6.86, 0.5, [206, 40, 36]); yaz(c, f, 'BURGER KING', u - 2.3, y + H - 6.72, 0.2, 1, yz + 0.13, BEYAZ); yaz(c, f, "COLIN'S", u - 2.3, y + H - 8.3, 0.62, 3.1, yz, BEYAZ); yaz(c, f, 'LC WAIKIKI', u + 2.2, y + H - 6.5, 0.5, 3.6, yz, [150, 192, 255]); yaz(c, f, 'DEICHMANN', u + 2.2, y + H - 7.4, 0.46, 3.6, yz, [120, 232, 160]); yaz(c, f, 'CineLife', u + 2.2, y + H - 8.5, 0.66, 3.6, yz, [255, 166, 206]); }
  }
  const TAS: Surf = { layer: 'ASHLAR', col: [70, 72, 78] }, AH: RGB = [98, 58, 42];
  { // kuzey: Starbucks camekânı, batısında Şehrazat'ın terası köşeyi döner
    const a = 0.4, b = 26.5, d = 2.6; camekan(c, N, a, b, d, y, { etek: TAS, dog: AH, h: 3, alin: { layer: 'WOOD', col: [74, 50, 38] }, alinH: 0.5 }); for (let k = 0; k < 4; k++) dalga(c, N, a + ((b - a) * k) / 4 + 0.1, a + ((b - a) * (k + 1)) / 4 - 0.1, y + 3.35, d + 0.1, d + 1.25, 0.5, [0, 98, 66]);
    const u = (a + b) / 2, v = y + gf + 0.9; if (lod < 2) { N.box(g, u - 6, u + 6, v, v + 1.7, yz - 0.1, yz + 0.14, board([24, 34, 30]), 'B'); yaz(c, N, 'STARBUCKS', u + 1, v + 0.44, 0.84, 8.6, yz + 0.17, BEYAZ); disk(c, N, u - 4.7, v + 0.85, 1.25, yz + 0.16, board(BEYAZ), 20); disk(c, N, u - 4.7, v + 0.85, 1.16, yz + 0.172, board([0, 112, 74]), 20); disk(c, N, u - 4.7, v + 0.85, 0.72, yz + 0.184, board(BEYAZ), 18); disk(c, N, u - 4.7, v + 0.85, 0.66, yz + 0.196, board([0, 112, 74]), 18); for (const [x, h] of [[-0.28, 0.5], [0, 0.72], [0.28, 0.5]] as const) N.box(g, u - 4.7 + x - 0.05, u - 4.7 + x + 0.05, v + 0.5, v + 0.5 + h, yz + 0.19, yz + 0.215, board(BEYAZ), 'B'); }
    const [x0] = uzat([N, NW], 2.6)[1]!, D = 2.6; camekan(c, N, b + 0.3, N.len + x0, D, y, { etek: TAS, dog: [120, 66, 46], h: 2.9, alin: { layer: 'METAL', col: [96, 98, 100] }, alinH: 0.35, oda: 'S_CAFE', yan: false }); camekan(c, NW, -x0, NW.len - 0.2, D, y, { etek: TAS, dog: [120, 66, 46], h: 2.9, alin: { layer: 'METAL', col: [96, 98, 100] }, alinH: 0.35, oda: 'S_CAFE' });
    const m = NW.len / 2; NW.box(g, m - 3.4, m + 3.4, y + 3.3, y + 4.5, D + 0.05, D + 0.3, { layer: 'RUBBLE', col: [214, 210, 198] }, 'B'); yaz(c, NW, 'Şehrazat', m, y + 3.58, 0.72, 5.6, D + 0.32, [196, 28, 34], FONT.elyazi);
  }
  { // batı, Terminal Caddesi: aynalı siyah cam, giriş, yeşil tenteli kahveci, gri karo duvar, ATM'ler
    const f = W, gir = 14.4; f.rect(g, 0.6, gir - 4.2, y + 0.35, y + gf - 0.35, 0.05, CAM); for (let k = 0; k < 5; k++) f.box(g, 0.5, gir - 4.2, y + 0.35 + k * 0.95, y + 0.41 + k * 0.95, 0.05, 0.12, col([206, 210, 212]), 'B');
    const yk = y + 0.06; boyCam(c, f, gir - 3.2, gir + 3.2, yk, y + 3.1, 0.05, [226, 228, 230], 5, 'S_OFFICE', 0.8); f.box(g, gir - 3.3, gir + 3.3, y + 3.1, y + 3.55, 0, 0.14, board([240, 240, 238]), 'B'); { const [x, z] = xy(f, gir + 0.9, 1.1); lathe(g, x, z, [[1.18, y + 2.5], [1.18, y + 2.72], [0.1, y + 2.74]], lod ? 10 : 20, col([214, 216, 218])); if (lod < 2) for (let k = 0; k < 8; k++) { const q = (k / 8) * 6.2832, p = [x + Math.cos(q) * 1.14, 0, z + Math.sin(q) * 1.14] as const; bar(c, [p[0], yk, p[2]], [p[0], y + 2.5, p[2]], 0.03, col([196, 200, 204])); } for (let k = 0; k < 3; k++) { const q = (k / 3) * 6.2832 + 0.4, e = Frame.edge(x, z, x + Math.cos(q) * 1.1, z + Math.sin(q) * 1.1); for (const s of [e, Frame.edge(x + Math.cos(q) * 1.1, z + Math.sin(q) * 1.1, x, z)]) s.rect(g, 0, 1.1, yk, y + 2.45, 0, { layer: 'WHITE', mode: MODE.SIGN, variant: 1, col: [176, 194, 202] }); } c.solidRing(ring(x, z, 1.15, 8)); }
    f.box(g, gir - 3.7, gir + 3.7, bot, yk, 0, 3, { layer: 'MARBLE', col: [196, 190, 180] }, 'B'); basamak(c, f, gir - 3.7, gir + 3.7, yk, 3, { layer: 'MARBLE', col: [206, 200, 190] }); f.box(g, gir - 4, gir + 4, y + 4.05, y + 4.85, 0, 3.6, { layer: 'PANEL', col: [44, 45, 48] }, 'B'); for (let k = 0; k < 3; k++) f.box(g, gir - 2.6 + k * 2.3, gir - 2.2 + k * 2.3, y + 4.02, y + 4.06, 1.4, 1.8, { layer: 'WHITE', mode: MODE.SIGN, col: [255, 244, 220], lit: 0.9 }, 'B'); logo(c, f, gir - 0.35, y + 4.95, 0.92, 3.45);
    f.box(g, gir - 4.2, gir - 3.3, bot, y + 4.05, 0, 0.5, { layer: 'PANEL', col: [40, 41, 44] }, 'B'); f.box(g, gir - 4.1, gir - 3.4, y + 0.9, y + 3.1, 0.5, 0.56, board([238, 186, 40]), 'B'); yaz(c, f, 'GRATIS', gir - 3.75, y + 2.3, 0.15, 0.6, 0.58, [96, 40, 110]);
    f.box(g, gir - 0.9, gir + 1.3, y + gf + 1.2, y + H, 0.05, 0.3, { layer: 'CURTAIN', col: [84, 104, 124] }, 'B');
    const a = 19, b = 36.6, d = 3, YE: RGB = [18, 124, 82]; camekan(c, f, a, b, d, y, { etek: { layer: 'RAW', col: [206, 200, 188] }, dog: [44, 46, 48], h: 2.95, alin: { layer: 'SIDING', col: [28, 104, 84] }, alinH: 1.05, oda: 'S_CAFE' }); for (let k = 0; k < 4; k++) dalga(c, f, a + ((b - a) * k) / 4 + 0.06, a + ((b - a) * (k + 1)) / 4 - 0.06, y + 3.02, d + 0.1, d + 0.95, 0.55, YE);
    yaz(c, f, 'Bayramefendi', a + 6.2, y + 3.3, 0.56, 6.4, d + 0.14, [206, 176, 110], FONT.serif); yaz(c, f, 'Ekspres', a + 12.6, y + 3.3, 0.56, 3.6, d + 0.14, [206, 176, 110], FONT.serif); f.box(g, a - 0.2, a + 0.9, y + 3.95, y + 4.85, d - 1, d + 0.2, board([22, 138, 78]), 'B'); if (lod < 2) for (const s of [-1, 1]) { disk(c, f, a + 0.35 + s * 0.16, y + 4.4, 0.15, d + 0.21, board(BEYAZ), 10); disk(c, f, a + 0.35 + s * 0.32, y + 4.46, 0.09, d + 0.21, board(BEYAZ), 8); }
    f.box(g, 38, 40.9, y + 1.1, y + 3.3, 0, 0.12, board([222, 92, 44]), 'B'); f.rect(g, 38.12, 40.78, y + 1.22, y + 3.18, 0.13, board([244, 244, 242])); yaz(c, f, 'PAKT PLUS', 39.45, y + 2.3, 0.3, 2.2, 0.14, [70, 72, 78]); yaz(c, f, 'Hoş geldiniz', 39.45, y + 1.75, 0.24, 1.9, 0.14, [150, 86, 70], FONT.elyazi);
    f.box(g, 41.8, 45.6, y + 1.1, y + 3.3, 0, 0.12, board([222, 92, 44]), 'B'); f.rect(g, 41.92, 45.48, y + 1.22, y + 3.18, 0.13, board([112, 84, 150])); yaz(c, f, 'MİGROS', 43.7, y + 2.5, 0.42, 2.6, 0.14, BEYAZ); yaz(c, f, 'Mobil uygulaması', 43.7, y + 1.98, 0.22, 2.8, 0.14, BEYAZ, FONT.duz); yaz(c, f, 'hemen indir!', 43.7, y + 1.55, 0.26, 2.3, 0.14, [250, 186, 60]);
    atm(c, f, 44.8, 2.3, [232, 240, 236], [0, 118, 82], 'Garanti'); atm(c, f, 46.7, 2.3, [244, 240, 230], [206, 150, 50], 'VakıfBank'); atm(c, f, 48.6, 2.3, [20, 74, 176], [44, 96, 190], 'YapıKredi');
  }
  { // güney: MİGROS levhası, şarj dolapları, mavi boyalı iki göz
    const f = S; f.box(g, 15, 21, y + 2.4, y + 3.7, 0, 0.14, board([240, 236, 228]), 'B'); yaz(c, f, 'MİGROS', 18, y + 2.72, 0.66, 5, 0.17, [226, 98, 34]); for (const [u, cc] of [[29.5, [236, 238, 240]], [33, [236, 238, 240]], [38.2, [40, 42, 46]]] as [number, RGB][]) sarj(c, f, u, 0.45, cc, u > 38 ? 2.1 : 1.7); f.box(g, 35.2, 36, y - 0.3, y + 1.35, 0.1, 0.6, board([220, 222, 220]), 'B');
    for (const u of [31.2, 36.9]) { doseme(c, f, u, u + 5, 0.85, 2.3, 0.03, { layer: 'WHITE', col: [38, 104, 186] }, 3); for (const q of [u, u + 4.9]) doseme(c, f, q, q + 0.1, 0.85, 2.3, 0.04, { layer: 'WHITE', col: [240, 242, 244] }, 3); f.box(g, u + 1.3, u + 3.7, y + 2.2, y + 2.75, 0, 0.06, board([38, 104, 186]), 'B'); yaz(c, f, 'ŞARJ İSTASYONU', u + 2.5, y + 2.38, 0.2, 2.1, 0.08, BEYAZ); }
  }
  terminalBati(c);
}
/** Karşı kaldırım: belediye bahçesinin iki yeşil adası, çitleri, pano, ağaçlar, çardak ve oturma yerleri. */
function terminalBati(c: Ctx): void {
  const g = c.o.solid, K1: P2[] = [[378.5, 95], [380, 94], [384.6, 105.8], [385.4, 116.2], [378.9, 117.3], [378.5, 95]], K2: P2[] = [[355.4, 131.5], [387.2, 122.6], [388.2, 134.9], [356, 134.7], [355.4, 131.5]], K3: P2[] = [[378.4, 143.2], [389, 143.2], [389.8, 151.2], [378.4, 151.2], [378.4, 143.2]];
  tekerlekCit(c, K1); tekerlekCit(c, K2); tekerlekCit(c, K3); yer(c, K3.slice(0, 4), 'cim');
  { // BİGALO panosu, caddeye bakar
    const F = eksen([386.4, 132.9], [385.6, 124.6]), L = F.len, y = c.hAt(386, 128.8); for (const u of [0.8, L / 2, L - 0.8]) F.box(g, u - 0.09, u + 0.09, y - 0.4, y + 1.2, -0.09, 0.09, col([40, 42, 48]), 'B'); F.box(g, 0, L, y + 1, y + 3.3, -0.12, 0.12, board([46, 38, 92]), 'B'); kati(c, F, 0, L, -0.14, 0.14);
    for (const f of [F, eksen([385.6, 124.6], [386.4, 132.9])]) { yaz(c, f, 'Sorun, görüş ve önerileriniz için', L * 0.27, y + 2.85, 0.2, 3.6, 0.13, BEYAZ, FONT.duz); yaz(c, f, 'BİGA', L * 0.16, y + 1.75, 0.82, 2, 0.13, BEYAZ); yaz(c, f, 'LO', L * 0.35, y + 1.75, 0.82, 1.1, 0.13, [112, 214, 196]); yaz(c, f, 'WhatsApp', L * 0.7, y + 2.6, 0.3, 2.2, 0.13, BEYAZ); yaz(c, f, 'iletişim hattımız 7/24 hep sizinle', L * 0.7, y + 2.2, 0.2, 3.4, 0.13, BEYAZ, FONT.duz); f.box(g, L * 0.53, L * 0.87, y + 1.45, y + 1.95, 0.12, 0.15, board([104, 200, 90]), 'B'); yaz(c, f, 'BİGA BELEDİYESİ', L * 0.7, y + 1.6, 0.2, 2.5, 0.16, BEYAZ); if (c.lod < 2) disk(c, f, L * 0.91, y + 2.45, 0.26, 0.13, board([104, 200, 90]), 12); }
  }
  { const f = Frame.at(383.2, 98.6, 0.36, 0.93), y = c.hAt(383.2, 98.6); f.box(g, -0.75, 0.75, y - 0.3, y + 4.6, -0.3, 0.3, { layer: 'PANEL', col: [150, 152, 150] }, 'B'); for (const e of [f, Frame.at(383.2, 98.6, -0.36, -0.93)]) e.rect(g, -0.6, 0.6, y + 1.5, y + 4.4, 0.31, { layer: 'WHITE', mode: MODE.SIGN, col: [30, 54, 84], lit: 0.25 }); kati(c, f, -0.75, 0.75, -0.3, 0.3); } // ışıklı pano kulesi
  for (const [x, z, h] of [[380.4, 100, 3.4], [383.9, 113.6, 3.6], [380.3, 114.4, 3.2], [362, 131.4, 3], [369, 130, 3.4], [376, 129.6, 3.6], [381, 126.8, 3.4], [382.6, 132, 3.2], [380.2, 145.2, 3.4], [387.4, 145, 3.6], [387.8, 149.4, 3.4]] as const) agac(c, 'akcaagac', x, z, h, h * 0.42);
  for (const [x, z] of [[366, 132.6], [373, 132.4], [379, 130]] as const) topCali(c, x, z, 0.45); for (let k = 0; k < 10; k++) { const q = (k / 10) * 6.2832; cali(c, 383.8 + Math.cos(q) * 1.7, 147.2 + Math.sin(q) * 1.4, 0.5, 0.55); } cicek(c, 383.8, 147.2, 0.8, 0.9);
  { // ahşap çardaklar ve banklar: belediyenin önündeki yürüyüş yolunun kenarı
    for (const x of [360.5, 369.5]) { const z = 138.3, y = c.hAt(x, z), f = Frame.at(x, z, 1, 0), w: Surf = { layer: 'WOOD', col: [132, 84, 54] }; for (const u of [-1.4, 1.4]) for (const d of [-0.95, 0.95]) { f.box(g, u - 0.07, u + 0.07, y - 0.2, y + 2.3, d - 0.07, d + 0.07, w, 'B'); const p = xy(f, u, d); c.solidRing(ring(p[0], p[1], 0.14, 4)); } for (const d of [-0.95, 0.95]) f.box(g, -1.8, 1.8, y + 2.3, y + 2.45, d - 0.07, d + 0.07, w, 'B'); if (c.lod < 2) for (let k = 0; k < 9; k++) f.box(g, -1.72 + k * 0.43 - 0.04, -1.72 + k * 0.43 + 0.04, y + 2.45, y + 2.57, -1.3, 1.3, w, 'B'); for (const d of [-0.75, 0.55]) { f.box(g, -1.1, 1.1, y + 0.42, y + 0.48, d, d + 0.3, w, 'B'); for (const u of [-0.9, 0.9]) f.box(g, u - 0.05, u + 0.05, y, y + 0.42, d + 0.05, d + 0.25, w, 'B'); } f.box(g, -0.9, 0.9, y + 0.7, y + 0.76, -0.24, 0.24, w, 'B'); f.box(g, -0.06, 0.06, y, y + 0.7, -0.06, 0.06, w, 'B'); kati(c, f, -1.1, 1.1, -0.8, 0.85, y - 0.3, y + 0.8); }
    for (const x of [364.9, 374, 379.6]) { const f = Frame.at(x, 136.2, 1, 0), y = c.hAt(x, 136.2), w: Surf = { layer: 'WOOD', col: [150, 98, 62] }; f.box(g, -0.9, 0.9, y + 0.4, y + 0.46, -0.22, 0.22, w, 'B'); f.box(g, -0.9, 0.9, y + 0.52, y + 0.92, -0.3, -0.24, w, 'B'); for (const u of [-0.7, 0.7]) f.box(g, u - 0.04, u + 0.04, y - 0.1, y + 0.85, -0.26, 0.18, col([50, 52, 56]), 'B'); kati(c, f, -0.9, 0.9, -0.3, 0.22, y - 0.3, y + 0.9); }
  }
}

/** Öğrenci yurdu: köşeyi dönen beyaz dikey kanatlar, bej taş duvar, altında yola taşan kafeler. */
const YURT: number[] = [430.5, 171.8, 421.3, 173.3, 416, 176.3, 413, 180.6, 412.6, 186.5, 414, 200.7, 418.7, 201, 424, 195, 441.1, 190.4, 447.9, 182.1, 447.2, 172];
function yurt(c: Ctx): void {
  const { P, lod } = c, g = c.o.solid, y = P.y0 + 0.1, bot = Math.min(...P.ground) - 0.8, gf = 4, T = y + 11, zem = edgesOf(P), n = YURT.length / 2, E = Array.from({ length: n }, (_, i) => { const j = (i + 1) % n; return Frame.edge(YURT[i * 2]!, YURT[i * 2 + 1]!, YURT[j * 2]!, YURT[j * 2 + 1]!); }), tas: Surf = { layer: 'ASHLAR', col: [214, 192, 164] }, bey = siva([244, 243, 238]), ONDE = new Set([0, 1, 2, 3, 4, 10]);
  // üst gövde
  E.forEach((f, e) => { const on = ONDE.has(e), L = f.len; f.rect(g, 0, L, bot, T, 0, on ? tas : siva([232, 226, 214])); const m = Math.max(1, Math.round(L / 3.1)); for (let k = 0; k < 2; k++) for (let i = 0; i < m; i++) { const u = (L * (i + 0.5)) / m, v = y + gf + 0.35 + k * 3.45; pen(c, f, u, on ? 1.15 : 1.3, v + (on ? 0.1 : 0.9), on ? 2.35 : 1.4, { dog: on ? 'siyah' : 'beyaz', sw: 0.06, demir: on && !lod ? [48, 50, 54] : undefined }); }
    if (!on) return; for (const v of [gf, gf + 3.45, 10.9]) f.box(g, -0.05, L + 0.05, y + v - 0.16, y + v + 0.16, 0, 0.75, bey, 'B');
    const q = Math.max(2, Math.round(L / (lod === 2 ? 2.2 : 0.56))); for (let i = 0; i <= q; i++) { const u = (L * i) / q; if (lod < 2 && (i * 7 + e * 3) % 5 === 3) continue; f.box(g, u - 0.07, u + 0.07, y + gf + 0.16, y + 10.74, 0.14, 0.7, bey, 'tuB'); } });
  { const t = tris(YURT); flatPoly(g, t.pts, t.t, T, { layer: 'FLAT', col: [216, 210, 200] }); for (const f of E) { f.box(g, 0, f.len, T, T + 0.7, -0.2, 0.02, bey, 'B'); const a = f.p(0, 0, -0.2), b = f.p(f.len, 0, -0.2); Frame.edge(b[0], b[2], a[0], a[2]).rect(g, 0, f.len, T, T + 0.7, 0, bey); } }
  for (const [e, s] of [[1, 'ÖĞRENCİ'], [2, 'YURDU']] as const) yaz(c, E[e]!, s, E[e]!.len / 2, T + 0.75, 0.95, E[e]!.len * 0.86, -0.05, [196, 30, 52]);
  // zemin: yola taşan kafeler
  const AD: Record<number, { ad: string; bg: RGB; fg: RGB; te: RGB; dog: RGB }> = { 10: { ad: 'PASTPELLA', bg: [236, 230, 216], fg: [150, 50, 60], te: [226, 222, 212], dog: [60, 52, 48] }, 0: { ad: 'ELİT CAFE', bg: [150, 92, 56], fg: BEYAZ, te: [60, 64, 70], dog: [38, 42, 50] }, 1: { ad: 'GOLDEN HORSE', bg: [26, 26, 30], fg: [226, 184, 92], te: [122, 24, 40], dog: [42, 36, 34] }, 2: { ad: '', bg: [26, 26, 30], fg: [226, 184, 92], te: [122, 24, 40], dog: [42, 36, 34] }, 3: { ad: 'GOLDEN HORSE', bg: [26, 26, 30], fg: [226, 184, 92], te: [122, 24, 40], dog: [42, 36, 34] }, 4: { ad: 'KAVAKLIK ET LOKANTASI', bg: [62, 64, 68], fg: [222, 186, 104], te: [214, 212, 206], dog: [46, 48, 52] } };
  zem.forEach((f, e) => { const a = AD[e], L = f.len, TT = y + 3.85; f.rect(g, 0, L, bot, TT, 0, a ? { layer: 'PANEL', col: a.bg } : siva([226, 220, 208])); if (!a) { const m = Math.floor(L / 4); for (let i = 0; i < m; i++) pen(c, f, (L * (i + 0.5)) / m, 1.2, y + 1, 1.4); f.box(g, 0, L, TT, TT + 0.12, -0.2, 0.08, bey, 'B'); return; }
    f.box(g, 0, L, bot, y + 0.14, 0, 0.1, { layer: 'MARBLE', col: [88, 90, 94] }, 'B'); const m = Math.max(1, Math.round(L / 3.9)); for (let i = 0; i < m; i++) boyCam(c, f, (L * i) / m + 0.12, (L * (i + 1)) / m - 0.12, y + 0.14, y + 2.72, 0.04, a.dog, 3, i % 2 ? 'S_CAFE' : 'S_CAFE2', 0.5); f.box(g, 0, L, y + 2.72, TT, 0, 0.2, board(a.bg), 'B'); f.box(g, 0, L, TT - 0.05, TT + 0.06, -0.3, 0.26, col(a.dog), 'B');
    if (a.ad) yaz(c, f, a.ad, L / 2, y + 3.12, Math.min(0.58, L * 0.09), Math.min(L * 0.84, 8), 0.24, a.fg, e === 1 || e === 3 ? FONT.serif : FONT.kalin); dalga(c, f, 0.05, L - 0.05, y + 2.78, 0.22, e === 4 ? 1.3 : 1.5, 0.3, a.te); });
  { const t = tris(P.p); flatPoly(g, t.pts, t.t, y + 3.84, { layer: 'FLAT', col: [150, 150, 150] }); }
  // köşede bordo şemsiyeler, tuğla saksılar, masalar
  { const f = zem[1]!, k = zem[2]!, saksi = (F: Frame, a: number, b: number, d: number): void => { const p = xy(F, (a + b) / 2, d), v = c.hAt(...p); if (c.onRoad(...p)) return; F.box(g, a, b, v - 0.2, v + 0.62, d - 0.2, d + 0.2, { layer: 'BRICK', col: [176, 104, 82] }, 'B'); kati(c, F, a, b, d - 0.2, d + 0.2, v - 0.3, v + 0.8); for (let u = a + 0.3; u < b; u += 0.5) cicek(c, ...xy(F, u, d), 0.35, 0.95); };
    for (const [F, u] of [[f, 2], [f, 5.2], [k, 2.2]] as const) { const p = xy(F, u, 2.5), v = c.hAt(...p); semsiye(c, p[0], p[1], v, 1.5, [134, 24, 44]); masaTakim(c, p[0] + 0.05, p[1] + 0.9, 0.5, v, [120, 86, 60], [70, 62, 56], 'hasir', 2); } saksi(f, 0.4, 3, 3.9); saksi(f, 4.2, 6.9, 3.9); }
}
export const AVM: Record<string, (c: Ctx) => void> = { w1323975031: avm, w1323974768: yurt };
