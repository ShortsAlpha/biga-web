import { ALT, AYAK, BOYUN, SAC, SAKAL, SAPKA, SIRT, UST, veiled, type LookData } from '@shared/look';
import { clamp, smooth } from '../math';
import { B, SLOT, byHeight, crownOf, headSurface, headTurn, type Shape } from '../models/body/figure';
import type { Area, Corners, Part, Pull, Ring, V3 } from '../models/body/loft';
import { AREA, SPAN } from '../models/body/paint';
import { own } from './cloth';

/** Colours beyond those of the common body. */
export const TINT = { beard: 20, hat: 23, frame: 24, lens: 25, gold: 26, white: 27, sole: 28, tights: 29, black: 30, own: 31, buzz: 32 } as const;

const ring = (c: V3, rx: number, rf: number, rb: number, w: Pull, p = 1): Ring => ({ c, rx, rf, rb, w, p });
const HEAD: Pull = { [B.head]: 1 };
const CHEST: Pull = { [B.torso]: 1 };
const trunk = (y: number): Pull => ({ [B.hips]: 1 - smooth(0.93, 1.14, y), [B.torso]: smooth(0.93, 1.14, y) });
/** What hangs from the hips goes with whichever leg is nearer. */
const hanging = (x: number, y: number): Pull => (y > 0.9 ? trunk(y) : { [B.legL]: smooth(0.12, -0.12, x), [B.legR]: smooth(-0.12, 0.12, x) });
const dir = (u: number): [number, number] => { const g = Math.PI / 2 + u * Math.PI * 2; return [Math.cos(g), Math.sin(g)]; };

/** Leaves out triangles. */
export function drop(c: Corners, gone: (corners: [number, number, number]) => boolean): void {
  const lists: [number[], number][] = [[c.pos, 3], [c.nor, 3], [c.uv, 2], [c.slot, 1], [c.style, 1], [c.need, 1], [c.shift, 1], [c.rough, 1], [c.bone, 2], [c.weight, 1]];
  let to = 0;
  for (let t = 0; t < c.slot.length; t += 3) {
    if (gone([t, t + 1, t + 2])) continue;
    if (to !== t) for (const [a, n] of lists) for (let i = 0; i < 3 * n; i++) a[to * n + i] = a[t * n + i]!;
    to += 3;
  }
  for (const [a, n] of lists) a.length = to * n;
}
export const within = (c: Corners, v: number, a: Area): boolean => c.uv[v * 2]! >= a.x - 0.01 && c.uv[v * 2]! <= a.x + a.w + 0.01 && c.uv[v * 2 + 1]! >= a.y - 0.01 && c.uv[v * 2 + 1]! <= a.y + a.h + 0.01;
/** Moves everything drawn in one place of the common picture to a place of the own one. */
export function redraw(c: Corners, slot: number, from: Area, to: Area): void {
  for (let v = 0; v < c.slot.length; v++) {
    if (c.slot[v] !== slot || !within(c, v, from)) continue;
    c.uv[v * 2] = to.x + ((c.uv[v * 2]! - from.x) / from.w) * to.w;
    c.uv[v * 2 + 1] = to.y + ((c.uv[v * 2 + 1]! - from.y) / from.h) * to.h;
    c.shift[v] = 0;
  }
}

/** How far trunk and hips with their clothes reach from the axis, for a turn (0 back, 0.25 left, 0.5 front) and a height. */
function fieldOf(c: Corners): (u: number, y: number) => number {
  const tris: number[] = [];
  for (let t = 0; t < c.slot.length; t += 3) {
    const s = c.slot[t]!;
    // The sleeves run over the shoulders up to the neck.
    const shoulder = s === SLOT.top && within(c, t, AREA.sleeve) && [0, 1, 2].every((k) => Math.abs(c.pos[(t + k) * 3]!) < 0.185 && c.pos[(t + k) * 3 + 1]! > 1.2);
    if (shoulder || (s === SLOT.top && within(c, t, AREA.top)) || (s === SLOT.bottom && c.pos[t * 3 + 1]! > 0.8)) tris.push(...c.pos.slice(t * 3, t * 3 + 9));
  }
  const rows = new Map<number, number[]>();
  return (u, y) => {
    let cuts = rows.get(y);
    if (!cuts) {
      rows.set(y, (cuts = []));
      for (let i = 0; i < tris.length; i += 9) {
        const pts: number[] = [];
        for (const [p, q] of [[0, 3], [3, 6], [6, 0]] as const) {
          const [ay, by] = [tris[i + p + 1]!, tris[i + q + 1]!];
          if (ay <= y === by <= y) continue;
          const k = (y - ay) / (by - ay);
          pts.push(tris[i + p]! + (tris[i + q]! - tris[i + p]!) * k, tris[i + p + 2]! + (tris[i + q + 2]! - tris[i + p + 2]!) * k);
        }
        if (pts.length === 4) cuts.push(...pts);
      }
    }
    const [dx, dz] = dir(u);
    let far = 0;
    for (let i = 0; i < cuts.length; i += 4) {
      const [ax, az, bx, bz] = [cuts[i]!, cuts[i + 1]!, cuts[i + 2]!, cuts[i + 3]!];
      const [s0, s1] = [ax * dz - az * dx, bx * dz - bz * dx];
      if (s0 > 0 === s1 > 0) continue;
      const k = s0 / (s0 - s1);
      far = Math.max(far, (ax + (bx - ax) * k) * dx + (az + (bz - az) * k) * dz);
    }
    return far;
  };
}

export class Tailor {
  private readonly surface;
  private readonly turn = headTurn(2);
  private readonly far: (u: number, y: number) => number;
  constructor(private readonly c: Corners, private readonly l: LookData, private readonly s: Shape) {
    this.surface = headSurface(s);
    this.far = fieldOf(c);
  }
  /** A place on the clothes of the trunk, `out` metres off them. */
  private on(u: number, y: number, out: number): V3 {
    const r = (this.far(u, clamp(y, 0.86, 1.44)) || 0.1) + out;
    const [x, z] = dir(u);
    return [x * r, y, z * r];
  }
  /** Turn at which the trunk has a certain sideways place, front or back. */
  private turnAt(x: number, y: number, front: boolean): number {
    let u = front ? 0.5 : 0;
    for (let i = 0; i < 5; i++) {
      const r = this.far(u, clamp(y, 0.86, 1.44)) || 0.12;
      const a = Math.asin(clamp(x / r, -0.98, 0.98)) / (Math.PI * 2);
      u = front ? 0.5 + a : -a;
    }
    return ((u % 1) + 1) % 1;
  }
  /** Something thin, seen from both sides. Rows from below upwards, columns to his right (+x). */
  private sheet(rows: V3[][], a: Area, w: (p: V3) => Pull, part: Part, thick = 0.004): void {
    const [n, m] = [rows.length - 1, rows[0]!.length - 1];
    const uv = (i: number, j: number): [number, number] => [a.x + 3 + ((a.w - 6) * j) / m, a.y + 3 + (a.h - 6) * (1 - i / n)];
    this.c.grid(rows, uv, (i, j) => w(rows[i]![j]!), part);
    const back = rows.map((r) => r.map(([x, y, z]): V3 => { const q = Math.hypot(x, z) || 1; return [x - (x / q) * thick, y, z - (z / q) * thick]; }));
    this.c.grid(back, uv, (i, j) => w(back[i]![j]!), part, { flip: true });
  }
  private wire(points: V3[], r: number, part: Part, w: Pull, sides = 6, back: V3 = [0, 0, 1], area: Area = AREA.plain): void {
    this.c.tube(points.map((p) => ring(p, r, r, r, w)), { ...part, steps: points.length, sides, area: { ...area, x: area.x + 20, y: area.y + 20, w: Math.min(80, area.w - 40), h: Math.min(60, area.h - 40) }, back, caps: 3 });
  }
  /** A band along points with outward normals. */
  private band(path: [V3, V3][], half: number, w: (p: V3) => Pull, thick = 0.007): void {
    const a = own('strap');
    const left: V3[] = [];
    const right: V3[] = [];
    path.forEach(([p, n], i) => {
      const [q, r] = [path[Math.max(0, i - 1)]![0], path[Math.min(path.length - 1, i + 1)]![0]];
      const t = [r[0] - q[0], r[1] - q[1], r[2] - q[2]] as const;
      const s: V3 = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]];
      const k = half / (Math.hypot(...s) || 1);
      left.push([p[0] - s[0] * k, p[1] - s[1] * k, p[2] - s[2] * k]);
      right.push([p[0] + s[0] * k, p[1] + s[1] * k, p[2] + s[2] * k]);
    });
    const lift = (r: V3[], d: number) => r.map(([x, y, z], i): V3 => { const n = path[i]![1]; return [x + n[0] * d, y + n[1] * d, z + n[2] * d]; });
    // Upper side, edges and lower side in one strip around.
    const strip = [left, lift(left, thick), lift(right, thick), right, left].map((r) => r);
    const len = path.length - 1;
    this.c.grid(strip, (i, j) => [a.x + 4 + ((a.w - 8) * Math.min(1, i / 3)), a.y + 4 + ((a.h - 8) * j) / len], (i, j) => w(strip[i]![j]!), { slot: TINT.own, rough: 0.85 });
  }

  // ------------------------------------------------------------ hair and beard
  private shell(line: (u: number) => number, thick: (u: number, y: number) => number, part: Part, area: Area, o: { bottom?: number; hat?: boolean; wild?: number } = {}): void {
    const [cols, rows] = [42, 32];
    const bottom = o.bottom ?? 1.56;
    const p = Array.from({ length: rows + 1 }, (_, i) => {
      const t = i / rows;
      return Array.from({ length: cols + 1 }, (_, j) => {
        const u = this.turn(j, cols);
        if (o.hat) {
          // Every row follows the rim; the first ones turn it in, so that the edge is clean however it runs.
          const rim = line(u);
          const v = rim + (1.7745 - rim) * Math.max(0, (i - 2) / (rows - 2)) ** 0.9;
          return this.surface(u, i < 2 ? rim + (1 - i) * 0.004 : v, thick(u, v) * (i === 0 ? 0.35 : i === 1 ? 0.86 : 1), false);
        }
        const y = bottom + (1.7745 - bottom) * (t + Math.sin(t * Math.PI) * 0.1);
        const over = y - line(u);
        const edge = smooth(-0.006, 0.012, over);
        const grown = 0.35 + 0.65 * smooth(0, 0.034, over);
        const strand = (Math.sin(u * 190 + y * 260) + Math.sin(u * 83 - y * 410)) * 0.0007 * (o.wild ?? 1);
        const flat = this.s.hat ? 1 - 0.8 * smooth(1.685, 1.72, y) : 1;
        return this.surface(u, y, -0.022 + edge * (0.022 + (thick(u, y) * grown + strand) * flat), false);
      });
    });
    const n = rows + 1;
    this.c.grid(crownOf(p, 0.0012), (i, j) => {
      const u = this.turn(j, cols);
      return o.hat ? [area.x + 4 + (area.w - 8) * u, area.y + 4 + (area.h - 8) * Math.max(0, 1 - i / n)] : [area.x + 8 + (area.w - 16) * (1 - Math.abs(((u * 4) % 2) - 1)), area.y + 6 + (area.h - 12) * Math.max(0, 1 - i / n)];
    }, () => HEAD, part, { wrap: true });
  }
  hair(): void {
    const { l, c } = this;
    const front = (u: number) => 1 - Math.min(1, Math.abs(u - 0.5) * 2);
    const crown = (y: number) => smooth(1.69, 1.752, y);
    const part: Part = { slot: SLOT.hair, rough: 0.72 };
    const mans = (u: number) => {
      const a = Math.abs(u - 0.5) * 2;
      return a < 0.24 ? 1.7235 - a * a * 0.1 : a < 0.4 ? 1.7177 - (a - 0.24) * 0.14 + Math.sin(((a - 0.24) / 0.16) * Math.PI) * 0.007 : a < 0.5 ? 1.655 : a < 0.62 ? 1.683 : 1.683 - smooth(0.62, 0.8, a) * 0.093;
    };
    const lady = (u: number) => { const a = Math.abs(u - 0.5) * 2; return a < 0.32 ? 1.7235 - a * a * 0.14 : 1.709 - smooth(0.32, 0.5, a) * 0.17; };
    const parted = (u: number, y: number) => 0.0085 + crown(y) * 0.011 - 0.008 * Math.exp(-(((u - 0.47) / 0.012) ** 2)) * crown(y);
    const fall = (rings: Ring[], push: (u: number, v: number) => number, sides = 26, steps = 18) => c.tube(rings, { ...part, steps, sides, area: AREA.hair, caps: 1, push });
    switch (l.sac) {
      case SAC.sifir:
        return this.shell(mans, () => 0.0026, { slot: TINT.buzz, rough: 0.85 }, AREA.hair, { wild: 0.4 });
      case SAC.dik:
        return this.shell(mans, (u, y) => 0.005 + crown(y) * (0.016 + front(u) * 0.013) + crown(y) * Math.abs(Math.sin(u * 62 + y * 40)) * 0.009 * (0.4 + front(u)), part, AREA.hair, { wild: 2 });
      case SAC.kut:
        this.shell(lady, parted, part, AREA.hair);
        return fall([
          ring([0, 1.532, 0.012], 0.078, 0.022, 0.08, HEAD), ring([0, 1.545, 0.014], 0.0935, 0.034, 0.095, HEAD), ring([0, 1.59, 0.014], 0.0965, 0.036, 0.1, HEAD), ring([0, 1.65, 0.014], 0.0885, 0.032, 0.094, HEAD), ring([0, 1.7, 0.01], 0.077, 0.02, 0.09, HEAD),
        ], (u, v) => Math.sin(u * 60 + v * 4) * 0.0022);
      case SAC.dalgali:
        this.shell(lady, (u, y) => parted(u, y) + 0.003 + Math.sin(y * 150 + u * 30) * 0.002, part, AREA.hair);
        return fall([
          ring([0, 1.33, 0.1], 0.06, 0.02, 0.024, CHEST), ring([0, 1.36, 0.098], 0.104, 0.034, 0.036, CHEST), ring([0, 1.44, 0.08], 0.118, 0.05, 0.05, { [B.torso]: 0.85, [B.head]: 0.15 }), ring([0, 1.52, 0.054], 0.113, 0.055, 0.062, { [B.torso]: 0.4, [B.head]: 0.6 }),
          ring([0, 1.59, 0.03], 0.103, 0.054, 0.082, HEAD), ring([0, 1.65, 0.016], 0.0905, 0.036, 0.094, HEAD), ring([0, 1.7, 0.01], 0.078, 0.02, 0.092, HEAD),
        ], (u, v) => (Math.sin(v * 34 + Math.sin(u * 12.57) * 1.6) * 0.007 + Math.sin(u * 50 + v * 9) * 0.003) * (1 - v * 0.75), 30, 34);
      case SAC.orgu: {
        // One thick plait over the back.
        const p: Ring[] = [];
        for (let i = 0; i <= 26; i++) {
          const t = i / 26;
          const y = 1.655 - t * 0.375;
          const swell = 0.72 + Math.abs(Math.sin(t * Math.PI * 6.5)) * 0.42;
          const r = (0.026 - t * 0.008) * swell * (i === 26 ? 0.5 : 1);
          const w: Pull = t < 0.25 ? HEAD : t < 0.55 ? { [B.head]: 1 - (t - 0.25) / 0.3, [B.torso]: (t - 0.25) / 0.3 } : CHEST;
          p.push(ring([Math.sin(t * Math.PI * 6.5) * 0.005, y, 0.108 + Math.sin(t * Math.PI) * 0.018 + (t > 0.5 ? 0.004 : 0)], r * 1.2, r, r, w));
        }
        c.tube(p.reverse(), { ...part, steps: 40, sides: 12, area: AREA.hair, caps: 3, push: (u, v) => Math.sin(u * 25 + v * 60) * 0.0012 });
        this.wire([[-0.012, 1.315, 0.118], [0.012, 1.315, 0.118]], 0.012, { slot: TINT.hat, rough: 0.6 }, CHEST, 10);
      }
    }
  }
  /** A thin piece grown on the face: `f` gives turn from the front in radians, height and how far it stands off, for 0..1 across and up. */
  private patch(cols: number, rows: number, part: Part, f: (i: number, j: number) => [a: number, y: number, out: number], area: Area = AREA.hair): void {
    const p = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => { const [a, y, out] = f(i / cols, j / rows); return this.surface(0.5 + a / (Math.PI * 2), y, out); }));
    this.c.grid(p, (i, j) => [area.x + 10 + ((area.w - 20) * j) / cols, area.y + 40 + (160 * (rows - i)) / rows], () => HEAD, part);
  }
  beard(): void {
    const { l, c } = this;
    const k = l.sakal;
    // Stubble is painted on the face.
    if (!k || k === SAKAL.kirli) return;
    const part: Part = { slot: TINT.beard, rough: 0.85 };
    const lip = (thick: number, wide: number, droop: number) => this.patch(16, 5, part, (i, j) => {
      const [q, v] = [i * 2 - 1, j * 2 - 1];
      return [q * wide, 1.6088 - droop * q * q + v * 0.0058 * thick * (1 - 0.7 * q ** 4), 0.0036 * thick * (1 - v * v) * (1 - 0.6 * q ** 4) - 0.0009 + Math.sin(i * 90) * 0.0003];
    });
    /** From ear to ear, or only a part of it; fullest at the chin. */
    const full = (out: number, reach = 1.5, rows = 9) => this.patch(34, rows, part, (i, j) => {
      const a = (i * 2 - 1) * reach;
      const w = Math.abs(a);
      const side = reach > 1 ? 1 : smooth(reach, reach * 0.6, w);
      const upper = 1.5868 + 0.022 * smooth(0.2, 0.44, w) + 0.036 * smooth(0.75, 1.5, w);
      const lower = 1.551 + 0.042 * smooth(0.55, 1.5, w);
      return [a, lower + (upper - lower) * j, Math.sin(Math.min(1, j * 1.15 + 0.05) * Math.PI) ** 0.6 * (out - out * 0.45 * smooth(0.5, 1.4, w)) * side - 0.0009 + Math.sin(i * 150 + j * 21) * out * 0.05];
    });
    if (k === SAKAL.biyik) return lip(1.15, 0.42, 0.007);
    if (k === SAKAL.pala) {
      lip(1.9, 0.44, 0.005);
      for (const m of [-1, 1]) {
        const pts = ([[0.36, 1.6045, 0.004, 0.0052], [0.52, 1.6, 0.0062, 0.0046], [0.68, 1.6035, 0.0085, 0.0034], [0.78, 1.613, 0.0105, 0.0012]] as const).map(([a, y, out, r]) => ring(this.surface(0.5 + (m * a) / (Math.PI * 2), y, out), r, r, r, HEAD));
        c.tube(pts, { ...part, steps: 9, sides: 7, area: AREA.hair, caps: 3, back: [0, 1, 0] });
      }
      return;
    }
    lip(1.1, 0.42, 0.0075);
    if (k === SAKAL.keci) full(0.0085, 0.44, 7);
    else full(k === SAKAL.uzun ? 0.0115 : 0.0068);
    if (k === SAKAL.kisa) return;
    const long = k === SAKAL.uzun;
    const at = this.surface(0.5, 1.565, 0);
    const z = at[2];
    c.tube(long
      ? [ring([0, 1.492, z + 0.002], 0.01, 0.006, 0.007, HEAD), ring([0, 1.5, z + 0.002], 0.025, 0.012, 0.014, HEAD), ring([0, 1.525, z + 0.006], 0.038, 0.017, 0.022, HEAD), ring([0, 1.553, z + 0.013], 0.047, 0.024, 0.032, HEAD), ring([0, 1.576, z + 0.021], 0.043, 0.027, 0.03, HEAD)]
      : [ring([0, 1.527, z - 0.004], 0.003, 0.003, 0.003, HEAD), ring([0, 1.538, z - 0.003], 0.011, 0.008, 0.009, HEAD), ring([0, 1.557, z + 0.004], 0.019, 0.013, 0.014, HEAD), ring([0, 1.572, z + 0.012], 0.017, 0.014, 0.01, HEAD)],
    { ...part, steps: 12, sides: 18, area: AREA.hair, caps: 3, push: (u, v) => Math.sin(u * 63 + v * 7) * 0.0016 * (1 - v * 0.5) });
  }

  // ------------------------------------------------------------ on the head
  hat(): void {
    const { l, c } = this;
    const a = own('hat');
    const part: Part = { slot: TINT.own, rough: 0.9 };
    const peak = (from: number, reach: number, wide: number, y0: number, sink: number) => {
      const p = (d: number) => [0, 0.3, 0.65, 1].map((q) => Array.from({ length: 15 }, (_, j): V3 => {
        const g = (0.5 - j / 14) * 2 * wide;
        // Runs out towards the temples instead of ending in corners.
        const k = q * Math.max(0, Math.cos((g / wide) * (Math.PI / 2))) ** 0.55;
        return [-Math.sin(g) * (from + k * reach * 0.42), y0 - k * sink - Math.abs(Math.sin(g)) * 0.012 * (0.4 + k) + d, 0.002 - Math.cos(g) * (from + 0.012 + k * reach)];
      }));
      const uv = (i: number, j: number): [number, number] => [a.x + 90 + j * 5, a.y + 214 + i * 11];
      // From the forehead outwards: the upper side is the turned one.
      c.grid(p(0.0025), uv, () => HEAD, part, { flip: true });
      c.grid(p(-0.0025), uv, () => HEAD, part);
      // Its rim.
      const [t, b] = [p(0.0025).at(-1)!, p(-0.0025).at(-1)!];
      c.grid([b, t], uv, () => HEAD, part);
      c.grid([b, t], uv, () => HEAD, part, { flip: true });
    };
    const top = (y: number) => smooth(1.69, 1.752, y);
    switch (l.sapka) {
      case SAPKA.kasket:
        c.tube([ring([0, 1.7, 0.004], 0.079, 0.094, 0.1, HEAD), ring([0, 1.698, 0.004], 0.087, 0.102, 0.106, HEAD), ring([0, 1.717, 0.003], 0.0925, 0.11, 0.111, HEAD), ring([0, 1.74, 0], 0.0995, 0.121, 0.113, HEAD), ring([0, 1.763, -0.004], 0.0925, 0.118, 0.102, HEAD), ring([0, 1.781, -0.004], 0.062, 0.084, 0.07, HEAD), ring([0, 1.787, -0.002], 0.008, 0.01, 0.01, HEAD)],
          { ...part, steps: 18, sides: 32, area: a, caps: 2, push: (u) => Math.abs(Math.sin(u * Math.PI * 4)) * -0.0016 });
        return peak(0.088, 0.05, 1.3, 1.707, 0.018);
      case SAPKA.bere: {
        const line = (u: number) => 1.7 - 0.052 * smooth(0.25, 0.8, Math.abs(u - 0.5) * 2);
        this.shell(line, (u, y) => 0.017 + top(y) * 0.016 + Math.sin(u * 200) * 0.0008, part, a, { hat: true, bottom: 1.6 });
        const cuff = [0, 0.18, 0.5, 0.82, 1].map((q) => Array.from({ length: 49 }, (_, j) => { const u = j / 48; return this.surface(u, line(u) + q * 0.036, 0.019 + Math.sin(q * Math.PI) ** 0.5 * 0.0085 + Math.sin(u * 300) * 0.0008, false); }));
        for (const r of cuff) r[48] = r[0]!;
        return c.grid(cuff, (i, j) => [a.x + 4 + (a.w - 8) * (j / 48), a.y + 250 - i * 12], () => HEAD, part, { wrap: true });
      }
      case SAPKA.kep:
        this.shell((u) => 1.7045 - 0.012 * smooth(0.5, 0.9, Math.abs(u - 0.5) * 2), (_u, y) => 0.0145 + top(y) * 0.008, part, a, { hat: true, bottom: 1.66 });
        this.wire([[0, 1.796, 0.011], [0, 1.8015, 0.011]], 0.007, part, HEAD, 8, [0, 0, 1], a);
        return peak(0.083, 0.082, 1.22, 1.7075, 0.016);
      case SAPKA.hasir: {
        c.tube([ring([0, 1.704, 0.004], 0.0895, 0.107, 0.108, HEAD), ring([0, 1.75, 0.004], 0.086, 0.102, 0.104, HEAD), ring([0, 1.792, 0.004], 0.079, 0.094, 0.096, HEAD), ring([0, 1.803, 0.004], 0.066, 0.08, 0.082, HEAD), ring([0, 1.8, 0.004], 0.01, 0.01, 0.01, HEAD)], { ...part, steps: 14, sides: 34, area: { ...a, h: 190 }, caps: 2 });
        const brim = (d: number) => [1, 0.62, 0.3, 0].map((q) => Array.from({ length: 41 }, (_, j): V3 => {
          const [x, z] = dir(j / 40);
          const r = 0.09 + q * 0.112;
          return [x * r, 1.7055 - q * 0.004 + Math.sin((j / 40) * Math.PI * 6 + 0.7) * 0.0055 * q * q - q * q * 0.012 * Math.abs(z) + d, 0.004 + z * (r + 0.014)];
        }));
        for (const [d, flip] of [[0.002, false], [-0.002, true]] as const) { const p = brim(d); for (const r of p) r[40] = r[0]!; c.grid(p, (i, j) => [a.x + 4 + (a.w - 8) * (j / 40), a.y + 252 - i * 18], () => HEAD, part, { wrap: true, flip }); }
        return c.tube([ring([0, 1.707, 0.004], 0.0905, 0.108, 0.109, HEAD), ring([0, 1.71, 0.004], 0.0925, 0.11, 0.111, HEAD), ring([0, 1.728, 0.004], 0.0905, 0.1075, 0.1085, HEAD), ring([0, 1.73, 0.004], 0.087, 0.104, 0.105, HEAD)], { slot: TINT.black, rough: 0.7, steps: 6, sides: 34, area: AREA.plain });
      }
      case SAPKA.kask: {
        const line = (u: number) => { const w = Math.abs(u - 0.5) * 2; return 1.717 - 0.105 * smooth(0.2, 0.42, w) - 0.022 * smooth(0.55, 0.9, w); };
        this.shell(line, (_u, y) => 0.031 + top(y) * 0.012, { slot: TINT.own, rough: 0.22 }, a, { hat: true, bottom: 1.55 });
        const p = (d: number) => [0, 0.5, 1].map((q) => Array.from({ length: 17 }, (_, j): V3 => { const g = (0.5 - j / 16) * 2.3; return [-Math.sin(g) * (0.106 + q * 0.012), 1.722 - q * 0.013 + d, 0.004 - Math.cos(g) * (0.122 + q * 0.032)]; }));
        for (const [d, flip] of [[0.003, true], [-0.003, false]] as const) c.grid(p(d), () => [AREA.plain.x + 60, AREA.plain.y + 60], () => HEAD, { slot: TINT.black, rough: 0.3 }, { flip });
        return this.wire([[-0.083, 1.612, 0.0], [-0.066, 1.575, -0.022], [-0.034, 1.545, -0.046], [0, 1.538, -0.056], [0.034, 1.545, -0.046], [0.066, 1.575, -0.022], [0.083, 1.612, 0.0]], 0.0042, { slot: TINT.black, rough: 0.7 }, HEAD);
      }
      case SAPKA.bone:
        return c.tube([ring([0, 1.697, 0.004], 0.083, 0.099, 0.104, HEAD), ring([0, 1.699, 0.004], 0.088, 0.104, 0.108, HEAD), ring([0, 1.735, 0.004], 0.0885, 0.105, 0.109, HEAD), ring([0, 1.765, 0.004], 0.094, 0.11, 0.114, HEAD), ring([0, 1.798, 0.004], 0.087, 0.102, 0.106, HEAD), ring([0, 1.806, 0.004], 0.05, 0.06, 0.06, HEAD), ring([0, 1.805, 0.004], 0.005, 0.005, 0.005, HEAD)],
          { ...part, steps: 18, sides: 34, area: a, caps: 2, push: (u, v) => Math.sin(u * 75) * 0.002 * smooth(0.35, 0.8, v) });
    }
  }
  glasses(): void {
    const sun = this.l.gozluk === 2;
    const frame: Part = { slot: TINT.frame, rough: 0.35 };
    const z = (x: number) => Math.min(this.surface(0.5, 1.667, 0)[2] + 0.004, -0.0955) + Math.max(0, Math.abs(x) - 0.012) ** 2 * 5.2;
    const [hw, hh] = sun ? [0.0262, 0.0205] : [0.0235, 0.0185];
    for (const m of [-1, 1]) {
      const at = (t: number, k = 1): V3 => {
        const [co, si] = [Math.cos(t), Math.sin(t)];
        const x = m * 0.0325 + Math.sign(co) * Math.abs(co) ** 0.8 * hw * k;
        return [x, 1.6635 + Math.sign(si) * Math.abs(si) ** 0.85 * hh * k, z(x)];
      };
      const loop = Array.from({ length: 25 }, (_, i) => at((i / 24) * Math.PI * 2));
      this.c.tube(loop.map((p) => ring(p, 0.0019, 0.0015, 0.0015, HEAD)), { ...frame, steps: 25, sides: 6, area: { ...AREA.plain, x: AREA.plain.x + 20, y: AREA.plain.y + 20, w: 60, h: 60 }, back: [0, 0, 1] });
      const lens = [0.02, 0.55, 1].map((k) => Array.from({ length: 25 }, (_, i) => at(-(i / 24) * Math.PI * 2, k)));
      if (sun) for (const flip of [false, true]) this.c.grid(lens, () => [AREA.plain.x + 60, AREA.plain.y + 60], () => HEAD, { slot: TINT.lens, rough: 0.06 }, { wrap: true, flip });
      const x1 = m * (0.0325 + hw);
      this.wire([[x1, 1.669, z(x1)], [m * 0.0725, 1.6705, -0.064], [m * 0.0795, 1.669, -0.01], [m * 0.0805, 1.659, 0.017], [m * 0.079, 1.645, 0.024]], 0.0018, frame, HEAD, 5, [0, 1, 0]);
    }
    this.wire([[-0.0105, 1.668, z(0.01)], [0, 1.6712, z(0) - 0.001], [0.0105, 1.668, z(0.01)]], 0.0018, frame, HEAD, 5);
  }
  jewels(): void {
    const { l, c } = this;
    const gold: Part = { slot: TINT.gold, rough: 0.22 };
    if (l.taki & 1 && !veiled(l)) for (const m of [-1, 1]) {
      const at: V3 = [m * 0.0795, 1.6125, 0.0085];
      this.wire(Array.from({ length: 13 }, (_, i): V3 => { const t = (i / 12) * Math.PI * 2; return [at[0], at[1] - 0.0085 + Math.cos(t) * 0.0085, at[2] + Math.sin(t) * 0.0085]; }), 0.0013, gold, HEAD, 5, [1, 0, 0]);
    }
    if (l.taki & 2) {
      const w: Pull = { [B.foreL]: 1 };
      const x = -(0.2575 - (this.s.fem ? 0.012 : 0));
      c.tube([ring([x, 0.879, 0.001], 0.0225, 0.028, 0.0285, w), ring([x, 0.881, 0.001], 0.0245, 0.03, 0.0305, w), ring([x, 0.897, 0.001], 0.0245, 0.03, 0.0305, w), ring([x, 0.899, 0.001], 0.0225, 0.028, 0.0285, w)], { slot: TINT.black, rough: 0.6, steps: 5, sides: 18, area: AREA.plain });
      c.tube([ring([x - 0.02, 0.888, 0.001], 0.0165, 0.0165, 0.0165, w), ring([x - 0.0275, 0.888, 0.001], 0.0165, 0.0165, 0.0165, w), ring([x - 0.0285, 0.888, 0.001], 0.0135, 0.0135, 0.0135, w)], { ...gold, steps: 3, sides: 18, area: AREA.plain, back: [0, 0, 1], caps: 3 });
      c.tube([ring([x - 0.0283, 0.888, 0.001], 0.0128, 0.0128, 0.0128, w), ring([x - 0.0288, 0.888, 0.001], 0.0126, 0.0126, 0.0126, w)], { slot: TINT.white, rough: 0.2, steps: 2, sides: 18, area: AREA.plain, back: [0, 0, 1], caps: 3 });
    }
  }

  // ------------------------------------------------------------ clothes
  top(): void {
    const { l, c } = this;
    if (l.ust === UST.kapusonlu) {
      // The hood lies on the back.
      const p: Ring[] = [];
      for (let i = 0; i <= 18; i++) {
        const t = (i / 18) * 2 - 1;
        const [x, z] = dir(t * 0.4);
        const back = 1 - Math.abs(t);
        const r = 0.013 + 0.03 * smooth(0, 0.75, back);
        p.push(ring([x * (0.086 + back * 0.012), 1.462 + back * 0.012, 0.012 + z * (0.078 + back * 0.02)], r, r * 1.1, r * 0.8, back > 0.3 ? CHEST : { [B.torso]: 1 }));
      }
      c.tube(p, { slot: TINT.own, rough: 0.95, steps: 26, sides: 14, area: own('collar'), caps: 3, back: [0, 1, 0], push: (u, v) => Math.sin(u * 19 + v * 23) * 0.002 });
      for (const m of [-1, 1]) this.wire([[m * 0.032, 1.452, -0.066], [...this.on(this.turnAt(m * 0.036, 1.42, true), 1.42, 0.004)] as V3, this.on(this.turnAt(m * 0.037, 1.36, true), 1.36, 0.004), this.on(this.turnAt(m * 0.038, 1.32, true), 1.32, 0.004)], 0.003, { slot: TINT.white, rough: 0.9 }, CHEST);
    }
    if (l.ust === UST.polo) this.collar(0.027, 0.006, 0.045, 0.001);
    if (l.ust === UST.ceket) {
      const a = own('top');
      const [ys, n] = [[0.835, 0.88, 0.93, 0.985], 36];
      this.sheet(ys.map((y) => Array.from({ length: n + 1 }, (_, j) => this.on(0.505 + (0.99 * j) / n, y, 0.008 + (0.985 - y) * 0.09))), { ...a, y: a.y + 452, h: 56 }, ([x, y]) => hanging(x, y), { slot: TINT.own, rough: 0.9 }, 0.005);
    }
  }
  /** Turned-down collar; `gap` is its opening at the front as a share of the turn. */
  private collar(h: number, fall: number, gap: number, wide: number): void {
    const n = 30;
    const a = own('collar');
    const rows = ([[0, 0.002], [h * 0.75, 0], [h, 0.004], [h * 0.8, 0.0105], [h * 0.35 - fall, 0.0135 + fall * 0.5]] as const).map(([up, out]) => Array.from({ length: n + 1 }, (_, j): V3 => {
      const u = gap + ((1 - gap * 2) * j) / n;
      const g = -Math.PI / 2 + u * Math.PI * 2;
      const front = smooth(0.24, gap, Math.min(u, 1 - u));
      const r = 0.0595 + wide + out + (out > 0.01 ? front * 0.008 : 0);
      const low = out > 0.01 ? front * (0.022 + fall) : 0;
      return [Math.cos(g) * r * 1.04, 1.483 + up - low - front * 0.008, 0.012 + Math.sin(g) * r * 0.95 - (out > 0.01 ? front * 0.012 : 0)];
    }));
    for (const flip of [true, false]) this.c.grid(rows, (i, j) => [a.x + 3 + ((a.w - 6) * j) / n, a.y + 3 + ((a.h - 6) * i) / 4], () => CHEST, { slot: TINT.own, rough: 0.9 }, { flip });
  }

  legs(): void {
    const { l, c, s } = this;
    const bottom = l.ust === UST.tulum ? ALT.kumas : l.alt;
    const boots = l.ayakkabi === AYAK.cizme;
    const inLegs = (v: number) => c.slot[v] === SLOT.bottom && within(c, v, AREA.leg);
    const high = (t: [number, number, number]) => Math.max(...t.map((v) => c.pos[v * 3 + 1]!));
    const bare = bottom === ALT.sort || bottom === ALT.etek;
    if (bottom === ALT.sort) drop(c, (t) => inLegs(t[0]) && high(t) < 0.535);
    else if (bottom === ALT.etek) drop(c, (t) => inLegs(t[0]) && high(t) < 0.62);
    else if (bottom === ALT.salvar) drop(c, (t) => inLegs(t[0]));
    else if (boots) drop(c, (t) => inLegs(t[0]) && high(t) < 0.33);
    const g = 1 + s.fat * 0.11;
    for (const m of [-1, 1] as const) {
      const [leg, shin, foot] = m < 0 ? [B.legL, B.shinL, B.footL] : [B.legR, B.shinR, B.footR];
      if (bare) {
        const slot = bottom === ALT.etek ? TINT.tights : SLOT.skin;
        const q = s.fem ? 0.94 : 1;
        c.tube([
          ring([m * 0.0965, 0.07, 0.006], 0.032, 0.036, 0.036, { [shin]: 0.5, [foot]: 0.5 }), ring([m * 0.0965, 0.12, 0.007], 0.0325 * q, 0.036 * q, 0.039 * q, { [shin]: 1 }), ring([m * 0.096, 0.21, 0.011], 0.0405 * q * g, 0.041 * q * g, 0.05 * q * g, { [shin]: 1 }), ring([m * 0.0945, 0.34, 0.01], 0.052 * q * g, 0.05 * q * g, 0.066 * q * g, { [shin]: 1 }),
          ring([m * 0.0935, 0.44, 0.003], 0.0485 * q * g, 0.052 * q * g, 0.053 * q * g, { [shin]: 0.88, [leg]: 0.12 }), ring([m * 0.093, 0.505, 0], 0.052 * q * g, 0.058 * q * g, 0.05 * q * g, { [shin]: 0.5, [leg]: 0.5 }), ring([m * 0.092, 0.56, 0], 0.0545 * q * g, 0.058 * q * g, 0.055 * q * g, { [shin]: 0.12, [leg]: 0.88 }), ring([m * 0.091, 0.66, 0], 0.063 * q * g, 0.07 * q * g, 0.067 * q * g, { [leg]: 1 }),
        ], { slot, rough: 0.6, steps: 22, sides: 20, area: AREA.skin });
        if (l.ayakkabi === AYAK.spor && bottom === ALT.sort) c.tube([ring([m * 0.0965, 0.07, 0.006], 0.0345, 0.0385, 0.0395, { [shin]: 0.5, [foot]: 0.5 }), ring([m * 0.0965, 0.12, 0.007], 0.0355, 0.039, 0.042, { [shin]: 1 }), ring([m * 0.0962, 0.165, 0.009], 0.0385, 0.041, 0.047, { [shin]: 1 }), ring([m * 0.0962, 0.168, 0.009], 0.034, 0.036, 0.042, { [shin]: 1 })], { slot: TINT.white, rough: 0.95, steps: 8, sides: 18, area: AREA.skin });
      }
      if (bottom === ALT.salvar) {
        const low = boots ? 0.345 : 0.125;
        const at = (t: number) => low + (0.93 - low) * t;
        const rings: [number, number, number, number, Pull][] = [
          [0, 0.043, 0.046, 0.046, { [shin]: 1 }], [0.03, 0.054, 0.057, 0.057, { [shin]: 1 }], [0.1, 0.083, 0.086, 0.09, { [shin]: 1 }], [0.24, 0.096, 0.098, 0.102, { [shin]: 1 }], [(0.505 - low) / (0.93 - low), 0.104, 0.106, 0.106, { [shin]: 0.5, [leg]: 0.5 }],
          [0.68, 0.112, 0.114, 0.114, { [leg]: 1 }], [0.84, 0.115, 0.114, 0.122, { [leg]: 0.85, [B.hips]: 0.15 }], [0.94, 0.104, 0.105, 0.126, { [leg]: 0.5, [B.hips]: 0.5 }], [1, 0.08, 0.093, 0.1, { [leg]: 0.15, [B.hips]: 0.85 }],
        ];
        byHeight(c, rings.map(([t, rx, rf, rb, w]) => ring([m * (0.0965 - t * 0.018), at(t), 0.004], rx * g, rf * g, rb * g, w)), { slot: TINT.own, rough: 0.92, steps: 22, sides: 24, area: own('leg'), push: (u, v) => (Math.sin(u * Math.PI * 18 + m) * 0.0055 + Math.sin(u * Math.PI * 34) * 0.002) * Math.sin(Math.min(1, v * 1.1) * Math.PI) ** 0.5 }, SPAN.leg);
      }
      if (bottom === ALT.kargo) {
        const x = m * (0.0905 + (0.0755 + s.cut * 0.006) * g + 0.004);
        c.tube([[0.535, 0.7], [0.54, 1], [0.66, 1], [0.663, 1.12], [0.69, 1.12], [0.693, 0.8]].map(([y, k]) => ring([x, y!, 0.004], 0.013 * k!, 0.054 * k!, 0.054 * k!, { [leg]: 1 }, 0.5)), { slot: TINT.own, rough: 0.92, steps: 8, sides: 14, area: { ...own('leg'), x: own('leg').x + 86, y: own('leg').y + 200, w: 84, h: 90 }, caps: 3 });
      }
    }
  }

  shoes(): void {
    const { l, c } = this;
    const k = l.ayakkabi;
    if (k === AYAK.klasik) return;
    const shoe = (v: number) => c.slot[v] === SLOT.shoe || c.slot[v] === SLOT.sole;
    if (k === AYAK.terlik) drop(c, (t) => shoe(t[0]));
    for (const m of [-1, 1] as const) {
      const [shin, foot] = m < 0 ? [B.shinL, B.footL] : [B.shinR, B.footR];
      const w: Pull = { [foot]: 1 };
      const x = m * 0.0985;
      const up: V3 = [0, 1, 0];
      const along = (z: number, half: number, h: number, y = 0.014): Ring => ring([x + m * (z < -0.05 ? (0.05 + z) * -0.04 : 0), y, z], half, 0.004, h, w, 0.86);
      /** A thicker sole around the one of the common shoe. */
      const sole = (slot: number, h: number, out: number, heel = 0) => c.tube([0.094, 0.086, 0.045, -0.02, -0.08, -0.13, -0.17, -0.194, -0.202].map((z, i) => ring([x + m * (z < -0.05 ? (0.05 + z) * -0.04 : 0), h * 0.5, z], [0.018, 0.0345, 0.0415, 0.042, 0.0485, 0.0525, 0.047, 0.031, 0.012][i]! + out, h * 0.5, h * 0.5 + (i < 3 ? heel : 0), w, 0.4)), { slot, rough: 0.75, steps: 13, sides: 12, area: AREA.plain, back: up, caps: 3 });
      if (k === AYAK.spor) sole(TINT.white, 0.03, 0.0025, 0.004);
      if (k === AYAK.bot) {
        sole(TINT.black, 0.032, 0.003, 0.004);
        c.tube([ring([m * 0.0975, 0.07, 0.008], 0.0405, 0.046, 0.046, { [foot]: 0.6, [shin]: 0.4 }), ring([m * 0.097, 0.13, 0.008], 0.0405, 0.044, 0.0465, { [shin]: 1 }), ring([m * 0.0965, 0.2, 0.01], 0.0455, 0.047, 0.0525, { [shin]: 1 }), ring([m * 0.0965, 0.21, 0.01], 0.047, 0.0485, 0.054, { [shin]: 1 }), ring([m * 0.0965, 0.208, 0.01], 0.041, 0.042, 0.047, { [shin]: 1 })], { slot: SLOT.shoe, rough: 0.6, steps: 10, sides: 20, area: { ...own('shoe'), h: 90 } });
      }
      if (k === AYAK.cizme) {
        sole(TINT.black, 0.026, 0.002, 0.004);
        c.tube([ring([m * 0.0975, 0.06, 0.008], 0.042, 0.052, 0.047, { [foot]: 0.7, [shin]: 0.3 }), ring([m * 0.097, 0.12, 0.008], 0.0465, 0.052, 0.052, { [shin]: 1 }), ring([m * 0.0965, 0.22, 0.01], 0.056, 0.0575, 0.0635, { [shin]: 1 }), ring([m * 0.095, 0.33, 0.01], 0.0685, 0.068, 0.0785, { [shin]: 1 }), ring([m * 0.0945, 0.372, 0.009], 0.0725, 0.0725, 0.0825, { [shin]: 1 }), ring([m * 0.0945, 0.38, 0.009], 0.0745, 0.0745, 0.0845, { [shin]: 1 }), ring([m * 0.0945, 0.378, 0.009], 0.066, 0.066, 0.075, { [shin]: 1 })],
          { slot: SLOT.shoe, rough: 0.28, steps: 18, sides: 22, area: AREA.plain, push: (u, v) => Math.sin(v * 60 + Math.sin(u * 6.28) * 2) * 0.0016 * Math.exp(-(((v - 0.22) / 0.13) ** 2)) });
      }
      if (k === AYAK.terlik) {
        c.tube([along(0.076, 0.018, 0.034, 0.02), along(0.066, 0.029, 0.056, 0.02), along(0.04, 0.034, 0.08, 0.02), along(0.01, 0.034, 0.094, 0.02), along(-0.03, 0.034, 0.072, 0.02), along(-0.075, 0.0385, 0.05, 0.02), along(-0.12, 0.043, 0.034, 0.02), along(-0.15, 0.041, 0.026, 0.02), along(-0.17, 0.034, 0.02, 0.02), along(-0.181, 0.016, 0.012, 0.02)], { slot: SLOT.skin, rough: 0.6, steps: 18, sides: 18, area: AREA.skin, back: up, caps: 3 });
        c.tube([along(-0.05, 0.04, 0.069, 0.016), along(-0.053, 0.0425, 0.072, 0.016), along(-0.09, 0.047, 0.052, 0.016), along(-0.128, 0.0495, 0.041, 0.016), along(-0.132, 0.0465, 0.037, 0.016)], { slot: SLOT.shoe, rough: 0.6, steps: 8, sides: 18, area: AREA.plain, back: up });
        sole(TINT.sole, 0.022, 0);
      }
    }
    if (k === AYAK.cizme) for (let v = 0; v < c.slot.length; v++) if (c.slot[v] === SLOT.shoe) c.rough[v] = 0.28;
  }

  /** Scarf, neckerchief or tie. */
  neck(): void {
    const { l, c } = this;
    if (!l.boyun) return;
    const a = own('neck');
    const part: Part = { slot: TINT.own, rough: 0.95 };
    const front = l.onluk === 1 ? 0.016 : 0.008;
    const strip = (x0: (t: number) => number, half: (t: number) => number, from: number, to: number, rows: number, cols: number, out: number, area: Area) =>
      this.sheet(Array.from({ length: rows + 1 }, (_, i) => { const t = 1 - i / rows; const y = from + (to - from) * t; return Array.from({ length: cols + 1 }, (_, j) => this.on(this.turnAt(x0(t) + (j / cols - 0.5) * 2 * half(t), y, true), y, out)); }), area, ([, y]) => trunk(y), part);
    if (l.boyun === BOYUN.kravat) {
      strip(() => 0, (t) => (t < 0.06 ? 0.0165 - t * 0.09 : t > 0.93 && l.ust !== UST.yelek && l.ust !== UST.ceket ? 0.036 * (1 - t) / 0.07 + 0.001 : 0.011 + t * 0.022), 1.452, l.ust === UST.yelek ? 1.225 : l.ust === UST.ceket ? 1.115 : 1.045, 24, 4, front - 0.002, { ...a, w: 90 });
      return;
    }
    const thick = l.boyun === BOYUN.atki ? 0.0265 : 0.02;
    const loop: Ring[] = Array.from({ length: 25 }, (_, i) => {
      const u = (i % 24) / 24;
      const [x, z] = dir(u);
      const f = (1 - Math.cos(u * Math.PI * 2)) / 2;
      return ring([x * 0.082, 1.489 - f * 0.028, 0.008 + z * 0.076 - f * 0.006], thick, thick * 1.05, thick * 0.9, { [B.torso]: 0.8, [B.head]: 0.2 });
    });
    c.tube(loop, { ...part, steps: 25, sides: 12, area: a, back: [0, 1, 0], push: (u, v) => Math.sin(u * 19 + v * 44) * 0.0032 });
    if (l.boyun === BOYUN.atki) {
      strip((t) => 0.035 + t * 0.012, () => 0.037, 1.455, 1.1, 14, 5, front + 0.011, a);
      strip((t) => -0.02 - t * 0.02, () => 0.036, 1.455, 1.2, 12, 5, front + 0.004, a);
    } else strip(() => 0, (t) => 0.082 * (1 - t) + 0.002, 1.462, 1.3, 12, 8, front + 0.006, a);
  }

  apron(): void {
    const { l } = this;
    if (!l.onluk) return;
    const long = l.onluk === 1;
    const [y0, y1] = [long ? 0.56 : 0.64, long ? 1.36 : 1.05];
    const rows = long ? 18 : 10;
    const cols = 16;
    const r0 = this.far(0.5, 0.9);
    // Below the hips it hangs down straight, a little out.
    const at = (u: number, y: number): V3 => {
      if (y >= 0.9) return this.on(u, y, 0.0085);
      const [x, z] = dir(u);
      // Wide trousers push it out.
      const r = this.far(u, 0.9) + 0.0085 + (0.9 - y) * 0.09 + (l.alt === ALT.salvar && l.ust !== UST.tulum ? 0.034 * smooth(0.9, 0.8, y) : 0);
      const fold = Math.sin(u * 70) * 0.006 * smooth(0.9, 0.6, y);
      return [x * (r + fold), y, z * Math.max(r + fold, r0 * 0.9)];
    };
    const half = (y: number) => (y > 1.12 ? 0.1 - 0.018 * smooth(1.12, 1.36, y) : 0.1 + 0.115 * smooth(1.13, 1.03, y));
    this.sheet(Array.from({ length: rows + 1 }, (_, i) => { const y = y0 + ((y1 - y0) * i) / rows; return Array.from({ length: cols + 1 }, (_, j) => at(0.5 + (j / cols - 0.5) * 2 * half(y), y)); }), own('apron'), ([x, y]) => hanging(x, y), { slot: TINT.own, rough: 0.9 });
    const a = own('apron');
    const belt = [0, 1].map((q) => Array.from({ length: 41 }, (_, j) => this.on(j / 40, 1.035 + q * 0.024, 0.0105)));
    for (const r of belt) r[40] = r[0]!;
    for (const flip of [false, true]) this.c.grid(belt, (i, j) => [a.x + 6 + (j / 40) * 240, a.y + 8 + i * 12], (i) => trunk(1.035 + i * 0.024), { slot: TINT.own, rough: 0.9 }, { wrap: true, flip });
    if (long) for (const m of [-1, 1]) this.wire([...[1.35, 1.37, 1.39, 1.41, 1.43, 1.445].map((y, i) => this.on(this.turnAt(m * (0.072 - i * 0.0005), y, true), y, 0.011)), [m * 0.0745, 1.474, -0.03], [m * 0.076, 1.482, 0.0], [m * 0.07, 1.486, 0.035], [m * 0.04, 1.484, 0.076], [0, 1.482, 0.086]], 0.0055, { slot: TINT.own, rough: 0.9 }, CHEST, 6, [0, 0, 1], a);
  }

  bag(): void {
    const { l, c } = this;
    if (!l.sirt) return;
    const front = (l.onluk === 1 ? 0.013 : 0.006);
    const back = this.far(0, 1.25);
    const n = (p: V3): V3 => { const k = Math.hypot(p[0], p[2]) || 1; return [p[0] / k, 0, p[2] / k]; };
    const F = (x: number, y: number): [V3, V3] => { const p = this.on(this.turnAt(x, y, true), y, front); return [p, n(p)]; };
    const K = (x: number, y: number): [V3, V3] => { const p = this.on(this.turnAt(x, y, false), y, 0.004); return [p, n(p)]; };
    const over = (x: number): [V3, V3][] => [[[x, 1.468, 0.045], [0, 0.85, 0.5]], [[x, 1.479, 0.008], [0, 1, 0]], [[x, 1.466, -0.032], [0, 0.85, -0.5]]];
    if (l.sirt === SIRT.omuz) {
      // From the right shoulder to the left hip, across chest and back.
      const cross = (f: (x: number, y: number) => [V3, V3]) => Array.from({ length: 11 }, (_, i) => { const t = i / 10; return f(0.085 - t * 0.225, 1.43 - t * 0.44); });
      this.band([...cross(K).reverse(), ...over(0.085), ...cross(F)], 0.019, ([, y]) => trunk(y));
      const y = 0.9;
      const u = 0.17;
      const p = this.on(u, y, 0.036);
      c.tube([[0.775, 0.1, 0.03], [0.785, 0.125, 0.042], [0.86, 0.135, 0.046], [0.955, 0.13, 0.042], [0.965, 0.11, 0.03]].map(([h, rx, r]) => ring([p[0], h!, p[2]], rx!, r!, r!, { [B.hips]: 1 }, 0.55)), { slot: TINT.own, rough: 0.8, steps: 12, sides: 26, area: own('bag'), back: [Math.SQRT1_2 * -1, 0, Math.SQRT1_2], caps: 3 });
      return;
    }
    for (const m of [-1, 1]) this.band([K(m * 0.075, 1.3), K(m * 0.077, 1.4), ...over(m * 0.083), ...[1.41, 1.34, 1.26, 1.18].map((y, i) => F(m * (0.088 + i * 0.011), y)), ...[1.1, 1.04].map((y, i): [V3, V3] => { const p = this.on(m > 0 ? 0.76 + i * 0.09 : 0.24 - i * 0.09, y, 0.008); return [p, n(p)]; }), K(m * 0.09, 1.0)], 0.021, ([, y]) => trunk(y));
    if (l.sirt === SIRT.canta) {
      c.tube([[0.985, 0.09, 0.045], [0.995, 0.125, 0.068], [1.07, 0.143, 0.083], [1.2, 0.142, 0.083], [1.34, 0.13, 0.073], [1.41, 0.1, 0.055], [1.428, 0.055, 0.032]].map(([y, rx, r]) => ring([0, y!, back + 0.066], rx!, r!, r! * 1.12, CHEST, 0.66)), { slot: TINT.own, rough: 0.85, steps: 22, sides: 34, area: own('bag'), caps: 3 });
      c.tube([[1.03, 0.09, 0.02], [1.04, 0.103, 0.032], [1.15, 0.104, 0.034], [1.17, 0.09, 0.02]].map(([y, rx, r]) => ring([0, y!, back + 0.146], rx!, r!, r!, CHEST, 0.6)), { slot: TINT.own, rough: 0.85, steps: 8, sides: 26, area: own('bag'), caps: 3 });
      this.wire([[-0.025, 1.425, back + 0.05], [-0.02, 1.455, back + 0.05], [0.02, 1.455, back + 0.05], [0.025, 1.425, back + 0.05]], 0.0055, { slot: TINT.black, rough: 0.8 }, CHEST);
    } else this.crate([0, 1.2, back + 0.185], [0.2, 0.205, 0.172], own('box'));
  }
  /** A stiff box; every side shows the whole picture, readable from outside. */
  private crate(m: V3, h: V3, a: Area): void {
    const side = (o: V3, right: V3, up: V3) => {
      const p = [-1, 1].map((v) => [-1, 1].map((u): V3 => [m[0] + o[0] + right[0] * u + up[0] * v, m[1] + o[1] + right[1] * u + up[1] * v, m[2] + o[2] + right[2] * u + up[2] * v]));
      // Columns go to his right as everywhere, which is to the left for whoever looks at it.
      this.c.grid(p, (i, j) => [a.x + 2 + (a.w - 4) * j, a.y + 2 + (a.h - 4) * (1 - i)], () => CHEST, { slot: TINT.own, rough: 0.6 });
    };
    side([0, 0, h[2]], [-h[0], 0, 0], [0, h[1], 0]);
    side([0, 0, -h[2]], [h[0], 0, 0], [0, h[1], 0]);
    side([h[0], 0, 0], [0, 0, h[2]], [0, h[1], 0]);
    side([-h[0], 0, 0], [0, 0, -h[2]], [0, h[1], 0]);
    side([0, h[1], 0], [h[0], 0, 0], [0, 0, h[2]]);
    side([0, -h[1], 0], [h[0], 0, 0], [0, 0, -h[2]]);
  }
}
