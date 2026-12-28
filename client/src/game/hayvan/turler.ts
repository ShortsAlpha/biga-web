import { B, Bones, type Joints, type V3 } from './kemik';
import { Net, PART, type Piece } from './sekil';

/** Cat, dog and donkey: measures, bodies, and the three nets of each (close by, a few metres away, far). */
export type Dortayak = 'kedi' | 'kopek' | 'esek';
export interface Tur {
  bones: Bones;
  pieces: Piece[];
  /** Height of the shoulders; most lengths of the movements follow from it. */
  high: number;
  /** Tip of the nose, half the width of the head, middle of the head: the shader paints the face by them. */
  nose: V3;
  skull: readonly [number, number, number, number];
  nets: () => Generator<Net>;
}
const mirror = (p: Piece, side: number, bone: number): Piece => ({ ...p, a: [p.a[0] * side, p.a[1], p.a[2]], b: [p.b[0] * side, p.b[1], p.b[2]], bone });
const both = (list: (bone: number) => Piece[], front: boolean): Piece[] => [-1, 1].flatMap((s) => list(0).map((p) => mirror(p, s, B.legs + (front ? 0 : 8) + (s > 0 ? 4 : 0) + p.bone)));
const ball = (p: V3, r: number, bone: number, o: Partial<Piece> = {}): Piece => ({ a: p, b: p, ra: r, rb: r, bone, ...o });
const limb = (a: V3, b: V3, ra: number, rb: number, bone: number, o: Partial<Piece> = {}): Piece => ({ a, b, ra, rb, bone, ...o });
const LEGGED = { part: PART.bacak };

function tailOf(b: Bones, radii: readonly number[]): Piece[] {
  return Array.from({ length: 5 }, (_, i) => limb(b.tailAt(i), b.tailAt(i + 1), radii[i]!, radii[i + 1]!, B.tail + i, { part: PART.kuyruk, soft: radii[i]! * 0.6 }));
}
/** An ear: a sheet around a middle line, open to the front. `lean`: outwards; `fold`: how far the tip bends over and hangs down. */
function ear(n: Net, side: number, o: { at: V3; h: number; w: number; lean: number; back: number; cup: number; round: number; fold: number; cols: number; rows: number; tag?: boolean }): void {
  const bone = side < 0 ? B.earL : B.earR;
  const line = (v: number): V3 => o.fold > 0
    ? [o.at[0] + o.h * (o.lean * v + 0.12 * v * v), o.at[1] + o.h * (0.95 * v - (0.75 + o.fold) * v * v), o.at[2] + o.h * (o.back * v - 0.42 * v * v)]
    : [o.at[0] + o.lean * o.h * v, o.at[1] + o.h * v, o.at[2] + o.back * o.h * v];
  n.sheet(o.cols, o.rows, (u, v) => {
    const q = (u * 2 - 1) * (side > 0 ? 1 : -1);
    const w = o.w * 0.5 * (o.round > 0 ? Math.sqrt(Math.max(0, 1 - v ** 3.2)) * (0.8 + 0.2 * Math.sin(v * 3)) : 1 - v ** 1.3);
    const [x, y, z] = line(v);
    // The outer corner sits lower on the round head than the inner one.
    const low = (1 - v) * w * (q > 0 ? 0.75 * q : 0.1);
    return { p: [side * (x + q * w * 0.9 - (q > 0 ? low * 0.25 : 0)), y - low, z - (q * q - 0.25) * w * o.cup - q * w * 0.4], bone: [bone, bone, 0], a: Math.abs(q), b: v };
  }, PART.kulakIci, PART.post, true, [0, 1]);
  if (o.tag) {
    // The mark of the municipality: this dog is vaccinated.
    const [x, y, z] = line(0.5);
    n.bulge([side * x, y + 0.002, z - 0.002], 0.0095, [0.35 * side, 0.85, -0.5], 2, 9, bone, PART.kupe, 1.45, 1);
    n.bulge([side * x, y - 0.002, z + 0.002], 0.0095, [-0.35 * side, -0.85, 0.5], 1, 8, bone, PART.kupe, 1.45, 1);
  }
}
function eyes(n: Net, ps: readonly Piece[], from: V3, dir: V3, r: number, sunk: number, rings: number, sides: number): void {
  for (const s of [-1, 1]) {
    const d: V3 = [dir[0] * s, dir[1], dir[2]];
    const l = Math.hypot(...d);
    const p = Net.out(ps, [from[0] * s, from[1], from[2]], d);
    n.bulge([p[0] - (d[0] / l) * r * sunk, p[1] - (d[1] / l) * r * sunk, p[2] - (d[2] / l) * r * sunk], r, d, rings, sides, B.head, PART.goz, 1.15);
  }
}

// ---------------------------------------------------------------- cat
const CAT: Joints = {
  rump: [0, 0.23, 0.115], loin: [0, 0.238, 0.02], chest: [0, 0.228, -0.065], neck: [0, 0.244, -0.128], head: [0, 0.29, -0.176], jaw: [0, 0.286, -0.2], ear: [0.026, 0.334, -0.196],
  tail: [0, 0.243, 0.158], tailStep: 0.054, tailDrop: 0.25,
  front: [[0.03, 0.2, -0.112], [0.031, 0.122, -0.082], [0.03, 0.035, -0.098], [0.03, 0.011, -0.108]],
  hind: [[0.032, 0.21, 0.118], [0.036, 0.138, 0.074], [0.033, 0.072, 0.15], [0.033, 0.011, 0.128]],
};
function cat(): Tur {
  const bones = new Bones(CAT);
  const j = CAT;
  const h = B.head;
  const pieces: Piece[] = [
    limb([0, 0.214, 0.128], [0, 0.216, 0.04], 0.05, 0.052, B.rump, { wide: 0.84, soft: 0.03 }),
    limb([0, 0.212, 0.045], [0, 0.21, -0.03], 0.053, 0.056, B.loin, { wide: 0.86, soft: 0.04 }),
    limb([0, 0.21, -0.03], [0, 0.206, -0.1], 0.057, 0.05, B.chest, { wide: 0.83, soft: 0.04 }),
    limb([0, 0.222, -0.118], [0, 0.284, -0.176], 0.045, 0.036, B.neck, { wide: 0.92, soft: 0.035 }),
    ball([0, 0.302, -0.204], 0.0395, h, { wide: 1.06, soft: 0.022, part: PART.bas }),
    ball([0.02, 0.291, -0.212], 0.0245, h, { soft: 0.014, part: PART.bas }), ball([-0.02, 0.291, -0.212], 0.0245, h, { soft: 0.014, part: PART.bas }),
    limb([0, 0.306, -0.226], [0, 0.2935, -0.2475], 0.0155, 0.0095, h, { soft: 0.013, part: PART.bas }),
    ball([0.0085, 0.2835, -0.2425], 0.0118, h, { soft: 0.007, part: PART.bas }), ball([-0.0085, 0.2835, -0.2425], 0.0118, h, { soft: 0.007, part: PART.bas }),
    ball([0, 0.2745, -0.236], 0.0105, B.jaw, { soft: 0.006, part: PART.bas }),
    ...both(() => [
      limb([0.031, 0.196, -0.106], j.front[1], 0.034, 0.0185, 0, { soft: 0.022, wide: 0.75, ...LEGGED }), limb(j.front[1], j.front[2], 0.0175, 0.0118, 1, { soft: 0.01, ...LEGGED }),
      limb(j.front[2], [0.03, 0.014, -0.106], 0.0122, 0.0122, 2, { soft: 0.007, ...LEGGED }), limb([0.03, 0.0125, -0.104], [0.03, 0.0115, -0.117], 0.0145, 0.0125, 3, { soft: 0.006, ...LEGGED, wide: 1.06 }),
    ], true),
    ...both(() => [
      limb([0.033, 0.19, 0.12], j.hind[1], 0.046, 0.0265, 0, { soft: 0.026, wide: 0.68, ...LEGGED }), limb(j.hind[1], j.hind[2], 0.0245, 0.0118, 1, { soft: 0.014, ...LEGGED }),
      limb(j.hind[2], [0.033, 0.015, 0.132], 0.0112, 0.0118, 2, { soft: 0.008, ...LEGGED }), limb([0.033, 0.0125, 0.134], [0.033, 0.0115, 0.118], 0.0142, 0.0125, 3, { soft: 0.006, ...LEGGED, wide: 1.06 }),
    ], false),
    ...tailOf(bones, [0.0155, 0.0135, 0.0132, 0.0128, 0.012, 0.0085]),
  ];
  const dress = (n: Net, fine: boolean) => {
    const [c, r] = fine ? [6, 6] : [2, 2];
    for (const s of [-1, 1]) ear(n, s, { at: [0.0225, 0.327, -0.2], h: 0.042, w: 0.045, lean: 0.3, back: 0.06, cup: 0.42, round: 0, fold: 0, cols: c, rows: r });
    eyes(n, pieces, [0.006, 0.3, -0.205], [0.4, 0.13, -1], 0.0092, 0.58, fine ? 4 : 1, fine ? 14 : 6);
    const tip = Net.out(pieces, [0, 0.292, -0.23], [0, 0.02, -1]);
    n.bulge([0, tip[1] - 0.0005, tip[2] + 0.0022], 0.0052, [0, 0.12, -1], fine ? 3 : 1, fine ? 10 : 5, h, PART.burun, 1.25, 0.78);
  };
  return {
    bones, pieces, high: 0.245, nose: [0, 0.2925, -0.2565], skull: [0, 0.302, -0.204, 0.042],
    *nets() {
      const close = new Net().skin(pieces, (z) => (z < -0.15 ? 0.0066 : 0.0105), 0.007);
      dress(close, true);
      yield close;
      const mid = new Net().skin(pieces, (z) => (z < -0.15 ? 0.0115 : 0.0165), 0.009);
      dress(mid, false);
      yield mid;
      yield far(pieces, (n) => dress(n, false), [0.009, 0.012]);
    },
  };
}

// ---------------------------------------------------------------- dog
const DOG: Joints = {
  rump: [0, 0.545, 0.28], loin: [0, 0.555, 0.07], chest: [0, 0.525, -0.14], neck: [0, 0.57, -0.285], head: [0, 0.7, -0.385], jaw: [0, 0.68, -0.43], ear: [0.058, 0.765, -0.405],
  tail: [0, 0.56, 0.355], tailStep: 0.088, tailDrop: 0.95,
  front: [[0.072, 0.47, -0.235], [0.076, 0.315, -0.165], [0.074, 0.09, -0.19], [0.074, 0.026, -0.212]],
  hind: [[0.075, 0.5, 0.29], [0.082, 0.345, 0.215], [0.078, 0.165, 0.375], [0.078, 0.026, 0.335]],
};
function dog(): Tur {
  const bones = new Bones(DOG);
  const j = DOG;
  const h = B.head;
  const face = { part: PART.bas };
  const pieces: Piece[] = [
    limb([0, 0.5, 0.29], [0, 0.505, 0.14], 0.108, 0.108, B.rump, { wide: 0.88, soft: 0.06 }),
    limb([0, 0.495, 0.14], [0, 0.468, -0.03], 0.112, 0.13, B.loin, { wide: 0.84, soft: 0.08 }),
    limb([0, 0.462, -0.03], [0, 0.462, -0.19], 0.142, 0.135, B.chest, { wide: 0.78, soft: 0.08 }),
    ball([0, 0.425, -0.225], 0.095, B.chest, { wide: 0.85, soft: 0.06 }),
    limb([0, 0.53, -0.26], [0, 0.675, -0.385], 0.112, 0.082, B.neck, { wide: 0.9, soft: 0.07 }),
    ball([0, 0.727, -0.435], 0.086, h, { wide: 1.02, soft: 0.045, ...face }), ball([0.034, 0.703, -0.445], 0.05, h, { soft: 0.03, ...face }), ball([-0.034, 0.703, -0.445], 0.05, h, { soft: 0.03, ...face }),
    limb([0, 0.716, -0.485], [0, 0.694, -0.592], 0.047, 0.034, h, { soft: 0.03, wide: 0.94, ...face }), limb([0, 0.688, -0.5], [0, 0.677, -0.589], 0.04, 0.0325, h, { soft: 0.015, wide: 1.02, ...face }),
    limb([0, 0.668, -0.47], [0, 0.6525, -0.578], 0.026, 0.0185, B.jaw, { soft: 0.012, wide: 1.05, ...face }),
    ...both(() => [
      limb([0.073, 0.46, -0.225], j.front[1], 0.088, 0.047, 0, { soft: 0.055, wide: 0.7, ...LEGGED }), limb(j.front[1], j.front[2], 0.0425, 0.0285, 1, { soft: 0.03, ...LEGGED }),
      limb(j.front[2], [0.074, 0.035, -0.208], 0.0295, 0.0285, 2, { soft: 0.015, ...LEGGED }), limb([0.074, 0.03, -0.208], [0.074, 0.0265, -0.243], 0.034, 0.028, 3, { soft: 0.014, ...LEGGED, wide: 1.06 }),
    ], true),
    ...both(() => [
      limb([0.077, 0.465, 0.285], j.hind[1], 0.105, 0.06, 0, { soft: 0.06, wide: 0.66, ...LEGGED }), limb(j.hind[1], j.hind[2], 0.055, 0.0285, 1, { soft: 0.035, ...LEGGED }),
      limb(j.hind[2], [0.078, 0.036, 0.343], 0.0275, 0.0275, 2, { soft: 0.018, ...LEGGED }), limb([0.078, 0.03, 0.345], [0.078, 0.0265, 0.308], 0.033, 0.028, 3, { soft: 0.014, ...LEGGED, wide: 1.06 }),
    ], false),
    ...tailOf(bones, [0.038, 0.038, 0.041, 0.04, 0.034, 0.016]),
  ];
  const dress = (n: Net, fine: boolean) => {
    const [c, r] = fine ? [6, 8] : [2, 3];
    for (const s of [-1, 1]) ear(n, s, { at: [0.05, 0.768, -0.412], h: 0.125, w: 0.088, lean: 0.42, back: 0.12, cup: 0.3, round: 0.5, fold: 0.55, cols: c, rows: r, tag: s < 0 });
    eyes(n, pieces, [0.018, 0.722, -0.455], [0.42, 0.1, -1], 0.0155, 0.55, fine ? 4 : 1, fine ? 12 : 6);
    const tip = Net.out(pieces, [0, 0.695, -0.58], [0, 0.03, -1]);
    n.bulge([0, tip[1] + 0.004, tip[2] + 0.007], 0.0195, [0, 0.2, -1], fine ? 4 : 1, fine ? 12 : 6, h, PART.burun, 1.4, 0.86);
    // Tongue: lies in the mouth until it opens.
    n.sheet(fine ? 4 : 1, fine ? 5 : 2, (u, v) => ({ p: [(u - 0.5) * 0.036 * (1 - v ** 4 * 0.5), 0.6715 - v * v * 0.007 + (u - 0.5) ** 2 * 0.012, -0.49 - v * 0.094], bone: [B.jaw, B.jaw, 0] }), PART.dil);
  };
  return {
    bones, pieces, high: 0.58, nose: [0, 0.698, -0.63], skull: [0, 0.727, -0.435, 0.086],
    *nets() {
      const close = new Net().skin(pieces, (z) => (z < -0.35 ? 0.0135 : 0.0225), 0.016);
      dress(close, true);
      yield close;
      const mid = new Net().skin(pieces, (z) => (z < -0.35 ? 0.024 : 0.035), 0.02);
      dress(mid, false);
      yield mid;
      yield far(pieces, (n) => dress(n, false), [0.02, 0.027]);
    },
  };
}

// ---------------------------------------------------------------- donkey
const DONKEY: Joints = {
  rump: [0, 1.0, 0.36], loin: [0, 1.0, 0.1], chest: [0, 0.95, -0.2], neck: [0, 0.98, -0.42], head: [0, 1.27, -0.66], jaw: [0, 1.2, -0.7], ear: [0.055, 1.36, -0.66],
  tail: [0, 1.0, 0.5], tailStep: 0.115, tailDrop: 1.35,
  front: [[0.115, 0.82, -0.36], [0.115, 0.63, -0.29], [0.112, 0.35, -0.305], [0.112, 0.045, -0.325]],
  hind: [[0.125, 0.92, 0.4], [0.13, 0.67, 0.31], [0.122, 0.42, 0.485], [0.122, 0.045, 0.45]],
};
function donkey(): Tur {
  const bones = new Bones(DONKEY);
  const j = DONKEY;
  const h = B.head;
  const face = { part: PART.bas };
  const hoof = { soft: 0.012, part: PART.tirnak };
  const pieces: Piece[] = [
    limb([0, 0.88, 0.38], [0, 0.86, 0.2], 0.18, 0.2, B.rump, { wide: 0.92, soft: 0.1 }),
    limb([0, 0.85, 0.2], [0, 0.82, -0.08], 0.21, 0.222, B.loin, { wide: 0.9, soft: 0.1 }),
    limb([0, 0.82, -0.08], [0, 0.82, -0.3], 0.215, 0.18, B.chest, { wide: 0.82, soft: 0.1 }),
    limb([0, 0.92, -0.37], [0, 1.24, -0.62], 0.155, 0.1, B.neck, { wide: 0.66, soft: 0.08 }),
    limb([0, 1.09, -0.4], [0, 1.36, -0.6], 0.045, 0.035, B.neck, { wide: 0.5, soft: 0.03, part: PART.yele }),
    limb([0, 1.28, -0.69], [0, 1.18, -0.8], 0.105, 0.085, h, { wide: 0.8, soft: 0.06, ...face }), limb([0, 1.17, -0.79], [0, 1.04, -0.93], 0.075, 0.06, h, { wide: 0.86, soft: 0.05, ...face }),
    limb([0, 1.03, -0.925], [0, 1.0, -0.955], 0.062, 0.05, h, { wide: 0.98, soft: 0.03, ...face }), limb([0, 1.12, -0.74], [0, 0.985, -0.895], 0.055, 0.036, B.jaw, { wide: 0.85, soft: 0.03, ...face }),
    ...both(() => [
      limb([0.112, 0.84, -0.34], j.front[1], 0.13, 0.065, 0, { soft: 0.08, wide: 0.66, ...LEGGED }), limb(j.front[1], j.front[2], 0.055, 0.042, 1, { soft: 0.03, ...LEGGED }),
      limb(j.front[2], [0.112, 0.09, -0.31], 0.04, 0.033, 2, { soft: 0.02, ...LEGGED }), limb([0.112, 0.075, -0.312], [0.112, 0.04, -0.33], 0.036, 0.047, 3, hoof),
    ], true),
    ...both(() => [
      limb([0.12, 0.88, 0.38], j.hind[1], 0.165, 0.085, 0, { soft: 0.09, wide: 0.6, ...LEGGED }), limb(j.hind[1], j.hind[2], 0.075, 0.043, 1, { soft: 0.05, ...LEGGED }),
      limb(j.hind[2], [0.122, 0.09, 0.465], 0.042, 0.034, 2, { soft: 0.025, ...LEGGED }), limb([0.122, 0.075, 0.463], [0.122, 0.04, 0.445], 0.036, 0.047, 3, hoof),
    ], false),
    ...tailOf(bones, [0.034, 0.026, 0.022, 0.034, 0.045, 0.02]),
  ];
  const dress = (n: Net, fine: boolean) => {
    const [c, r] = fine ? [6, 8] : [2, 3];
    for (const s of [-1, 1]) ear(n, s, { at: [0.05, 1.345, -0.655], h: 0.27, w: 0.125, lean: 0.32, back: 0.28, cup: 0.7, round: 0.45, fold: 0, cols: c, rows: r });
    eyes(n, pieces, [0.03, 1.215, -0.76], [1, 0.15, -0.4], 0.024, 0.55, fine ? 4 : 1, fine ? 12 : 6);
    for (const s of [-1, 1]) { const p = Net.out(pieces, [0, 1.03, -0.94], [0.62 * s, 0.25, -1]); n.bulge([p[0] - 0.008 * s, p[1], p[2] + 0.006], 0.013, [0.7 * s, 0.1, -1], 2, 8, h, PART.burun, 1.2, 1.3); }
  };
  return {
    bones, pieces, high: 1.1, nose: [0, 1.0, -1.0], skull: [0, 1.25, -0.73, 0.1],
    *nets() {
      const close = new Net().skin(pieces, (z) => (z < -0.55 ? 0.026 : 0.041), 0.03);
      dress(close, true);
      yield close;
      yield far(pieces, (n) => dress(n, false), [0.03, 0.045]);
      yield far(pieces, (n) => dress(n, false), [0.03, 0.045]);
    },
  };
}

/** Far away: rods instead of a skin, the thinnest a little thicker so that legs do not vanish between two pixels. */
function far(pieces: readonly Piece[], dress: (n: Net) => void, [thin, stout]: readonly [number, number]): Net {
  const n = new Net();
  const big = pieces.filter((p) => Math.max(p.ra, p.rb) > stout && p.part !== PART.yele);
  const small = pieces.filter((p) => !big.includes(p) && p.part !== PART.bas).map((p) => ({ ...p, ra: Math.max(p.ra, thin), rb: Math.max(p.rb, thin) }));
  n.rods(big, 6).rods(small, 4);
  dress(n);
  return n;
}

const made = new Map<Dortayak, Tur>();
export function turOf(k: Dortayak): Tur {
  let t = made.get(k);
  if (!t) made.set(k, (t = k === 'kedi' ? cat() : k === 'kopek' ? dog() : donkey()));
  return t;
}
