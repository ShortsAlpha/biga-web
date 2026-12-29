// Kurtuluş, Atatürk ve Kesenkes: cephe kaydına sığmayan parçalar (docs/gezi/kurtulus.md). Kayıttan çizilen binanın üstüne konur (kayitEk.ts).
import { cali, boyCam } from './evler';
import { Frame, type Surf } from './geo';
import { yuzBul } from './kayit';
import { board, edgesOf, xz, type Ctx } from './landmarks';
import { bar } from './landmarks2';
import { MODE } from './layers';
import type { RGB } from './rng';
import { klima, masaTakim, semsiye, tente } from './sira';
import { FONT, putText, type FontId } from './text';

/** Kayıtlı yüzün `d` metre öne alınmış çerçevesi; yön derece (kuzey 0, doğu 90). */
const yuz = (c: Ctx, yon: number, d = 0, tek = false): Frame => { const a = (yon * Math.PI) / 180, { f } = yuzBul(c, edgesOf(c.P), Math.sin(a), -Math.cos(a), tek), q = f.p(0, 0, d), z = f.p(f.len, 0, d); return Frame.edge(q[0], q[2], z[0], z[2]); };
const boya = (col: RGB): Surf => ({ layer: 'WHITE', col });
const cam = (col: RGB, lit = 0.35): Surf => ({ layer: 'WHITE', mode: MODE.SIGN, variant: 1, col, lit });
const yaz = (c: Ctx, f: Frame, s: string, u: number, y: number, cap: number, w: number, d: number, col: RGB, font: FontId = FONT.kalin): void => { if (c.lod < 2) putText(c.o.text, f, s, u, y, cap, w, d, { font, col, lit: 0.01 }); };
/** Yassı şekil: köşeler (u, y), karşıdan bakınca saat yönünün tersine. */
const sekil = (c: Ctx, f: Frame, d: number, s: Surf, ...p: [number, number][]): void => { for (let i = 1; i + 1 < p.length; i++) c.o.solid.quad(f.p(p[0]![0], p[0]![1], d), f.p(p[i]![0], p[i]![1], d), f.p(p[i + 1]![0], p[i + 1]![1], d), f.p(p[i + 1]![0], p[i + 1]![1], d), s); };
const elips = (c: Ctx, f: Frame, u: number, y: number, a: number, b: number, d: number, s: Surf): void => { const n = c.lod ? 8 : 14; sekil(c, f, d, s, ...Array.from({ length: n }, (_, i): [number, number] => [u + Math.cos((i / n) * 6.2832) * a, y + Math.sin((i / n) * 6.2832) * b])); };
/** Beyaz ince doğramalı, yatay bölmeli büro penceresi: `nu` kanat, `nv` sıra. */
function kayitli(c: Ctx, f: Frame, a: number, b: number, y0: number, y1: number, nu: number, nv: number, camR: RGB = [104, 118, 124]): void {
  const g = c.o.solid, w = boya([222, 224, 226]); f.rect(g, a, b, y0, y1, 0.03, cam(camR, 0.3)); f.box(g, a - 0.08, b + 0.08, y0 - 0.08, y0, 0, 0.1, boya([150, 146, 140]), 'lr'); if (c.lod === 2) return;
  for (let i = 0; i <= nu; i++) { const u = a + ((b - a) * i) / nu; f.box(g, u - 0.035, u + 0.035, y0, y1, 0.03, 0.08, w, 'tu'); } for (let i = 0; i <= nv; i++) { const v = y0 + ((y1 - y0) * i) / nv; f.box(g, a, b, v - 0.03, v + 0.03, 0.03, 0.08, w, 'lr'); }
}
/** Yolu boydan kesen yağmur ızgarası: iki uç noktası ve eni. */
function izgara(c: Ctx, ax: number, az: number, bx: number, bz: number, w = 0.5): void {
  if (c.lod === 2) return; const g = c.o.solid, f = Frame.edge(ax, az, bx, bz), n = Math.ceil(f.len / 1.1), h = (u: number): number => { const p = f.p(u, 0, 0); return c.hAt(p[0], p[2]) + 0.014; };
  for (let i = 0; i < n; i++) { const u0 = (i * f.len) / n, u1 = ((i + 1) * f.len) / n, y0 = h(u0), y1 = h(u1), q = (a: number, b: number, d0: number, d1: number, e: number, s: Surf): void => { const v = (u: number) => y0 + ((y1 - y0) * (u - u0)) / (u1 - u0) + e; g.quad(f.p(a, v(a), d1), f.p(b, v(b), d1), f.p(b, v(b), d0), f.p(a, v(a), d0), s); }; q(u0, u1, -w / 2, w / 2, 0, boya([34, 33, 33])); if (c.lod) continue; q(u0, u1, -w / 2, -w / 2 + 0.05, 0.004, boya([92, 88, 84])); q(u0, u1, w / 2 - 0.05, w / 2, 0.004, boya([92, 88, 84])); const m = Math.round((u1 - u0) / 0.11); for (let k = 0; k < m; k++) { const a = u0 + ((k + 0.3) * (u1 - u0)) / m; q(a, a + 0.045, -w / 2 + 0.05, w / 2 - 0.05, 0.004, boya([104, 98, 92])); } }
}
/** Para makinesi; başlık rengi verilirse siyah kavisli başlıklı. */
function makine(c: Ctx, f: Frame, u: number, y: number, d: number, govde: RGB, baslik?: RGB): void {
  const g = c.o.solid; f.box(g, u - 0.42, u + 0.42, y + 0.55, y + 1.95, d, d + 0.08, boya(govde), 'u'); if (c.lod === 2) return; f.box(g, u - 0.26, u + 0.26, y + 1.15, y + 1.6, d + 0.08, d + 0.1, board([70, 120, 180]), ''); f.box(g, u - 0.24, u + 0.24, y + 0.78, y + 0.98, d + 0.08, d + 0.16, boya([60, 62, 66]), '');
  if (baslik) { const s = boya(baslik); for (const e of [-0.52, 0.44]) f.box(g, u + e, u + e + 0.08, y + 0.5, y + 2.2, d, d + 0.34, s, ''); f.box(g, u - 0.52, u + 0.52, y + 2.0, y + 2.25, d, d + 0.62, s, ''); }
}
/** Rüzgârsız havada direğine sarkan bayrak; `ay`: kıvrımda görünen ay parçası. */
function sarkik(c: Ctx, f: Frame, u: number, d: number, h: number, col: RGB, ay = false): void {
  const p = f.p(u, 0, d), y = c.hAt(p[0], p[2]); bar(c, f.p(u, y - 0.2, d), f.p(u, y + h, d), 0.03, boya([150, 150, 150])); if (c.lod === 2) return; const g = c.o.solid, q: [number, number][] = [[0.03, 0], [0.16, 0.06], [0.27, -0.05], [0.38, 0.04]];
  for (let i = 0; i + 1 < q.length; i++) { const [a, m] = q[i]!, [b, n] = q[i + 1]!, t0 = y + h - 0.1 - a * 0.9, t1 = y + h - 0.1 - b * 0.9, k: RGB = i % 2 ? [col[0] * 0.8, col[1] * 0.8, col[2] * 0.8] : col, A = f.p(u + a, t0 - 1.45, d + m), B = f.p(u + b, t1 - 1.2, d + n), C = f.p(u + b, t1, d + n), D = f.p(u + a, t0, d + m); g.quad(A, B, C, D, boya(k)); g.quad(B, A, D, C, boya(k)); }
  if (ay && !c.lod) { elips(c, f, u + 0.1, y + h - 0.85, 0.07, 0.13, d + 0.075, boya([238, 236, 232])); elips(c, f, u + 0.12, y + h - 0.85, 0.05, 0.1, d + 0.08, boya(col)); }
}
/** Taşıt yolunun enine kauçuk hız kesici: koyu, sarı dilimli. */
function kasis(c: Ctx, x0: number, x1: number, z: number): void {
  const g = c.o.solid, f = Frame.at(x0, z, 1, 0), n = 8, w = (x1 - x0) / n; if (c.lod === 2) return;
  for (let i = 0; i < n; i++) { const u = i * w, y = c.hAt(x0 + u + w / 2, z), s = boya([44, 44, 46]), q = (u0: number, h0: number, d: number): [number, number, number] => f.p(u0, y + h0, d); g.quad(q(u, 0.005, 0.24), q(u + w, 0.005, 0.24), q(u + w, 0.05, 0), q(u, 0.05, 0), s); g.quad(q(u + w, 0.005, -0.24), q(u, 0.005, -0.24), q(u, 0.05, 0), q(u + w, 0.05, 0), s); if (i % 2) for (const e of [1, -1]) { const a = q(u + w * 0.25, 0.018, 0.2 * e), b = q(u + w * 0.75, 0.018, 0.2 * e), m = q(u + w * 0.75, 0.054, 0.04 * e), k = q(u + w * 0.25, 0.054, 0.04 * e); if (e > 0) g.quad(a, b, m, k, boya([222, 176, 40])); else g.quad(b, a, k, m, boya([222, 176, 40])); } }
}

export const KURTULUS: Record<string, (c: Ctx) => void> = {
  /** Banka: üç sıra bölmeli geniş pencereler, turuncu makine duvarı, bayraklar, ek kapı; doğusunda otoparkın duvarları. */
  vakifbank: (c) => {
    const g = c.o.solid, y = c.P.y0 + 0.02, B = yuz(c, 270, 0, true), K = yuz(c, 309, 0, true), A = yuz(c, 36, 0, true), tur = board([238, 162, 41]);
    for (const [f, L] of [[B, [[1.9, 7.9, 3], [9, 10.9, 1], [11.4, 13.5, 1]]], [K, [[0.35, 2.2, 1]]], [A, [[0.7, 3.2, 1], [4.7, 10.7, 3]]]] as const) for (const [a, b, n] of L) for (const [v, h] of [[4.95, 1.75], [8.1, 1.75], [11.3, 1.45]] as const) kayitli(c, f, a, b, y + v, y + v + h, n, 3);
    for (const [f, u] of [[B, 2.7], [B, 5.2], [B, 9.9], [K, 1.28], [A, 1.9], [A, 7.6]] as const) kayitli(c, f, u - 0.38, u + 0.38, y + 14.6, y + 15.4, 1, 1); kayitli(c, B, 11.4, 13.5, y + 14.5, y + 15.4, 1, 2);
    // makine duvarı ve ek kapı
    B.box(g, 8.1, 10.7, y - 0.4, y + 3.15, 0, 0.12, tur, 'u'); for (const u of [8.8, 10]) { makine(c, B, u, y + 0.35, 0.12, [196, 200, 204], [30, 31, 34]); yaz(c, B, 'VakıfBank', u, y + 2.44, 0.12, 0.8, 0.76, [244, 244, 240]); }
    for (let k = 0; k < 3; k++) B.box(g, 7.9 - k * 0.05, 10.9 + k * 0.05, y - 0.5, y + 0.36 - k * 0.14, 0, 0.3 + k * 0.28, { layer: 'MARBLE', col: [150, 136, 122] }, 'u'); c.solidRing(xz(B.p(7.8, 0, 0), B.p(11, 0, 0), B.p(11, 0, 0.86), B.p(7.8, 0, 0.86)), y - 0.5, y + 0.36);
    boyCam(c, B, 11.5, 13.4, y + 0.3, y + 3, 0.03, [168, 170, 170], 3, 'S_OFFICE'); B.box(g, 11.4, 13.5, y - 0.4, y + 0.3, 0, 0.35, { layer: 'MARBLE', col: [150, 136, 122] }, 'u'); for (const u of [11.6, 12.9]) klima(c, B, u, y + 4.15);
    for (const [f, u] of [[B, 11.05], [A, 0.14]] as const) f.box(g, u - 0.05, u + 0.05, y, y + 17, 0.03, 0.13, boya([176, 174, 168]), 'tu'); klima(c, A, 0.75, y + 3.35);
    sarkik(c, B, 0.95, 0.42, 4.7, [196, 34, 40], true); sarkik(c, B, 1.6, 0.42, 4.7, [232, 186, 44]);
    yaz(c, B, 'Biga', 1.2, y + 4.22, 0.22, 1.2, 0.2, [40, 34, 26]); yaz(c, A, 'Biga', 1.2, y + 4.22, 0.22, 1.2, 0.2, [40, 34, 26]); for (const [f, u] of [[B, 9.5], [A, 10.2]] as const) { yaz(c, f, '444 0 724', u, y + 4.4, 0.15, 1.3, 0.2, [40, 34, 26]); yaz(c, f, 'vakifbank.com.tr', u, y + 4.16, 0.14, 1.4, 0.2, [40, 34, 26]); }
    // zemini kaplayan iri taş plaklar, bandın ortasında beyaz kasada ad
    for (const f of [B, K, A]) f.rect(g, 0, f.len, y - 0.4, y + 3.94, 0.012, { layer: 'ASHLAR', col: [206, 200, 190] });
    for (const [f, u] of [[B, 6.2], [A, 7.4]] as const) { f.box(g, u - 2, u + 2, y + 3.92, y + 4.86, 0.16, 0.34, board([226, 226, 226]), ''); f.box(g, u - 1.85, u - 1.2, y + 4.12, y + 4.66, 0.34, 0.36, board([232, 146, 36]), ''); yaz(c, f, 'VB', u - 1.53, y + 4.28, 0.22, 0.5, 0.37, [250, 246, 238]); yaz(c, f, 'VakıfBank', u + 0.4, y + 4.18, 0.42, 2.7, 0.37, [44, 46, 50]); }
    if (c.lod < 2) for (const [u, r] of [[2.7, [238, 160, 44]], [4.7, [236, 234, 228]], [6.9, [44, 52, 66]]] as const) { B.rect(g, u - 0.45, u + 0.45, y + 1.05, y + 2.45, 0.06, board([...r] as RGB)); B.rect(g, u - 0.33, u + 0.33, y + 1.2, y + 1.75, 0.064, board([70, 74, 84])); }
    // Atatürk yüzünün zemini: koyu yeşil, içi görünmeyen büyük camlar, altında granit etek
    for (const [a, b, n] of [[0.7, 3.2, 2], [4.7, 10.7, 3]] as const) kayitli(c, A, a, b, y + 0.95, y + 3.55, n, 2, [66, 88, 82]); A.box(g, 0, A.len, y - 0.4, y + 0.82, 0, 0.05, { layer: 'MARBLE', col: [150, 136, 122] }, 'u');
    // kırık köşedeki kapı
    K.box(g, 0, K.len, y + 3.95, y + 4.75, 0, 0.16, tur, ''); K.box(g, 0.98, 1.58, y + 4.1, y + 4.6, 0.16, 0.2, board([238, 236, 230]), ''); K.rect(g, 0.3, 2.26, y + 0.2, y + 3.1, 0.03, cam([74, 82, 84], 0.4)); for (const u of [0.33, 1.28, 2.23]) K.box(g, u - 0.05, u + 0.05, y + 0.2, y + 3.1, 0.03, 0.1, boya([150, 152, 152]), 'tu'); for (const u of [1.1, 1.46]) K.box(g, u - 0.02, u + 0.02, y + 0.9, y + 2.1, 0.1, 0.14, boya([190, 192, 192]), ''); K.box(g, 0.28, 2.28, y + 2.7, y + 3.12, 0.03, 0.1, boya([104, 106, 108]), ''); yaz(c, K, 'BİGA ŞUBESİ', 1.28, y + 2.83, 0.17, 1.6, 0.13, [28, 30, 34]); yaz(c, K, 'VB', 1.28, y + 4.24, 0.22, 0.5, 0.21, [232, 146, 36]); K.box(g, 0.2, 2.36, y - 0.4, y + 0.2, 0, 0.3, { layer: 'MARBLE', col: [150, 136, 122] }, 'u');
    // otopark: doğuda yıkılmış evin duvarda kalan izi, batıda sıvasız eski tuğla duvar, üstünden sarkan mavi branda, dipte otlar
    const tg: Surf = { layer: 'BRICK', col: [172, 142, 122] }, es: Surf = { layer: 'PLASTER_OLD', col: [196, 186, 168] }, D = Frame.edge(-10.85, 0.55, -13.8, 5.95), S = Frame.edge(-13.85, 6.05, -19.3, 14.75);
    const yer = (f: Frame, u: number): number => { const p = f.p(u, 0, 0.4); return c.hAt(p[0], p[2]); }, y0 = yer(D, 3);
    D.box(g, 0, D.len, y0 - 0.5, y0 + 2.5, -0.05, 0.22, es, 'u'); S.box(g, 0, 5.2, y0 - 0.5, y0 + 2.3, -0.05, 0.22, tg, 'u'); for (const d of [0.22]) { sekil(c, D, d, tg, [0, y0 + 2.5], [D.len, y0 + 2.5], [D.len, y0 + 4.9]); sekil(c, S, d, tg, [0, y0 + 2.3], [5.2, y0 + 2.3], [0, y0 + 4.9]); } c.solidRing(xz(D.p(0, 0, 0), D.p(D.len, 0, 0), D.p(D.len, 0, 0.22), D.p(0, 0, 0.22)), y0 - 0.5, y0 + 2.5); c.solidRing(xz(S.p(0, 0, 0), S.p(5.2, 0, 0), S.p(5.2, 0, 0.22), S.p(0, 0, 0.22)), y0 - 0.5, y0 + 2.3);
    const W = Frame.edge(-25.75, 14.3, -25.85, 5.1), yw = yer(W, 5), ust = [6.6, 7, 7.5, 7.2, 7.6, 7.3]; ust.forEach((h, i) => W.box(g, (i * W.len) / 6, ((i + 1) * W.len) / 6, yw - 0.5, yw + h, 0, 0.3, tg, 'B')); c.solidRing(xz(W.p(0, 0, 0), W.p(W.len, 0, 0), W.p(W.len, 0, 0.3), W.p(0, 0, 0.3)), yw - 0.5, yw + 5);
    W.box(g, 3.2, 4, yw + 3.9, yw + 4.5, 0.3, 0.32, boya([60, 62, 64]), ''); W.box(g, 5.6, 6.7, yw + 3.4, yw + 4.4, 0.3, 0.31, { layer: 'BRICK', col: [150, 118, 100] }, '');
    if (c.lod < 2) { const m = boya([38, 88, 166]); for (let i = 0; i < 6; i++) { const u = 0.6 + i * 0.75, v = yw + 1.6 + i * 0.52; g.quad(W.p(u, v - 0.5, 0.42), W.p(u + 0.8, v + 0.02, 0.42), W.p(u + 0.75, v + 0.5, 0.36), W.p(u - 0.05, v, 0.36), m); } W.box(g, 6.6, 8.2, yw + 0.5, yw + 1.2, 0.3, 0.36, m, ''); }
    for (const [u, r] of [[0.8, 0.9], [2.4, 1.1], [4.1, 0.9], [5.8, 1], [7.6, 0.7]] as const) { const p = W.p(u, 0, 1); cali(c, p[0], p[2], r, r * 1.3); }
  },
  /** Köşedeki ahşap kahve: Kesenkes'in ağzına yayılan masalar, şemsiyeler. */
  w1323975553: (c) => {
    const g = c.o.solid, k: RGB = [120, 78, 52]; for (const [x, z, a] of [[-32.2, -46.2, 0.35], [-29.4, -45.2, 0.3], [-26.6, -44.3, 0.35]] as const) masaTakim(c, x, z, a, c.hAt(x, z) + 0.01, [168, 176, 160], k, 'ahsap', 2);
    for (const [x, z, r] of [[-24.9, -43.9, [206, 40, 44]], [-22.8, -43.1, [60, 130, 190]], [-19.2, -41.9, [222, 206, 196]]] as const) { semsiye(c, x, z, c.hAt(x, z), 1, [...r] as RGB); if (x < -20) masaTakim(c, x + 0.6, z + 0.35, 0.35, c.hAt(x, z) + 0.01, [150, 108, 72], k, 'ahsap', 2); }
    const f = yuz(c, 270), y = c.P.y0; if (c.lod < 2) for (const u of [0.25, f.len - 0.25]) f.box(g, u - 0.12, u + 0.12, y + 2.1, y + 2.5, 0.08, 0.32, boya([40, 38, 36]), '');
  },
  /** İş Bankası: cadde yüzünde üstü mavi iki para makinesi ve korkuluk. */
  w1323975630: (c) => { const f = yuz(c, 270), g = c.o.solid, y = c.P.y0 + 0.02; for (const u of [9.2, 11.6]) { f.box(g, u - 0.75, u + 0.75, y + 0.2, y + 2.9, 0.02, 0.2, board([42, 85, 165]), 'u'); makine(c, f, u, y + 0.3, 0.2, [206, 210, 214]); }
    const s = yuz(c, 195), L = s.len; s.rect(g, 0.1, L * 0.84, y - 0.3, y + 3.55, 0.012, { layer: 'ASHLAR', col: [176, 170, 158] }); s.rect(g, 0.9, 2.5, y + 0.9, y + 3.1, 0.03, cam([84, 94, 98])); for (const u of [0.86, 1.68, 2.5]) s.box(g, u - 0.03, u + 0.03, y + 0.9, y + 3.1, 0.03, 0.07, boya([70, 74, 78]), ''); },
  /** Yapı Kredi ve QNB: boydan boya iki cam afiş, para makineleri. */
  w1323975388: (c) => {
    const f = yuz(c, 90, 0.04, true), g = c.o.solid, y = c.P.y0 + 0.02, L = f.len, m = L * 0.485, a = y + 5.4, b = y + 4.6 + 9.2, cizgi = boya([46, 50, 58]);
    f.rect(g, 0.35, m - 0.25, a, b, 0.02, board([84, 98, 116])); f.rect(g, m + 0.25, L - 0.35, a, b, 0.02, board([196, 206, 212])); f.rect(g, m + 0.25, L - 0.35, a, a + 3.1, 0.026, board([140, 160, 128])); sekil(c, f, 0.03, board([196, 172, 146]), [m + 5.4, a], [L - 0.35, a], [L - 0.35, a + 3.1], [m + 4.6, a + 3.1]);
    if (c.lod === 2) return;
    sekil(c, f, 0.026, board([52, 58, 74]), [m - 4.6, a], [m - 0.25, a], [m - 0.25, b], [m - 2.2, b], [m - 4.2, a + 4.4]); sekil(c, f, 0.03, board([186, 150, 130]), [m - 5.6, a + 1.7], [m - 3, a + 2.3], [m - 2.6, a + 3.1], [m - 5.2, a + 2.5]); // önlüklü gövde ve uzanan kol
    for (const [u, v, s] of [[m + 1.5, a + 1.2, 1], [m + 4, a + 1.5, 0.7]] as const) { const w = board([238, 238, 234]), k = board([40, 40, 44]); elips(c, f, u, v + 0.55 * s, 0.72 * s, 0.36 * s, 0.034, w); elips(c, f, u - 0.2 * s, v + 0.6 * s, 0.24 * s, 0.2 * s, 0.038, k); elips(c, f, u + 0.42 * s, v + 0.5 * s, 0.17 * s, 0.17 * s, 0.038, k); elips(c, f, u - 0.88 * s, v + 0.78 * s, 0.22 * s, 0.17 * s, 0.038, w); for (const e of [-0.45, -0.25, 0.3, 0.5]) f.rect(g, u + e * s, u + (e + 0.09) * s, v - 0.2 * s, v + 0.35 * s, 0.036, w); }
    elips(c, f, m + 3.6, a + 3.7, 0.95, 0.75, 0.034, board([72, 88, 66])); f.rect(g, m + 3.53, m + 3.67, a + 2.5, a + 3.1, 0.034, board([90, 74, 58])); // ağaç
    { const u = L - 2, v = a + 1.4, q = board([48, 74, 150]), k = board([42, 42, 46]); f.rect(g, u - 0.8, u + 0.2, v + 0.45, v + 0.9, 0.036, q); f.rect(g, u + 0.2, u + 0.8, v + 0.45, v + 1.45, 0.036, q); f.rect(g, u + 0.28, u + 0.72, v + 0.95, v + 1.35, 0.04, board([196, 214, 224])); elips(c, f, u + 0.5, v + 0.38, 0.42, 0.42, 0.044, k); elips(c, f, u - 0.6, v + 0.25, 0.27, 0.27, 0.044, k); }
    yaz(c, f, 'QNB Finansbank', 2.7, b - 1.9, 0.52, 4.2, 0.05, [226, 230, 234], FONT.duz); yaz(c, f, 'krediniz hazır.', 2.4, b - 2.8, 0.5, 3.6, 0.05, [226, 230, 234], FONT.duz); yaz(c, f, 'Çiftçilerimizin', (m + L) / 2, b - 1.3, 0.62, 5.4, 0.05, [110, 116, 160], FONT.duz); yaz(c, f, 'emeğine desteğimiz sonsuz!', (m + L) / 2, b - 2.3, 0.62, 7.4, 0.05, [110, 116, 160], FONT.duz);
    for (const [p, q] of [[0.35, m - 0.25], [m + 0.25, L - 0.35]] as const) { const n = 7; for (let i = 0; i <= n; i++) { const u = p + ((q - p) * i) / n; f.rect(g, u - 0.015, u + 0.015, a, b, 0.048, cizgi); } for (let i = 0; i <= 7; i++) { const v = a + ((b - a) * i) / 7; f.rect(g, p, q, v - 0.015, v + 0.015, 0.048, cizgi); } }
    f.box(g, 0.5, 3.4, y - 0.3, y + 3, 0, 0.06, board([44, 84, 158]), 'u'); for (const u of [1.2, 2.6]) makine(c, f, u, y + 0.3, 0.06, [206, 210, 214]);
    for (const u of [L - 4, L - 2.6, L - 1.2]) { makine(c, f, u, y + 0.3, 0.02, [44, 74, 150]); tente(c, f, u - 0.66, u + 0.66, y + 2.75, 0.75, [48, 72, 156], undefined, 0.32); }
  },
  /** Spor mağazası: camın solunda marka levhaları. */
  w1323975312: (c) => { if (c.lod) return; const f = yuz(c, 90, 0, true), y = c.P.y0 + 0.02; ['REEBOK', 'SKECHERS', 'NEW BALANCE', 'PUMA', 'COLUMBIA'].forEach((s, i) => { const v = y + 1.95 - i * 0.34; f.rect(c.o.solid, 0.14, 0.86, v, v + 0.3, 0.12, board(i === 3 ? [28, 28, 30] : [238, 238, 238])); yaz(c, f, s, 0.5, v + 0.1, 0.11, 0.62, 0.125, i === 3 ? [240, 240, 240] : [40, 42, 48]); }); },
  /** Turuncu bina: yolun önündeki kauçuk kasis. */
  w1323975279: (c) => kasis(c, -36.9, -33.4, 29.6),
  /** Dal'ın altın yazısı ve alnı (köşedeki İşler Kitabevi kayıttan çizilir). */
  w1323975214: (c) => {
    const f = yuz(c, 90), g = c.o.solid, y = c.P.y0 + 0.02, a = f.len * 0.62; f.box(g, 0.02, a - 0.1, y + 2.42, y + 2.46, 0.02, 0.62, boya([60, 40, 34]), ''); if (c.lod === 2) return;
    yaz(c, f, 'İmalattan', a - 0.85, y + 3.12, 0.24, 1.2, 0.68, [224, 170, 60], FONT.elyazi); yaz(c, f, 'Halka Satış', a - 0.85, y + 2.72, 0.24, 1.3, 0.68, [224, 170, 60], FONT.elyazi); { const m = (a - 0.4) / 2; yaz(c, f, 'DAL SÜT ÜRÜNLERİ', m, y + 3.02, 0.36, a - 3.4, 0.68, [230, 228, 224]); f.rect(g, m - 1.15, m + 1.15, y + 2.62, y + 2.9, 0.68, board([224, 168, 58])); yaz(c, f, 'MANDIRA & ŞARKÜTERİ', m, y + 2.69, 0.15, 2.1, 0.7, [50, 36, 30]); }
  },
  /** Net Duy: kabartma dev kulak, üstte boş demir iskelet ve ay yıldızlı kırmızı çanak; önünde ikinci kasis. */
  w1323975160: (c) => {
    kasis(c, -36.3, -32.8, 61.4); const f = yuz(c, 90), g = c.o.solid, y = c.P.y0 + 0.02, L = f.len, k = boya([92, 90, 88]); if (c.lod === 2) return;
    const yay = (r0: number, r1: number, t0: number, t1: number, u: number, v: number): void => { const n = c.lod ? 7 : 12, p = (r: number, i: number, d: number) => { const t = t0 + ((t1 - t0) * i) / n; return f.p(u + Math.cos(t) * r, v + Math.sin(t) * r * 1.25, d); }; for (let i = 0; i < n; i++) { g.quad(p(r0, i, 0.4), p(r1, i, 0.4), p(r1, i + 1, 0.4), p(r0, i + 1, 0.4), board([212, 44, 52])); g.quad(p(r1, i, 0.2), p(r1, i + 1, 0.2), p(r1, i + 1, 0.4), p(r1, i, 0.4), board([170, 30, 38])); } };
    for (const [s, v, h] of [['NET DUY', 3.55, 0.5], ['İŞİTME CİHAZLARI', 2.95, 0.3]] as const) { yaz(c, f, s, (L - 1.2) / 2, y + v, h, L - 1.75, 0.24, [240, 236, 232]); yaz(c, f, s, (L - 1.2) / 2 - 0.02, y + v + 0.02, h, L - 1.77, 0.26, [212, 44, 52]); }
    yay(0.44, 0.62, -0.9, 3.5, L - 0.6, y + 3.6); yay(0.2, 0.32, -0.6, 2.9, L - 0.62, y + 3.6); yay(0.1, 0.26, -2.6, -0.2, L - 0.7, y + 2.95);
    for (const u of [0.1, L / 2, L - 0.1]) bar(c, f.p(u, y + 4.6, -0.2), f.p(u, y + 7.1, -0.2), 0.03, k); for (const v of [5.8, 7.1]) bar(c, f.p(0.1, y + v, -0.2), f.p(L - 0.1, y + v, -0.2), 0.03, k); for (const u of [0.1, L - 0.1]) bar(c, f.p(u, y + 7.1, -0.2), f.p(u, y + 7.1, -3), 0.03, k);
    elips(c, f, L - 0.4, y + 5.5, 0.5, 0.5, 0.35, boya([198, 44, 44])); elips(c, f, L - 0.46, y + 5.5, 0.22, 0.22, 0.36, boya([236, 232, 226])); elips(c, f, L - 0.4, y + 5.5, 0.18, 0.18, 0.365, boya([198, 44, 44]));
  },
  /** Profilo: üst katın sağında dışarı taşan yeşil aynalı cam kutu, üstünde teras camı; ayakta marka adları. */
  'kur-profilo': (c) => {
    const f = yuz(c, 90), g = c.o.solid, y = c.P.y0 + 0.02, a = f.len * 0.52, b = f.len - 0.1, v = y + 3.85, cer = boya([70, 73, 78]); f.box(g, a, b, v, v + 3.2, 0, 0.95, cer, ''); const F = Frame.at(f.ox - f.tz * 0.95, f.oz + f.tx * 0.95, f.tx, f.tz); F.rect(g, a + 0.22, b - 0.22, v + 0.3, v + 2.95, 0.02, { layer: 'CURTAIN', col: [112, 146, 124] });
    if (c.lod === 2) return; for (let i = 1; i < 3; i++) { const u = a + 0.22 + ((b - a - 0.44) * i) / 3; F.box(g, u - 0.025, u + 0.025, v + 0.3, v + 2.95, 0.02, 0.05, cer, 'tu'); F.box(g, a + 0.22, b - 0.22, v + 0.3 + i * 0.88, v + 0.35 + i * 0.88, 0.02, 0.05, cer, 'lr'); } F.box(g, a, b, v + 3.2, v + 4.1, -0.06, 0, cam([170, 180, 182]), 'B');
    ['UĞUR', 'ALTUS', 'PHILIPS', 'SALCANO', 'SINGER', 'LG'].forEach((s, i) => yaz(c, f, s, f.len * 0.42, y + 1.95 - i * 0.24, 0.13, 0.5, 0.14, ([[40, 44, 96], [206, 40, 60], [40, 70, 160], [206, 40, 40], [200, 60, 60], [170, 30, 70]] as RGB[])[i]!));
  },
  /** Sevgi Tantuni'nin evi: beyaz yarım sütunlar, silme, üçgen alınlık. */
  w1323975358: (c) => {
    const f = yuz(c, 270), g = c.o.solid, y = c.P.y0 + 0.02, L = f.len, y1 = y + 3.45, H = y + 6.6, bz: Surf = { layer: 'PLASTER', col: [232, 230, 224] }, sr: Surf = { layer: 'PLASTER', col: [236, 200, 92] };
    for (const t of [0.03, 0.345, 0.655, 0.97]) { const u = t * L; f.box(g, u - 0.16, u + 0.16, y1, H - 0.2, 0, 0.12, bz, ''); f.box(g, u - 0.2, u + 0.2, H - 0.45, H - 0.2, 0, 0.17, bz, ''); }
    { const e = yuz(c, 90); e.rect(g, 0, e.len, c.P.y0 - 0.4, H + 0.1, 0.02, { layer: 'PLASTER_OLD', col: [176, 166, 152] }); }
    f.box(g, -0.1, L + 0.1, H - 0.2, H + 0.12, -0.1, 0.32, bz, ''); f.box(g, 0, L, H + 0.12, H + 0.75, -0.2, 0.02, sr, 'B'); const m = L / 2, p = 1.75; sekil(c, f, 0.05, sr, [m - p, H + 0.75], [m + p, H + 0.75], [m, H + 1.55]);
    for (const [a, b] of [[f.p(m - p - 0.1, H + 0.72, 0.02), f.p(m, H + 1.6, 0.02)], [f.p(m, H + 1.6, 0.02), f.p(m + p + 0.1, H + 0.72, 0.02)]] as const) bar(c, a, b, 0.09, bz); for (const t of [0.04, 0.17, 0.83, 0.96]) f.box(g, t * L - 0.17, t * L + 0.17, H + 0.12, H + 1.15, -0.25, 0.08, bz, 'B'); f.box(g, m - 0.12, m + 0.12, H + 1.5, H + 1.85, -0.15, 0.1, bz, 'B');
  },
  /** Beko filesi: dolabın önünde duran çocuk, sade biçimlerle. */
  'kur-beko': (c) => {
    if (c.lod === 2) return; const f = yuz(c, 270), y = c.P.y0 + 0.02 + 4.3, m = f.len * 0.46, D = 0.2, R = (a: number, b: number, v: number, z: number, r: RGB, d = D): void => f.rect(c.o.solid, m + a, m + b, y + v, y + z, d, board(r));
    f.box(c.o.solid, 0.05, f.len - 0.05, y, y + 11.5, 0, 0.15, board([88, 94, 114]), ''); f.rect(c.o.solid, 0.12, f.len - 0.12, y, y + 3.2, 0.156, board([70, 74, 90])); R(-1.5, 1.7, 5.6, 9.4, [214, 220, 222], 0.165); for (let i = 0; i < 4; i++) { R(-1.4, 1.6, 5.7 + i * 0.92, 5.75 + i * 0.92, [150, 160, 166], 0.17); for (let k = 0; k < 8; k++) R(-1.3 + k * 0.36, -1.06 + k * 0.36, 5.78 + i * 0.92, 6.1 + i * 0.92 + ((k * 5 + i) % 4) * 0.08, ([[120, 160, 70], [214, 90, 60], [232, 200, 90], [170, 60, 80], [220, 220, 214]] as RGB[])[(k + i * 2) % 5]!, 0.175); }
    const ten: RGB = [198, 156, 130]; for (const e of [-0.32, 0.12]) { R(e, e + 0.22, 1.7, 3.6, ten); R(e - 0.12, e + 0.26, 1.5, 1.74, [236, 236, 236]); } R(-0.42, 0.42, 3.4, 4.5, [120, 138, 170], 0.205); R(-0.46, 0.46, 4.4, 6.0, [234, 234, 230], 0.21); R(-0.66, -0.46, 4.5, 5.9, ten); R(0.46, 0.66, 4.5, 5.9, ten); elips(c, f, m, y + 6.5, 0.36, 0.44, 0.215, board(ten)); elips(c, f, m, y + 6.82, 0.44, 0.32, 0.22, board([70, 50, 40]));
    yaz(c, f, 'beko', f.len - 1, y + 0.7, 0.46, 1.6, 0.21, [230, 232, 236]); yaz(c, f, 'Koç', 0.7, y + 0.6, 0.2, 0.8, 0.21, [230, 232, 236], FONT.duz);
  },
  /** Elis: çatıdan yüksek koyu pano, iki ucunda nargile; önünde iki yelken bayrak. */
  'ata-elis': (c) => {
    const f = yuz(c, 211), g = c.o.solid, y = c.P.y0 + 0.02, L = f.len, tr: RGB = [226, 128, 58]; f.box(g, 0.02, L - 0.02, y + 2.95, y + 5.4, 0, 0.2, board([44, 34, 38]), ''); for (const [a, b] of [[0.02, 0.5], [L - 0.5, L - 0.02]] as const) f.rect(g, a, b, y + 2.95, y + 5.4, 0.205, board([150, 146, 146])); if (c.lod === 2) return;
    yaz(c, f, 'ELİS', L / 2, y + 4.6, 0.5, 1.8, 0.24, tr, FONT.serif); yaz(c, f, 'TOBACCO', L / 2, y + 3.82, 0.5, L - 1.2, 0.24, tr, FONT.serif); yaz(c, f, 'SHOP', L / 2, y + 3.2, 0.38, 1.7, 0.24, tr, FONT.serif);
    for (const [u, r] of [[0.32, [190, 150, 70]], [L - 0.36, [176, 54, 40]]] as const) { const s = board([...r] as RGB); elips(c, f, u, y + 3.75, 0.13, 0.17, 0.212, s); f.rect(g, u - 0.03, u + 0.03, y + 3.9, y + 4.6, 0.212, s); elips(c, f, u, y + 4.62, 0.1, 0.06, 0.214, s); }
    for (const u of [0.1, L - 0.35]) { const p = f.p(u, 0, 0.7), v = c.hAt(p[0], p[2]); f.box(g, u - 0.015, u + 0.015, v, v + 3.1, 0.68, 0.71, boya([60, 60, 62]), 'tuB'); for (const e of [0, 0.004]) sekil(c, f, 0.7 + e, board([96, 44, 34]), [u, v + 0.6], [u + 0.45, v + 0.8], [u + 0.55, v + 2.2], [u + 0.4, v + 2.8], [u, v + 3.05]); [...'ELİS'].forEach((h, i) => yaz(c, f, h, u + 0.26, v + 2.35 - i * 0.36, 0.24, 0.4, 0.72, tr)); }
  },
  /** Fenni: yanındaki binanın batı yüzü. Altta İkikapılı'nın kaldırıma açılan rafları ve beyaz alnı, üstte iki solgun levha ve klima. */
  'kur-fenni': (c) => { if (c.lod === 2) return; const f = Frame.edge(-30.1, 50.9, -30.1, 55.9), g = c.o.solid, y = c.P.y0 + 0.02; f.rect(g, 1.6, 3.7, y + 7, y + 8.2, 0.04, board([176, 180, 176])); yaz(c, f, 'ikikapılı', 2.65, y + 7.45, 0.3, 1.7, 0.05, [140, 146, 142]); f.rect(g, 1.1, 3.9, y + 4.3, y + 5.8, 0.04, board([190, 178, 154])); for (const [u, v, r] of [[1.6, 5.2, [150, 70, 50]], [2.3, 5.35, [176, 130, 60]], [3, 5.2, [120, 90, 60]], [3.5, 4.8, [150, 110, 80]]] as const) { elips(c, f, u, y + v, 0.24, 0.17, 0.045, board([206, 196, 172])); elips(c, f, u, y + v, 0.18, 0.12, 0.05, board([...r] as RGB)); } klima(c, f, 4.1, y + 4.6);
    const L = f.len, q = f.p(L / 2, 0, 0.6), v = c.hAt(q[0], q[2]); f.box(g, 0.1, L - 0.1, y + 2.75, y + 3.55, 0, 0.3, board([232, 230, 224]), ''); yaz(c, f, 'ikikapılı', L / 2, y + 2.98, 0.42, 2.8, 0.32, [200, 32, 43]); f.rect(g, 0.3, L - 0.3, v, y + 2.74, 0.02, boya([58, 50, 44])); c.solidRing(xz(f.p(0.3, 0, 0), f.p(L - 0.3, 0, 0), f.p(L - 0.3, 0, 0.36), f.p(0.3, 0, 0.36)), v - 0.5, v + 2.1);
    const R: RGB[] = [[190, 60, 48], [226, 200, 120], [70, 120, 160], [120, 150, 80], [214, 214, 206], [150, 100, 60]]; for (let k = 0; k < 4; k++) { const s = v + 0.35 + k * 0.52; f.box(g, 0.35, L - 0.35, s - 0.03, s, 0.02, 0.36, { layer: 'WOOD', col: [168, 130, 90] }, 'B'); if (!c.lod) for (let i = 0; i < 10; i++) { const u = 0.4 + i * 0.41; f.box(g, u, u + 0.33, s, s + 0.2 + ((i * 7 + k * 3) % 4) * 0.06, 0.06, 0.32, boya(R[(i * 5 + k * 2) % 6]!), 'B'); } }
    if (!c.lod) for (const [u, r] of [[0.8, 1], [1.9, 2], [3.2, 3], [4.1, 0]] as const) f.box(g, u, u + 0.3, y + 2.3, y + 2.74, 0.3, 0.5, boya(R[r]!), ''); },
  /** Garançer'in önünde, Atatürk'ün İstiklal'e açıldığı yerdeki ızgara. */
  'ata-garancer': (c) => izgara(c, -0.75, 4.55, 2.05, 0.05, 0.6),
  /** Kasap köşesi: solda dev et afişi; Atatürk'ün batı ağzındaki ızgara. */
  w1323975461: (c) => {
    izgara(c, -51.2, -26.9, -48.7, -31, 0.6); if (c.lod === 2) return; const f = yuz(c, 90), g = c.o.solid, y = c.P.y0 + 0.02, a = 1.35; f.box(g, a, a + 1.5, y + 0.1, y + 2.45, 0.1, 0.42, board([198, 40, 40]), 'u'); f.rect(g, a, a + 1.5, y + 0.12, y + 0.62, 0.425, board([92, 158, 60])); f.rect(g, a, a + 1.5, y + 0.62, y + 0.86, 0.425, board([176, 186, 196])); yaz(c, f, 'KASAP İSMAİL', a + 0.75, y + 2.27, 0.12, 1.3, 0.44, [246, 240, 236]); yaz(c, f, 'KASAP İSMAİL', a + 0.75, y + 0.95, 0.13, 1.1, 0.44, [246, 240, 236]);
    elips(c, f, a + 0.75, y + 1.9, 0.24, 0.26, 0.43, board([238, 236, 230])); for (const [u, v, r, q] of [[0.3, 1.95, 0.15, [214, 90, 84]], [1.2, 1.95, 0.15, [214, 90, 84]], [0.4, 1.5, 0.2, [150, 34, 34]], [0.78, 1.42, 0.2, [172, 50, 46]], [1.14, 1.52, 0.2, [150, 34, 34]], [0.6, 1.2, 0.17, [196, 80, 70]], [1, 1.2, 0.17, [140, 30, 34]]] as const) elips(c, f, a + u, y + v, r, r * 0.75, 0.435, board([...q] as RGB)); c.solidRing(xz(f.p(a, 0, 0), f.p(a + 1.5, 0, 0), f.p(a + 1.5, 0, 0.42), f.p(a, 0, 0.42)), y - 0.5, y + 2.4);
  },
  /** GGM deposu: beyaz sağır yüzde mavi yazı; köşedeki kahvenin çatısının ardında ayaklı levha. */
  w1323975536: (c) => {
    if (c.lod === 2) return; const g = c.o.solid, y = c.P.y0 + 0.02, mavi: RGB = [58, 128, 190], gri: RGB = [96, 108, 122], f = Frame.edge(-22.6, -38.3, -24.5, -32); yaz(c, f, 'GGM', 3, y + 7.1, 0.75, 2, 0.05, mavi); yaz(c, f, 'GIDA SANAYİ VE TİCARET A.Ş.', 5.1, y + 7.4, 0.2, 2.2, 0.05, gri);
    const b = Frame.edge(-25.5, -39.8, -26.5, -36.4), L = b.len; for (const u of [0.2, L - 0.2]) b.box(g, u - 0.04, u + 0.04, y + 3.2, y + 4.7, -0.12, -0.04, boya([110, 112, 114]), 'u'); b.box(g, 0, L, y + 4.6, y + 5.95, -0.04, 0.04, board([214, 220, 224]), '');
    yaz(c, b, 'GGM', L * 0.27, y + 5.1, 0.6, 1.7, 0.05, mavi); ['GIDA SANAYİ VE TİCARET A.Ş.', 'TOPTAN GIDA AMBALAJ', 'TEMİZLİK ÜRÜNLERİ VE HIRDAVAT'].forEach((s, i) => yaz(c, b, s, L * 0.74, y + 5.62 - i * 0.24, 0.13, L * 0.46, 0.05, gri));
  },
  /** Gegeler: füme alnın üstünde saçak kasası. */
  'ata-gegeler': (c) => { const f = yuz(c, 211), g = c.o.solid, y = c.P.y0 + 0.02, L = f.len; f.box(g, 0, L, y + 5.75, y + 5.95, -0.2, 0.95, boya([58, 60, 66]), ''); if (c.lod === 2) return; for (let i = 1; i < 5; i++) f.box(g, (L * i) / 5 - 0.012, (L * i) / 5 + 0.012, y + 3.5, y + 5.7, 0.8, 0.86, boya([30, 32, 36]), 'tu'); },
  /** Bade'm Büfe: kutu tabelanın doğu yanı ve sarı-siyah içecek kasaları. */
  'ata-bufe': (c) => { const f = yuz(c, 211), g = c.o.solid, L = f.len, y = c.P.y0 + 0.02; if (c.lod === 2) return; const e = f.p(L + 0.01, 0, 0.92), k = Frame.edge(...([f.p(L + 0.01, 0, 0.92), f.p(L + 0.01, 0, 0)].flatMap((p) => [p[0], p[2]]) as [number, number, number, number])); void e; yaz(c, k, "BADE'M", 0.46, y + 2.86, 0.18, 0.8, 0.03, [246, 246, 244]); yaz(c, k, 'BÜFE', 0.46, y + 2.58, 0.18, 0.8, 0.03, [246, 246, 244]);
    const p = f.p(0.7, 0, 0.7), v = c.hAt(p[0], p[2]); for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - (i > 1 ? 1 : 0); j++) f.box(g, 0.1 + i * 0.5, 0.56 + i * 0.5, v + j * 0.3, v + 0.28 + j * 0.3, 0.42, 0.78, boya(([[24, 60, 150], [30, 120, 60], [226, 176, 40]] as RGB[])[(i + j) % 3]!), 'B'); c.solidRing(xz(f.p(0.05, 0, 0.05), f.p(1.6, 0, 0.05), f.p(1.6, 0, 0.8), f.p(0.05, 0, 0.8)), v - 0.5, v + 0.9); },
  /** Garançer Ayakkabı Market: demir makaslı oluklu sac sundurma. */
  w1323975465: (c) => {
    { const f = yuz(c, 211), g = c.o.solid, y = c.P.y0 + 0.02, k = boya([176, 38, 50]), a = 0.2, b = 1.36; f.rect(g, a, b, y, y + 3, 0.06, boya([70, 72, 74])); if (c.lod < 2) { for (const u of [a, (a + b) / 2 - 0.05, b - 0.1]) f.box(g, u, u + 0.1, y, y + 3, 0.06, 0.12, k, ''); for (const v of [0, 0.95, 1.95, 2.9]) f.box(g, a, b, y + v, y + v + 0.12, 0.06, 0.12, k, ''); for (const [v, w] of [[0.1, 0.95], [1.05, 1.95]] as const) bar(c, f.p(a + 0.1, y + v, 0.1), f.p(b - 0.1, y + w, 0.1), 0.05, k); } }
    const f = yuz(c, 211), g = c.o.solid, y = c.P.y0 + 0.02 + 3.35, L = f.len, s: Surf = { layer: 'METAL', col: [150, 146, 140] }, k = boya([52, 46, 44]), D = 1.7; g.quad(f.p(0, y, D), f.p(L, y, D), f.p(L, y + 0.42, 0.02), f.p(0, y + 0.42, 0.02), s); g.quad(f.p(L, y - 0.02, D), f.p(0, y - 0.02, D), f.p(0, y + 0.4, 0.02), f.p(L, y + 0.4, 0.02), { ...s, col: [104, 100, 96] }); if (c.lod === 2) return;
    for (let i = 0; i <= 3; i++) { const u = 0.05 + ((L - 0.1) * i) / 3; bar(c, f.p(u, y - 0.04, D - 0.05), f.p(u, y + 0.36, 0.04), 0.022, k); bar(c, f.p(u, y - 0.5, 0.04), f.p(u, y + 0.1, 1), 0.02, k); } bar(c, f.p(0, y - 0.05, D - 0.04), f.p(L, y - 0.05, D - 0.04), 0.022, k);
  },
};
