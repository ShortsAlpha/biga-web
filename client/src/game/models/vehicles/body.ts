import * as THREE from 'three';
import { clamp, lerp, smooth } from '../../math';
import type { CarSpec } from '../../specs';
import { STUFF, Shell, type Stuff } from '../shell';

export type P3 = [number, number, number];
export type Line = [number, number][];
/** 3: the car one drives and the two beside it; 2: near; 1: without its inside, windows dark; 0: a few hundred triangles. */
export type Level = 0 | 1 | 2 | 3;
/** Lies on the surface of the front or rear: |x| from, to, y from, to, material. Later ones cover earlier ones. */
export type Patch = [number, number, number, number, Stuff];
/** A side window at the window line and at the roof: z of its front edge below, above, of its rear edge below, above. */
export type Pane = [number, number, number, number];
interface End {
  /** Radius of the corner seen from above, how far the middle stands out, and how the body narrows: over which length, by how much. */
  r: number;
  bow: number;
  taper: [number, number];
  /** Bumper: from, to, how far it stands out. */
  bumper?: [number, number, number];
  /** How far the face leans back per metre above the bumper. */
  rake?: number;
  patches: Patch[];
  /** Lamps run round the corner: length, y from, to, material. */
  wrap?: [number, number, number, Stuff][];
}

/** The outline of a vehicle; z runs from the nose (negative) to the tail, everything in metres. */
export interface Shape {
  /** Height of the body's shoulder along the length: bonnet, window line, boot. */
  belt: Line;
  sill: number;
  /** Rounding of the shoulder. */
  round: number;
  /** How far the side stands back from the full width, by share of the height. */
  side: Line;
  /** A pressed line along the side: height, how far it stands out, how much it climbs per metre towards the tail. */
  crease?: [number, number, number?];
  /** How much higher the middle of the bonnet is than its edges. */
  dome?: number;
  /** Two folds in the bonnet: distance from the middle, height, how much they draw together per metre towards the nose, how wide they are. */
  folds?: [number, number, number?, number?];
  /** How far the wheel arches stand out. */
  flare?: number;
  front: End;
  rear: End;
  /** Foot of the windscreen, front and rear edge of the roof, foot of the rear window. */
  glass: [number, number, number, number];
  /** Bend of windscreen and rear window seen from above. */
  bend: [number, number];
  roof: number;
  /** Half width of the roof, its curve across and the rounding of its edge. */
  top: { x: number; crown: number; r: number };
  bulge?: number;
  windows: Pane[];
  /** Right side, where it differs. */
  windowsR?: Pane[];
  /** Colour between the side windows. */
  pillar: 'seal' | 'paint';
  /** Colour of the posts beside windscreen and rear window; the third one of the edges right beside the rear glass. */
  posts?: [Stuff, Stuff, Stuff?];
  /** Where the side windows end below the eaves, as a share of their height; how much the eaves drop towards the front and the rear end. */
  rail?: number;
  arc?: [number, number];
  /** The posts behind the side windows run into the body without a seam. */
  flush?: boolean;
  /** What one sees behind the clear covers of the lamps; dark without it. */
  housing?: Stuff;
  /** Film on the side and rear windows. */
  tint?: Stuff;
  /** The slope between nose and windscreen, where it is not painted. */
  lid?: Stuff;
  /** The rear window is not glass but this. */
  back?: Stuff;
  /** Black plastic below this height. */
  trim: number;
  arch: Stuff | null;
  archGap?: number;
  /** Side surfaces with another material: z from, to, y from, to; the last number bends the front and rear edge along with the height. */
  bands?: [number, number, number, number, Stuff, number?][];
  /** An opening in the right side: z from, to, and the height of its lower edge. */
  hole?: [number, number, number];
  /** A second one: buses have a door behind too. */
  hole2?: [number, number, number];
  /** No lid between these: the bed of a pickup. */
  bed?: [number, number];
  /** Doors: z of the front and rear edge. */
  doors: [number, number][];
  handles: { z: number; y: number; stuff: Stuff }[];
  /** Fuel flap: z, y. */
  fuel?: [number, number];
  bonnet?: boolean;
  boot?: 'kapak' | 'bagaj';
  /** Half width of the lid behind. */
  bootX?: number;
}

export interface Body {
  s: Shell;
  glass: Shell;
  level: Level;
  spec: CarSpec;
  shape: Shape;
  /** Half width at a place of the side; height of the shoulder; z of the front and rear surface. */
  x: (z: number, y: number) => number;
  belt: (z: number) => number;
  zf: (x: number, y: number) => number;
  zr: (x: number, y: number) => number;
  /** Top of the roof in the middle. */
  roofY: (z: number) => number;
  /** Place and direction on nose (-1) or tail (1): q metres from the middle along the skin, round the corner too. */
  round: (end: -1 | 1, q: number, y: number) => [P3, P3];
  /** Half width of the side at a height, over the window line too, where the posts stand upright. */
  wall: (z: number, y: number) => number;
  /** A gap between two panels along points of the side (m = 1 right, -1 left). */
  sideGap: (m: number, pts: [number, number][], closed?: boolean) => void;
}

/** A smooth curve through points that never overshoots them. */
export function curve(l: Line): (x: number) => number {
  const n = l.length;
  const d = l.slice(1).map((p, i) => (p[1] - l[i]![1]) / (p[0] - l[i]![0]));
  const t = l.map((_, i) => (!i ? d[0]! : i === n - 1 ? d[n - 2]! : d[i - 1]! * d[i]! <= 0 ? 0 : (2 * d[i - 1]! * d[i]!) / (d[i - 1]! + d[i]!)));
  return (x) => {
    if (x <= l[0]![0]) return l[0]![1];
    if (x >= l[n - 1]![0]) return l[n - 1]![1];
    let i = 0;
    while (x > l[i + 1]![0]) i++;
    const h = l[i + 1]![0] - l[i]![0];
    const u = (x - l[i]![0]) / h;
    const v = 1 - u;
    return l[i]![1] * (1 + 2 * u) * v * v + t[i]! * h * u * v * v + l[i + 1]![1] * u * u * (3 - 2 * u) - t[i + 1]! * h * u * u * v;
  };
}
/** Sorted, without neighbours closer than `eps`, and gaps wider than `gap` filled. */
const grid = (v: number[], gap: number, eps = 0.004): number[] => {
  const all = [...v].sort((p, q) => p - q);
  const a: number[] = [];
  for (const x of all) if (!a.length || x - a.at(-1)! > eps) a.push(x);
  // The end is an edge that something else joins: it has to stay where it is.
  if (a.length > 1) a[a.length - 1] = all.at(-1)!;
  return a.flatMap((x, i) => {
    if (i + 1 >= a.length) return [x];
    const d = a[i + 1]! - x;
    const n = Math.max(1, Math.ceil(d / gap - 0.01));
    return Array.from({ length: n }, (_, k) => x + (d * k) / n);
  });
};
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (a: P3): P3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const by = <T,>(l: Level, a: T, b: T, c: T, d: T): T => [a, b, c, d][l]!;
/** What a lamp's cover becomes on cars too far away to look into it, and what lies behind it on the near ones. */
const FLAT = new Map<Stuff, Stuff>([[STUFF.clear, STUFF.lens], [STUFF.red, STUFF.stop], [STUFF.orange, STUFF.amber]]);
const BEHIND = new Map<Stuff, Stuff>([[STUFF.clear, STUFF.lens], [STUFF.red, { color: '#6d1013', rough: 0.2, metal: 0.4 }], [STUFF.orange, { color: '#c98a4a', rough: 0.2, metal: 0.6 }]]);
const DEEP = 0.05;

/** What one sees in a gap: never quite black. */
const SLIT: Stuff = { color: '#232426', rough: 0.9 };

/** A gap between panels: a dark line, and on the nearest cars the rounded edges of the sheet metal on both sides of it. */
export function gap(s: Shell, pts: P3[], ns: P3[], level: Level, stuff: Stuff = STUFF.paint): void {
  if (level < 2) return;
  const n = pts.length;
  const side = pts.map((_, i) => unit(cross(ns[i]!, sub(pts[Math.min(n - 1, i + 1)]!, pts[Math.max(0, i - 1)]!))));
  const at = (i: number, w: number, up: number): P3 => [0, 1, 2].map((k) => pts[i]![k]! + side[i]![k]! * w + ns[i]![k]! * up) as P3;
  const w = level > 2 ? 0.0014 : 0.0024;
  s.sheet(pts.map((_, i) => [at(i, w, 0.003), at(i, -w, 0.003)]), () => SLIT, undefined, { normals: ns.map((q) => [q, q]) });
  if (level < 3) return;
  const b = 0.004;
  const tilt = (i: number, d: number): P3 => unit([0, 1, 2].map((k) => ns[i]![k]! * 0.62 + side[i]![k]! * d) as P3);
  s.sheet(pts.map((_, i) => [at(i, w + b, 0.0006), at(i, w, 0.0031)]), () => stuff, undefined, { normals: ns.map((q, i) => [q, tilt(i, -0.78)]) });
  s.sheet(pts.map((_, i) => [at(i, -w, 0.0031), at(i, -w - b, 0.0006)]), () => stuff, undefined, { normals: ns.map((q, i) => [tilt(i, 0.78), q]) });
}

export function buildBody(spec: CarSpec, shape: Shape, level: Level): Body {
  const s = new Shell();
  const glass = new Shell();
  s.fine = glass.fine = level > 2;
  // Long vehicles get no finer mesh than cars, they are only longer.
  const big = Math.max(1, spec.length / 4.5);
  const full = level >= 2;
  const W = spec.width / 2;
  const end = spec.length / 2;
  const { front: F, rear: R } = shape;
  const Ef = end - F.bow - (F.bumper?.[2] ?? 0);
  const Er = end - R.bow - (R.bumper?.[2] ?? 0);
  const axles = [-spec.a, spec.b];
  const arch = spec.wheel + (shape.archGap ?? 0.055);
  const belt = curve(shape.belt);
  const inset = curve(shape.side);
  const ref = belt(0);

  const depth = (z: number) => Math.max(0, z < 0 ? z + Ef : Er - z);
  const plan = (z: number) => {
    const e = z < 0 ? F : R;
    const d = depth(z);
    const corner = d < e.r ? e.r - Math.sqrt(Math.max(0, e.r * e.r - (e.r - d) ** 2)) : 0;
    return W - corner - (d < e.taper[0] ? e.taper[1] * (1 - d / e.taper[0]) ** 2 : 0);
  };
  const out = (e: End, y: number) => {
    const b = e.bumper;
    if (!b) return 0;
    return b[2] * smooth(b[0] - 0.01, b[0] + 0.02, y) * (1 - smooth(b[1] - 0.026, b[1] + 0.008, y));
  };
  const lean = (e: End, y: number) => (e.rake ?? 0) * Math.max(0, y - (e.bumper?.[1] ?? shape.sill));
  const near = (z: number) => clamp(1 - depth(z) / 0.42, 0, 1);
  const x = (z: number, y: number) => {
    const e = z < 0 ? F : R;
    let v = plan(z) - inset(clamp((y - shape.sill) / (ref - shape.sill), 0, 1.2)) + out(e, y) * 0.45 * Math.sqrt(near(z));
    if (full && shape.crease) {
      const [c0, h, climb = 0] = shape.crease;
      const cy = c0 + climb * z;
      v += h * Math.exp(-(((y - cy) / (y < cy ? 0.11 : 0.014)) ** 2)) * smooth(0.15, 0.7, depth(z));
    }
    if (full && shape.flare) for (const a of axles) v += shape.flare * Math.exp(-((Math.max(0, Math.hypot(z - a, y - spec.wheel) - arch) / 0.075) ** 2));
    return v;
  };
  const zz = (z: number, y: number) => (z < 0 ? z - (out(F, y) - lean(F, y)) * near(z) : z + (out(R, y) - lean(R, y)) * near(z));
  const face = (e: End, E: number, px: number, y: number) => {
    const w = x(e === F ? -E : E, y);
    return E + e.bow * (1 - Math.min(1, (px / w) ** 2)) + out(e, y) - lean(e, y);
  };
  const zf = (px: number, y: number) => -face(F, Ef, px, y);
  const zr = (px: number, y: number) => face(R, Er, px, y);
  const low = (z: number) => {
    let y = shape.sill;
    for (const a of axles) if (Math.abs(z - a) < arch) y = Math.max(y, spec.wheel + Math.sqrt(arch * arch - (z - a) ** 2));
    return y;
  };
  const [g0, g1, g2, g3] = shape.glass;

  // ---- the lower body as one surface: side (v = height), shoulder (v = angle), lid (v = 0 at the edge .. 1 in the middle)
  const r = shape.round;
  const lid = (z: number, px: number, u: number) => {
    let y = belt(z) + (z < g0 ? shape.dome ?? 0.035 : lerp(shape.dome ?? 0.035, 0.035, smooth(g0, g0 + 0.3, z))) * (1 - u * u) * smooth(0, 0.35, depth(z));
    if (full && shape.folds && z < g0) y += shape.folds[1] * Math.exp(-(((px - shape.folds[0] - (z - g0) * (shape.folds[2] ?? 0.06)) / (shape.folds[3] ?? 0.055)) ** 2)) * smooth(0.03, 0.5, z + Ef) * smooth(g0 + 0.02, g0 - 0.25, z);
    return y;
  };
  const skin = (z: number, k: 0 | 1 | 2, v: number): P3 => {
    if (!k) return [x(z, v), v, zz(z, v)];
    const top = belt(z);
    const xe = x(z, top - r) - r;
    // The front edge of the lid is as bent as the face below it.
    const bow = (z < 0 ? -F.bow : R.bow) * near(z) ** 2;
    if (k === 1) return [xe + r * Math.cos(v), top - r + r * Math.sin(v), zz(z, top - r + r * Math.sin(v))];
    return [xe * (1 - v), lid(z, xe * (1 - v), 1 - v), zz(z, top) + bow * (1 - (1 - v) ** 2)];
  };
  const normal = (z: number, k: 0 | 1 | 2, v: number): P3 => {
    const e = 0.0025;
    const [za, zb] = [Math.max(-Ef, z - e), Math.min(Er, z + e)];
    const [va, vb] = k === 1 ? [Math.max(0, v - e * 8), Math.min(Math.PI / 2, v + e * 8)] : k ? [Math.max(0, v - e), Math.min(1, v + e)] : [v - e, v + e];
    return unit(cross(sub(skin(z, k, vb), skin(z, k, va)), sub(skin(zb, k, v), skin(za, k, v))));
  };

  const st: number[] = [];
  const nc = by(level, 2, 3, 5, 10);
  for (const [E, e, m] of [[Ef, F, -1], [Er, R, 1]] as const) {
    for (let i = 0; i <= nc; i++) st.push(m * (E - e.r * (1 - Math.cos((i / nc) * Math.PI * 0.5))));
    if (level) for (const w of e.wrap ?? []) st.push(m * (E - w[0]));
    if (level) st.push(m * (E - 0.42));
  }
  if (level) for (const b of shape.bands ?? []) st.push(b[0], b[1]);
  const gates = [shape.hole, shape.hole2].filter((q) => q !== undefined);
  if (full) for (const q of gates) st.push(q[0], q[1]);
  if (shape.bed) st.push(shape.bed[0], shape.bed[1]);
  if (full) for (const p of shape.belt) st.push(p[0]);
  let zs = grid(st.filter((z) => z >= -Ef && z <= Er), by(level, 1.4, 0.55, 0.34, 0.14) * big);
  for (const a of axles) {
    zs = zs.filter((z) => Math.abs(z - a) > arch + 0.012);
    const n = by(level, 3, 5, 10, 24);
    for (let i = 0; i <= n; i++) zs.push(a - arch * Math.cos((i / n) * Math.PI) * 0.99995);
    zs.push(a - arch - 0.003, a + arch + 0.003);
  }
  zs.sort((p, q) => p - q);

  const marks = [shape.sill, ref - r];
  if (level) {
    marks.push(shape.trim);
    if (full) marks.push(...shape.side.map(([h]) => lerp(shape.sill, ref, h)));
    for (const e of [F, R]) {
      if (e.bumper) marks.push(...(level > 2 ? [-0.01, 0, 0.01, 0.02].map((d) => e.bumper![0] + d) : [e.bumper[0], e.bumper[0] + 0.014]), ...(level > 2 ? [-0.026, -0.016, -0.007, 0, 0.008] : [-0.016, 0.008]).map((d) => e.bumper![1] + d));
      for (const w of e.wrap ?? []) marks.push(w[1], w[2]);
      for (const p of e.patches) marks.push(p[2], p[3]);
    }
    for (const b of shape.bands ?? []) marks.push(b[2], b[3]);
    if (shape.crease && level > 2) marks.push(...[-0.05, -0.02, 0, 0.007, 0.014, 0.024, 0.04].map((d) => shape.crease![0] + d));
    if (full) for (const q of gates) marks.push(q[2]);
  } else marks.push(lerp(shape.sill, ref, 0.55), ...(shape.trim - shape.sill > 0.055 ? [shape.trim] : []));
  const most = Math.max(...shape.belt.map((p) => p[1])) - r;
  marks.push(most);
  const ys = grid(marks.filter((y) => y >= shape.sill && y <= most), by(level, 0.9, 0.45, 0.26, 0.1) * Math.min(1.5, big), by(level, 0.05, 0.022, 0.012, 0.0055));
  const na = by(level, 1, 1, 2, 5);
  const nk = by(level, 1, 2, 3, 7);
  /** Right half of the section at z, from the sill over the shoulder to the middle: places on the surface. */
  /** Rows near a climbing crease climb with it, so that it stays sharp. */
  const climb = (z: number, Y: number) => (full && shape.crease?.[2] ? shape.crease[2] * z * Math.exp(-(((Y - shape.crease[0]) / 0.17) ** 2)) : 0);
  const section = (z: number, face_ = false): [0 | 1 | 2, number][] => {
    const top = belt(z);
    const lo = face_ ? shape.sill : low(z);
    return [
      ...ys.map((Y): [0, number] => [0, clamp(Y + climb(z, Y), Math.min(lo, top - r), top - r)]),
      ...Array.from({ length: na }, (_, i): [1, number] => [1, ((i + 1) / na) * Math.PI * 0.5]),
      ...Array.from({ length: nk }, (_, i): [2, number] => [2, (i + 1) / nk]),
    ];
  };
  const cells = ys.length - 1;
  const inHole = (m: number, z: number, y: number) => full && m > 0 && gates.some((q) => z > q[0] && z < q[1] && y > q[2]);
  const places = zs.map((z) => section(z));
  const secs = zs.map((z, i) => places[i]!.map(([k, v]) => skin(z, k, v)));
  const nors = zs.map((z, i) => places[i]!.map(([k, v]) => normal(z, k, v)));
  const cover = (q: Stuff) => (q.light === 'lens' && full ? glass : s);
  const seenAs = (q: Stuff) => (full ? q : q === STUFF.clear && shape.housing ? shape.housing : FLAT.get(q) ?? q);
  const behind = (q: Stuff) => (q === STUFF.clear && shape.housing ? shape.housing : BEHIND.get(q) ?? null);
  const total = secs[0]!.length - 1;
  for (const m of [1, -1]) {
    const mirror = (l: P3[][]) => l.map((row) => {
      const q = row.map(([px, y, z]): P3 => [px * m, y, z]);
      return m > 0 ? q : q.reverse();
    });
    const pick = (i: number, k: number): Stuff | null => {
      const j = m > 0 ? k : total - 1 - k;
      const z = (zs[i]! + zs[i + 1]!) / 2;
      const lamp = (y: number) => {
        if (level) for (const [e, d] of [[F, z + Ef], [R, Er - z]] as const) for (const w of e.wrap ?? []) if (d < w[0] && y > w[1] && y < w[2]) return seenAs(w[3]);
        return null;
      };
      if (j >= cells + na) {
        if (z > g0 + 0.12 && z < g3 - 0.06) return null;
        return shape.bed && z > shape.bed[0] && z < shape.bed[1] ? null : (z < g0 && shape.lid) || STUFF.paint;
      }
      const y = (secs[i]![j]![1] + secs[i]![j + 1]![1] + secs[i + 1]![j]![1] + secs[i + 1]![j + 1]![1]) / 4;
      if (inHole(m, z, y)) return null;
      if (j >= cells) return lamp(y) ?? STUFF.paint;
      const l = lamp(y);
      if (l) return l;
      if (level) for (const b of shape.bands ?? []) if (z > b[0] && z < b[1] && y > b[2] && y < b[3]) return b[4];
      return y < shape.trim ? STUFF.black : STUFF.paint;
    };
    s.sheet(mirror(secs), pick, cover, {
      normals: mirror(nors),
      ...(full ? { back: (i: number, k: number) => (zs[i]! > g0 - 0.1 && zs[i]! < g3 && (m > 0 ? k : total - 1 - k) < cells ? DOOR : null) } : {}),
    });
    if (full)
      s.sheet(mirror(secs.map((row, i) => row.map((p, j): P3 => [0, 1, 2].map((q) => p[q]! - nors[i]![j]![q]! * DEEP) as P3))), (i, k) => {
        const q = pick(i, k);
        return q?.light === 'lens' ? behind(q) : null;
      }, undefined, { normals: mirror(nors) });
  }
  // Front and rear, down to the lower lip.
  for (const [e, E, sign] of [[F, Ef, -1], [R, Er, 1]] as const) {
    const edge = section(sign * E, true).slice(0, ys.length + na).map(([k, v]) => skin(sign * E, k, v));
    const widest = Math.max(...edge.map((p) => p[0]));
    const cols = grid([0, widest, ...(level ? e.patches.flatMap((p) => [p[0], p[1]]) : [])], by(level, 0.6, 0.5, 0.25, 0.095) * big).reverse();
    const xs = [...cols, ...cols.slice(0, -1).reverse().map((v) => -v)];
    const depthAt = (px: number, y: number, w: number) => E + e.bow * (1 - (px / w) ** 2) + out(e, y) - lean(e, y);
    const rows = edge.map(([w, y]) => xs.map((c): P3 => {
      const px = clamp(c, -w, w);
      return [px, y, sign * depthAt(px, y, w)];
    }));
    const slope = edge.map(([w, y]) => xs.map((c): P3 => {
      const px = clamp(c, -w, w);
      const q = 0.003;
      return unit([(2 * e.bow * px) / (w * w), -(depthAt(px, y + q, w) - depthAt(px, y - q, w)) / (2 * q), sign]);
    }));
    if (sign > 0) rows.reverse(), slope.reverse();
    const pick = (i: number, j: number): Stuff => {
      const px = Math.abs((xs[j]! + xs[j + 1]!) / 2);
      const y = (rows[i]![0]![1] + rows[i + 1]![0]![1]) / 2;
      if (level) for (let k = e.patches.length - 1; k >= 0; k--) {
        const p = e.patches[k]!;
        if (px > p[0] && px < p[1] && y > p[2] && y < p[3]) return seenAs(p[4]);
      }
      return y < shape.trim ? STUFF.black : STUFF.paint;
    };
    // Grilles are open on the nearest cars: `GRILLE` leaves a hole, bars and radiator stand behind it.
    s.sheet(rows, (i, j) => {
      const q = pick(i, j);
      return q === GRILLE ? (full ? null : STUFF.black) : q === HOLE ? (full ? null : STUFF.paint) : q;
    }, cover, { normals: slope });
    if (full)
      s.sheet(rows.map((row, i) => row.map((p, j): P3 => [p[0], p[1], p[2] - slope[i]![j]![2] * DEEP * (pick(Math.min(i, rows.length - 2), Math.min(j, xs.length - 2)) === GRILLE ? 1.4 : 1)])), (i, j) => {
        const q = pick(i, j);
        return q === GRILLE ? STUFF.dark : q.light === 'lens' ? behind(q) : null;
      }, undefined, { normals: slope });
  }
  if (full) {
    // Engine bay and boot are closed boxes, so that nobody looks through a lamp and out behind.
    const roof = belt(-Ef + 0.14) - 0.07;
    s.box(0, (shape.sill + roof) / 2, (-Ef + g0) / 2 + 0.06, plan(-Ef + 0.13) * 2 - 0.2, roof - shape.sill, g0 + Ef - 0.16, STUFF.dark);
    if (!shape.bed) s.box(0, (shape.sill + belt(Er)) / 2 - 0.02, Er - 0.16 - lean(R, belt(Er)), plan(Er - 0.1) * 2 - 0.3, belt(Er) - shape.sill - 0.26, 0.12, STUFF.dark);
  }
  // Underneath: closed between the wheels, so that no light falls through onto the road.
  s.box(0, shape.sill + 0.055, 0, spec.track - 0.3, 0.09, spec.length - 0.36, STUFF.dark);
  const holes = [-Ef + 0.06, -spec.a - arch, -spec.a + arch, spec.b - arch, spec.b + arch, Er - 0.06];
  for (let i = 0; i < 6; i += 2) s.box(0, shape.sill + 0.04, (holes[i]! + holes[i + 1]!) / 2, spec.width - 0.16 - (i ? 0 : F.r * 2) - (i > 3 ? R.r * 2 : 0), 0.02, holes[i + 1]! - holes[i]!, STUFF.dark);
  if (level > 2) {
    // What hangs there: axle, suspension arms, exhaust pipe.
    s.rod(0, spec.wheel, spec.b, 0.045, spec.track - 0.2, 'x', STUFF.steel, 10);
    for (const m of [1, -1]) s.pipe([[m * (spec.track / 2 - 0.12), spec.wheel, -spec.a], [m * 0.3, spec.wheel - 0.04, -spec.a + 0.12]], 0.025, STUFF.steel, 6);
    s.pipe([[0.12, shape.sill - 0.03, -spec.a + 0.4], [0.12, shape.sill - 0.03, spec.b - 0.5], [-0.3, shape.sill - 0.02, spec.b + 0.4]], 0.03, STUFF.steel, 7);
  }
  // From afar stripes and black bumpers are plain boxes.
  if (!level) {
    for (const b of shape.bands ?? []) if (b[3] - b[2] > 0.045) s.box(0, (b[2] + b[3]) / 2, (b[0] + b[1]) / 2, x(0, b[2]) * 2 + 0.012, b[3] - b[2], b[1] - b[0], b[4]);
    for (const [e, z] of [[F, -end + 0.1], [R, end - 0.1]] as const) {
      const p = e.patches.find((q) => q[1] >= 0.9 && q[4] === STUFF.black);
      if (p) s.box(0, (p[2] + p[3]) / 2, z, (W - e.r * 0.45) * 2, p[3] - p[2], 0.2, STUFF.black);
    }
  }

  // ---- wheel arches: lip and housing
  if (level)
    for (const a of axles)
      for (const m of [1, -1]) {
        const n = by(level, 0, 5, 10, 22);
        const lip: P3[][] = [];
        const tub: P3[][] = [];
        for (let i = -1; i <= n + 1; i++) {
          const t = clamp(i / n, 0, 1) * Math.PI;
          const ring = (q: number): [number, number] => [a - Math.cos(t) * q, i < 0 || i > n ? shape.sill + 0.015 : Math.max(shape.sill + 0.015, spec.wheel + Math.sin(t) * q)];
          const p = (q: number, o: number): P3 => {
            const [z, y] = ring(q);
            return [m * (x(a - Math.cos(t) * (q + 0.004), Math.min(y, belt(z) - r)) + o), y, z];
          };
          const wide = shape.arch ? 0.062 : 0.02;
          const row: P3[] = [p(arch, -0.09), p(arch - 0.004, -0.006), p(arch, 0.007), p(arch + 0.008, 0.012), ...(shape.arch ? [p(arch + wide - 0.012, 0.012)] : []), p(arch + wide, 0.0015)];
          lip.push(m > 0 ? row : row.reverse());
          const [z, y] = ring(arch + 0.01);
          // Over to the middle, where it meets the one of the other side: nothing shines through.
          const inner: P3[] = [[0, y, z], [m * (W - 0.05), y, z]];
          tub.push(m > 0 ? inner : inner.reverse());
        }
        if (full) s.sheet(lip, () => shape.arch ?? STUFF.paint);
        s.sheet(tub, () => STUFF.dark, undefined, full ? { back: () => INSIDE } : {});
      }

  // ---- roof, pillars and windows
  const mid = (g1 + g2) / 2;
  const long = (g2 - g1) / 2;
  const T = shape.top;
  const eaveY = (z: number) => shape.roof - T.crown - T.r - (shape.arc?.[z < mid ? 0 : 1] ?? 0.045) * ((z - mid) / long) ** 2;
  const eaveX = (z: number) => T.x - 0.02 * ((z - mid) / long) ** 4;
  const roofY = (z: number) => eaveY(z) + T.r + T.crown;
  const footX = (z: number) => x(z, belt(z) - r) - r - 0.008;
  const nr = by(level, 1, 1, 2, 5);
  const nu = by(level, 1, 2, 3, 7);
  /** Right half of the roof's section: from the top of the side window to the middle. */
  const roofRow = (z: number): P3[] => {
    const X = eaveX(z);
    const Y = eaveY(z);
    const row: P3[] = [];
    for (let i = 1; i <= nr; i++) {
      const a = (i / nr) * Math.PI * 0.5;
      row.push([X - T.r + T.r * Math.cos(a), Y + T.r * Math.sin(a), z]);
    }
    for (let i = 1; i <= nu; i++) {
      const u = 1 - i / nu;
      row.push([(X - T.r) * u, Y + T.r + T.crown * (1 - u * u), z]);
    }
    return row;
  };
  // Upper edge of the glass and of its rubber.
  const r0 = shape.rail ?? 0.87;
  const r1 = r0 + 0.035;
  const ts = by(level, [0, 0.9, 1], [0, 0.05, r0 + 0.02, 1], [0, 0.045, 0.45, r0, r1, 1], [0, 0.02, 0.045, 0.2, 0.4, 0.6, 0.75, r0, r0 + 0.02, r1, (r1 + 1) / 2, 1]);
  const bulge = shape.bulge ?? 0.02;
  const film = (full && shape.tint) || STUFF.glass;
  const pane = (q: Stuff) => ((q === STUFF.glass || q === film) && full ? glass : s);
  const [postF, postR] = shape.posts ?? [STUFF.paint, STUFF.paint];
  for (const m of [1, -1]) {
    const panes = m > 0 ? shape.windowsR ?? shape.windows : shape.windows;
    type Col = { b: number; t: number };
    const cols: Col[] = [{ b: g0, t: g1 }];
    const kinds: ('cam' | 'cerceve' | 'direk' | 'on' | 'arka')[] = [];
    const rim = shape.pillar === 'paint' ? 0.024 : 0.012;
    panes.forEach((p, i) => {
      const last = i === panes.length - 1;
      kinds.push(i ? 'direk' : 'on');
      cols.push({ b: p[0], t: p[1] });
      if (level) kinds.push('cerceve'), cols.push({ b: p[0] + rim, t: p[1] + rim });
      const cut = by(level, 1, 1, Math.max(1, Math.round((p[2] - p[0]) / 0.6)), Math.max(1, Math.round((p[2] - p[0]) / 0.2)));
      for (let k = 1; k <= cut; k++) {
        const e = level ? rim : 0;
        kinds.push('cam');
        cols.push({ b: lerp(p[0] + e, p[2] - e, k / cut), t: lerp(p[1] + e, p[3] - e, k / cut) });
      }
      if (level) kinds.push('cerceve'), cols.push({ b: p[2], t: p[3] });
      if (last) kinds.push('arka'), cols.push({ b: g3, t: g2 });
    });
    if (!panes.length) kinds.push('arka'), cols.push({ b: g3, t: g2 });
    const rows = cols.map(({ b, t }) => {
      const bx = footX(b);
      const y0 = belt(b) - 0.004;
      const row = ts.map((v): P3 => [lerp(bx, eaveX(t), v) + bulge * Math.sin(v * Math.PI), lerp(y0, eaveY(t), v), lerp(b, t, v)]);
      row.push(...roofRow(t));
      const q = row.map(([px, y, z]): P3 => [px * m, y, z]);
      return m > 0 ? q : q.reverse();
    });
    const count = rows[0]!.length - 1;
    s.sheet(rows, (i, k) => {
      const j = m > 0 ? k : count - 1 - k;
      if (j >= ts.length - 1) return STUFF.paint;
      const zm = (cols[i]!.b + cols[i + 1]!.b) / 2;
      const v = (ts[j]! + ts[j + 1]!) / 2;
      if (inHole(m, zm, 9) && v < r1) return null;
      const kind = kinds[i]!;
      if (v > (level > 1 ? r1 : 0.9)) return STUFF.paint;
      if (kind === 'on' || kind === 'arka') return v < 0.045 && level && !(kind === 'arka' && (shape.back === HOLE || shape.flush)) ? STUFF.seal : kind === 'on' ? postF : postR;
      if (kind === 'direk') return shape.pillar === 'paint' ? STUFF.paint : STUFF.gloss;
      if (kind === 'cerceve' || (level && (v < 0.045 || v > r0))) return STUFF.seal;
      return film;
    }, pane, full ? { back: (_, __, q) => (q === STUFF.glass || q === film ? null : q === STUFF.seal || q === STUFF.gloss ? INSIDE : STUFF.lining) } : {});
  }
  // Windscreen and rear window hang between the edges of roof and body.
  for (const sign of [-1, 1]) {
    const [zb, zt] = sign < 0 ? [g0, g1] : [g3, g2];
    const half: P3[] = [[eaveX(zt), eaveY(zt), zt], ...roofRow(zt)];
    const tops = [...half, ...half.slice(0, -1).reverse().map(([px, y, z]): P3 => [-px, y, z])];
    const vs = by(level, [0, 1], [0, 0.06, 0.93, 1], [0, 0.05, 0.25, 0.5, 0.75, 0.94, 1], [0, 0.03, 0.05, 0.15, 0.3, 0.45, 0.6, 0.75, 0.86, 0.94, 0.97, 1]);
    const bx = footX(zb);
    const rows = vs.map((v) => tops.map(([px, y, z]): P3 => {
      const u = px / tops[0]![0];
      const b = shape.bend[sign < 0 ? 0 : 1];
      return [lerp(u * bx, px, v) + bulge * Math.sin(v * Math.PI) * u, lerp(lid(zb, 1, Math.abs(u)) - 0.004, y, v), lerp(zb, z, v) + sign * b * (1 - u * u) * (1 - v * 0.8)];
    }));
    if (sign > 0) rows.reverse();
    const pick = (i: number, j: number): Stuff | null => {
      const v = (vs[sign < 0 ? i : vs.length - 2 - i]! + vs[(sign < 0 ? i : vs.length - 2 - i) + 1]!) / 2;
      if (j < nr || j >= tops.length - 1 - nr) return sign < 0 ? postF : shape.posts?.[2] ?? postR;
      if (level && (v < 0.05 || v > 0.94) && !(sign > 0 && shape.back === HOLE)) return STUFF.seal;
      if (sign > 0 && shape.back === HOLE) return full ? null : STUFF.paint;
      return sign > 0 ? shape.back ?? film : STUFF.glass;
    };
    s.sheet(rows, pick, pane, full ? { back: (_, __, q) => (q === STUFF.glass || q === film ? null : q === STUFF.seal ? INSIDE : STUFF.lining) } : {});
  }
  const wall = (z: number, y: number) => {
    const top = belt(z);
    if (y <= top - r) return x(z, y);
    const v = clamp((y - top) / (eaveY(z) - top), 0, 1);
    return lerp(footX(z), eaveX(z), v) + bulge * Math.sin(v * Math.PI);
  };

  // ---- gaps between the panels, handles, fuel flap
  const sideGap = (m: number, pts: [number, number][], closed = false) => {
    const all = closed ? [...pts, pts[0]!] : pts;
    const place = (z: number, y: number): [P3, P3] => {
      if (y > belt(z) + 0.004) {
        const n = unit([1, -(wall(z, y + 0.01) - wall(z, y - 0.01)) / 0.02, 0]);
        return [[wall(z, y) * m, y, z], [n[0] * m, n[1], n[2]]];
      }
      const top = belt(z) - r;
      const [k, v]: [0 | 1, number] = y <= top ? [0, y] : [1, Math.asin(clamp((y - top) / r, 0, 1))];
      const [p, n] = [skin(z, k, v), normal(z, k, v)];
      return [[p[0] * m, p[1], p[2]], [n[0] * m, n[1], n[2]]];
    };
    const on = all.map(([z, y]) => place(z, y));
    gap(s, on.map((o) => o[0]), on.map((o) => o[1]), level);
  };
  if (full) {
    const ring = arch + (shape.arch ? 0.066 : 0.034);
    const base = shape.sill + 0.075;
    /** Keeps a door's edge out of the wheel arch: it follows the arch towards the door's middle. */
    const slide = (z: number, y: number, to: number) => {
      for (const a of axles) {
        const h = Math.sqrt(Math.max(0, ring * ring - (y - spec.wheel) ** 2));
        if (Math.abs(z - a) < h) return a + to * h;
      }
      return z;
    };
    for (const m of [1, -1])
      for (const [za, zb] of shape.doors) {
        if (m > 0 && shape.hole && zb > shape.hole[0] && za < shape.hole[1]) continue;
        const c = 0.05;
        const n = level > 2 ? 26 : 10;
        const down = (z: number, to: number) => Array.from({ length: n + 1 }, (_, i): [number, number] => {
          const y = lerp(belt(z) - 0.004, base + c, i / n);
          return [slide(z, y, to), y];
        });
        const [p, q] = [down(za, 1), down(zb, -1)];
        const [a, b] = [p.at(-1)![0], q.at(-1)![0]];
        const round = (z: number, d: number, i: number): [number, number] => [z + d * c * (1 - Math.cos((i / 4) * Math.PI * 0.5)), base + c * (1 - Math.sin((i / 4) * Math.PI * 0.5))];
        sideGap(m, [
          ...p, ...[1, 2, 3, 4].map((i) => round(a, 1, i)),
          ...Array.from({ length: 9 }, (_, i): [number, number] => [lerp(a + c, b - c, (i + 1) / 10), base]),
          ...[4, 3, 2, 1].map((i) => round(b, -1, i)), ...q.reverse(),
        ]);
      }
    if (shape.fuel) {
      const [z, y] = shape.fuel;
      sideGap(1, Array.from({ length: 20 }, (_, i): [number, number] => {
        const [c, q] = [Math.cos((i / 20) * Math.PI * 2), Math.sin((i / 20) * Math.PI * 2)];
        return [z + Math.sign(c) * Math.abs(c) ** 0.6 * 0.078, y + Math.sign(q) * Math.abs(q) ** 0.6 * 0.078];
      }), true);
    }
    for (const m of [1, -1]) {
      for (const h of shape.handles) {
        if (m > 0 && shape.hole && h.z > shape.hole[0] && h.z < shape.hole[1]) continue;
        const X = x(h.z, h.y);
        s.ball(m * (X - 0.004), h.y - 0.004, h.z, 0.007, 0.03, 0.075, h.stuff === STUFF.paint ? CUP : STUFF.dark, level > 2 ? 12 : 6);
        if (h.stuff === STUFF.paint) {
          // A grip that stands well off the door, thicker in the middle, with its shade on the sheet metal below.
          const rows = [-0.098, -0.09, -0.06, 0, 0.06, 0.09, 0.098].map((d, i) => {
            const [o, t] = [[0.006, 0.008], [0.024, 0.014], [0.036, 0.0175], [0.04, 0.0185], [0.036, 0.0175], [0.024, 0.014], [0.006, 0.008]][i]!;
            const row = [[-1, 0.2], [-0.8, 0.8], [0, 1], [0.8, 0.8], [1, 0.2]].map(([a, k]): P3 => [m * (X + o! * k! + 0.001), h.y + 0.006 + a! * t!, h.z + d]);
            return m > 0 ? row : row.reverse();
          });
          s.sheet(rows, () => STUFF.paint);
          s.ball(m * (X - 0.0045), h.y - 0.017, h.z, 0.0065, 0.011, 0.088, UNDER, level > 2 ? 12 : 6);
        } else s.box(m * (X + 0.022), h.y + 0.004, h.z, 0.018, 0.024, 0.18, h.stuff, { round: 0.008 });
        if (h.stuff !== STUFF.paint) for (const d of [-0.074, 0.074]) s.box(m * (X + 0.009), h.y + 0.004, h.z + d, 0.022, 0.02, 0.026, h.stuff, level > 2 ? { round: 0.006 } : {});
        // One lock, at the driver's door.
        if (level > 2 && m < 0 && h === shape.handles[0]) s.rod(m * (X + 0.002), h.y + 0.002, h.z + 0.118, 0.009, 0.006, 'x', STUFF.chrome, 10);
      }
      const top = (z: number, px: number): [P3, P3] => {
        const xe = x(z, belt(z) - r) - r;
        const v = clamp(1 - px / xe, 0, 1);
        const [p, q] = [skin(z, 2, v), normal(z, 2, v)];
        return [[p[0] * m, p[1], p[2]], [q[0] * m, q[1], q[2]]];
      };
      const long_ = (za: number, zb: number, d: number) => {
        const l = Array.from({ length: level > 2 ? 20 : 8 }, (_, i, ) => {
          const z = lerp(za, zb, i / (level > 2 ? 19 : 7));
          return top(z, x(z, belt(z) - r) - r - d);
        });
        gap(s, l.map((q) => q[0]), l.map((q) => q[1]), level);
      };
      if (shape.bonnet) long_(-Ef + 0.06, g0 + 0.02, 0.012);
      if (shape.boot === 'bagaj') long_(g3 + 0.05, Er - 0.01, 0.015);
      if (shape.boot) {
        const lx = shape.bootX ?? x(Er, 0.6) - 0.05;
        const y0 = (R.bumper?.[1] ?? shape.sill + 0.2) + 0.03;
        const y1 = belt(Er) - 0.02;
        const pts = Array.from({ length: 10 }, (_, i): P3 => {
          const y = lerp(y0, y1, i / 9);
          return [m * lx, y, zr(lx, y)];
        });
        gap(s, pts, pts.map(() => [0, 0, 1]), level);
      }
      // Drip rail between roof and side.
      if (level > 2) {
        const l = Array.from({ length: 24 }, (_, i): P3 => {
          const z = lerp(g1 + 0.02, g2 - 0.02, i / 23);
          return [m * (eaveX(z) - T.r * 0.62), eaveY(z) + T.r * 0.79, z];
        });
        gap(s, l, l.map((): P3 => unit([m * 0.62, 0.79, 0])), level);
      }
    }
    if (shape.bonnet) {
      // Front edge of the bonnet.
      const y = belt(-Ef) - 0.012;
      const w = x(-Ef, Math.min(y, belt(-Ef) - r)) - 0.03;
      const pts = Array.from({ length: 13 }, (_, i): P3 => [lerp(-w, w, i / 12), y, zf(lerp(-w, w, i / 12), y)]);
      gap(s, pts, pts.map(() => [0, 0.2, -1]), level);
    }
    if (shape.boot) {
      const y = (R.bumper?.[1] ?? shape.sill + 0.2) + 0.03;
      const lx = shape.bootX ?? x(Er, 0.6) - 0.05;
      const pts = Array.from({ length: 13 }, (_, i): P3 => [lerp(-lx, lx, i / 12), y, zr(lerp(-lx, lx, i / 12), y)]);
      gap(s, pts, pts.map(() => [0, 0, 1]), level);
    }
  }
  const round = (sign: -1 | 1, q: number, y: number): [P3, P3] => {
    const [e, E] = sign < 0 ? [F, Ef] : [R, Er];
    const at = (u: number, v: number): P3 => {
      const w = x(sign * E, v);
      if (u <= w) return [u, v, sign * face(e, E, u, v)];
      const over = u - w;
      const d = over < e.r * 1.5708 ? e.r * (1 - Math.cos(over / e.r)) : e.r + over - e.r * 1.5708;
      const z = sign * (E - d);
      return [x(z, v), v, zz(z, v)];
    };
    const h = 0.004;
    const n = unit(cross(sub(at(q, y + h), at(q, y - h)), sub(at(q + h, y), at(Math.max(0, q - h), y))));
    return [at(q, y), sign < 0 ? n : [-n[0], -n[1], -n[2]]];
  };
  return { s, glass, level, spec, shape, x, belt, zf, zr, roofY, wall, sideGap, round };
}

const UNDER: Stuff = { color: '#5d5f61', paint: true, rough: 0.7 };
const CUP: Stuff = { color: '#8f9193', paint: true, rough: 0.4 };
/** Marks where doors of their own close the rear: open on near cars, painted on the others. */
export const HOLE: Stuff = { color: '#ffffff', paint: true };
/** Marks a patch as an open grille. */
export const GRILLE: Stuff = { color: '#0a0b0c', rough: 0.8 };
const DOOR: Stuff = { color: '#33363a', rough: 0.9, light: 'oda' };
const INSIDE: Stuff = { color: '#26282b', rough: 0.8, light: 'kapali' };
export const MIRROR: Stuff = { color: '#cfd8dc', rough: 0.02, metal: 1 };

/** Mirror on its arm in front of the first side window. */
export function mirrors(b: Body, z: number, o: { w?: number; h?: number; stuff?: Stuff; y?: number; arm?: number } = {}): void {
  if (!b.level) return;
  const { w = 0.18, h = 0.13, stuff = STUFF.paint, arm = 0.05 } = o;
  const y = o.y ?? b.belt(z) + h * 0.5 + 0.02;
  for (const m of [1, -1]) {
    const x = b.x(z, b.belt(z) - b.shape.round) - 0.03;
    const X = m * (x + arm + w / 2);
    b.s.box(m * (x + arm * 0.6), y - h * 0.32, z, arm + 0.1, 0.035, 0.07, STUFF.black, b.level > 2 ? { round: 0.014 } : {});
    if (b.level > 2) {
      // Shell: round towards the wind, a black rim, the glass set back in it, an indicator strip.
      b.s.ball(X, y, z - 0.012, w * 0.54, h * 0.6, 0.075, stuff, 16);
      b.s.box(X, y - h * 0.03, z + 0.045, w * 0.94, h * 0.9, 0.05, STUFF.black, { round: 0.022 });
      b.s.box(X, y - h * 0.03, z + 0.0705, w * 0.84, h * 0.76, 0.004, MIRROR);
      continue;
    }
    b.s.box(X, y, z, w, h, 0.1, stuff, b.level > 1 ? { round: 0.035 } : {});
    if (b.level > 1) b.s.box(X, y, z + 0.051, w * 0.84, h * 0.76, 0.006, MIRROR);
  }
}
/** A seat: cushion, back, side rolls, seams and headrest. */
export function seat(s: Shell, x: number, y: number, z: number, o: { w?: number; back?: number; stuff?: Stuff; head?: boolean; plain?: boolean; seams?: Stuff } = {}): void {
  const { w = 0.48, back = 0.6, stuff = STUFF.cloth, head = true, plain = false } = o;
  if (plain) {
    s.prism([[z - 0.26, y - 0.04], [z - 0.28, y - 0.14], [z + 0.22, y - 0.17], [z + 0.24, y - 0.05]], x - w / 2, x + w / 2, stuff);
    s.prism([[z + 0.17, y - 0.12], [z + 0.29, y - 0.14], [z + 0.42, y + back], [z + 0.36, y + back + 0.03], [z + 0.31, y + back - 0.02]], x - w / 2, x + w / 2, stuff);
    return;
  }
  s.box(x, y - 0.1, z - 0.02, w, 0.16, 0.52, stuff, { round: 0.055 });
  s.box(x, y + back / 2 - 0.1, z + 0.27, w - 0.02, back + 0.02, 0.14, stuff, { round: 0.055, rx: 0.22 });
  if (o.seams) {
    for (const m of [1, -1]) {
      s.box(x + m * (w / 2 - 0.045), y - 0.07, z - 0.02, 0.1, 0.15, 0.5, stuff, { round: 0.045 });
      s.box(x + m * (w / 2 - 0.05), y + back / 2 - 0.12, z + 0.225, 0.1, back - 0.08, 0.14, stuff, { round: 0.045, rx: 0.22 });
      s.box(x + m * (w / 2 - 0.1), y - 0.018, z - 0.03, 0.004, 0.003, 0.42, o.seams);
    }
    for (const d of [-0.12, 0.02, 0.14]) s.box(x, y - 0.019, z + d - 0.03, w - 0.21, 0.004, 0.006, o.seams);
    for (const m of [1, -1]) s.pipe([[x + m * 0.06, y + back - 0.12, z + 0.33], [x + m * 0.06, y + back, z + 0.36]], 0.006, STUFF.chrome, 5);
  }
  if (head) s.box(x, y + back - 0.02, z + 0.37, 0.25, 0.17, 0.09, stuff, { round: 0.04, rx: 0.15 });
}
export function steeringWheel(s: Shell, x: number, y: number, z: number, r: number, tilt: number, stuff: Stuff = STUFF.black, detail = 20): void {
  s.motion = { do: 'direksiyon', at: [x, y, z], tilt };
  const m = new THREE.Matrix4().makeRotationX(tilt).setPosition(x, y, z);
  s.add(new THREE.TorusGeometry(r, 0.0145, detail > 24 ? 10 : 6, detail), stuff, m);
  const P = (a: number, q: number, d = 0): P3 => {
    const px = Math.sin(a) * q;
    const py = Math.cos(a) * q;
    return [x + px, y + py * Math.cos(tilt) - d * Math.sin(tilt), z + py * Math.sin(tilt) + d * Math.cos(tilt)];
  };
  for (const a of [Math.PI / 2 + 0.15, -Math.PI / 2 - 0.15, Math.PI]) s.pipe([P(a, 0.03, -0.01), P(a, r)], 0.012, stuff, detail > 24 ? 7 : 4);
  s.add(new THREE.SphereGeometry(1, detail > 24 ? 18 : 8, detail > 24 ? 10 : 6).scale(r * 0.34, r * 0.3, 0.032), stuff, m);
  s.motion = null;
}
