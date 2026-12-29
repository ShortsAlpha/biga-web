// Otogar yanındaki Petrol Ofisi (Street View Mart 2026, data/ref/sokak-kontrol, docs/gezi/sokak-kontrol.md): beyaz-kırmızı sundurma, altında üç ada (içteki turkuaz),
// market ile pompalar arasında altı direkten gergilerle asılı yay çatı, yol ağzında 19 m'lik kule tabela, boydan kırmızı fiyat tabelası, önü açık kemerli küçük sundurma.
// Marka yalnız yazı, renk ve elle çizilmiş sade bir kurt başıdır.
import { STATION_ISLAND } from '../places';
import { Pen } from './brands';
import { Frame, lathe, type Surf, type V3 } from './geo';
import { col } from './kit';
import { board, edgesOf, ring as circle, xz, type Ctx } from './landmarks';
import { bar, botOf, flag, vitrin } from './landmarks2';
import type { RGB } from './rng';
import { flatPoly } from './geo';
import { tris } from './roof';
import { FONT, putText } from './text';

const KIRMIZI: RGB = [212, 26, 38], AK: RGB = [246, 246, 244], TURKUAZ: RGB = [58, 162, 186], METAL = col([226, 228, 228]);
/** Sola bakan kurt başı: burun, çene, kafa, kulak, boyun. */
function kurt(c: Ctx, f: Frame, u: number, y: number, r: number, d: number, renk: RGB = AK): void {
  if (c.lod === 2) return; const p = new Pen(c.o.solid, f, u, y, r, d, renk, KIRMIZI, 8);
  for (const q of [[-1, 0.05, -0.92, -0.12, -0.3, -0.1, -0.2, 0.35], [-0.3, -0.1, 0.3, -0.3, 0.6, 0.35, 0.15, 0.5, -0.2, 0.35], [0.12, 0.47, 0.6, 0.33, 0.47, 1.05], [-0.78, -0.24, -0.1, -0.55, 0.3, -0.3, -0.3, -0.16], [-0.1, -0.55, 0.15, -1, 1.05, -0.75, 0.6, 0.35]]) p.poly(renk, q);
}
export function otogarPetrol(c: Ctx): void {
  const { lod, P } = c, g = c.o.solid, X = -1300.5, Z = -1680.2, y = c.hAt(X, Z), f = Frame.at(X, Z, -0.711, 0.703), geri = Frame.at(X, Z, 0.711, -0.703), T = y + 5, W = 12.5, D = 3.7; // u yoldan içeri artar, d marketten uzağa
  // --- pompa sundurması: beyaz alın, köşelerde kırmızı pano ve kurt, altta kırmızı kuşak
  f.box(g, -W, W, T, T + 1, -D, D, board(AK), 'B'); f.box(g, -W + 0.3, W - 0.3, T - 0.04, T + 0.03, -D + 0.3, D - 0.3, col([236, 238, 238], 0.9), 'B');
  for (const [k, w, d] of [[f, W, D], [geri, W, D], [Frame.at(X, Z, -0.703, -0.711), D, W], [Frame.at(X, Z, 0.703, 0.711), D, W]] as const) {
    const q = (a: number, b: number, a1: number, b1: number, y0: number, y1: number) => g.quad(k.p(a, T + y0, d + 0.02), k.p(b, T + y0, d + 0.02), k.p(b1, T + y1, d + 0.02), k.p(a1, T + y1, d + 0.02), board(KIRMIZI)), yol = k === geri ? 1 : k === f ? -1 : 0;
    if (!yol) { q(-w, -w * 0.1, -w, -w * 0.45, 0.02, 0.98); q(w * 0.45, w, w * 0.75, w, 0.02, 0.98); kurt(c, k, -w * 0.62, T + 0.48, 0.42, d + 0.04); }
    else { const s = (u: number) => u * yol; /* yola yakın uç */ const [a, b, e] = [s(w), s(w - 3.2), s(w - 4.6)]; if (yol > 0) q(b, a, e, a, 0.02, 0.98); else q(a, b, a, e, 0.02, 0.98); const [m, n] = [s(w - 6.5), s(-w)]; if (yol > 0) q(n, m, n, m - 0.8, 0.02, 0.5); else q(m, n, m + 0.8, n, 0.02, 0.5); kurt(c, k, s(w - 1.6), T + 0.5, 0.44, d + 0.04); }
  }
  // --- üç ada: kaldırım, geniş panolu ayak, pompa, mavi-kırmızı kutular
  [-8.33, 0, 8.33].forEach((u, i) => {
    const p = f.p(u, 0, 0), a = c.hAt(p[0], p[2]), r = i === 2 ? TURKUAZ : KIRMIZI; f.box(g, u - 2.3, u + 2.3, a - 0.3, a + 0.16, -0.55, 0.55, col([206, 204, 198]), 'uB'); c.solidRing(xz(f.p(u - 2.3, 0, -0.55), f.p(u - 2.3, 0, 0.55), f.p(u + 2.3, 0, 0.55), f.p(u + 2.3, 0, -0.55)));
    f.box(g, u - 0.25, u + 0.25, a - 0.3, T, -0.95, -0.35, METAL, 'tuB'); f.box(g, u - 0.32, u + 0.32, a + 0.1, a + 2.4, -0.98, -0.3, board(r), 'uB'); const k = Frame.at(p[0], p[2], 0.703, 0.711); // panolar yola ve içeriye bakar
    k.box(g, -1.05, 1.05, a + 2.4, T - 0.15, -0.16, 0.16, board(AK), 'B'); for (const e of [k, Frame.at(p[0], p[2], -0.703, -0.711)]) { e.rect(g, -1.05, 1.05, a + 2.55, T - 0.55, 0.17, board(r)); if (lod === 2) continue; if (i < 2) { kurt(c, e, 0, a + 3.55, 0.5, 0.19); putText(c.o.text, e, 'Petrol Ofisi', 0, a + 2.78, 0.19, 1.8, 0.19, { font: FONT.kalin, col: AK, lit: 0.01 }); } else putText(c.o.text, e, 'PO/Gaz', 0, a + 3.3, 0.4, 1.7, 0.19, { font: FONT.kalin, col: AK, lit: 0.01 }); }
    for (const v of [u - 1.3, u + 1.3]) { f.box(g, v - 0.5, v + 0.5, a + 0.16, a + 2, -0.28, 0.28, col([58, 62, 68]), 'uB'); f.box(g, v - 0.52, v + 0.52, a + 1.6, a + 2.1, -0.3, 0.3, board(i === 2 ? [226, 236, 238] : AK), 'B'); if (lod === 2) continue; for (const e of [f, geri]) { const w = e === f ? v : -v; e.rect(g, w - 0.36, w + 0.36, a + 1.12, a + 1.5, 0.29, board([150, 170, 176])); if (!lod) for (const m of [-0.3, -0.1, 0.1, 0.3]) e.box(g, w + m - 0.05, w + m + 0.05, a + 0.5, a + 0.95, 0.28, 0.38, col(m < 0 ? [30, 30, 32] : r), ''); } }
    if (!lod) { f.box(g, u - 2.2, u - 1.95, a + 0.16, a + 1.3, -0.3, 0.3, col([236, 236, 234]), 'u'); f.box(g, u - 2.21, u - 1.94, a + 1, a + 1.35, -0.31, 0.31, col([44, 84, 190]), ''); }
  });
  // --- yay çatı ve direkler
  const u0 = 0.4, u1 = 10.6, K = lod === 2 ? 4 : 10, yay = (k: number): [number, number] => [-2.7 - 8.5 * k, y + 6.1 - 1.3 * k + 1.7 * Math.sin(Math.PI * k)], zar: Surf = { layer: 'MEMBRANE', col: [244, 243, 236] };
  for (let i = 0; i < K; i++) { const [d0, h0] = yay(i / K), [d1, h1] = yay((i + 1) / K), a = f.p(u0, h0, d0), b = f.p(u1, h0, d0), e = f.p(u1, h1, d1), q = f.p(u0, h1, d1); g.quad(a, b, e, q, zar); g.quad(b, a, q, e, { ...zar, ao: 0.8 }); if (lod < 2) for (const u of [u0, 2.44, 4.48, 6.52, 8.56, u1]) bar(c, f.p(u, h0 - 0.12, d0), f.p(u, h1 - 0.12, d1), 0.08, METAL); }
  for (let i = 0; i < 6; i++) {
    const u = 0.6 + i * 1.96, p = f.p(u, 0, -11.3), top: V3 = [p[0], y + 9.8, p[2]]; f.box(g, u - 0.12, u + 0.12, y + 3.9, y + 9.9, -11.42, -11.18, METAL, 'uB'); if (lod === 2) continue;
    for (const k of [0.3, 0.62]) { const [d, h] = yay(k); bar(c, top, f.p(u, h, d), 0.035, METAL); } for (const d of [-15, -17.2]) bar(c, top, f.p(u, y + 4.35, d), 0.05, METAL);
  }
  // --- market: beyaz kare panelli; pompaya bakan yüz camlı, alnı kırmızı-beyaz; yola bakan yüzde tek cam kapı
  const h = 4.3, E = edgesOf(P), pan: Surf = { layer: 'PANEL', col: [240, 241, 240] };
  for (const e of E) {
    const nx = -e.tz, nz = e.tx, on = nx * -0.703 + nz * -0.711 > 0.9, yol = nx * 0.711 + nz * -0.703 > 0.9; e.rect(g, 0, e.len, botOf(P), P.y0 + h, 0, pan);
    if (on) { vitrin(c, e, 0.5, e.len - 0.5, P.y0 + 0.1, P.y0 + 2.9, 0.05, 'S_MARKET', [90, 94, 98], 5); e.box(g, 0, e.len, P.y0 + 3, P.y0 + 3.9, 0, 0.3, board(KIRMIZI), ''); e.box(g, 0, e.len, P.y0 + 3.62, P.y0 + 3.92, 0.02, 0.33, board(AK), ''); if (lod < 2) putText(c.o.text, e, 'Market', e.len / 2, P.y0 + 3.16, 0.32, 2, 0.32, { font: FONT.kalin, col: AK, lit: 0.01 }); }
    if (yol) vitrin(c, e, e.len - 2.8, e.len - 0.8, P.y0 + 0.05, P.y0 + 2.5, 0.05, 'S_MARKET', [60, 64, 68], 2);
    e.box(g, 0, e.len, P.y0 + h - 0.1, P.y0 + h + 0.12, -0.2, 0.05, METAL, '');
  }
  const t = tris(P.p); flatPoly(g, t.pts, t.t, P.y0 + h, { layer: 'FLAT', col: [150, 146, 144] });
  // --- 19 m'lik kule tabela, batı ağzında; levha yol boyunca okunur
  { const x = -1307.5, z = -1711, a = c.hAt(x, z), k = Frame.at(x, z, -0.711, 0.703); lathe(g, x, z, [[0.62, a - 0.4], [0.55, a + 2], [0.44, a + 15]], lod ? 10 : 18, METAL); c.solidRing(circle(x, z, 0.65, 10)); k.box(g, -2.1, 2.1, a + 14.6, a + 19, -0.55, 0.55, board(KIRMIZI), 'B'); for (const e of [k, Frame.at(x, z, 0.711, -0.703)]) { kurt(c, e, 0, a + 17.4, 1.15, 0.57); if (lod < 2) putText(c.o.text, e, 'Petrol Ofisi', 0, a + 15.4, 0.5, 3.7, 0.57, { font: FONT.kalin, col: AK, lit: 0.01 }); } }
  // --- fiyat tabelası: boydan kırmızı, çim adada
  { const x = -1279.5, z = -1702.6, a = c.hAt(x, z), k = Frame.at(x, z, -0.711, 0.703); k.box(g, -1.2, 1.2, a - 0.4, a + 9, -0.26, 0.26, board(KIRMIZI), 'B'); c.solidRing(xz(k.p(-1.2, 0, -0.28), k.p(-1.2, 0, 0.28), k.p(1.2, 0, 0.28), k.p(1.2, 0, -0.28)));
    if (lod < 2) for (const e of [k, Frame.at(x, z, 0.711, -0.703)]) { kurt(c, e, 0, a + 8, 0.62, 0.28); putText(c.o.text, e, 'Petrol Ofisi', 0, a + 6.85, 0.3, 2.1, 0.28, { font: FONT.kalin, col: AK, lit: 0.01 }); for (let i = 0; i < 3; i++) { e.rect(g, -0.1, 0.95, a + 5.75 - i * 0.72, a + 6.25 - i * 0.72, 0.28, board([92, 112, 112])); e.rect(g, -0.95, -0.25, a + 5.9 - i * 0.72, a + 6.08 - i * 0.72, 0.28, board([236, 190, 190])); } ['Tchibo', 'V/MAX', 'PO/Gaz', 'maxima'].forEach((s, i) => { const v = a + 2.95 - i * 0.62; e.rect(g, -0.95, 0.95, v, v + 0.42, 0.28, board(AK)); putText(c.o.text, e, s, 0, v + 0.12, 0.2, 1.6, 0.3, { font: FONT.kalin, col: i === 2 ? [40, 90, 170] : i === 1 ? KIRMIZI : [60, 50, 40], lit: 0.01 }); }); } }
  // --- çim adanın alçak bordürü; ağızlarda bel boyu kırmızı-beyaz dikme
  const n = STATION_ISLAND.length; for (let i = 0; i < n; i += 2) { const e = Frame.edge(STATION_ISLAND[i]!, STATION_ISLAND[i + 1]!, STATION_ISLAND[(i + 2) % n]!, STATION_ISLAND[(i + 3) % n]!), k = Math.ceil(e.len / 3); for (let j = 0; j < k; j++) { const a = (e.len * j) / k, b = (e.len * (j + 1)) / k, p = e.p((a + b) / 2, 0, 0), v = c.hAt(p[0], p[2]); e.box(g, a, b, v - 0.2, v + 0.13, -0.1, 0.1, col([196, 194, 188]), ''); } }
  for (const [x, z] of [[-1286.8, -1706.4], [-1272, -1691.6]] as const) { const v = c.hAt(x, z), k = Frame.at(x, z, -0.711, 0.703); k.box(g, -0.09, 0.09, v - 0.2, v + 0.55, -0.05, 0.05, board(AK), 'uB'); k.box(g, -0.24, 0.24, v + 0.55, v + 1.15, -0.05, 0.05, board(KIRMIZI), 'B'); }
  // --- doğu sınırı: kooperatifin mavi levhası, ağızda bayrak
  { const e = Frame.edge(-1260, -1668, -1254.5, -1661.5), p = e.p(4.2, 0, 0), v = c.hAt(p[0], p[2]); for (const k of [e, Frame.at(-1254.5, -1661.5, -e.tx, -e.tz)]) { if (k === e) { k.box(g, 1, 7.5, v + 3.2, v + 4.4, 0.05, 0.14, board([36, 62, 150]), 'B'); if (lod < 2) { putText(c.o.text, k, 'S.S. BİGA MOTORLU', 4.25, v + 3.86, 0.34, 6, 0.16, { font: FONT.kalin, col: AK, lit: 0.01 }); putText(c.o.text, k, 'TAŞIYICILAR KOOP.', 4.25, v + 3.36, 0.34, 6, 0.16, { font: FONT.kalin, col: AK, lit: 0.01 }); } } } if (!c.onRoad(-1262.4, -1675)) flag(c, -1262.4, -1675, 12, 0.69, 0.724); }
}
/** Market yanındaki açık sundurma: arkada üç kalın beyaz ayak, öne doğru yükselen yay çatı, kirli beyaz arka perde, önde kırmızı-beyaz alın. */
export function yaySundurma(c: Ctx): void {
  const g = c.o.solid, y = c.P.y0, f = Frame.edge(-1271, -1674, -1277.5, -1668), L = f.len, B = -5.1, K = c.lod === 2 ? 3 : 7, zar: Surf = { layer: 'MEMBRANE', col: [232, 230, 220] }, yay = (k: number): [number, number] => { const w = (k * Math.PI) / 2; return [B + 5.9 * (1 - Math.cos(w)), y + 2.5 + 2 * Math.sin(w)]; }; c.zeminKat([]);
  for (const u of [0.25, L / 2, L - 0.25]) { f.box(g, u - 0.24, u + 0.24, y - 0.4, y + 2.55, B - 0.24, B + 0.24, METAL, 'tuB'); c.solidRing(xz(f.p(u - 0.24, 0, B - 0.24), f.p(u + 0.24, 0, B - 0.24), f.p(u + 0.24, 0, B + 0.24), f.p(u - 0.24, 0, B + 0.24))); for (let i = 0; i < K; i++) { const [d0, h0] = yay(i / K), [d1, h1] = yay((i + 1) / K); bar(c, f.p(u, h0 - 0.1, d0), f.p(u, h1 - 0.1, d1), 0.15, METAL); } }
  for (let i = 0; i < K; i++) { const [d0, h0] = yay(i / K), [d1, h1] = yay((i + 1) / K), a = f.p(0, h0, d0), b = f.p(L, h0, d0), e = f.p(L, h1, d1), q = f.p(0, h1, d1); g.quad(b, a, q, e, zar); g.quad(a, b, e, q, { ...zar, ao: 0.75 }); }
  f.box(g, 0.4, L - 0.4, y + 0.15, y + 2.4, B - 0.03, B + 0.03, col([204, 199, 186]), 'B'); c.solidRing(xz(f.p(0, 0, B - 0.05), f.p(L, 0, B - 0.05), f.p(L, 0, B + 0.05), f.p(0, 0, B + 0.05)));
  const [d, h] = yay(1); f.box(g, -0.1, L + 0.1, h - 0.1, h + 0.6, d, d + 0.12, board(AK), 'B'); f.box(g, -0.1, L * 0.62, h - 0.08, h + 0.58, d + 0.02, d + 0.14, board(KIRMIZI), '');
}
