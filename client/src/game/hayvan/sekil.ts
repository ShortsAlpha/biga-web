import type { V3 } from './kemik';

/**
 * Bodies of animals: rounded pieces that flow into each other (a distance field), turned into a net of triangles. Every corner
 * hangs on the two bones it lies closest to. Eyes, ears, wings and feathers are added as plain surfaces.
 */
export interface Piece {
  a: V3;
  b: V3;
  ra: number;
  rb: number;
  bone: number;
  /** Width against height; below 1 it is flatter from the side. */
  wide?: number;
  /** How softly it flows into what is there already, m. */
  soft?: number;
  part?: number;
}
/**
 * What a corner is made of; the shader paints by it. All of the skin is `post`: its two numbers say how much of a leg (or of a folded
 * wing) and how much of a head (or, below zero, of a tail) a corner is, so that no edge shows between them.
 */
export const PART = { post: 0, burun: 1, goz: 2, kulakIci: 3, tabanlik: 4, dil: 5, kupe: 6, ayak: 7, gaga: 8, kanat: 9, ibik: 10, kuyruk: 11, bas: 12, bacak: 13, tirnak: 14, yele: 15 } as const;

/** Which part a piece of the body is, as the shader wants to know it. */
const skinOf = (p: number): [number, number, number] => (p === PART.bacak || p === PART.kanat ? [PART.post, 1, 0] : p === PART.bas ? [PART.post, 0, 1] : p === PART.kuyruk ? [PART.post, 0, -1] : p === PART.post ? [PART.post, 0, 0] : [p, 0, 0]);

/** Distance to a tapered rod. */
export function rod(p: Piece, x: number, y: number, z: number): number {
  const w = p.wide ?? 1;
  const mx = (p.a[0] + p.b[0]) / 2;
  const px = (x - mx) / w + mx;
  const [bx, by, bz] = [p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]];
  const [qx, qy, qz] = [px - p.a[0], y - p.a[1], z - p.a[2]];
  const l = bx * bx + by * by + bz * bz;
  const t = l > 1e-12 ? Math.min(1, Math.max(0, (qx * bx + qy * by + qz * bz) / l)) : 0;
  return (Math.hypot(qx - bx * t, qy - by * t, qz - bz * t) - (p.ra + (p.rb - p.ra) * t)) * (w < 1 ? w : 1);
}
const blend = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
export function field(ps: readonly Piece[], x: number, y: number, z: number): number {
  let d = 1e3;
  for (const p of ps) d = blend(d, rod(p, x, y, z), p.soft ?? 0.01);
  return d;
}

/** Corners with everything the shader wants to know. */
export class Net {
  pos: number[] = [];
  nor: number[] = [];
  bone: number[] = [];
  /** Part, and two numbers whose meaning depends on it. */
  info: number[] = [];
  idx: number[] = [];
  get count(): number {
    return this.pos.length / 3;
  }
  corner(p: V3, n: V3, bone: V3, part: number, u = 0, v = 0): number {
    this.pos.push(...p);
    this.nor.push(...n);
    this.bone.push(...bone);
    this.info.push(part, u, v);
    return this.count - 1;
  }
  tri(a: number, b: number, c: number): void {
    this.idx.push(a, b, c);
  }

  /** The skin around the pieces. `cell`: size of the net's meshes at a depth z, so that a head may be finer than a belly. */
  skin(ps: readonly Piece[], cell: (z: number) => number, reach: number): this {
    const lo = [1e9, 1e9, 1e9];
    const hi = [-1e9, -1e9, -1e9];
    for (const p of ps) for (const [q, r] of [[p.a, p.ra], [p.b, p.rb]] as const) for (let i = 0; i < 3; i++) {
      const w = r * (i ? 1 : Math.max(1, p.wide ?? 1)) + 0.002;
      lo[i] = Math.min(lo[i]!, q[i]! - w);
      hi[i] = Math.max(hi[i]!, q[i]! + w);
    }
    const mid = (lo[2]! + hi[2]!) / 2;
    const least = Math.min(...[lo[2]!, mid, hi[2]!].map(cell));
    const zs: number[] = [];
    for (let z = lo[2]! - cell(lo[2]!); z < hi[2]! + 2 * cell(hi[2]!); z += cell(z)) zs.push(z);
    // Across, the finest size counts only where it is needed: the net is the same for all depths.
    const step = Math.max(least, cell(mid) * 0.8);
    const nx = Math.ceil((hi[0]! - lo[0]!) / step) + 3;
    const ny = Math.ceil((hi[1]! - lo[1]!) / step) + 3;
    const nz = zs.length;
    const xs = Array.from({ length: nx }, (_, i) => (i - (nx - 1) / 2) * step);
    const ys = Array.from({ length: ny }, (_, i) => lo[1]! - step + i * step);
    const f = new Float32Array(nx * ny * nz).fill(1e3);
    const span = (list: number[], a: number, b: number) => {
      let i = 0;
      while (i < list.length && list[i]! < a) i++;
      let j = i;
      while (j < list.length && list[j]! <= b) j++;
      return [Math.max(0, i - 1), Math.min(list.length, j + 1)] as const;
    };
    for (const p of ps) {
      const r = Math.max(p.ra, p.rb);
      const m = r + (p.soft ?? 0.01) + step * 1.8;
      const w = Math.max(1, p.wide ?? 1);
      const [x0, x1] = span(xs, Math.min(p.a[0], p.b[0]) - m * w, Math.max(p.a[0], p.b[0]) + m * w);
      const [y0, y1] = span(ys, Math.min(p.a[1], p.b[1]) - m, Math.max(p.a[1], p.b[1]) + m);
      const [z0, z1] = span(zs, Math.min(p.a[2], p.b[2]) - m, Math.max(p.a[2], p.b[2]) + m);
      for (let k = z0; k < z1; k++) for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
        const at = (k * ny + j) * nx + i;
        f[at] = blend(f[at]!, rod(p, xs[i]!, ys[j]!, zs[k]!), p.soft ?? 0.01);
      }
    }
    // One corner in every cube through which the skin goes, one square across every edge.
    const own = new Int32Array(nx * ny * nz).fill(-1);
    const id = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
    const n: [number, number, number] = [0, 0, 0];
    let few: Piece[] = [];
    const slope = (x: number, y: number, z: number) => {
      const e = step * 0.25;
      const d = field(few, x, y, z);
      n[0] = (field(few, x + e, y, z) - d) / e;
      n[1] = (field(few, x, y + e, z) - d) / e;
      n[2] = (field(few, x, y, z + e) - d) / e;
      const l = Math.hypot(...n) || 1;
      n[0] /= l;
      n[1] /= l;
      n[2] /= l;
      return d / l;
    };
    for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
      let [sx, sy, sz, hits] = [0, 0, 0, 0];
      const c = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => f[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]!);
      if (c.every((v) => v > 0) || c.every((v) => v <= 0)) continue;
      for (const [a, b] of EDGES) {
        const [u, v] = [c[a]!, c[b]!];
        if (u > 0 === v > 0) continue;
        const t = u / (u - v);
        const at = (bit: number) => ((a >> bit) & 1) + (((b >> bit) & 1) - ((a >> bit) & 1)) * t;
        sx += at(0);
        sy += at(1);
        sz += at(2);
        hits++;
      }
      let x = xs[i]! + (sx / hits) * step;
      let y = ys[j]! + (sy / hits) * step;
      let z = zs[k]! + (sz / hits) * (zs[k + 1]! - zs[k]!);
      few = ps.filter((p) => rod(p, x, y, z) < (p.soft ?? 0.01) + step * 3);
      for (let q = 0; q < 2; q++) {
        const d = slope(x, y, z);
        const go = Math.max(-step * 0.6, Math.min(step * 0.6, d));
        x -= n[0] * go;
        y -= n[1] * go;
        z -= n[2] * go;
      }
      slope(x, y, z);
      const h = this.hang(ps, x, y, z, reach);
      own[id(i, j, k)] = this.corner([x, y, z], [n[0], n[1], n[2]], h.bone, ...skinOf(h.part));
    }
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      if (flip) this.idx.push(a, c, b, a, d, c);
      else this.idx.push(a, b, c, a, c, d);
    };
    for (let k = 1; k + 1 < nz; k++) for (let j = 1; j + 1 < ny; j++) for (let i = 1; i + 1 < nx; i++) {
      const here = f[id(i, j, k)]! <= 0;
      if (here !== f[id(i + 1, j, k)]! <= 0) quad(own[id(i, j - 1, k - 1)]!, own[id(i, j, k - 1)]!, own[id(i, j, k)]!, own[id(i, j - 1, k)]!, !here);
      if (here !== f[id(i, j + 1, k)]! <= 0) quad(own[id(i - 1, j, k - 1)]!, own[id(i - 1, j, k)]!, own[id(i, j, k)]!, own[id(i, j, k - 1)]!, !here);
      if (here !== f[id(i, j, k + 1)]! <= 0) quad(own[id(i - 1, j - 1, k)]!, own[id(i, j - 1, k)]!, own[id(i, j, k)]!, own[id(i - 1, j, k)]!, !here);
    }
    return this;
  }
  /** The two bones a place belongs to, and the part of the nearest piece. */
  hang(ps: readonly Piece[], x: number, y: number, z: number, reach: number): { bone: V3; part: number } {
    const w = new Map<number, number>();
    let near = 1e9;
    let part = 0;
    const ds = ps.map((p) => rod(p, x, y, z));
    const least = Math.min(...ds);
    ps.forEach((p, i) => {
      const d = ds[i]!;
      if (d < near) (near = d), (part = p.part ?? 0);
      const v = Math.exp(-(d - least) / reach);
      w.set(p.bone, Math.max(w.get(p.bone) ?? 0, v));
    });
    const [a, b] = [...w].sort((p, q) => q[1] - p[1]);
    const share = b ? b[1] / (a![1] + b[1]) : 0;
    return { bone: share > 0.02 ? [a![0], b![0], share] : [a![0], a![0], 0], part };
  }

  /** Simple rods for an animal far away: `sides` corners around, both ends closed to a point. */
  rods(ps: readonly Piece[], sides: number): this {
    for (const p of ps) {
      const d = [p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]];
      const l = Math.hypot(...d);
      const [dx, dy, dz] = l > 1e-5 ? [d[0]! / l, d[1]! / l, d[2]! / l] : [0, 0, 1];
      // Across: as level as possible.
      let [ax, az] = [dz, -dx];
      const al = Math.hypot(ax, az);
      if (al < 0.05) (ax = 1), (az = 0);
      else (ax /= al), (az /= al);
      const [bx, by, bz] = [dy * az, dz * ax - dx * az, -dy * ax];
      const w = p.wide ?? 1;
      const ring = (q: V3, r: number, out: number) => Array.from({ length: sides }, (_, i) => {
        const t = ((i + 0.5) / sides) * Math.PI * 2;
        const [c, s] = [Math.cos(t), Math.sin(t)];
        const m: V3 = [ax * c + bx * s, by * s, az * c + bz * s];
        return this.corner([q[0] + m[0] * r * w, q[1] + m[1] * r, q[2] + m[2] * r], [m[0] * 0.95 + dx * out, m[1] * 0.95 + dy * out, m[2] * 0.95 + dz * out], [p.bone, p.bone, 0], ...skinOf(p.part ?? 0));
      });
      const cap = (q: V3, r: number, out: number) => this.corner([q[0] + dx * r * out, q[1] + dy * r * out, q[2] + dz * r * out], [dx * out, dy * out, dz * out], [p.bone, p.bone, 0], ...skinOf(p.part ?? 0));
      const [u, v] = [ring(p.a, p.ra, -0.3), ring(p.b, p.rb, 0.3)];
      const [s, e] = [cap(p.a, p.ra * 0.8, -1), cap(p.b, p.rb * 0.8, 1)];
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.idx.push(u[i]!, u[j]!, v[i]!, v[i]!, u[j]!, v[j]!, s, u[j]!, u[i]!, e, v[i]!, v[j]!);
      }
    }
    return this;
  }

  /** A thin curved sheet, seen from both sides: `f` gives the place for u, v in 0..1; the back may be another part. */
  sheet(cols: number, rows: number, f: (u: number, v: number) => { p: V3; bone: V3; a?: number; b?: number }, front: number, back = front, both = true, behind?: readonly [number, number]): this {
    const at = (i: number, j: number) => f(Math.min(1, Math.max(0, i / cols)), Math.min(1, Math.max(0, j / rows)));
    for (const side of both ? [1, -1] : [1]) {
      const base = this.count;
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
        const q = at(i, j);
        // At a tip there is no width to take a direction from: a little before it there is.
        const e = Math.min(j, rows - 0.35);
        const [l, r, d, u] = [at(i - 0.5, e).p, at(i + 0.5, e).p, at(i, j - 0.5).p, at(i, j + 0.5).p];
        const [x, y, z] = [r[0] - l[0], r[1] - l[1], r[2] - l[2]];
        const [a, b, c] = [u[0] - d[0], u[1] - d[1], u[2] - d[2]];
        const m = [y * c - z * b, z * a - x * c, x * b - y * a];
        const k = (Math.hypot(...m) || 1) * side;
        this.corner(q.p, [m[0]! / k, m[1]! / k, m[2]! / k], q.bone, side > 0 ? front : back, side < 0 && behind ? behind[0] : (q.a ?? i / cols), side < 0 && behind ? behind[1] : (q.b ?? j / rows));
      }
      const w = cols + 1;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const [a, b, c, d] = [base + j * w + i, base + j * w + i + 1, base + (j + 1) * w + i + 1, base + (j + 1) * w + i];
        if (side > 0) this.idx.push(a, b, c, a, c, d);
        else this.idx.push(a, c, b, a, d, c);
      }
    }
    return this;
  }
  /** Part of a ball that looks along `dir`; u, v run from -1 to 1 across what one sees of it. */
  bulge(c: V3, r: number, dir: V3, rings: number, sides: number, bone: number, part: number, open = 1.25, flat = 1): this {
    const l = Math.hypot(...dir);
    const d = [dir[0] / l, dir[1] / l, dir[2] / l] as const;
    const h = Math.hypot(d[0], d[2]) || 1;
    const right: V3 = [-d[2] / h, 0, d[0] / h];
    const up: V3 = [right[1] * d[2] - right[2] * d[1], right[2] * d[0] - right[0] * d[2], right[0] * d[1] - right[1] * d[0]];
    const put = (a: number, t: number) => {
      const [s, k] = [Math.sin(a), Math.cos(a)];
      const [x, y] = [s * Math.cos(t), s * Math.sin(t)];
      const n: V3 = [right[0] * x + up[0] * y + d[0] * k, right[1] * x + up[1] * y + d[1] * k, right[2] * x + up[2] * y + d[2] * k];
      const w = Math.sin(open);
      return this.corner([c[0] + n[0] * r, c[1] + n[1] * r * flat, c[2] + n[2] * r], n, [bone, bone, 0], part, x / w, y / w);
    };
    const mid = put(0, 0);
    let last: number[] = [];
    for (let k = 1; k <= rings; k++) {
      const now = Array.from({ length: sides }, (_, i) => put((open * k) / rings, (i / sides) * Math.PI * 2));
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        if (k === 1) this.idx.push(mid, now[j]!, now[i]!);
        else this.idx.push(last[i]!, now[j]!, now[i]!, last[i]!, last[j]!, now[j]!);
      }
      last = now;
    }
    return this;
  }
  /** Where the skin lies, seen from inside in a direction. */
  static out(ps: readonly Piece[], from: V3, dir: V3): V3 {
    const l = Math.hypot(...dir);
    let t = 0;
    for (let i = 0; i < 60; i++) {
      const d = field(ps, from[0] + (dir[0] / l) * t, from[1] + (dir[1] / l) * t, from[2] + (dir[2] / l) * t);
      if (d > -1e-5) break;
      t += Math.max(1e-4, -d * 0.7);
    }
    return [from[0] + (dir[0] / l) * t, from[1] + (dir[1] / l) * t, from[2] + (dir[2] / l) * t];
  }
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;
