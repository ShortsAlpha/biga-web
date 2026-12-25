import Clip, { type Paths } from './vendor/clipper.js';

/** Polygon booleans on millimetre integers, relative to a chunk's corner. */
const { ClipType: C, PolyType: P, PolyFillType: F, JoinType: J, EndType: E } = Clip;
export type { Paths };
export const toPaths = (rings: ArrayLike<number>[], ox: number, oz: number): Paths => rings.map((r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push({ X: Math.round((r[i]! - ox) * 1000), Y: Math.round((r[i + 1]! - oz) * 1000) }); return Clip.Clipper.Area(o) < 0 ? o.reverse() : o; });
export function op(type: 'union' | 'minus' | 'and', a: Paths, b: Paths = []): Paths {
  if (!a.length && (type !== 'union' || !b.length)) return []; if (!b.length && type !== 'union') return type === 'and' ? [] : a;
  const c = new Clip.Clipper(), out: Paths = []; c.AddPaths(a, P.ptSubject, true); if (b.length) c.AddPaths(b, P.ptClip, true);
  c.Execute(type === 'union' ? C.ctUnion : type === 'minus' ? C.ctDifference : C.ctIntersection, out, F.pftNonZero, F.pftNonZero); return out;
}
/** Lines widened by `half` metres with round ends and joints, merged. */
export function widen(lines: { p: Paths[number]; half: number }[]): Paths {
  let all: Paths = [];
  const by = new Map<number, Paths>(); for (const l of lines) { const k = Math.round(l.half * 1000), q = by.get(k); if (q) q.push(l.p); else by.set(k, [l.p]); }
  for (const [k, ps] of by) { const o = new Clip.ClipperOffset(2, 40), r: Paths = []; o.AddPaths(ps, J.jtRound, E.etOpenRound); o.Execute(r, k); all = all.concat(r); }
  return all.length ? op('union', all) : [];
}
export function grow(p: Paths, d: number): Paths { if (!p.length) return []; const o = new Clip.ClipperOffset(2, 40), r: Paths = []; o.AddPaths(p, J.jtRound, E.etClosedPolygon); o.Execute(r, d * 1000); return r; }
export const area = (p: Paths) => p.reduce((s, r) => s + Clip.Clipper.Area(r), 0);
const rect = (x0: number, z0: number, x1: number, z1: number): Paths => [[{ X: x0, Y: z0 }, { X: x1, Y: z0 }, { X: x1, Y: z1 }, { X: x0, Y: z1 }]];

/** Cuts a polygon set along a square grid. `full` gets blocks of whole cells, `part` gets outlines with their holes inside one cell. */
export function gridCut(paths: Paths, n: number, cell: number, full: (i0: number, j0: number, i1: number, j1: number) => void, part: (i: number, j: number, outer: Paths[number], holes: Paths) => void) {
  const S = cell * 1000;
  const go = (p: Paths, i0: number, j0: number, i1: number, j1: number) => {
    const w = i1 - i0, h = j1 - j0, one = w === 1 && h === 1;
    if (Math.abs(area(p) - w * h * S * S) < 200) return full(i0, j0, i1, j1);
    if (one) return leaf(p, i0, j0);
    const half = w >= h ? [[i0, j0, i0 + (w >> 1), j1], [i0 + (w >> 1), j0, i1, j1]] : [[i0, j0, i1, j0 + (h >> 1)], [i0, j0 + (h >> 1), i1, j1]];
    for (const [a, b, c, d] of half as [number, number, number, number][]) { const q = op('and', p, rect(a * S, b * S, c * S, d * S)); if (q.length) go(q, a, b, c, d); }
  };
  const leaf = (p: Paths, i: number, j: number) => {
    const outer = p.filter((r) => Clip.Clipper.Area(r) > 300), holes = p.filter((r) => Clip.Clipper.Area(r) < -300);
    if (!holes.length) { for (const o of outer) part(i, j, o, []); return; }
    const t = new Clip.PolyTree(), c = new Clip.Clipper(); c.AddPaths(p, P.ptSubject, true); c.Execute(C.ctUnion, t, F.pftNonZero, F.pftNonZero);
    const walk = (nodes: ReturnType<typeof t.Childs>) => { for (const o of nodes) { const hs = o.Childs(); part(i, j, o.Contour(), hs.map((x) => x.Contour())); for (const x of hs) walk(x.Childs()); } };
    walk(t.Childs());
  };
  if (paths.length) go(paths, 0, 0, n, n);
}
