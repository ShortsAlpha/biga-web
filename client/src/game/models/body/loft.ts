import { clamp } from '../../math';

export type V3 = [number, number, number];
/** Bones and how much each of them moves a ring. */
export type Pull = Record<number, number>;
/** One cross-section: centre, half width, depth to the front and to the back, roundness (1 = ellipse, less = boxier). */
export interface Ring { c: V3; rx: number; rf: number; rb: number; p?: number; w: Pull }
/** A rectangle of the picture in body/paint.ts, in its pixels. */
export interface Area { x: number; y: number; w: number; h: number }

export interface Part {
  slot: number;
  /** Only for this head wear, see `Style`; -1 for all. */
  style?: number;
  /** Which variants show it: channel (1 top, 2 bottom, 3 hair) and a bit per variant; 0 for all. */
  need?: number;
  /** Pixels to the right in the picture for every step of the variant. */
  shift?: number;
  rough?: number;
}
export const need = (channel: 1 | 2 | 3, ...variants: number[]) => channel * 256 + variants.reduce((a, v) => a | (1 << v), 0);

/** The two strongest bones are enough: both, and the share of the second. Whole rings ask with the same object. */
const known = new WeakMap<Pull, readonly [number, number, number]>();
function strongest(w: Pull): readonly [number, number, number] {
  let r = known.get(w);
  if (r) return r;
  const list = Object.entries(w).filter(([, v]) => v > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 2);
  const [a, b] = [list[0]!, list[1] ?? list[0]!];
  r = [Number(a[0]), Number(b[0]), a === b ? 0 : b[1] / (a[1] + b[1])];
  known.set(w, r);
  return r;
}
/** Texture coordinates from here on lie in the picture of one person, in its pixels; see personMesh. */
export const OWN = 10_000;

/** Corner lists of a body. Built several times with other proportions they line up corner by corner. */
export class Corners {
  /** `only` leaves out from the start what a certain person does not wear. */
  constructor(private readonly only?: { style: number; wear: readonly [number, number, number] }) {}
  private skip(part: Part): boolean {
    if (!this.only) return false;
    if ((part.style ?? -1) >= 0 && part.style !== this.only.style) return true;
    const n = part.need ?? 0;
    return n > 0 && ((n >> this.only.wear[(n >> 8) - 1]!) & 1) === 0;
  }
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  slot: number[] = [];
  style: number[] = [];
  need: number[] = [];
  shift: number[] = [];
  rough: number[] = [];
  bone: number[] = [];
  weight: number[] = [];

  /** A grid of points into triangles with smooth normals; `wrap` closes it around. */
  grid(p: V3[][], uv: (i: number, j: number) => [number, number], w: (i: number, j: number) => Pull, part: Part, o: { wrap?: boolean; flip?: boolean } = {}): void {
    if (this.skip(part)) return;
    const rows = p.length;
    const cols = p[0]!.length;
    const at = (i: number, j: number): V3 => p[clamp(i, 0, rows - 1)]![o.wrap ? (j + cols - 1) % (cols - 1) : clamp(j, 0, cols - 1)]!;
    const s = o.flip ? -1 : 1;
    const n: V3[][] = p.map((row, i) =>
      row.map((_, j) => {
        const [a, b, c, d] = [at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)];
        const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const [vx, vy, vz] = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
        const m: V3 = [(uy * vz - uz * vy) * s, (uz * vx - ux * vz) * s, (ux * vy - uy * vx) * s];
        const l = Math.hypot(...m);
        return l > 1e-12 ? [m[0] / l, m[1] / l, m[2] / l] : [0, i ? 1 : -1, 0];
      }),
    );
    for (let i = 0; i + 1 < rows; i++)
      for (let j = 0; j + 1 < cols; j++) {
        const q: [number, number][] = o.flip ? [[i, j], [i, j + 1], [i + 1, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]] : [[i, j], [i + 1, j], [i, j + 1], [i, j + 1], [i + 1, j], [i + 1, j + 1]];
        for (const [a, b] of q) this.corner(p[a]![b]!, n[a]![b]!, uv(a, b), w(a, b), part);
      }
  }
  corner(p: V3, n: V3, uv: [number, number], w: Pull, part: Part): void {
    this.pos.push(...p);
    this.nor.push(...n);
    this.uv.push(...uv);
    this.slot.push(part.slot);
    this.style.push(part.style ?? -1);
    this.need.push(part.need ?? 0);
    this.shift.push(part.shift ?? 0);
    this.rough.push(part.rough ?? 0.9);
    const two = strongest(w);
    this.bone.push(two[0], two[1]);
    this.weight.push(two[2]);
  }

  /**
   * A tube through cross-sections, smooth between them. `u` runs around from the back seam (0) over the left side (-x), the
   * front (0.5) and the right; `v` along it from 0 to 1. `push` moves a point outwards, for folds.
   */
  tube(rings: Ring[], o: Part & { steps: number; sides: number; area: Area; /** Points to the back of the section. */ back?: V3; push?: (u: number, v: number) => number; from?: number; to?: number; caps?: 0 | 1 | 2 | 3; dense?: number }): void {
    if (this.skip(o)) return;
    const list = along(rings, o.steps);
    const back = o.back ?? [0, 0, 1];
    const [from, to] = [o.from ?? 0, o.to ?? 1];
    const closed = to - from > 0.999;
    // More corners at the front, where faces are.
    const turn = (j: number) => {
      const u = from + ((to - from) * j) / o.sides;
      return o.dense ? u + (Math.sin(u * Math.PI * 4) * o.dense) / (Math.PI * 4) * (Math.abs(u - 0.5) < 0.5 ? 1 : 0) : u;
    };
    // Where the rings turn back on themselves, at a hem or a collar, the section must not turn over with them.
    const middle = list.length >> 1;
    const frame = (i: number): { A: V3; B: V3 } => {
      const a = list[Math.max(0, i - 1)]!.r.c;
      const b = list[Math.min(list.length - 1, i + 1)]!.r.c;
      const t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const dot = back[0] * t[0] + back[1] * t[1] + back[2] * t[2];
      const B = unit([back[0] - t[0] * dot, back[1] - t[1] * dot, back[2] - t[2] * dot]);
      return { A: [t[1] * B[2] - t[2] * B[1], t[2] * B[0] - t[0] * B[2], t[0] * B[1] - t[1] * B[0]], B };
    };
    const way = frame(middle).A;
    const p = list.map(({ r }, i) => {
      const { A: side, B } = frame(i);
      const A: V3 = side[0] * way[0] + side[1] * way[1] + side[2] * way[2] < 0 ? [-side[0], -side[1], -side[2]] : side;
      const v = list[i]!.v;
      return Array.from({ length: o.sides + 1 }, (_, j): V3 => {
        const u = turn(j);
        const g = Math.PI / 2 + u * Math.PI * 2;
        const [co, si] = [Math.cos(g), Math.sin(g)];
        const k = r.p ?? 1;
        // The last corner is the first one again; waves that do not close would leave a slit between them.
        const out = o.push?.(closed && j === o.sides ? 0 : u, v) ?? 0;
        const x = Math.sign(co) * Math.abs(co) ** k * (r.rx + out);
        const z = Math.sign(si) * Math.abs(si) ** k * ((si < 0 ? r.rf : r.rb) + out);
        return [r.c[0] + A[0] * x + B[0] * z, r.c[1] + A[1] * x + B[1] * z, r.c[2] + A[2] * x + B[2] * z];
      });
    });
    // A few pixels stay free at both sides: seen from afar, neighbouring garments would shine through at the seam.
    const rim = Math.min(8, o.area.w * 0.05);
    const uv = (i: number, j: number): [number, number] => [o.area.x + rim + (o.area.w - rim * 2) * turn(j), o.area.y + o.area.h * (1 - list[i]!.v)];
    // Seen from outside: with the frame above the triangles face outwards as they are.
    this.grid(p, uv, (i) => list[i]!.r.w, o, { wrap: closed });
    const caps = o.caps ?? 0;
    for (const end of [0, 1] as const) {
      if (!(caps & (end + 1))) continue;
      const row = p[end ? p.length - 1 : 0]!;
      const { r } = list[end ? list.length - 1 : 0]!;
      const next = list[end ? list.length - 2 : 1]!.r.c;
      const n = unit([r.c[0] - next[0], r.c[1] - next[1], r.c[2] - next[2]]);
      const mid = uv(end ? p.length - 1 : 0, o.sides >> 1);
      for (let j = 0; j < o.sides; j++) for (const q of end ? [r.c, row[j + 1]!, row[j]!] : [r.c, row[j]!, row[j + 1]!]) this.corner(q, n, mid, r.w, o);
    }
  }
}

const unit = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** Catmull-Rom between the given sections; bones blend in a straight line. */
function along(rings: Ring[], steps: number): { r: Ring; v: number }[] {
  const n = rings.length;
  const len = [0];
  for (let i = 1; i < n; i++) {
    const [a, b] = [rings[i - 1]!, rings[i]!];
    len.push(len[i - 1]! + Math.max(1e-4, Math.hypot(b.c[0] - a.c[0], b.c[1] - a.c[1], b.c[2] - a.c[2], (b.rx - a.rx) * 0.5)));
  }
  const all = len[n - 1]!;
  // Every given section is kept, the steps are shared out by length.
  const cuts = new Set<number>(len);
  const extra = Math.max(0, steps - n);
  const parts = len.slice(1).map((l, i) => (l - len[i]!) / all);
  parts.forEach((share, i) => {
    const k = Math.round(share * extra);
    for (let q = 1; q <= k; q++) cuts.add(len[i]! + ((len[i + 1]! - len[i]!) * q) / (k + 1));
  });
  return [...cuts].sort((a, b) => a - b).map((s) => {
    let i = 0;
    while (i < n - 2 && s >= len[i + 1]!) i++;
    const t = (s - len[i]!) / (len[i + 1]! - len[i]!);
    const [p0, p1, p2, p3] = [rings[Math.max(0, i - 1)]!, rings[i]!, rings[i + 1]!, rings[Math.min(n - 1, i + 2)]!];
    const f = (g: (r: Ring) => number) => {
      const [a, b, c, d] = [g(p0), g(p1), g(p2), g(p3)];
      const v = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      // No overshoot: a hem stays a hem.
      const lo = Math.min(b, c);
      const hi = Math.max(b, c);
      const slack = (hi - lo) * 0.12;
      return clamp(v, lo - slack, hi + slack);
    };
    const w: Pull = {};
    for (const [b, v] of Object.entries(p1.w)) w[Number(b)] = v * (1 - t);
    for (const [b, v] of Object.entries(p2.w)) w[Number(b)] = (w[Number(b)] ?? 0) + v * t;
    return { v: s / all, r: { c: [f((r) => r.c[0]), f((r) => r.c[1]), f((r) => r.c[2])], rx: Math.max(1e-4, f((r) => r.rx)), rf: Math.max(1e-4, f((r) => r.rf)), rb: Math.max(1e-4, f((r) => r.rb)), p: f((r) => r.p ?? 1), w } };
  });
}
