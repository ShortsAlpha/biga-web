import type { V3 } from './kemik';
import { Net, PART, type Piece } from './sekil';

/** Birds: a body with neck, two legs, folded wings that lie on it and spread ones that take their place in the air. */
export type Kanatli = 'guvercin' | 'marti' | 'serce' | 'karga' | 'tavuk' | 'horoz';
export const K = { body: 0, neck: 1, head: 2, wing: 3, legs: 7, tail: 9, fold: 10 } as const;
export const KBONES = 12;
export const KTEXELS = KBONES * 3;

export interface Bird {
  /** Joints of the standing bird, metres; right side. */
  body: V3; neck: V3; head: V3; shoulder: V3; wrist: V3; hip: V3; tail: V3;
  high: number;
  nose: V3;
  skull: readonly [number, number, number, number];
  /** Beats per second, how far the wings go, and the pace on foot. */
  beat: number; wide: number; walk: number; hop: boolean;
  nets: () => Generator<Net>;
}
const ball = (p: V3, r: number, bone: number, o: Partial<Piece> = {}): Piece => ({ a: p, b: p, ra: r, rb: r, bone, ...o });
const limb = (a: V3, b: V3, ra: number, rb: number, bone: number, o: Partial<Piece> = {}): Piece => ({ a, b, ra, rb, bone, ...o });

interface Form {
  /** Everything against this length: beak to tail of the resting bird. */
  l: number;
  y: number;
  plump: number; neck: number; neckThick: number; head: number;
  beak: [length: number, thick: number, hook: number];
  leg: number; toe: number; legThick: number;
  tail: [length: number, width: number, rise: number];
  span: number; chord: number; pointed: number;
  tilt: number;
  beat: number; wide: number; walk: number; hop: boolean;
}
const FORMS: Record<Kanatli, Form> = {
  guvercin: { l: 0.33, y: 0.125, plump: 1, neck: 0.062, neckThick: 0.62, head: 0.0215, beak: [0.02, 0.0042, 0.25], leg: 0.055, toe: 0.026, legThick: 0.0026, tail: [0.115, 0.05, -0.1], span: 0.31, chord: 0.125, pointed: 0.75, tilt: 0.42, beat: 7, wide: 1.15, walk: 0.28, hop: false },
  marti: { l: 0.58, y: 0.185, plump: 0.8, neck: 0.088, neckThick: 0.56, head: 0.033, beak: [0.052, 0.0085, 0.5], leg: 0.09, toe: 0.045, legThick: 0.0042, tail: [0.15, 0.085, 0.02], span: 0.62, chord: 0.2, pointed: 1, tilt: 0.12, beat: 2.7, wide: 0.7, walk: 0.35, hop: false },
  serce: { l: 0.15, y: 0.052, plump: 1.18, neck: 0.017, neckThick: 0.95, head: 0.0155, beak: [0.0105, 0.0046, 0.1], leg: 0.02, toe: 0.013, legThick: 0.0011, tail: [0.056, 0.018, 0.12], span: 0.115, chord: 0.056, pointed: 0.45, tilt: 0.5, beat: 13, wide: 1.2, walk: 0.35, hop: true },
  karga: { l: 0.47, y: 0.185, plump: 0.95, neck: 0.07, neckThick: 0.72, head: 0.0325, beak: [0.05, 0.0105, 0.35], leg: 0.085, toe: 0.045, legThick: 0.0042, tail: [0.18, 0.06, -0.05], span: 0.47, chord: 0.19, pointed: 0.2, tilt: 0.35, beat: 4, wide: 0.9, walk: 0.4, hop: false },
  tavuk: { l: 0.4, y: 0.205, plump: 1.42, neck: 0.12, neckThick: 0.44, head: 0.0235, beak: [0.019, 0.0062, 0.35], leg: 0.105, toe: 0.045, legThick: 0.0052, tail: [0.13, 0.05, 0.9], span: 0.26, chord: 0.16, pointed: 0, tilt: 0.02, beat: 8, wide: 1, walk: 0.35, hop: false },
  horoz: { l: 0.45, y: 0.262, plump: 1.25, neck: 0.165, neckThick: 0.46, head: 0.0265, beak: [0.022, 0.007, 0.4], leg: 0.145, toe: 0.055, legThick: 0.0066, tail: [0.2, 0.05, 1.05], span: 0.3, chord: 0.17, pointed: 0, tilt: 0.12, beat: 8, wide: 1, walk: 0.35, hop: false },
};

function make(kind: Kanatli): Bird {
  const f = FORMS[kind];
  const fowl = kind === 'tavuk' || kind === 'horoz';
  const R = f.l * 0.125 * f.plump;
  // The body leans: breast up, rump down.
  const [c, s] = [Math.cos(f.tilt), Math.sin(f.tilt)];
  const at = (along: number, up: number, x = 0): V3 => [x, f.y + s * along + c * up, -c * along + s * up];
  const L = f.l * 0.36;
  const body = at(0, 0);
  const neck = at(L * 0.55, R * 0.42);
  const [ny, nz] = fowl ? [0.92, -0.38] : [0.86, -0.51];
  const head: V3 = [0, neck[1] + ny * f.neck, neck[2] + nz * f.neck];
  const shoulder = at(L * 0.42, R * 0.55, R * 0.72);
  const wrist: V3 = [shoulder[0] + f.span * 0.42, shoulder[1], shoulder[2]];
  const hip: V3 = [R * 0.46, f.leg + 0.004, 0.004 * f.l];
  const tail = at(-L * 0.62, R * 0.25);
  const H = f.head;
  const rise = f.tail[2];
  const tailDir: V3 = [0, Math.sin(rise - f.tilt), Math.cos(rise - f.tilt)];
  const nose: V3 = [0, head[1] + H * 0.12, head[2] - H * 0.86 - f.beak[0]];
  const pieces: Piece[] = [
    limb(at(L * 0.42, 0), at(-L * 0.18, 0), R, R * 0.95, K.body, { soft: R * 0.6, wide: 0.92 }),
    limb(at(-L * 0.2, 0), tail, R * 0.88, R * 0.34, K.body, { soft: R * 0.6 }),
    limb(at(L * 0.5, R * 0.1), [0, (neck[1] + head[1]) / 2, (neck[2] + head[2]) / 2], R * 0.82, R * f.neckThick * 0.8, K.neck, { soft: R * 0.7 }),
    limb([0, (neck[1] + head[1]) / 2, (neck[2] + head[2]) / 2], head, R * f.neckThick * 0.78, H * 0.82, K.neck, { soft: R * 0.4 }),
    ball([0, head[1] + H * 0.18, head[2] - H * 0.12], H, K.head, { soft: H * 0.5, part: PART.bas }),
    ball([0, head[1] + H * 0.1, head[2] - H * 0.55], H * 0.68, K.head, { soft: H * 0.5, part: PART.bas }),
    // Folded wings, their tips over the tail.
    ...[-1, 1].flatMap((q) => [
      { ...limb(at(L * 0.4, R * 0.18, q * R * 0.78), at(-L * 0.35, R * 0.34, q * R * 0.66), R * 0.5, R * 0.46, K.fold + (q > 0 ? 1 : 0), { soft: R * 0.12, part: PART.kanat, wide: 0.62 }) },
      { ...limb(at(-L * 0.35, R * 0.34, q * R * 0.66), at(-L * (0.95 + f.pointed * 0.35), R * 0.46, q * R * 0.22), R * 0.42, R * 0.1, K.fold + (q > 0 ? 1 : 0), { soft: R * 0.12, part: PART.kanat, wide: 0.6 }) },
    ]),
    // Feathered thighs.
    ...[-1, 1].map((q) => limb([q * hip[0], f.y - R * 0.45, hip[2] - R * 0.1], [q * hip[0], hip[1] - f.leg * 0.05, hip[2]], R * 0.52, f.legThick * 1.5, K.body, { soft: R * 0.45 })),
  ];
  const extras = (n: Net, fine: boolean) => {
    const [bl, bt, hook] = f.beak;
    const root: V3 = [0, head[1] + H * 0.1, head[2] - H * 0.95];
    // Beak: upper and lower half, a little bent.
    for (const [half, thick] of [[1, 1], [-1, 0.6]] as const) {
      n.sheet(fine ? 6 : 3, fine ? 4 : 2, (u, v) => {
        const a = (u - 0.5) * Math.PI;
        const w = bt * (1 - v ** (1.6 + hook)) * (v > 0.99 ? 0 : 1);
        return { p: [Math.sin(a) * w * 1.05, root[1] + half * (Math.cos(a) * w * thick + 0.0002) - hook * bt * 1.1 * v ** 3 - bt * 0.25 * v, root[2] - v * bl], bone: [K.head, K.head, 0], b: v };
      }, PART.gaga, PART.gaga, true);
    }
    for (const q of [-1, 1]) n.bulge([q * H * 0.72, head[1] + H * 0.34, head[2] - H * 0.42], H * 0.27, [q, 0.12, -0.35], fine ? 3 : 1, fine ? 10 : 5, K.head, PART.goz, 1.35);
    // Legs and toes.
    for (const q of [-1, 1]) {
      const bone = K.legs + (q > 0 ? 1 : 0);
      const [x, y, z] = [q * hip[0], hip[1], hip[2]];
      const t = f.legThick;
      const claw = { part: PART.ayak };
      n.rods([limb([x, y, z], [x, 0.004, z - 0.002], t * 1.15, t, bone, claw)], fine ? 6 : 3);
      const foot: V3 = [x, t * 0.9, z - 0.002];
      const toes = [[-0.42, 1], [0, 1.12], [0.42, 1], [Math.PI, 0.6]] as const;
      for (const [a, long] of fine ? toes : toes.slice(1, 2)) n.rods([limb(foot, [x + Math.sin(a) * f.toe * long, t * 0.5, foot[2] - Math.cos(a) * f.toe * long], t * 0.8, t * 0.45, bone, claw)], fine ? 5 : 3);
      if (kind === 'marti') n.sheet(2, 1, (u, v) => { const a = (u - 0.5) * 0.84; return { p: [x + Math.sin(a) * f.toe * v * 0.93, t * 0.7, foot[2] - Math.cos(a) * f.toe * v * 0.93], bone: [bone, bone, 0] }; }, PART.ayak);
    }
    // Tail: a fan; the cockerel's falls in sickles.
    if (kind === 'horoz') {
      for (let i = 0; i < (fine ? 9 : 4); i++) {
        const w = (i / (fine ? 8 : 3) - 0.5) * 1.3;
        const long = f.tail[0] * (1.35 - Math.abs(w) * 0.5);
        n.sheet(2, fine ? 6 : 3, (u, v) => {
          const bend = 1.25 - v * 2.5;
          const y = tail[1] + long * (0.62 * v + 0.12 * bend * v) - long * 0.45 * v ** 3;
          return { p: [Math.sin(w) * long * v * 0.36 + (u - 0.5) * 0.028 * Math.sin(Math.min(1, v + 0.25) * 2.6), y, tail[2] - 0.02 + long * 0.75 * v ** 1.35], bone: [K.tail, K.tail, 0], a: u, b: v };
        }, PART.kuyruk);
      }
    } else {
      const [tl, tw] = f.tail;
      n.sheet(fine ? 6 : 2, fine ? 3 : 1, (u, v) => {
        const q = u * 2 - 1;
        const w = tw * (0.45 + 0.55 * v);
        return { p: [q * w * (fowl ? 0.4 : 0.62), tail[1] + tailDir[1] * tl * v * (1 - 0.08 * q * q) + (fowl ? -Math.abs(q) * w * 0.9 * v : -q * q * 0.005 * (tl / 0.1)), tail[2] - tl * 0.1 + tailDir[2] * tl * v * (1 - 0.08 * q * q)], bone: [K.tail, K.tail, 0], a: Math.abs(q), b: v };
      }, PART.kuyruk);
    }
    // Spread wings.
    for (const q of [-1, 1]) {
      const [inner, outer] = q > 0 ? [K.wing + 2, K.wing + 3] : [K.wing, K.wing + 1];
      n.sheet(fine ? 5 : 2, fine ? 12 : 5, (u, v) => {
        const x = shoulder[0] * 0.5 + f.span * v;
        const t = Math.max(0, (v - 0.4) / 0.6);
        // Front edge: forward to the wrist, then swept back. Rear edge: feathers, longer ones at the tip.
        const lead = -0.16 * f.chord * Math.sin(Math.min(1, v / 0.42) * 1.57) + f.pointed * f.chord * 0.75 * t ** 1.7;
        const finger = (1 - f.pointed) * 0.12 * Math.abs(Math.sin(v * 40)) * t;
        const w = f.chord * (1 - f.pointed * 0.86 * t ** 1.5 - (1 - f.pointed) * 0.42 * t ** 3 - finger);
        const camber = 0.09 * f.chord * Math.sin(u * 2.4) * (1 - 0.6 * v);
        return { p: [q * x, shoulder[1] + camber, shoulder[2] + lead + w * u - f.chord * 0.2], bone: v < 0.34 ? [inner, inner, 0] : v < 0.5 ? [inner, outer, (v - 0.34) / 0.16] : [outer, outer, 0], a: u, b: v };
      }, PART.kanat, PART.kanat);
    }
    if (fowl) {
      const big = kind === 'horoz' ? 1 : 0.55;
      const top = head[1] + H * 1.08;
      n.sheet(fine ? 12 : 3, 1, (u, v) => ({ p: [0, top - H * 0.2 + v * H * big * (0.75 + 0.5 * Math.abs(Math.sin(u * 14.2))) * Math.sin(0.35 + u * 2.4), head[2] - H * 0.95 + u * H * 1.9 + v * H * 0.35], bone: [K.head, K.head, 0] }), PART.ibik);
      for (const q of [-1, 1]) n.sheet(2, fine ? 3 : 1, (u, v) => ({ p: [q * H * 0.22 + (u - 0.5) * H * 0.1, head[1] - H * 0.25 - v * H * 1.15 * big, head[2] - H * (0.95 - 0.1 * v) + (u - 0.5) * H * 0.55 * Math.sin(0.5 + v * 2.3)], bone: [K.head, K.head, 0] }), PART.ibik);
    }
  };
  const size = f.l;
  return {
    body, neck, head, shoulder, wrist, hip, tail, high: size, nose, skull: [0, head[1], head[2], H], beat: f.beat, wide: f.wide, walk: f.walk, hop: f.hop,
    *nets() {
      const cell = size / (kind === 'marti' || fowl ? 34 : 30);
      const z = head[2] + H * 1.2;
      const close = new Net().skin(pieces, (q) => (q < z ? cell * 0.7 : cell), R * 0.12);
      extras(close, true);
      yield close;
      const low = new Net().rods(pieces.filter((p) => p.part !== PART.bas || p.ra === H).map((p) => (p.part === PART.kanat ? { ...p, ra: p.ra * 1.1 } : p)), 5);
      extras(low, false);
      yield low;
    },
  };
}
const made = new Map<Kanatli, Bird>();
export function birdOf(k: Kanatli): Bird {
  let b = made.get(k);
  if (!b) made.set(k, (b = make(k)));
  return b;
}

export interface Wing {
  /** Slope (breast up is positive), bank to the left, height over its place. */
  pitch: number; roll: number; lift: number;
  /** Head: turn, slope, and how far it is pushed forward (0..1); 1 = beak on the ground. */
  look: number; nod: number; push: number; peck: number;
  /** 0 = wings folded, 1 = spread. Turn of the inner and of the outer half, up is positive. */
  open: number; flap: number; hand: number;
  /** Legs: swing of the left and of the right one; 1 = pulled up under the tail. */
  left: number; right: number; tuck: number;
  fan: number; tailUp: number; breath: number;
}
export const calm = (): Wing => ({ pitch: 0, roll: 0, lift: 0, look: 0, nod: 0, push: 0, peck: 0, open: 0, flap: 0, hand: 0, left: 0, right: 0, tuck: 0, fan: 1, tailUp: 0, breath: 0 });

/** Turn about x (slope), then about z (bank), then about y; row by row. */
type M = [number, number, number, number, number, number, number, number, number];
const turned = (a: number, b: number, y: number): M => {
  const [ca, sa, cb, sb, cy, sy] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(y), Math.sin(y)];
  // Ry · Rz · Rx
  return [cy * cb, -cy * sb * ca + sy * sa, cy * sb * sa + sy * ca, sb, cb * ca, -cb * sa, -sy * cb, sy * sb * ca + cy * sa, -sy * sb * sa + cy * ca];
};
const times = (a: M, b: M): M => {
  const o = [] as unknown as M;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[3 + c]! + a[r * 3 + 2]! * b[6 + c]!;
  return o;
};
const go = (m: M, v: V3): V3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const from = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** Writes the KBONES matrices of a bird. */
export function pose(b: Bird, w: Wing, out: Float32Array, at = 0): void {
  const put = (bone: number, m: M, joint: V3, rest: V3, sx = 1, sy = sx, sz = sx) => {
    const o = at + bone * 12;
    for (let r = 0; r < 3; r++) {
      const [x, y, z] = [m[r * 3]! * sx, m[r * 3 + 1]! * sy, m[r * 3 + 2]! * sz];
      out[o + r * 4] = x;
      out[o + r * 4 + 1] = y;
      out[o + r * 4 + 2] = z;
      out[o + r * 4 + 3] = joint[r]! - x * rest[0] - y * rest[1] - z * rest[2];
    }
  };
  // To eat, the whole body tips over the legs.
  const tip = turned(w.pitch - w.peck * 0.75, w.roll, 0);
  const hipAt: V3 = [0, b.hip[1], b.hip[2]];
  const lifted: V3 = [0, w.lift, 0];
  const on = (p: V3): V3 => add(add(hipAt, go(tip, from(p, hipAt))), lifted);
  const g = 1 + w.breath * 0.018;
  put(K.body, tip, on(b.body), b.body, g);
  const low = b.neck[1] - 0.01;
  const nTurn = times(turned(w.nod * 0.4 - w.peck * (1.1 + low * 0.6) - w.push * 0.55, 0, w.look * 0.35), tip);
  const neckAt = on(b.neck);
  // The neck stretches while the beak goes down.
  const reach = 1 + w.peck * 0.35 + w.push * 0.12;
  put(K.neck, nTurn, neckAt, b.neck, 1, 1 + (reach - 1) * 0.8, 1 + (reach - 1) * 0.4);
  const arm = from(b.head, b.neck);
  const headAt = add(neckAt, go(nTurn, [arm[0], arm[1] * reach, arm[2] * reach]));
  // In the air the head stays level while the body leans; on the ground it does so in any case.
  put(K.head, turned(w.nod - w.peck * 1.15, w.roll * 0.3, w.look), headAt, b.head);
  const shown = Math.max(0.001, Math.min(1, w.open * 1.6));
  for (const s of [-1, 1]) {
    const k = K.wing + (s > 0 ? 2 : 0);
    const sh: V3 = [b.shoulder[0] * s, b.shoulder[1], b.shoulder[2]];
    const inner = times(tip, turned(0, s * w.flap, s * (1 - w.open) * 0.9));
    const root = on([sh[0] * 0.55, sh[1], sh[2]]);
    const pivot: V3 = [sh[0] * 0.55, sh[1], sh[2]];
    put(k, inner, root, pivot, shown);
    const wr: V3 = [b.wrist[0] * s, b.wrist[1], b.wrist[2]];
    const wristAt = add(root, go(inner, from(wr, pivot).map((v) => v * shown) as unknown as V3));
    put(k + 1, times(inner, turned(0, s * w.hand, s * (1 - w.open) * -1.1)), wristAt, wr, shown);
    put(K.fold + (s > 0 ? 1 : 0), tip, on(b.body), b.body, 1 - 0.09 * w.open);
    const swing = s > 0 ? w.right : w.left;
    put(K.legs + (s > 0 ? 1 : 0), w.tuck > 0.01 ? times(tip, turned(-w.tuck * 1.45, 0, 0)) : turned(swing, 0, 0), w.tuck > 0.01 ? on([b.hip[0] * s, b.hip[1], b.hip[2]]) : add([b.hip[0] * s, b.hip[1], b.hip[2]], lifted), [b.hip[0] * s, b.hip[1], b.hip[2]], 1 - w.tuck * 0.55, 1 - w.tuck * 0.7);
  }
  put(K.tail, times(tip, turned(-w.tailUp, 0, 0)), on(b.tail), b.tail, w.fan, 1, 1);
}
