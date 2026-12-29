// Cephe kaydına sığmayan, elle eklenen parçalar: kayıttan çizilen binanın üstüne konur (kayit.ts).
import { edgesOf, board, xz, type Ctx } from './landmarks';
import { catiPanosu } from './meydan';
import { yuzBul } from './kayit';
import { KURTULUS } from './kayitKurtulus';
import { Frame } from './geo';
import { FONT, putText } from './text';
import { MODE } from './layers';
import { bar } from './landmarks2';
import { dish } from './roof';
import { Rng } from './rng';
import { TEKEL_EK } from './tekel';

/** (nx, nz) yönüne bakan en uzun kenar. */
const yone = (c: Ctx, nx: number, nz: number) => edgesOf(c.P).reduce((a, e) => ((-e.tz * nx + e.tx * nz) * e.len > (-a.tz * nx + a.tx * nz) * a.len ? e : a));
/** Kayıtlı yüzün `d` metre öne alınmış çerçevesi; yön derece (kuzey 0, doğu 90). */
const yuz = (c: Ctx, yon: number, d: number): Frame => { const a = (yon * Math.PI) / 180, { f } = yuzBul(c, edgesOf(c.P), Math.sin(a), -Math.cos(a)); const q = f.p(0, 0, d), z = f.p(f.len, 0, d); return Frame.edge(q[0], q[2], z[0], z[2]); };
/** Kasaplar ile balıkçılar ara yolunun köşesi (Eylül 2023): kırmızı parti bandı köşeyi döner, üstünde ay yıldızlı pano; altında MURAT BALIK EVİ, beyaz ayak, yağmur borusu, bej depo kapısı, iki beyaz elektrik dolabı, üstü örtülü el arabası. */
function muratKosesi(c: Ctx, K: Frame): void {
  const F = edgesOf(c.P).find((e) => -e.tz > 0.97 && e.len > 5 && e.len < 9); if (!F) return; const g = c.o.solid, mat = (col: [number, number, number]) => ({ layer: 'WHITE' as const, col }), L = F.len, y = c.P.y0 + 0.02, y1 = y + 3.6, kr = board([211, 38, 46]), pano = board([200, 30, 38]), bz = board([244, 243, 238]), a = L - 3.9;
  F.box(g, 0.1, 0.75, y1, y + 12, 0, 0.03, { layer: 'PANEL', col: [165, 51, 44] }, 'u');
  F.box(g, a, L + 0.12, y1 - 0.02, y1 + 1.1, 0, 0.12, kr, ''); K.box(g, -0.12, 4.6, y1 - 0.02, y1 + 1.1, 0, 0.12, kr, ''); F.box(g, a, L + 0.08, y1 + 1.14, y1 + 3.5, 0, 0.08, pano, ''); K.box(g, -0.08, 2.4, y1 + 1.14, y1 + 3.5, 0, 0.08, pano, '');
  F.box(g, a + 0.25, L, y1 - 0.98, y1 - 0.08, 0, 0.14, bz, ''); F.box(g, L - 1.1, L + 0.03, y - 0.5, y1 - 0.98, 0, 0.05, { layer: 'PLASTER', col: [240, 240, 236] }, 'u');
  F.rect(g, 0.95, 3.0, y - 0.5, y + 2.4, 0.03, { layer: 'SHUTTER', col: [190, 194, 158] }); if (c.lod === 2) return;
  const yz = { font: FONT.serif, col: [246, 240, 236] as [number, number, number], lit: 0.01 }; putText(c.o.text, F, 'CUMHURİYET', (a + L) / 2, y1 + 0.62, 0.3, 3.4, 0.15, yz); putText(c.o.text, F, 'HALK PARTİSİ', (a + L) / 2, y1 + 0.17, 0.3, 3.4, 0.15, yz); putText(c.o.text, K, 'CUMHURİYET HALK PARTİSİ', 2.25, y1 + 0.38, 0.32, 4.1, 0.15, yz);
  putText(c.o.text, F, 'MURAT BALIK EVİ', (a + 0.25 + L) / 2, y1 - 0.48, 0.27, 3.3, 0.17, { font: FONT.serif, col: [34, 38, 42], lit: 0.01 }); for (let i = 0; i < 6; i++) F.rect(g, a + 0.45 + i * 0.54, a + 0.89 + i * 0.54, y1 - 0.9, y1 - 0.62, 0.15, board(i % 2 ? [150, 170, 60] : [214, 200, 70]));
  ayakkabiTezgahi(c, K, 0.12, 1.62); ayakkabiTezgahi(c, K, 1.78, 3.5); ayakkabiTezgahi(c, K, 5.0, 7.3);
  K.box(g, 0.3, 1.5, y + 2.02, y + 2.32, 0.1, 0.16, board([38, 84, 160]), ''); putText(c.o.text, K, 'POLARIS', 0.9, y + 2.09, 0.16, 1, 0.18, { font: FONT.kalin, col: [246, 246, 244], lit: 0.01 });
  const yy = y1 + 2.3, n = 20, daire = (u: number, r: number, d: number, s: ReturnType<typeof board>): void => { for (let i = 0; i < n; i++) { const p = (k: number) => F.p(u + Math.cos((k / n) * 6.2832) * r, yy + Math.sin((k / n) * 6.2832) * r, d); g.quad(F.p(u, yy, d), p(i), p(i + 1), p(i + 1), s); } }; daire(a + 1.35, 0.8, 0.085, bz); daire(a + 1.56, 0.64, 0.09, pano); // ay
  for (let i = 0; i < 5; i++) { const w = Math.PI + (i * 2 * Math.PI) / 5, u = a + 2.55, p = (r: number, t: number) => F.p(u + Math.cos(t) * r, yy + Math.sin(t) * r, 0.09); g.quad(p(0, 0), p(0.16, w - 0.628), p(0.42, w), p(0.16, w + 0.628), bz); }
  const bej = mat([176, 180, 146]); for (const [p, q, v, z] of [[0.85, 0.95, -0.4, 2.5], [3, 3.1, -0.4, 2.5], [0.85, 3.1, 2.4, 2.5], [1.94, 2.01, -0.4, 2.4]] as const) F.box(g, p, q, y + v, y + z, 0, 0.07, bej, 'u'); // depo kapısı
  const ko = mat([58, 62, 70]), A = F.p(0.5, y + 2.95, 0.02), B = F.p(3.35, y + 2.95, 0.02), C = F.p(3.35, y + 2.6, 0.85), D = F.p(0.5, y + 2.6, 0.85); g.quad(D, C, B, A, ko); g.quad(A, B, C, D, ko); F.box(g, 0.5, 3.35, y + 2.44, y + 2.61, 0.83, 0.86, ko, '');
  const br = mat([236, 238, 238]); for (const [p, q] of [[F.p(a - 0.15, y + 9.5, 0.12), F.p(a - 0.15, y1 + 0.1, 0.12)], [F.p(a - 0.15, y1 + 0.1, 0.12), F.p(a + 0.1, y1 - 1.12, 0.12)], [F.p(a + 0.1, y1 - 1.12, 0.12), F.p(L - 1.3, y1 - 1.95, 0.16)], [F.p(L - 1.3, y1 - 1.95, 0.16), F.p(L - 1.25, y - 0.1, 0.14)]] as const) bar(c, p, q, 0.055, br);
  for (const u of [L - 3.35, L - 2.35]) { const p = F.p(u, 0, 0.5), v = c.hAt(p[0], p[2]); F.box(g, u - 0.43, u + 0.43, v - 0.2, v + 1.25, 0.22, 0.68, mat([232, 232, 226]), 'B'); F.box(g, u - 0.47, u + 0.47, v + 1.25, v + 1.3, 0.18, 0.73, mat([214, 214, 208]), 'B'); F.rect(g, u - 0.006, u + 0.006, v + 0.08, v + 1.2, 0.685, board([150, 152, 150])); c.solidRing(xz(F.p(u - 0.45, 0, 0.05), F.p(u + 0.45, 0, 0.05), F.p(u + 0.45, 0, 0.7), F.p(u - 0.45, 0, 0.7))); }
  { const u = 0.1, p = F.p(u, 0, 0.75), v = c.hAt(p[0], p[2]), sb = mat([190, 194, 196]), br2 = mat([198, 200, 198]); F.box(g, u - 0.75, u + 0.75, v + 0.55, v + 1.0, 0.35, 1.15, sb, 'B'); F.box(g, u - 0.7, u + 0.7, v + 1.0, v + 1.35, 0.4, 1.1, mat([126, 140, 146]), ''); F.box(g, u - 0.82, u + 0.82, v + 1.35, v + 1.68, 0.28, 1.22, br2, 'B'); F.box(g, u - 0.6, u + 0.6, v + 1.68, v + 1.8, 0.45, 1.05, br2, 'B'); for (const e of [-0.68, 0.64]) F.box(g, u + e, u + e + 0.04, v, v + 0.55, 1.05, 1.09, sb, 'tuB'); const m = 12, w = (r: number, k: number) => F.p(u + Math.cos((k / m) * 6.2832) * r, v + 0.32 + Math.sin((k / m) * 6.2832) * r, 1.17); for (let k = 0; k < m; k++) g.quad(w(0.24, k), w(0.32, k), w(0.32, k + 1), w(0.24, k + 1), board([34, 34, 36])); c.solidRing(xz(F.p(u - 0.8, 0, 0.3), F.p(u + 0.8, 0, 0.3), F.p(u + 0.8, 0, 1.2), F.p(u - 0.8, 0, 1.2))); }
  if (!c.lod) { const r = new Rng(5445); for (const [u, v] of [[1.6, 0.5], [2.5, 1.5], [1.9, 2.6]] as const) { const p = F.p(u, 0, 0.45); dish(g, p[0], y1 + v, p[2], r); } }
}
/** Kaldırıma dizili ayakkabı tezgâhı: kırmızı kasalar üstünde iki kademeli tahta, üstünde sık sıra çift çift ayakkabı. */
function ayakkabiTezgahi(c: Ctx, K: Frame, a: number, b: number): void {
  const g = c.o.solid, r = new Rng(Math.round(a * 97) + 5), m = K.p((a + b) / 2, 0, 0.5), y = c.hAt(m[0], m[2]), tahta = { layer: 'WOOD' as const, col: [176, 140, 100] as [number, number, number] }, kasa = { layer: 'WHITE' as const, col: [186, 34, 40] as [number, number, number] }, R: [number, number, number][] = [[28, 28, 32], [44, 52, 88], [96, 62, 42], [214, 210, 202], [150, 40, 60], [196, 120, 150], [70, 70, 74], [120, 92, 60], [40, 84, 140]];
  for (const [d0, d1, h] of [[0.12, 0.5, 0.78], [0.5, 0.94, 0.46]] as const) {
    K.box(g, a, b, y + h - 0.05, y + h, d0, d1, tahta, 'B'); for (let u = a + 0.05; u < b - 0.3; u += 0.62) K.box(g, u, u + 0.42, y, y + h - 0.05, d0 + 0.05, d1 - 0.04, kasa, 'uB');
    if (c.lod) { K.box(g, a + 0.03, b - 0.03, y + h, y + h + 0.08, d0 + 0.03, d1 - 0.03, { layer: 'WHITE', col: [78, 66, 70] }, 'uB'); continue; }
    for (let u = a + 0.05; u < b - 0.2; u += 0.235) for (const d of [d0 + 0.03, (d0 + d1) / 2 + 0.01]) { const s = { layer: 'WHITE' as const, col: r.pick<[number, number, number]>(R) }, w = (d1 - d0) / 2 - 0.05; for (const e of [0, 0.1]) { K.box(g, u + e, u + e + 0.085, y + h, y + h + 0.045, d, d + w, s, 'uB'); K.box(g, u + e + 0.008, u + e + 0.077, y + h + 0.045, y + h + 0.095, d, d + w * 0.45, s, 'uB'); } }
  }
  c.solidRing(xz(K.p(a, 0, 0.05), K.p(b, 0, 0.05), K.p(b, 0, 0.94), K.p(a, 0, 0.94)), y - 0.5, y + 0.95);
}
/** Aynı binanın avluya bakan uzun yüzü: GÜVEN MÜZİK çıkma levhası, çanaklar, borular. */
function araYolYuzu(c: Ctx): void {
  const F = edgesOf(c.P).find((e) => -e.tz > 0.8 && e.len > 20); if (!F || c.lod === 2) return; const g = c.o.solid, y = c.P.y0 + 0.02, u = 7.6, p = F.p(u, 0, 0.62);
  for (const s of [1, -1]) { const k = Frame.at(p[0], p[2], -F.tz * s, F.tx * s); k.box(g, -0.5, 0.5, y + 2.75, y + 3.35, 0, 0.05, board([244, 243, 240]), ''); putText(c.o.text, k, 'GÜVEN', 0, y + 3.08, 0.18, 0.8, 0.06, { font: FONT.kalin, col: [196, 40, 44], lit: 0.01 }); putText(c.o.text, k, 'MÜZİK', 0, y + 2.83, 0.18, 0.8, 0.06, { font: FONT.kalin, col: [196, 40, 44], lit: 0.01 }); }
  F.box(g, u - 0.02, u + 0.02, y + 3.36, y + 3.4, 0, 1.15, board([70, 72, 76]), 'B'); if (c.lod) return; const r = new Rng(97); for (const [a, v] of [[10.5, 7.4], [13.2, 6.2], [16.4, 9.3], [21, 7.8]] as const) { const q = F.p(a, 0, 0.45); dish(g, q[0], y + v, q[2], r); }
}
export const EK: Record<string, (c: Ctx) => void> = {
  ...KURTULUS,
  ...TEKEL_EK,
  /** DenizBank binası: ortadaki balkonların korkuluğu kiremit tuğla örme, üstünde ince boru; solda iki mavi para makinesi. */
  w1323974929: (c) => {
    const f = yuz(c, 13, 0), L = f.len, g = c.o.solid, y = c.P.y0 + 0.02 + 3.6, u0 = (3 * L) / 8 + 0.06, u1 = (5 * L) / 8 - 0.06, F = Frame.at(f.ox - f.tz, f.oz + f.tx, f.tx, f.tz);
    for (let k = 1; k < 6; k++) { const v = y + k * 2.8; F.box(g, u0, u1, v - 0.05, v + 0.78, 0.96, 1.08, { layer: 'BRICK', col: [214, 178, 160] }, ''); for (const [p, q] of [[u0, u0 + 0.1], [u1 - 0.1, u1]] as const) F.box(g, p, q, v - 0.05, v + 0.78, 0, 0.98, { layer: 'BRICK', col: [214, 178, 160] }, ''); if (c.lod < 2) F.box(g, u0, u1, v + 0.95, v + 1, 1, 1.05, board([206, 208, 210]), ''); }
    if (c.lod === 2) return; const T = 4 / 13; for (const [i, u] of [[0, L * T + 0.75], [1, L * T + 2]] as const) { const p = f.p(u, 0, 0.3), v = c.hAt(p[0], p[2]) + 0.25; f.box(g, u - 0.55, u + 0.55, v - 0.5, v + 2.3, 0.02, 0.14, board([24, 104, 190]), ''); f.box(g, u - 0.4, u + 0.4, v + 0.9, v + 1.65, 0.14, 0.18, board([206, 212, 216]), ''); f.rect(g, u - 0.24, u + 0.16, v + 1.2, v + 1.55, 0.19, board([60, 110, 160])); f.box(g, u - 0.45, u + 0.45, v + 1.85, v + 2.1, 0.14, 0.34, board([240, 242, 244]), ''); void i; }
    // kuzeydoğu köşe: verev duran, tuğla parapetli camlı balkonlar; altında KADINCA KUAFÖR
    const b0 = f.p(0.25, 0, 0.55), nx = (-f.tz - f.tx) / Math.SQRT2, nz = (f.tx - f.tz) / Math.SQRT2, K = Frame.at(b0[0], b0[2], nz, -nx);
    for (let k = 1; k < 6; k++) { const v = y + k * 2.8; K.box(g, -1.5, 1.5, v - 0.15, v + 0.85, -0.9, 0.9, { layer: 'BRICK', col: [214, 178, 160] }, ''); K.box(g, -1.46, 1.46, v + 0.85, v + 2.65, -0.9, 0.86, board([222, 224, 222]), ''); for (let q = 0; q < 2; q++) K.pic(g, -1.4 + q * 1.42, -0.02 + q * 1.42, v + 0.92, v + 2.55, 0.87, { layer: 'WIN_PVC2', mode: MODE.SUB, variant: (k + q) & 3, lit: 0.3 + ((k * 5 + q) % 7) / 12 }); }
    K.box(g, -1.7, 1.7, y + 1.5, y + 2.5, 0.35, 0.75, board([90, 100, 114]), ''); putText(c.o.text, K, 'KADINCA', 0, y + 2.04, 0.34, 2.8, 0.78, { font: FONT.kalin, col: [226, 222, 208], lit: 0.01 }); putText(c.o.text, K, 'KUAFÖR', 0, y + 1.6, 0.34, 2.6, 0.78, { font: FONT.kalin, col: [226, 222, 208], lit: 0.01 });
  },
  /** Erdem Tahtakale'nin doğusu: BTM'ye kadar yuvarlak sırtlı beyaz belediye tentesi, altında açık çay yeri (masalar kayıttan). */
  e61: (c) => {
    const f = yuz(c, 195, 0), L = f.len, g = c.o.solid, q = f.p(L + 2.2, 0, 1), y = c.hAt(q[0], q[2]) + 2.55, a = L + 0.05, w = 4.5, n = c.lod ? 5 : 10, bz = board([242, 242, 238]), Y = (t: number) => y + 0.55 * Math.sin(t * Math.PI), D = 2.6, z = -0.6;
    for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, u0 = a + w * t0, u1 = a + w * t1; g.quad(f.p(u0, Y(t0), D), f.p(u1, Y(t1), D), f.p(u1, Y(t1), z), f.p(u0, Y(t0), z), bz); g.quad(f.p(u1, Y(t1), D), f.p(u0, Y(t0), D), f.p(u0, Y(t0), z), f.p(u1, Y(t1), z), board([214, 214, 208])); f.rect(g, u0, u1, y - 0.32, y, D + 0.01, bz); g.quad(f.p(u0, y, D + 0.01), f.p(u1, y, D + 0.01), f.p(u1, Y(t1), D + 0.01), f.p(u0, Y(t0), D + 0.01), bz); }
    if (c.lod === 2) return; putText(c.o.text, f, 'Gönüllerin Şehri Biga', a + w / 2, y - 0.2, 0.24, w * 0.7, D + 0.04, { font: FONT.elyazi, col: [42, 58, 106], lit: 0.01 });
    for (const u of [a + 0.1, a + w - 0.1]) { const p = f.p(u, 0, D - 0.08), v = c.hAt(p[0], p[2]); f.box(g, u - 0.04, u + 0.04, v - 0.1, y, D - 0.12, D - 0.04, board([230, 230, 226]), 'tuB'); c.solidRing(xz(f.p(u - 0.08, 0, D - 0.16), f.p(u + 0.08, 0, D - 0.16), f.p(u + 0.08, 0, D), f.p(u - 0.08, 0, D))); }
  },
  /** Kasaplar köşesi: Mutaf Ticaret'in koyu bandı köşeyi döner. */
  w1323975445: (c) => {
    const a = yuz(c, 285, 0), b = yuz(c, 20, 0), y = c.P.y0 + 0.02 + 3.6 - 0.1 - 1.4, k = a.p(0, 0, 0), A = a.p(0, 0, 0.9), B = b.p(b.len, 0, 0.9), M: [number, number] = [A[0] + B[0] - k[0], A[2] + B[2] - k[2]], s = board([47, 47, 49]);
    for (const [p, q] of [[[M[0], M[1]], [A[0], A[2]]], [[B[0], B[2]], [M[0], M[1]]]] as [number[], number[]][]) Frame.edge(p[0]!, p[1]!, q[0]!, q[1]!).rect(c.o.solid, 0, Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!), y, y + 1.4, 0, s);
    for (const [v, up] of [[y, false], [y + 1.4, true]] as const) { const P = [[k[0], k[2]], [A[0], A[2]], M, [B[0], B[2]]].map((p) => [p[0]!, v, p[1]!] as [number, number, number]); if (up) c.o.solid.quad(P[0]!, P[3]!, P[2]!, P[1]!, s); else c.o.solid.quad(P[0]!, P[1]!, P[2]!, P[3]!, s); }
    muratKosesi(c, b); araYolYuzu(c);
  },
  /** Meydancık köşesindeki mozaik bina: kat aralarında lacivert, altın ve beyaz eşkenar dörtgen bezemeler. */
  w1323974970: (c) => {
    if (c.lod === 2) return; const f = yuz(c, 13, 0), L = f.len, g = c.o.solid, y = c.P.y0 + 0.02 + 3.8, bez = (F: Frame, u: number, v: number): void => { for (const [r, q, d] of [[1, [60, 66, 104], 0.03], [0.78, [226, 224, 214], 0.034], [0.56, [206, 164, 60], 0.038], [0.34, [60, 66, 104], 0.042]] as const) g.quad(F.p(u, v - 0.42 * r, d), F.p(u + 0.75 * r, v, d), F.p(u, v + 0.42 * r, d), F.p(u - 0.75 * r, v, d), board([...q])); };
    for (const [p, q, n, d] of [[0.17, 0.5, 2, 0], [0.5, 1, 3, 0.8]] as const) { const F = Frame.at(f.ox - f.tz * d, f.oz + f.tx * d, f.tx, f.tz); for (let i = 0; i < n; i++) bez(F, L * (p + ((i + 0.5) / n) * (q - p)), y + 3 - 0.02 + 0.45); }
  },
  /** Kıbrıs Şehitleri'nin güney başı: çatıda koyu kahve istikbal panosu, altın dalgalı. */
  w1323975180: (c) => {
    const { o, P, lod } = c, y = P.y0 + P.b.h, a = yone(c, 0.1, -1).p(1.6, 0, -1.4), f = catiPanosu(c, a[0], a[2], -0.5, -0.866, 6, y + 1.2, y + 4.1, [74, 46, 38]);
    if (lod === 2) return;
    putText(o.text, f, 'istikbal', 0, y + 1.62, 0.95, 5, 0.03, { font: FONT.kalin, col: [246, 244, 238], lit: 0.01, slant: 0.14 });
    for (let k = 0; k < 3; k++) for (let i = 0; i < 6; i++) { const u = -0.75 + i * 0.25, w = (q: number) => y + 3.05 + k * 0.24 + Math.sin(q * 3.2) * 0.09; o.solid.quad(f.p(u, w(u), 0.03), f.p(u + 0.25, w(u + 0.25), 0.03), f.p(u + 0.25, w(u + 0.25) + 0.13, 0.03), f.p(u, w(u) + 0.13, 0.03), board([226, 178, 96])); }
  },
  /** İstiklal ile Kıbrıs Şehitleri köşesi: çatıda Kıbrıs Şehitleri'ne bakan beko panosu. */
  w1323975258: (c) => {
    const { o, P, lod } = c, S = yone(c, 0.1, 1), y = P.y0 + P.b.h, a = S.p(S.len * 0.62, 0, -3.2);
    const f = catiPanosu(c, a[0], a[2], 0.906, -0.42, 7, y + 0.9, y + 6.4, [30, 106, 190]);
    f.box(o.solid, -2.6, 2.6, y + 6.5, y + 8.2, -0.12, 0.02, board([238, 242, 244]), 'B');
    if (lod === 2) return;
    putText(o.text, f, 'beko', 0, y + 6.85, 0.95, 4, 0.04, { font: FONT.duz, col: [34, 150, 190], lit: 0.01 });
    ["AVRUPA'DAKİ", 'MİLYONLARCA', 'EVİN TERCİHİ'].forEach((t, i) => putText(o.text, f, t, 0, y + 4.7 - i * 1.1, 0.66, 5.8, 0.03, { font: FONT.kalin, col: [246, 246, 244], lit: 0.01 }));
  },
};
