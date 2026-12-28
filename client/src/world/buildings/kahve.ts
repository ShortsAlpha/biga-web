// Balıkçılar ara yolunun avlusundaki adsız kahve (Eylül 2023, data/ref/carsi-sokaklar/yagiz-kahve.webp): önü açık, derin ve loş oda; oluklu saçaklar ve brandalar, sade ahşap masalar, soluk pembe minderli iskemleler, girişte kahverengi kafes paravan.
import { KAHVE_MASA } from '../places';
import { Frame, lathe, type Surf, type V3 } from './geo';
import { col } from './kit';
import { board, xz, type Ctx } from './landmarks';
import { bar, glow } from './landmarks2';
import type { RGB } from './rng';

export function kahve(c: Ctx): void {
  const { o, lod } = c, g = o.solid, y = c.hAt(33, 16), wd: Surf = { layer: 'WOOD', col: [66, 47, 35], ao: 0.55 }, ks: Surf = { layer: 'PLASTER', col: [62, 52, 45], ao: 0.45 }, dis: Surf = { layer: 'PLASTER', col: [206, 200, 186] }, H = 3.15;
  // ocak: arkadaki kapalı bölüm; önünde tezgâh, raf, semaver
  const N = Frame.edge(37.4, 19.3, 27.3, 19.3), S = Frame.edge(27.3, 21.9, 37.4, 22.4), E = Frame.edge(37.4, 22.4, 37.4, 19.3), W = Frame.edge(27.3, 19.3, 27.3, 21.9); for (const [f, s] of [[S, dis], [E, dis], [W, dis], [N, ks]] as const) f.rect(g, 0, f.len, y - 0.6, y + H + 0.2, 0, s);
  // odanın yan duvarları: doğuda tahta, batıda Mutaf binasının köşesine kadar
  for (const [a, b] of [[[37.4, 19.3], [37.4, 14.9]], [[26.9, 18], [27.3, 19.3]]] as const) { for (const k of [Frame.edge(a[0], a[1], b[0], b[1]), Frame.edge(b[0], b[1], a[0], a[1])]) k.rect(g, 0, k.len, y - 0.4, y + H, 0.05, wd); const k = Frame.edge(a[0], a[1], b[0], b[1]); c.solidRing(xz(k.p(0, 0, -0.06), k.p(0, 0, 0.06), k.p(k.len, 0, 0.06), k.p(k.len, 0, -0.06))); }
  // çatı: iki eğimli oluklu sac, önünde ayrı ayrı sarkan üç branda
  const kat = (p: V3[], s: Surf, alt: Surf) => { g.quad(p[0]!, p[1]!, p[2]!, p[3]!, s); g.quad(p[3]!, p[2]!, p[1]!, p[0]!, alt); }, los: Surf = { ...col([40, 35, 31]), ao: 0.4 };
  kat([[28.1, y + 2.95, 14.2], [37.5, y + 2.95, 14.5], [37.5, y + H + 0.25, 22.4], [27.2, y + H + 0.25, 22]].reverse() as V3[], { layer: 'METAL', col: [150, 142, 132] }, los);
  const br: [number, number, number, number, number, RGB][] = [[37.3, 34.3, 11.7, 2.5, 2.98, [112, 122, 112]], [34.5, 31.3, 12.3, 2.62, 3.04, [146, 126, 104]], [31.5, 28.9, 12.0, 2.42, 2.92, [168, 164, 150]]];
  for (const [x0, x1, z, h0, h1, r] of br) { kat([[x0, y + h0, z], [x1, y + h0 - 0.08, z + 0.1], [x1, y + h1, 14.7], [x0, y + h1, 14.7]], { layer: 'METAL', col: r }, los); const k = Frame.edge(x0, z, x1, z + 0.1); k.rect(g, 0, k.len, y + h0 - 0.26, y + h0 + 0.01, 0.01, col([r[0] * 0.8, r[1] * 0.8, r[2] * 0.8])); }
  // oda gündüz de loş: koyu beton döşeme, saçakların arkasında inen koyu alın
  g.quad([28.2, y + 0.03, 19.3], [37.4, y + 0.03, 19.3], [37.4, y + 0.03, 14.7], [28.2, y + 0.03, 14.7], { layer: 'PLASTER', col: [70, 63, 57], ao: 0.5 }); { const k = Frame.edge(37.5, 14.75, 28.1, 14.55); k.box(g, 0, k.len, y + 2.52, y + 2.98, -0.04, 0.02, wd, ''); }
  const direk = col([74, 72, 70]); for (const [x, z, h] of [[37.1, 11.9, 2.5], [31.4, 12.3, 2.55], [29.1, 12.2, 2.4], [36.9, 14.5, 2.95], [33.6, 14.4, 2.95], [30.2, 14.3, 2.95]] as const) { lathe(g, x, z, [[0.05, y - 0.1], [0.045, y + h]], lod ? 5 : 8, direk); c.solidRing([x - 0.07, z - 0.07, x + 0.07, z - 0.07, x + 0.07, z + 0.07, x - 0.07, z + 0.07]); }
  if (lod === 2) return;
  N.box(g, 0.8, 6.2, y - 0.1, y + 1.02, 0.02, 0.5, wd, ''); N.box(g, 0.75, 6.25, y + 1.02, y + 1.07, 0, 0.56, { layer: 'MARBLE', col: [196, 188, 176] }, ''); c.solidRing(xz(N.p(0.75, 0, 0), N.p(6.25, 0, 0), N.p(6.25, 0, 0.56), N.p(0.75, 0, 0.56)));
  for (const v of [1.4, 1.82, 2.24]) { N.box(g, 0.9, 6.1, y + v - 0.03, y + v, 0.02, 0.26, wd, ''); if (!lod) for (let i = 0; i < 26; i++) if ((i * 7 + v * 10) % 5 > 1) N.box(g, 1 + i * 0.195, 1.09 + i * 0.195, y + v, y + v + 0.09 + ((i * 3) % 4) * 0.035, 0.08, 0.17, { ...col(([[176, 178, 172], [120, 58, 34], [90, 104, 92], [196, 186, 160]] as RGB[])[i % 4]!), ao: 0.55 }, 'B'); }
  N.box(g, 1.6, 4.9, y + 2.66, y + 2.7, 0.1, 0.16, glow([255, 226, 170]), 'B'); // rafın üstünde floresan N.rect(g, 7.2, 8.2, y, y + 2.1, 0.03, col([40, 34, 30])); for (const [a, b] of [[7.1, 7.2], [8.2, 8.3]] as const) N.box(g, a, b, y, y + 2.18, 0, 0.08, wd, 'u');
  for (const u of [2, 3.1]) { const p = N.p(u, 0, 0.28); lathe(g, p[0], p[2], [[0.13, y + 1.07], [0.17, y + 1.2], [0.17, y + 1.52], [0.09, y + 1.6], [0.1, y + 1.74], [0.02, y + 1.8]], 10, { layer: 'METAL', col: [214, 214, 210] }); }
  // ampuller
  for (const [x, z] of [[35, 16.4], [32, 16.4], [29.6, 16.4], [33.4, 18.4]] as const) { bar(c, [x, y + H, z], [x, y + 2.62, z], 0.008, direk); lathe(g, x, z, [[0.01, y + 2.48], [0.055, y + 2.55], [0.02, y + 2.64]], 7, glow([255, 214, 140])); }
  // kahverengi kafes paravan (balıkçı masaları ile kahve arasında)
  { const a = Frame.edge(37.3, 12.4, 36.0, 12.55), Lk = a.len, kh = board([134, 84, 54]); for (const [p, q, v, z] of [[0, 0.07, 0, 2.15], [Lk - 0.07, Lk, 0, 2.15], [0, Lk, 0.05, 0.13], [0, Lk, 2.07, 2.15]] as const) a.box(g, p, q, y + v, y + z, -0.03, 0.03, kh, ''); const n = lod ? 9 : 18, h = 1.94, w = Lk - 0.14; for (const s of [1, -1]) for (let i = -n; i < n; i++) { const e = (i / n) * h, q = (t: number, k: number): V3 => a.p(0.07 + (s > 0 ? t : w - t), y + 0.13 + Math.max(0, Math.min(h, e + t * 1.1 + k)), s * 0.006), P: V3[] = [q(0, 0), q(w, 0), q(w, 0.035), q(0, 0.035)]; g.quad(P[0]!, P[1]!, P[2]!, P[3]!, kh); g.quad(P[3]!, P[2]!, P[1]!, P[0]!, kh); } c.solidRing(xz(a.p(0, 0, -0.05), a.p(0, 0, 0.05), a.p(Lk, 0, 0.05), a.p(Lk, 0, -0.05))); }
  // masalar: açık ahşap; iskemleler siyah boru, soluk pembe minder
  const ah0: Surf = { layer: 'WOOD', col: [196, 142, 90] }, pe0 = col([198, 158, 170]), si0 = col([40, 40, 44]);
  KAHVE_MASA.forEach(([x, z, a], i) => { const h = c.hAt(x, z), t = Frame.at(x, z, Math.cos(a), Math.sin(a)), ic = z > 14.6 ? { ao: 0.6 } : {}, ah: Surf = { ...ah0, ...ic }, pe: Surf = { ...pe0, ...ic }, si: Surf = { ...si0, ...ic }; t.box(g, -0.38, 0.38, h + 0.7, h + 0.75, -0.38, 0.38, ah, 'B'); for (const e of [-0.31, 0.31]) for (const d of [-0.31, 0.31]) t.box(g, e - 0.035, e + 0.035, h - 0.05, h + 0.7, d - 0.035, d + 0.035, ah, 'uB'); c.solidRing(xz(t.p(-0.38, 0, -0.38), t.p(0.38, 0, -0.38), t.p(0.38, 0, 0.38), t.p(-0.38, 0, 0.38)));
    for (let k = 0; k < 4; k++) { const w = a + (k * Math.PI) / 2, f = Frame.at(x + Math.cos(w) * 0.68, z + Math.sin(w) * 0.68, -Math.sin(w), Math.cos(w)); f.box(g, -0.2, 0.2, h + 0.42, h + 0.47, -0.2, 0.2, pe, 'B'); f.box(g, -0.19, 0.19, h + 0.66, h + 0.88, -0.2, -0.17, pe, 'B'); if (lod) continue; for (const e of [-0.18, 0.165]) for (const d of [-0.19, 0.17]) f.box(g, e, e + 0.018, h, h + (d < 0 ? 0.88 : 0.42), d, d + 0.018, si, 'uB'); }
    if (!lod && i % 3 === 0) { const t0 = col([96, 58, 34]); t.box(g, -0.24, 0.24, h + 0.75, h + 0.785, -0.21, 0.21, t0, 'B'); for (const s of [-1, 1]) t.box(g, s * 0.12 - 0.1, s * 0.12 + 0.1, h + 0.785, h + 0.79, -0.18, 0.18, col([196, 160, 112]), 'B'); for (let k = 0; k < 12; k++) t.box(g, -0.2 + (k % 6) * 0.073, -0.165 + (k % 6) * 0.073, h + 0.79, h + 0.803, k < 6 ? -0.17 : 0.13, k < 6 ? -0.13 : 0.17, col(k % 5 < 3 ? [238, 232, 218] : [44, 34, 30]), 'uB'); } // tavla
    if (!lod) for (const [e, d] of [[-0.16, 0.12], [0.18, -0.1], [0.05, 0.2]].slice(i % 2)) { const p = t.p(e!, 0, d!); lathe(g, p[0], p[2], [[0.05, h + 0.752], [0.05, h + 0.758], [0.022, h + 0.76], [0.026, h + 0.83], [0.001, h + 0.825]], 8, col([172, 66, 34])); } });
}
