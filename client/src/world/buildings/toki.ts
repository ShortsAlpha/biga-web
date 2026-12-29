// 613. Sokak'taki sekizgen cami ve önündeki küçük sekizgen yapı (docs/gezi/not-resimleri.md, Ağustos 2024 kareleri). Google'da iki ayrı ad var, levha okunmadı: ad yazılmaz.
import { lathe, Frame, type Surf } from './geo';
import { archWin, col, minaret } from './kit';
import { edgesOf, type Ctx } from './landmarks';
import { botOf } from './landmarks2';
import { MODE } from './layers';
import { type RGB } from './rng';

const WALL: RGB = [232, 220, 196], TRIM: RGB = [206, 190, 160], ROOF: RGB = [138, 66, 58], CONE: RGB = [98, 118, 142];
/** Octagon of 15 m, windows in two rows, wide eave at 8 m, a pointed roof with ribs up to 11.6 m; the minaret at the west. */
function cami(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, bot = botOf(P), H = 8, st: Surf = { layer: 'PLASTER', col: WALL }, tr = col(TRIM), rot = Math.PI / 8, A = { flat: true, a0: rot, a1: rot + Math.PI * 2 };
  const cx = -1382.8, cz = -303.6, R = 7.4, at = (k: number, r = R): [number, number] => { const a = rot + (k * Math.PI) / 4; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; };
  for (let k = 0; k < 8; k++) {
    const [p, q] = [at(k + 1), at(k)], f = Frame.edge(p[0], p[1], q[0], q[1]), L = f.len; f.rect(g, 0, L, bot, y + H, 0, st); f.box(g, -0.05, L + 0.05, bot, y + 0.7, 0, 0.09, { layer: 'ASHLAR', col: [196, 184, 162] }); f.box(g, -0.04, L + 0.04, y + 4.1, y + 4.32, 0, 0.1, tr); for (const u of [0.22, L - 0.22]) f.box(g, u - 0.22, u + 0.22, y + 0.7, y + H - 0.1, 0, 0.1, tr, 'tu');
    const door = k === 6; for (const u of [L * 0.3, L * 0.7]) { if (!door) archWin(o, f, u, 1.15, y + 1.3, y + 3.5, 0, lod, { layer: 'WIN_ARCH', variant: k & 3, border: TRIM, bw: 0.12, sill: TRIM, lit: 0.25 }); archWin(o, f, u, 1.05, y + 4.9, y + 6.9, 0, lod, { layer: 'WIN_ARCH', variant: (k + 1) & 3, border: TRIM, bw: 0.12, sill: TRIM, lit: 0.25 }); }
    if (door) { archWin(o, f, L / 2, 1.9, y + 0.05, y + 2.9, 0.02, lod, { layer: 'DOOR', variant: 0, arch: 'sivri', border: TRIM, bw: 0.2, lit: 0.1 }); f.box(g, L / 2 - 1.8, L / 2 + 1.8, bot, y + 0.06, 0, 1.8, { layer: 'MARBLE', col: [206, 200, 190] }); }
  }
  lathe(g, cx, cz, [[R, y + H - 0.25], [R + 1, y + H - 0.05], [R + 1, y + H + 0.14]], 8, { layer: 'WOOD', col: [150, 112, 78], ao: 0.85 }, A); lathe(g, cx, cz, [[R + 1.02, y + H + 0.12], [R * 0.55, y + H + 1.75], [0.35, y + H + 3.45]], 8, { layer: 'TILE', col: ROOF }, A); lathe(g, cx, cz, [[0.36, y + H + 3.4], [0.36, y + H + 3.6], [0.05, y + H + 3.75], [0.1, y + H + 4], [0.02, y + H + 4.5]], 8, col([176, 150, 82]));
  // the minaret rises out of a small square annex at the western corner, as the outline of the map has it
  const nub: [number, number][] = [[-1385, -310.2], [-1387.4, -313.5], [-1390.8, -310.8], [-1388.4, -307.5]], h = 3.9;
  for (let k = 0; k < 4; k++) { const [a, b] = [nub[k]!, nub[(k + 1) % 4]!], f = Frame.edge(a[0], a[1], b[0], b[1]); f.rect(g, 0, f.len, bot, y + h, 0, st); f.box(g, -0.08, f.len + 0.08, y + h - 0.16, y + h + 0.06, 0, 0.12, tr); }
  g.quad([nub[0]![0], y + h, nub[0]![1]], [nub[3]![0], y + h, nub[3]![1]], [nub[2]![0], y + h, nub[2]![1]], [nub[1]![0], y + h, nub[1]![1]], { layer: 'TILE', col: ROOF }); g.quad([nub[1]![0], y + h, nub[1]![1]], [nub[2]![0], y + h, nub[2]![1]], [nub[3]![0], y + h, nub[3]![1]], [nub[0]![0], y + h, nub[0]![1]], { layer: 'TILE', col: ROOF });
  const mx = -1388.1, mz = -310.7, sq = Frame.at(mx, mz, 0.8, -0.6); minaret(o, mx, mz, y, { r: 0.78, base: 2.1, baseTop: y + 6, shaftTop: y + 18.6, balcony: [y + 14.6], cone: y + 23, s: { layer: 'ASHLAR', col: [226, 214, 190] }, coneCol: CONE, sq, lod });
  c.solidRing(Array.from({ length: 8 }, (_, k) => at(k)).flat()); c.solidRing(nub.flat());
}
/** Low octagon before it; what it is could not be seen: walls, a window on every side, the same kind of roof. */
function kucuk(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, bot = botOf(P), h = 3, cx = P.cx, cz = P.cz, R = 3.7, rot = Math.PI / 8, A = { flat: true, a0: rot, a1: rot + Math.PI * 2 }, st: Surf = { layer: 'PLASTER', col: WALL };
  for (const [e, f] of edgesOf(P).entries()) { f.rect(g, 0, f.len, bot, y + h, 0, st); f.box(g, 0, f.len, bot, y + 0.5, 0, 0.06, { layer: 'ASHLAR', col: [196, 184, 162] }); if (f.len > 2 && lod < 2) f.pic(g, f.len / 2 - 0.55, f.len / 2 + 0.55, y + 1, y + 2.3, 0.02, { layer: 'WIN_ARCH', mode: MODE.SUB, variant: e & 3, lit: 0.2 }); }
  lathe(g, cx, cz, [[R, y + h - 0.12], [R + 0.7, y + h], [R + 0.7, y + h + 0.12], [0.2, y + h + 1.7], [0.02, y + h + 2]], 8, { layer: 'TILE', col: ROOF }, A); c.solidRing(P.p);
}
export const TOKI: Record<string, (c: Ctx) => void> = { w1323976329: cami, w1323976342: kucuk };
