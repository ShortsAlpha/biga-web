// Simge yapıların ortak parçaları: kemerli pencere, kubbe, alem, minare, sütun.
import { Frame, lathe, type Geo, type Out, type Surf, type V3 } from './geo';
import { MODE, type LayerName } from './layers';
import { scale, type RGB } from './rng';

export const col = (c: RGB, ao = 1): Surf => ({ layer: 'WHITE', col: c, ao });
export const LEAD: RGB = [150, 162, 170];
const TAU = Math.PI * 2;

export type Arch = 'yuvarlak' | 'sivri' | 'basik' | 'kas';
function outline(hw: number, y0: number, ys: number, kind: Arch, n: number): [number, number][] {
  const r: [number, number][] = [[hw, y0]];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI, c = Math.cos(a), s = Math.sin(a);
    if (kind === 'kas') { const t = Math.abs(c); r.push([c * hw, ys + hw * 0.98 * (0.68 * Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.1))) + 0.32 * Math.pow(1 - t, 3.2))]); }
    else if (kind === 'sivri') { const t = Math.abs(c), h = hw * 1.25 * Math.pow(Math.max(0, 1 - Math.pow(t, 1.7)), 0.62); r.push([c * hw, ys + h]); }
    else r.push([c * hw, ys + s * hw * (kind === 'basik' ? 0.42 : 1)]);
  }
  r.push([-hw, y0]); return r; // sağdan sola
}
export interface ArchOpt { layer: LayerName; variant?: number; mode?: number; cut?: boolean; arch?: Arch; border?: RGB; borderLayer?: LayerName; bw?: number; glassCol?: RGB; lit?: number; sill?: RGB; depth?: number; two?: RGB }
/** Duvarın önüne kemerli pencere: cam yüzeyi hafif önde, söve kalınlığı derinlik verir. ys = kemer başlangıcı. */
export function archWin(o: Out, f: Frame, u: number, w: number, y0: number, ys: number, d: number, lod: number, a: ArchOpt): void {
  const hw = w / 2, n = lod ? 6 : 12, k = a.arch ?? 'yuvarlak', q = outline(hw, y0, ys, k, n), top = Math.max(...q.map((v) => v[1])), g = a.cut ? o.cut : o.solid;
  const s: Surf = { layer: a.layer, mode: a.mode ?? MODE.SUB, variant: a.variant ?? 0, col: a.glassCol, lit: a.lit ?? 0 }, uv = (x: number, y: number): [number, number] => [(x + hw) / w, (y - y0) / (top - y0)];
  const nx = -f.tz, nz = f.tx, c0 = f.p(u, y0, d + 0.02), ci = g.vert(c0[0], c0[1], c0[2], nx, 0, nz, ...uv(0, y0), s);
  const ids = q.map(([x, y]) => { const p = f.p(u + x, y, d + 0.02); return g.vert(p[0], p[1], p[2], nx, 0, nz, ...uv(x, y), s); });
  for (let i = 0; i + 1 < ids.length; i++) g.tri(ci, ids[i]!, ids[i + 1]!);
  if (a.border) {
    const bw = a.bw ?? 0.18, e = d + (a.depth ?? 0.1), O = outline(hw + bw, y0, ys, k, n), L = a.borderLayer ?? 'WHITE';
    for (let i = 0; i + 1 < q.length; i++) {
      const [x0, v0] = q[i]!, [x1, v1] = q[i + 1]!, [X0, V0] = O[i]!, [X1, V1] = O[i + 1]!, b: Surf = { layer: L, col: a.two && i % 2 ? a.two : a.border };
      o.solid.quad(f.p(u + X0, V0, e), f.p(u + X1, V1, e), f.p(u + x1, v1, e), f.p(u + x0, v0, e), b);
      o.solid.quad(f.p(u + x0, v0, e), f.p(u + x1, v1, e), f.p(u + x1, v1, d), f.p(u + x0, v0, d), { ...b, ao: 0.6 });
      if (!lod) o.solid.quad(f.p(u + X0, V0, d), f.p(u + X1, V1, d), f.p(u + X1, V1, e), f.p(u + X0, V0, e), { ...b, ao: 0.85 });
    }
  }
  if (a.sill) f.box(o.solid, u - hw - 0.22, u + hw + 0.22, y0 - 0.14, y0, d, d + 0.16, col(a.sill));
}
export function alem(g: Geo, x: number, y: number, z: number, h: number, c: RGB = [196, 164, 84]): void {
  const s: Surf = { layer: 'WHITE', col: c }, k = h;
  lathe(g, x, z, [[0.1 * k, y], [0.035 * k, y + 0.1 * k], [0.13 * k, y + 0.24 * k], [0.03 * k, y + 0.38 * k], [0.09 * k, y + 0.48 * k], [0.02 * k, y + 0.58 * k], [0.02 * k, y + 0.7 * k]], 8, s, { smoothY: true });
  const R = 0.15 * k, cy = y + 0.84 * k, n = 9, A = -Math.PI * 0.5 + 0.55, B = TAU - 1.1; // hilal
  for (let i = 0; i < n; i++) {
    const a0 = A + (i / n) * B, a1 = A + ((i + 1) / n) * B, m = (t: number) => 0.05 * k * Math.sin(((t - A) / B) * Math.PI) + 0.008, p = (t: number, r: number, e: number): V3 => [x + Math.cos(t + Math.PI) * r, cy + Math.sin(t + Math.PI) * r, z + e];
    g.quad(p(a0, R - m(a0), 0.02), p(a0, R + m(a0), 0.02), p(a1, R + m(a1), 0.02), p(a1, R - m(a1), 0.02), s); g.quad(p(a1, R - m(a1), -0.02), p(a1, R + m(a1), -0.02), p(a0, R + m(a0), -0.02), p(a0, R - m(a0), -0.02), s);
  }
}
export function dome(g: Geo, x: number, y: number, z: number, r: number, h: number, lod: number, c: RGB = LEAD, fin = 1): void {
  const n = lod === 2 ? 5 : lod ? 7 : 12, seg = lod === 2 ? 12 : lod ? 20 : Math.round(Math.max(24, Math.min(48, r * 8))), p: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 0.5; p.push([Math.max(0.001, r * Math.cos(a)), y + h * Math.sin(a)]); }
  lathe(g, x, z, p, seg, { layer: 'LEAD', col: c }, { smoothY: true, ureps: Math.max(3, Math.round(r * 1.15)) });
  if (lod === 0 && r > 1.2) { // kurşun levhaların kabarık dikişleri
    const ribs = Math.round(r * 4.6), s: Surf = { layer: 'LEAD', col: scale(c, 0.9) }, m = r > 3 ? 12 : 7, hw = 0.022;
    for (let i = 0; i < ribs; i++) { const t = (i / ribs) * TAU, cs = Math.cos(t), sn = -Math.sin(t), px = -sn * hw, pz = cs * hw, at = (k: number, o: number, sd: number): V3 => { const q = (k / m) * Math.PI * 0.47, R = r * Math.cos(q) + o * Math.cos(q); return [x + cs * R + px * sd, y + h * Math.sin(q) + o * Math.sin(q), z + sn * R + pz * sd]; }; for (let k = 0; k < m; k++) { g.quad(at(k, 0, 1), at(k, 0.045, 0), at(k + 1, 0.045, 0), at(k + 1, 0, 1), s); g.quad(at(k, 0.045, 0), at(k, 0, -1), at(k + 1, 0, -1), at(k + 1, 0.045, 0), s); } }
  }
  if (fin && lod < 2) alem(g, x, y + h - 0.05, z, fin);
}
/** Çokgen kasnak; kenarlarında küçük pencere. */
export function drum(o: Out, x: number, y0: number, y1: number, z: number, r: number, sides: number, s: Surf, lod: number, win?: ArchOpt & { w: number; h: number }, cornice?: RGB, rot = Math.PI / sides): void {
  const A = { flat: true, a0: rot, a1: rot + TAU };
  lathe(o.solid, x, z, [[r, y0], [r, y1]], sides, s, A);
  if (cornice) lathe(o.solid, x, z, [[r, y1 - 0.22], [r + 0.2, y1 - 0.1], [r + 0.22, y1 + 0.04], [r - 0.3, y1 + 0.1]], sides, col(cornice), A);
  if (win && lod < 2) for (let i = 0; i < sides; i++) { const a = rot + ((i + 0.5) / sides) * TAU, ap = r * Math.cos(Math.PI / sides), f = Frame.at(x + Math.cos(a) * ap, z - Math.sin(a) * ap, -Math.sin(a), -Math.cos(a)), ym = (y0 + y1) / 2; archWin(o, f, 0, win.w, ym - win.h / 2, ym + win.h / 2 - win.w / 2, 0, 1, win); }
}
export interface MinaretOpt { r: number; base: number; baseTop: number; shaftTop: number; balcony: number[]; cone: number; s: Surf; coneCol?: RGB; sq?: Frame; lod: number }
/** Kare kaide → pabuç → gövde → şerefe → petek → külah → alem. Yükseklikler mutlak. */
export function minaret(o: Out, x: number, z: number, y: number, m: MinaretOpt): void {
  const g = o.solid, { r, s, lod } = m, seg = lod === 2 ? 8 : lod ? 12 : 20, L = m.coneCol ?? [96, 106, 116];
  const f = m.sq ?? Frame.at(x, z, 1, 0), b = m.base / 2;
  f.box(g, -b, b, y - 1, m.baseTop, -b, b, s, 'Bu');
  lathe(g, x, z, [[b * 1.38, m.baseTop - 0.02], [b * 1.1, m.baseTop + 0.35], [r * 1.12, m.baseTop + r * 2.3], [r * 1.16, m.baseTop + r * 2.5], [r * 1.16, m.baseTop + r * 2.75], [r * 1.02, m.baseTop + r * 2.85]], 8, s, { flat: true });
  let y0 = m.baseTop + r * 2.8, q = r;
  for (const by of m.balcony) {
    lathe(g, x, z, [[q, y0], [q * 0.95, by - 1.1]], seg, s); q *= 0.95;
    lathe(g, x, z, [[q, by - 1.1], [q + 0.12, by - 1], [q + 0.12, by - 0.88], [q + 0.24, by - 0.72], [q + 0.24, by - 0.6], [q + 0.42, by - 0.4], [q + 0.42, by - 0.26], [q + 0.66, by - 0.1], [q + 0.7, by]], seg, s);
    const R = q + 0.7, n = lod === 2 ? 8 : 12;
    lathe(g, x, z, [[R, by], [R, by + 0.95]], n, { ...s, col: scale(s.col ?? [255, 255, 255], 0.97) }, { flat: true });
    if (lod < 2) { lathe(g, x, z, [[R + 0.05, by + 0.88], [R + 0.06, by + 1], [R - 0.12, by + 1]], n, s, { flat: true }); lathe(g, x, z, [[R - 0.1, by + 0.95], [R - 0.1, by]], n, s, { flat: true }); lathe(g, x, z, [[R, by + 0.02], [q * 0.9, by + 0.02]], n, s, { flat: true }); }
    q *= 0.93; y0 = by;
  }
  lathe(g, x, z, [[q, y0], [q * 0.97, m.shaftTop], [q + 0.14, m.shaftTop + 0.12], [q + 0.16, m.shaftTop + 0.3]], seg, s);
  lathe(g, x, z, [[q + 0.2, m.shaftTop + 0.28], [0.03, m.cone]], seg, { layer: 'LEAD', col: L }, { ureps: 4 });
  if (lod < 2) alem(g, x, m.cone - 0.1, z, 1.1);
}
export function column(g: Geo, x: number, z: number, y0: number, y1: number, r: number, s: Surf, lod: number): void {
  lathe(g, x, z, [[r * 1.5, y0], [r * 1.5, y0 + 0.14], [r * 1.1, y0 + 0.22], [r, y0 + 0.3], [r * 0.92, y1 - 0.35], [r * 1.15, y1 - 0.3], [r * 1.1, y1 - 0.22], [r * 1.7, y1 - 0.04], [r * 1.7, y1]], lod ? 6 : 10, s);
}
