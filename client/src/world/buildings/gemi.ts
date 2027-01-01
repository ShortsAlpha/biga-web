// Gemi Cafe (Shipmode), Kevser Özengil Caddesi: ahşap kaplı, lombozlu, yukarı doğru açılan gemi; halatlı köprüsü, güvertesinde camlı kafe. Street View Ağustos 2024, uydu.
import { kati, yaz } from './adapark';
import { xy } from './dogankent';
import { boyCam, kapi, yuzler, BEYAZ, SIYAH } from './evler';
import { Frame, type Surf, type V3 } from './geo';
import { col } from './kit';
import { board, type Ctx } from './landmarks';
import { bar } from './landmarks2';

type P2 = [number, number];
/** u kuzeye (boyuna), d caddeye. */
const F0 = { x: 200.3, z: -59.2, tx: 0.22, tz: -0.9755 } as const, H = 7.2, US = 4;
const yari = (t: number): P2 => [7.3 + 1.6 * t ** 0.85, 4.9 + 1.5 * t ** 0.85];
const halka = (t: number, i: number, n: number, e = 0): P2 => { const [a, b] = yari(t), q = (i / n) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q); return [(a + e) * Math.sign(c) * Math.abs(c) ** (2 / US), (b + e) * Math.sign(s) * Math.abs(s) ** (2 / US)]; };
function gemi(c: Ctx): void {
  const g = c.o.solid, f = Frame.at(F0.x, F0.z, F0.tx, F0.tz), y0 = Math.min(...c.P.ground) + 0.05, n = c.lod === 2 ? 16 : c.lod ? 28 : 44, kat = c.lod === 2 ? 2 : 6, ahsap: Surf = { layer: 'WOOD', col: [188, 124, 76] }, W: Surf = col([240, 240, 236]);
  const P = (t: number, i: number, e = 0, y?: number): V3 => { const [u, d] = halka(t, i, n, e); return f.p(u, y ?? y0 + t * H, d); }, yay: number[] = [0]; for (let i = 0; i < n; i++) { const a = halka(0.5, i, n), b = halka(0.5, i + 1, n); yay.push(yay[i]! + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  for (let i = 0; i < n; i++) { const a = yay[i]! * 0.5, b = yay[i + 1]! * 0.5; g.quad(P(0, i + 1, -0.05, y0 - 1), P(0, i, -0.05, y0 - 1), P(0, i), P(0, i + 1), { layer: 'RAW', col: [120, 116, 110] });
    for (let k = 0; k < kat; k++) { const t0 = k / kat, t1 = (k + 1) / kat; g.quad(P(t0, i + 1), P(t0, i), P(t1, i), P(t1, i + 1), ahsap, [b, t0 * H * 0.5, a, t0 * H * 0.5, a, t1 * H * 0.5, b, t1 * H * 0.5]); }
    g.quad(P(1, i + 1, 0.14, y0 + H - 0.1), P(1, i, 0.14, y0 + H - 0.1), P(1, i, 0.2, y0 + H + 0.42), P(1, i + 1, 0.2, y0 + H + 0.42), W); g.quad(P(1, i, -0.15, y0 + H + 0.42), P(1, i + 1, -0.15, y0 + H + 0.42), P(1, i + 1, 0.2, y0 + H + 0.42), P(1, i, 0.2, y0 + H + 0.42), W); g.quad(P(1, i, -0.15, y0 + H + 0.42), P(1, i, 0.2, y0 + H + 0.42), P(1, i + 1, 0.2, y0 + H + 0.42), P(1, i + 1, -0.15, y0 + H + 0.42), W);
    { const o = f.p(0, y0 + H + 0.12, 0), A = P(1, i, 0, y0 + H + 0.12), B = P(1, i + 1, 0, y0 + H + 0.12), s: Surf = { layer: 'WOOD', col: [150, 122, 96] }; g.quad(o, A, B, B, s); g.quad(o, B, A, A, s); } }
  c.zeminKat(Array.from({ length: 20 }, (_, i) => { const [u, d] = halka(0.25, i, 20); return xy(f, u, d); }).flat());
  // lombozlar: beyaz çerçeve, koyu cam; gövdenin eğimine yatar
  const lomboz = (u: number, yan: 1 | -1, uc: boolean, h: number, r = 0.84): void => {
    const t = h / H, [a, b] = yari(t), A = Math.abs(uc ? u / b : u / a), v = (1 - A ** US) ** (1 / US), q: P2 = uc ? [yan * a * v, u] : [u, yan * b * v]; let nu = Math.sign(q[0]) * Math.abs(q[0] / a) ** (US - 1) / a, nd = Math.sign(q[1]) * Math.abs(q[1] / b) ** (US - 1) / b; const l = Math.hypot(nu, nd); nu /= l; nd /= l;
    const sl = 0.19, m = Math.hypot(1, sl), yuz = (k: number, R: number, e: number): V3 => { const s = Math.cos(k) * R, w = (Math.sin(k) * R) / m, o = e; return f.p(q[0] - nd * s + nu * (w * sl + o), y0 + h + w - o * sl, q[1] + nu * s + nd * (w * sl + o)); }, N = c.lod === 2 ? 8 : c.lod ? 12 : 20;
    for (const [R, e, s] of [[r, 0.1, board([246, 246, 242])], [r * 0.79, 0.13, { layer: 'WHITE', col: [22, 26, 32] } as Surf]] as const) { const o = yuz(0, 0, e); for (let i = 0; i < N; i++) { const p = yuz((i / N) * 6.2832, R, e), z = yuz(((i + 1) / N) * 6.2832, R, e); g.quad(o, p, z, z, s); g.quad(o, z, p, p, s); } }
    if (c.lod === 0) { for (const k of [0, Math.PI / 2]) bar(c, yuz(k, r * 0.78, 0.15), yuz(k + Math.PI, r * 0.78, 0.15), 0.018, col([40, 44, 50])); for (let i = 0; i < 20; i++) { const p = yuz((i / 20) * 6.2832, r, 0), z = yuz(((i + 1) / 20) * 6.2832, r, 0), p1 = yuz((i / 20) * 6.2832, r, 0.1), z1 = yuz(((i + 1) / 20) * 6.2832, r, 0.1); g.quad(p, z, z1, p1, W); g.quad(z, p, p1, z1, W); } } };
  for (const h of [1.55, 4.3]) { for (let i = 0; i < 6; i++) for (const yan of [1, -1] as const) lomboz(-5.35 + i * 2.14, yan, false, h); for (const d of [-2.2, 0, 2.2]) lomboz(d, 1, true, h); if (h < 2) for (const d of [-2.2, 2.2]) lomboz(d, -1, true, h); }
  // ad: caddeye bakan yüzde, küpeştenin altında
  yaz(c, f, 'SHIPMODE', 0.5, y0 + 5.72, 0.66, 5.2, 6.34, BEYAZ); f.box(g, -2.6, 0.9, y0 + 5.28, y0 + 5.6, 6.1, 6.3, board(SIYAH), ''); yaz(c, f, 'GEMİ CAFE', -0.85, y0 + 5.35, 0.18, 2.6, 6.31, BEYAZ);
  // güverte: camlı kafe, korkuluk, direk
  { const Y = yuzler(f, 9.6, 6.6, -4, 3.3), y = y0 + H + 0.12, ko = col([52, 56, 62]); for (const e of Y) { boyCam(c, e, 0.1, e.len - 0.1, y + 0.12, y + 2.5, 0.02, [58, 62, 68], Math.round(e.len / 1.5), 'S_CAFE', 0.6); e.box(g, 0, e.len, y, y + 0.14, -0.06, 0.04, ko, ''); e.box(g, -0.3, e.len + 0.3, y + 2.5, y + 2.78, -0.2, 0.3, ko, ''); } const A = f.p(-4.3, y + 2.78, 3.6), B = f.p(5.9, y + 2.78, 3.6), C = f.p(5.9, y + 2.78, -3.6), D = f.p(-4.3, y + 2.78, -3.6); g.quad(A, B, C, D, { layer: 'METAL', col: [196, 198, 200] });
    if (c.lod < 2) { const m = Math.floor(n / 2); for (let i = 0; i < m; i++) { const p = P(1, i * 2, -0.1, y0 + H + 0.4), q = P(1, i * 2 + 2, -0.1, y0 + H + 0.4), u = (v: V3, h: number): V3 => [v[0], v[1] + h, v[2]]; bar(c, p, u(p, 0.95), 0.025, ko); for (const h of [0.5, 0.95]) bar(c, u(p, h), u(q, h), 0.02, ko); }
      for (const d of [-2.6, 2.6]) { bar(c, f.p(-7.2, y, d), f.p(-7.2, y + 2.7, d), 0.05, ko); bar(c, f.p(-4.2, y + 2.7, d), f.p(-7.2, y + 2.7, d), 0.05, ko); } bar(c, f.p(-7.2, y + 2.7, -2.6), f.p(-7.2, y + 2.7, 2.6), 0.05, ko); bar(c, f.p(6.9, y, 0), f.p(6.9, y + 5.6, 0), 0.07, { layer: 'WOOD', col: [120, 80, 52] }); bar(c, f.p(6.9, y + 4, -1.7), f.p(6.9, y + 4, 1.7), 0.045, { layer: 'WOOD', col: [120, 80, 52] }); for (const s of [-1, 1]) { bar(c, f.p(6.9, y + 5.5, 0), f.p(-7.2, y + 2.7, s * 2.6), 0.012, col([210, 204, 190])); bar(c, f.p(6.9, y + 5.5, 0), f.p(6.9, y + 4, s * 1.7), 0.012, col([210, 204, 190])); } } }
  // halatlı köprü: kaldırımdan kıç tarafındaki kapıya
  { const a = xy(f, -17.4, 7.6), b = xy(f, -7.5, 1.1), k = Frame.edge(a[0], a[1], b[0], b[1]), T = y0 + 2.75, ya = c.hAt(...a) + 0.06, h = (u: number): number => ya + (T - ya) * (u / k.len) ** 0.9, m = 9, wd: Surf = { layer: 'WOOD', col: [156, 128, 98] }, ip = col([58, 50, 42]);
    for (let i = 0; i < m; i++) { const u0 = (k.len * i) / m, u1 = (k.len * (i + 1)) / m, p = (u: number, d: number, e = 0): V3 => k.p(u, h(u) + e, d); g.quad(p(u0, 0.75), p(u1, 0.75), p(u1, -0.75), p(u0, -0.75), wd, [0, 0, 0, 0.6, 0.75, 0.6, 0.75, 0]); g.quad(p(u0, -0.75, -0.1), p(u1, -0.75, -0.1), p(u1, 0.75, -0.1), p(u0, 0.75, -0.1), wd); for (const d of [-0.75, 0.75]) { const q = k.p(u0, 0, d); bar(c, [q[0], c.hAt(q[0], q[2]) - 0.3, q[2]], p(u0, d, 1.05), 0.04, ip); if (c.lod < 2) for (const e of [0.98, 0.58]) { const o = (u0 + u1) / 2; bar(c, p(u0, d, e), p(o, d, e - 0.17), 0.022, ip); bar(c, p(o, d, e - 0.17), p(u1, d, e), 0.022, ip); } } }
    kati(c, k, 1.6, k.len, -0.8, 0.8); }
  { const s = Frame.edge(...xy(f, -7.95, -0.2), ...xy(f, -7.95, 2.4)); kapi(c, s, s.len / 2, y0 + 2.75, [70, 52, 40], 1.3, 2.2); }
}
export const GEMI: Record<string, (c: Ctx) => void> = { e256: gemi };
