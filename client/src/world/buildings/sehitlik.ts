// Biga Şehitliği (Street View Ağustos 2024, docs/gezi/sehitlik.md, data/ref/sehitlik): moloz taş duvar ve kemerli demir parmaklık, tuğla kapı, anıt, sıra sıra aynı küçük beyaz taşlar,
// ahşap teras ve kitabe perdesi. Yerler ../sehitlik.ts'te. Hiçbir yerde ad yok: kitabeler okunmayan altın çizgiler, kapı levhası boş (yazısı okunamadı).
import { ALONG, FACE, FRAMED, FRAMED_T, GATE, MEMORIAL, MONUMENT, SCREEN, STEP, STONES, TERRACE, TREES } from '../sehitlik';
import { Pen } from './brands';
import { cali } from './evler';
import { flatPoly, Frame, lathe, type Surf, type V3 } from './geo';
import { col } from './kit';
import { board, xz, type Ctx } from './landmarks';
import { bar, flag } from './landmarks2';
import { MODE } from './layers';
import type { RGB } from './rng';
import { tris } from './roof';

const TAS: Surf = { layer: 'RUBBLE', col: [206, 200, 186] }, HARPUSTA: Surf = { layer: 'PLASTER', col: [150, 148, 142] }, SUTUN: Surf = { layer: 'PLASTER', col: [112, 102, 97] }, SAPKA: Surf = { layer: 'PLASTER', col: [214, 210, 200] };
const DEMIR = col([38, 38, 40]), TUGLA: Surf = { layer: 'BRICK', col: [186, 108, 80] }, BEYAZ: Surf = { layer: 'MARBLE', col: [238, 237, 232] }, YESILIMSI: Surf = { layer: 'MARBLE', col: [168, 178, 164] }, AHSAP: Surf = { layer: 'WOOD', col: [128, 104, 82] }, KOYU_AHSAP: Surf = { layer: 'WOOD', col: [104, 84, 66] };
const ALTIN: RGB = [196, 160, 78], SIYAH: RGB = [26, 27, 29];

/** Duvar ve parmaklık: `a`dan `b`ye, dış yüzü sağda. `h` taş duvarın, `ust` parmaklığın boyu. */
function sinir(c: Ctx, a: readonly [number, number], b: readonly [number, number], h: number, ust: number, son = true): void {
  const { o, lod } = c, g = o.solid, f = Frame.edge(a[0], a[1], b[0], b[1]), n = Math.max(1, Math.round(f.len / 3)), w = f.len / n, yer = (u: number): number => { const p = f.p(u, 0, 0); return c.hAt(p[0], p[2]); };
  for (let i = 0; i < n; i++) {
    const u0 = i * w, u1 = u0 + w, y0 = yer(u0), y1 = yer(u1), lo = Math.min(y0, y1), t = Math.max(y0, y1) + h;
    f.box(g, u0, u1, lo - 0.6, t, -0.2, 0.2, TAS, 'tuB'); f.box(g, u0, u1, t, t + 0.09, -0.28, 0.28, HARPUSTA, 'B'); c.solidRing(xz(f.p(u0, 0, -0.24), f.p(u1, 0, -0.24), f.p(u1, 0, 0.24), f.p(u0, 0, 0.24)), lo - 1, t + ust + 0.3);
    // parmaklık: üst kuşak kemer gibi, çubuklar biraz üstüne çıkar
    const r0 = u0 + 0.28, r1 = u1 - 0.28, L = r1 - r0, y = t + 0.09, tepe = (u: number): number => y + ust * (0.78 + 0.22 * Math.sin((Math.PI * (u - r0)) / L)), k = lod === 2 ? 2 : lod ? 5 : 10;
    for (let j = 0; j < k; j++) { const p = r0 + (L * j) / k, q = r0 + (L * (j + 1)) / k; bar(c, f.p(p, tepe(p), 0), f.p(q, tepe(q), 0), 0.026, DEMIR); }
    bar(c, f.p(r0, y + 0.1, 0), f.p(r1, y + 0.1, 0), 0.02, DEMIR);
    const m = lod === 2 ? 0 : Math.round(L / (lod ? 0.28 : 0.14)); for (let j = 1; j < m; j++) { const p = r0 + (L * j) / m, e = lod ? 0.014 : 0.011, up = tepe(p) + 0.1; g.quad(f.p(p - e, y, 0), f.p(p + e, y, 0), f.p(p + e, up, 0), f.p(p - e, up, 0), DEMIR); g.quad(f.p(p + e, y, 0), f.p(p - e, y, 0), f.p(p - e, up, 0), f.p(p + e, up, 0), DEMIR); }
    if (lod === 2) f.pic(o.cut, r0, r1, y, y + ust * 0.9, 0, { layer: 'RAIL', mode: MODE.SUBREP, variant: 0, col: DEMIR.col as RGB }, 3);
    sutun(c, f.p(u0, 0, 0), f, y0 - 0.4, Math.max(t, i ? yer(u0 - w) + h : t) + 1);
  }
  if (son) sutun(c, f.p(f.len, 0, 0), f, yer(f.len) - 0.4, yer(f.len) + h + 1);
}
/** Kare sütun, yüzünde düşey girinti, üstünde basık piramit şapka. */
function sutun(c: Ctx, p: V3, f: Frame, y0: number, y1: number): void {
  const g = c.o.solid, k = Frame.at(p[0], p[2], f.tx, f.tz); k.box(g, -0.27, 0.27, y0, y1, -0.27, 0.27, SUTUN, 'tuB'); if (!c.lod) for (const e of [k, Frame.at(p[0], p[2], -f.tx, -f.tz)]) e.rect(g, -0.13, 0.13, y1 - 0.9, y1 - 0.14, 0.275, { ...SUTUN, col: [94, 86, 82] });
  k.box(g, -0.34, 0.34, y1, y1 + 0.09, -0.34, 0.34, SAPKA, 'B'); const T = k.p(0, y1 + 0.25, 0), q = [k.p(-0.34, y1 + 0.09, 0.34), k.p(0.34, y1 + 0.09, 0.34), k.p(0.34, y1 + 0.09, -0.34), k.p(-0.34, y1 + 0.09, -0.34)]; for (let i = 0; i < 4; i++) g.quad(q[i]!, q[(i + 1) % 4]!, T, T, SAPKA);
}
/** Siyah fener: ayaklı ya da kapının üstünde. */
function fener(c: Ctx, x: number, z: number, y: number, h: number): void {
  const g = c.o.solid; if (h > 0.5) { lathe(g, x, z, [[0.09, y - 0.3], [0.045, y + 0.5], [0.04, y + h]], 6, DEMIR); c.solidRing([x - 0.1, z - 0.1, x + 0.1, z - 0.1, x + 0.1, z + 0.1, x - 0.1, z + 0.1], y - 1, y + h); } else lathe(g, x, z, [[0.05, y], [0.04, y + h]], 5, DEMIR);
  lathe(g, x, z, [[0.07, y + h], [0.13, y + h + 0.06], [0.15, y + h + 0.3]], 6, { layer: 'PLASTER', col: [206, 200, 178] }); lathe(g, x, z, [[0.19, y + h + 0.3], [0.03, y + h + 0.46], [0.01, y + h + 0.56]], 6, DEMIR);
}
function kapi(c: Ctx): void {
  const { lod } = c, g = c.o.solid, f = Frame.at(GATE.x, GATE.z, GATE.t[0], GATE.t[1]), b = Frame.at(GATE.x, GATE.z, -GATE.t[0], -GATE.t[1]), y = c.hAt(GATE.x, GATE.z), D = GATE.deep / 2, H = GATE.half, in0 = H - GATE.leg, T = y + 3.6;
  for (const s of [-1, 1]) { const [u0, u1] = s < 0 ? [-H, -in0] : [in0, H]; f.box(g, u0, u1, y - 0.6, T, -D, D, TUGLA, 'tuB'); c.solidRing(xz(f.p(u0, 0, -D), f.p(u1, 0, -D), f.p(u1, 0, D), f.p(u0, 0, D))); }
  f.box(g, -in0, in0, y + 2.45, T, -D, D, TUGLA, 'tlrB'); if (lod < 2) f.box(g, -in0 - 0.1, in0 + 0.1, y + 2.45, y + 2.7, D, D + 0.03, { ...TUGLA, col: [168, 96, 72] }, '');
  f.box(g, -0.95, 0.95, y + 2.85, y + 3.4, D, D + 0.05, { layer: 'MARBLE', col: [222, 221, 216] }, ''); // levha boş: yazısı okunamadı
  f.box(g, -H - 0.2, H + 0.2, T, T + 0.2, -D - 0.2, D + 0.2, SAPKA, 'B');
  for (const e of [f, b]) { const A = e.p(-0.85, T + 0.2, 0.16), B = e.p(0.85, T + 0.2, 0.16), P = e.p(0.3, T + 0.72, 0.16), Q = e.p(-0.3, T + 0.72, 0.16), M = e.p(0, T + 0.52, 0.16); g.quad(A, B, P, M, SAPKA); g.quad(A, M, Q, Q, SAPKA); }
  for (const u of [-1.2, 1.2]) { const p = f.p(u, 0, 0); fener(c, p[0], p[2], T + 0.2, 0.12); }
  { const p = b.p(1.15, 0, D + 0.4); flag(c, p[0], p[2], 5.6, 0.72, 0.69, undefined, 0.55); c.solidRing([p[0] - 0.06, p[2] - 0.06, p[0] + 0.06, p[2] - 0.06, p[0] + 0.06, p[2] + 0.06, p[0] - 0.06, p[2] + 0.06], y - 1, y + 5); }
  // demir kanatlar: soldaki kapalı, sağdaki içeri açık (aralıktan bir kişi geçer)
  const kanat = (e: Frame, w: number): void => { const q = xz(e.p(0, 0, -0.03), e.p(w, 0, -0.03), e.p(w, 0, 0.03), e.p(0, 0, 0.03)); c.solidRing(q, y - 1, y + 2.3); for (const v of [0.12, 1.1, 2.2]) bar(c, e.p(0, y + v, 0), e.p(w, y + v, 0), 0.025, DEMIR); const m = lod === 2 ? 3 : 6; for (let i = 0; i <= m; i++) bar(c, e.p((w * i) / m, y + 0.06, 0), e.p((w * i) / m, y + 2.32, 0), i % m ? 0.014 : 0.028, DEMIR); };
  const L = f.p(-in0, 0, -D + 0.1), R = f.p(in0, 0, -D + 0.1); kanat(Frame.at(L[0], L[2], f.tx, f.tz), in0 * 2 - GATE.open); kanat(Frame.at(R[0], R[2], f.tz, -f.tx), GATE.open - 0.04);
}
function anit(c: Ctx): void {
  const { lod } = c, g = c.o.solid, { x, z } = MONUMENT, k = [0, 1, 2, 3].map((i) => { const [tx, tz] = i % 2 ? FACE : ALONG, s = i < 2 ? 1 : -1; return Frame.at(x, z, tx * s, tz * s); }), f = k[0]!, y = Math.max(c.hAt(x - 1, z), c.hAt(x + 1, z), c.hAt(x, z - 1), c.hAt(x, z + 1));
  for (const [r, a, b] of [[1.2, -0.8, 0.25], [0.92, 0.25, 0.5]] as const) f.box(g, -r, r, y + a, y + b, -r, r, { layer: 'ASHLAR', col: [186, 186, 176] }, 'uB'); c.solidRing(xz(f.p(-1.2, 0, -1.2), f.p(1.2, 0, -1.2), f.p(1.2, 0, 1.2), f.p(-1.2, 0, 1.2)), y - 1.5, y + 6);
  for (const e of k) { const q = (a: number, ya: number, b: number, yb: number) => g.quad(e.p(-a, ya, a), e.p(a, ya, a), e.p(b, yb, b), e.p(-b, yb, b), YESILIMSI); q(0.62, y + 0.5, 0.62, y + 0.75); q(0.62, y + 0.75, 0.55, y + 0.85); q(0.55, y + 0.85, 0.42, y + 2.55); }
  f.box(g, -0.5, 0.5, y + 2.55, y + 2.66, -0.5, 0.5, YESILIMSI, 'B'); f.box(g, -0.56, 0.56, y + 2.66, y + 2.9, -0.56, 0.56, YESILIMSI, 'B');
  lathe(g, x, z, [[0.36, y + 2.9], [0.36, y + 3.02], [0.3, y + 3.06], [0.3, y + 3.16], [0.34, y + 3.2], [0.34, y + 3.3], [0.27, y + 3.36], [0.21, y + 4.9], [0.25, y + 4.92], [0.25, y + 5]], lod === 2 ? 8 : 16, BEYAZ);
  flag(c, x, z, y - c.hAt(x, z) + 6.7, 0.72, 0.69, undefined, 0.5); if (lod === 2) return;
  for (const e of k) { const d = 0.5; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, b = ((i + 1) / 12) * Math.PI * 2, p = (t: number, r: number): V3 => { const h = 1.75 + Math.sin(t) * r; return e.p(Math.cos(t) * r, y + h, d - 0.0765 * (h - 1.65) + 0.02); }; g.quad(p(a, 0.14), p(b, 0.14), p(b, 0.23), p(a, 0.23), DEMIR); g.quad(p(b, 0.14), p(a, 0.14), p(a, 0.23), p(b, 0.23), DEMIR); } } // çelenk
  const dal = k[1]!; for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const h = y + 3.6 + i * 0.13, r = 0.262 - i * 0.005, P = [dal.p(0, h, r + 0.01), dal.p(s * 0.09, h + 0.05, r + 0.005), dal.p(s * 0.1, h + 0.14, r), dal.p(s * 0.02, h + 0.1, r + 0.01)] as const, yp = col([92, 118, 84]); if (s > 0) g.quad(P[0], P[1], P[2], P[3], yp); else g.quad(P[3], P[2], P[1], P[0], yp); }
}
/** Taşın yandan çizgisi: [yarım en, yükseklik, yarım kalınlık]; omuz, dar boyun, köşeli başlık. */
type Cizgi = readonly (readonly [number, number, number])[];
const AK_TAS: Surf = { layer: 'PLASTER', col: [240, 239, 234] };
const INCE: Cizgi = [[0.17, 0.12, 0.06], [0.16, 0.31, 0.055], [0.065, 0.37, 0.045], [0.065, 0.41, 0.045], [0.125, 0.44, 0.055], [0.125, 0.55, 0.055], [0.01, 0.62, 0.02]];
const ORTA: Cizgi = [[0.17, 0.12, 0.06], [0.15, 0.32, 0.055], [0.07, 0.39, 0.045], [0.125, 0.45, 0.055], [0.1, 0.6, 0.04]], KABA: Cizgi = [[0.17, 0.12, 0.06], [0.1, 0.38, 0.05], [0.12, 0.6, 0.05]];
/** Sıra sıra aynı taş: tabanda omuzlu, dar boyunlu, köşeli başlık. */
function taslar(c: Ctx): void {
  const g = c.o.solid, { lod } = c;
  for (const s of STONES) {
    const y = c.hAt(s.x, s.z), f = Frame.at(s.x, s.z, -ALONG[0], -ALONG[1]); // yüzü doğuya
    f.box(g, -0.27, 0.27, y - 0.15, y + 0.12, -0.16, 0.16, AK_TAS, 'uB');
    const S = lod === 2 ? KABA : lod ? ORTA : INCE;
    for (let i = 1; i < S.length; i++) { const [a, ya, da] = S[i - 1]!, [b, yb, db] = S[i]!, P = (u: number, h: number, d: number): V3 => f.p(u, y + h, d); g.quad(P(-a, ya, da), P(a, ya, da), P(b, yb, db), P(-b, yb, db), AK_TAS); g.quad(P(a, ya, -da), P(-a, ya, -da), P(-b, yb, -db), P(b, yb, -db), AK_TAS); g.quad(P(a, ya, da), P(a, ya, -da), P(b, yb, -db), P(b, yb, db), AK_TAS); g.quad(P(-a, ya, -da), P(-a, ya, da), P(-b, yb, db), P(-b, yb, -db), AK_TAS); }
    // sıra boydan alçak bir engeldir: aradan ve üstten geçilmez, sıraların arasından yürünür (ALONG yönünde -u)
    const a = s.to ? -STEP / 2 : -0.3, b = s.from ? STEP / 2 : 0.3; c.solidRing(xz(f.p(a, 0, -0.17), f.p(b, 0, -0.17), f.p(b, 0, 0.17), f.p(a, 0, 0.17)), y - 1, y + 0.62);
  }
  for (const [x, z] of FRAMED) {
    const f = Frame.at(x, z, FRAMED_T[0], FRAMED_T[1]), y = Math.max(...[-1.05, 1.05].flatMap((u) => [-0.48, 0.48].map((d) => { const p = f.p(u, 0, d); return c.hAt(p[0], p[2]); }))); f.box(g, -1.05, 1.05, y - 0.7, y + 0.5, -0.48, 0.48, BEYAZ, 'uB'); const q = xz(f.p(-0.72, 0, 0.33), f.p(0.92, 0, 0.33), f.p(0.92, 0, -0.33), f.p(-0.72, 0, -0.33)), t = tris(q); flatPoly(g, t.pts, t.t, y + 0.505, { layer: 'PLASTER_OLD', col: [118, 88, 64] });
    f.box(g, -1.02, -0.88, y + 0.5, y + 1.2, -0.3, 0.3, BEYAZ, 'uB'); c.solidRing(xz(f.p(-1.02, 0, -0.3), f.p(-0.88, 0, -0.3), f.p(-0.88, 0, 0.3), f.p(-1.02, 0, 0.3)), y, y + 1.2); c.solidRing(xz(f.p(-1.05, 0, -0.48), f.p(1.05, 0, -0.48), f.p(1.05, 0, 0.48), f.p(-1.05, 0, 0.48)), y - 1, y + 0.5);
  }
}
function teras(c: Ctx): void {
  const { lod } = c, g = c.o.solid, p = TERRACE.p, n = p.length / 2, up = (x: number, z: number): number => c.hAt(x, z) + TERRACE.up;
  // döşeme yeri izler: kalaslar terasın boyuna (güneyden kuzeye) dizili, her biri kendi yerinin yüksekliğinde
  const X: [number, number] = [-470.2, -453.6], adim = lod === 2 ? 2 : lod ? 1 : 0.5, kes = (z: number): number[] => { const q: number[] = []; for (let i = 0; i < n; i++) { const [ax, az, bx, bz] = [p[i * 2]!, p[i * 2 + 1]!, p[((i + 1) % n) * 2]!, p[((i + 1) % n) * 2 + 1]!]; if (az > z !== bz > z) q.push(ax + ((bx - ax) * (z - az)) / (bz - az)); } return q.sort((a, b) => a - b); };
  for (let z = -240; z < -222 - 1e-6; z += adim) { const z1 = Math.min(-222, z + adim), a = kes(z + 0.004), b = kes(z1 - 0.004), m = kes((z + z1) / 2); for (let i = 0; i + 1 < m.length; i += 2) { const a0 = Math.max(X[0], a[i] ?? m[i]!), a1 = Math.min(X[1], a[i + 1] ?? m[i + 1]!), b0 = Math.max(X[0], b[i] ?? m[i]!), b1 = Math.min(X[1], b[i + 1] ?? m[i + 1]!), k = 1 / 1.8, s: Surf = { ...AHSAP, col: Math.round(z * 2) % 2 ? [128, 104, 82] : [120, 97, 76] }; const N = Math.max(1, Math.ceil((m[i + 1]! - m[i]!) / 4)); for (let j = 0; j < N; j++) { const L = (u: number, v: number, t: number) => u + ((v - u) * t) / N, P: [number, number][] = [[L(b0, b1, j), z1], [L(b0, b1, j + 1), z1], [L(a0, a1, j + 1), z], [L(a0, a1, j), z]], q = P.map(([x, w]): V3 => [x, up(x, w), w]); g.quad(q[0]!, q[1]!, q[2]!, q[3]!, s, q.flatMap((v) => [v[0] * k, v[2] * k])); } } }
  // yanları, ve girişler dışında ahşap korkuluk; girişler: kapı tarafı (güney) ve anıtın önü
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, A = [p[i * 2]!, p[i * 2 + 1]!] as const, B = [p[j * 2]!, p[j * 2 + 1]!] as const, f = Frame.edge(A[0], A[1], B[0], B[1]), N = Math.max(1, Math.round(f.len / 1.6)), w = f.len / N, acik = i === 0 || i === 4 || i === 5;
    for (let q = 0; q < N; q++) { const a = f.p(q * w, 0, 0), b = f.p((q + 1) * w, 0, 0), ya = up(a[0], a[2]), yb = up(b[0], b[2]); for (const r of [0, 1]) { const Q: V3[] = [[a[0], ya - TERRACE.up - 0.3, a[2]], [b[0], yb - TERRACE.up - 0.3, b[2]], [b[0], yb, b[2]], [a[0], ya, a[2]]]; if (r) Q.reverse(); g.quad(Q[0]!, Q[1]!, Q[2]!, Q[3]!, KOYU_AHSAP); } if (acik) continue; bar(c, [a[0], ya - 0.2, a[2]], [a[0], ya + 0.95, a[2]], 0.055, KOYU_AHSAP); for (const h of [0.5, 0.9]) bar(c, [a[0], ya + h, a[2]], [b[0], yb + h, b[2]], 0.045, KOYU_AHSAP); c.solidRing(xz(f.p(q * w, 0, -0.06), f.p((q + 1) * w, 0, -0.06), f.p((q + 1) * w, 0, 0.06), f.p(q * w, 0, 0.06)), Math.min(ya, yb) - 1.3, Math.max(ya, yb) + 0.95); }
    if (!acik) { const e = f.p(f.len, 0, 0), y = up(e[0], e[2]); bar(c, [e[0], y - 0.2, e[2]], [e[0], y + 0.95, e[2]], 0.055, KOYU_AHSAP); }
  }
  // kuzey kenarındaki bank
  { const f = Frame.edge(-459.4, -237.75, -462.4, -238.2), y = Math.max(up(-459.4, -237.75), up(-461, -237.6), up(-462.4, -238.2)); f.box(g, 0, f.len, y + 0.4, y + 0.47, -0.62, -0.2, AHSAP, 'B'); for (const u of [0.2, f.len - 0.3]) f.box(g, u, u + 0.1, y - 0.3, y + 0.4, -0.58, -0.24, KOYU_AHSAP, 'tuB'); c.solidRing(xz(f.p(0, 0, -0.62), f.p(f.len, 0, -0.62), f.p(f.len, 0, -0.2), f.p(0, 0, -0.2)), y - 1, y + 0.47); }
}
/** Boyları farklı kalaslardan perde; doğu yüzünde siyah panolar: ay, okunmayan altın çizgiler, altta küçük motif. */
function perde(c: Ctx): void {
  const { lod } = c, g = c.o.solid, [A, B] = SCREEN, f = Frame.edge(B[0], B[1], A[0], A[1]), dogu = -f.tz > 0 ? f : Frame.edge(A[0], A[1], B[0], B[1]), L = dogu.len, y = Math.min(c.hAt(...A), c.hAt(...B)), n = lod === 2 ? 6 : 23;
  for (let i = 0; i < n; i++) { const p = dogu.p((L * (i + 0.5)) / n, 0, 0), h = 2.25 + (((i * 7) % 5) - 2) * 0.09; dogu.box(g, (L * i) / n + 0.01, (L * (i + 1)) / n - 0.01, y - 0.4, c.hAt(p[0], p[2]) + h, -0.06, 0.04, i % 3 ? KOYU_AHSAP : AHSAP, 'uB'); }
  c.solidRing(xz(dogu.p(0, 0, -0.08), dogu.p(L, 0, -0.08), dogu.p(L, 0, 0.1), dogu.p(0, 0, 0.1)), y - 1, y + 2.6);
  if (lod < 2) for (const u of [0.5, L / 2, L - 0.5]) { const p = dogu.p(u, 0, -1), t = dogu.p(u, 0, -0.08), h = c.hAt(p[0], p[2]); bar(c, [p[0], h - 0.1, p[2]], [t[0], h + 1.9, t[2]], 0.06, KOYU_AHSAP); }
  for (let i = 0; i < 5; i++) {
    const m = L * (0.1 + 0.2 * i), q = dogu.p(m, 0, 0), y0 = c.hAt(q[0], q[2]) + 0.55, w = 0.4; dogu.box(g, m - w, m + w, y0, y0 + 1.4, 0.04, 0.08, board(SIYAH), ''); if (lod) { if (lod === 1) for (let r = 0; r < 6; r++) dogu.rect(g, m - 0.29, m + 0.29, y0 + 0.24 + r * 0.14, y0 + 0.27 + r * 0.14, 0.09, board(ALTIN)); continue; }
    const pen = new Pen(g, dogu, m, y0 + 1.25, 0.075, 0.085, [240, 240, 236], SIYAH, 12); pen.oval([240, 240, 236], 0, 0, 1); pen.oval(SIYAH, 0.32, 0, 0.82);
    for (let r = 0; r < 12; r++) for (const s of [-1, 1]) { const v = y0 + 0.24 + r * 0.073, a = 0.03, b = 0.19 + ((r * 5 + i * 3 + (s > 0 ? 2 : 0)) % 7) * 0.017, [x0, x1] = s < 0 ? [m - 0.05 - b, m - 0.05 - a] : [m + 0.05, m + 0.05 + b]; dogu.rect(g, x0, x1, v, v + 0.024, 0.088, board(ALTIN)); }
    pen.poly(ALTIN, [-0.6, -14.6, 0, -15.2, 0.6, -14.6, 0, -14]);
  }
}
/** Ağaçtan ağaca küçük bayraklar. */
function dizi(c: Ctx, a: readonly [number, number], b: readonly [number, number], h: number): void {
  if (c.lod === 2) return; const g = c.o.solid, f = Frame.edge(a[0], a[1], b[0], b[1]), ya = c.hAt(...a) + h, yb = c.hAt(...b) + h, y = (u: number): number => ya + ((yb - ya) * u) / f.len - 0.5 * Math.sin((Math.PI * u) / f.len), n = Math.floor(f.len / 0.8), s: Surf = { layer: 'PAPER', mode: MODE.SUB, variant: 2 }, k = c.lod ? 4 : 8;
  for (let i = 0; i < k; i++) { const u = (f.len * i) / k, v = (f.len * (i + 1)) / k; bar(c, f.p(u, y(u), 0), f.p(v, y(v), 0), 0.008, col([206, 204, 200])); }
  for (let i = 0; i < n; i++) { const u = (i + 0.5) * 0.8, t = y(u) - 0.01, P = [f.p(u - 0.24, t - 0.34, 0.01), f.p(u + 0.24, t - 0.34, 0.01), f.p(u + 0.24, t, 0.01), f.p(u - 0.24, t, 0.01)] as const, uv = [0, 0, 1, 0, 1, 1, 0, 1]; g.quad(P[0], P[1], P[2], P[3], s, uv); g.quad(P[1], P[0], P[3], P[2], s, [1, 0, 0, 0, 0, 1, 1, 1]); }
}
function sehitlik(c: Ctx): void {
  const M = MEMORIAL, v = (i: number): [number, number] => [M[i * 2]!, M[i * 2 + 1]!], f = Frame.at(GATE.x, GATE.z, GATE.t[0], GATE.t[1]), sol = f.p(-GATE.half, 0, 0), sag = f.p(GATE.half, 0, 0);
  // kapıdan doğuya, kuzeye, batıya ve güney duvarı boyunca kapıya
  sinir(c, [sag[0], sag[2]], v(4), 1.05, 0.95, false); sinir(c, v(4), v(3), 1, 0.95); sinir(c, v(3), v(2), 0.6, 1.05, false); sinir(c, v(2), v(1), 0.3, 1.2, false); sinir(c, v(1), v(0), 0.5, 1.15, false); sinir(c, v(0), [sol[0], sol[2]], 1.2, 0.95, false);
  // doğu duvarının devamı: okul bahçesinin soluk pembe duvarı, üstünde koyu yeşil panel çit
  { const g = c.o.solid, e = Frame.edge(-447.2, -245.4, -442, -257.4), n = 5, w = e.len / n; for (let i = 0; i < n; i++) { const a = e.p(i * w, 0, 0), b = e.p((i + 1) * w, 0, 0), lo = Math.min(c.hAt(a[0], a[2]), c.hAt(b[0], b[2])), t = Math.max(c.hAt(a[0], a[2]), c.hAt(b[0], b[2])) + 1; e.box(g, i * w, (i + 1) * w, lo - 0.5, t, -0.1, 0.1, { layer: 'PLASTER', col: [222, 184, 176] }, 'uB'); e.pic(c.o.cut, i * w, (i + 1) * w, t, t + 1, 0, { layer: 'GRILLE', mode: MODE.SUBREP, variant: 3, col: [36, 74, 56] }, 3); c.solidRing(xz(e.p(i * w, 0, -0.1), e.p((i + 1) * w, 0, -0.1), e.p((i + 1) * w, 0, 0.1), e.p(i * w, 0, 0.1)), lo - 1, t + 1); } }
  kapi(c); anit(c); taslar(c); teras(c); perde(c);
  for (const [x, z] of [[-461.2, -220.3], [-471.6, -241.6], [-486.4, -230.4], [-481.5, -250]] as const) fener(c, x, z, c.hAt(x, z), 2.5);
  const t = (i: number): [number, number] => [TREES[i]![1], TREES[i]![2]]; dizi(c, t(10), t(3), 3.4); dizi(c, t(10), t(1), 3.3); dizi(c, t(2), t(0), 3.2);
  for (const [x, z] of [[-462.2, -216.4], [-461.4, -218]] as const) cali(c, x, z, 0.7, 1.3); // kapının doğusunda, parmaklığın içinde zakkum
}
export const SEHITLIK: Record<string, (c: Ctx) => void> = { e75: sehitlik };
