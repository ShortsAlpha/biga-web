import { lerp, smooth } from '../../math';
import { SPECS } from '../../specs';
import { STUFF, type Shell, type Stuff } from '../shell';
import { GRILLE, buildBody, curve, gap, mirrors, type Body, type Level, type Line, type P3, type Shape } from './body';
import { inside, plate, wipers } from './cars';
import { openness } from './open';
import type { CarModel, SignAt } from './model';
import { emblem } from './wheels';

const { black, clear, chrome, dark, far, gloss, paint, stop } = STUFF;
/** What stands on its plates unless the game passes other words. Four letters: no real plate has them, so it is nobody's. */
export const PLATE = '17 BIGA 17';
const SHAPE: Shape = {
  belt: [[-2.055, 0.745], [-2.0, 0.768], [-1.85, 0.803], [-1.6, 0.838], [-1.25, 0.868], [-0.9, 0.888], [0.25, 0.952], [1.3, 1.022], [1.7, 1.03], [1.9, 1.02], [2.02, 1.005]],
  sill: 0.17, round: 0.022, side: [[0, 0.06], [0.05, 0.03], [0.12, 0.02], [0.17, 0.024], [0.4, 0.012], [0.6, 0.002], [0.75, 0], [0.88, 0.012], [1, 0.034]],
  crease: [0.838, 0.013, 0.066], dome: 0.062, folds: [0.5, 0.018, 0.2, 0.11], flare: 0.014,
  front: {
    r: 0.3, bow: 0.065, taper: [0.9, 0.035], bumper: [0.17, 0.6, 0.02], rake: 0.24,
    patches: [[0, 0.46, 0.336, 0.446, GRILLE]],
  },
  rear: {
    r: 0.24, bow: 0.075, taper: [0.7, 0.05], bumper: [0.2, 0.6, 0.045], rake: 0.4,
    patches: [[0, 1.2, 0.17, 0.3, black]], wrap: [[0.42, 0.17, 0.27, black]],
  },
  glass: [-0.98, -0.3, 1.52, 1.74], bend: [0.15, 0.12], rail: 0.93, arc: [0.135, 0.07], flush: true, roof: 1.452, top: { x: 0.615, crown: 0.04, r: 0.05 }, bulge: 0.03,
  posts: [paint, paint, gloss], tint: { color: '#0b1013', rough: 0.03, light: 'lens' },
  windows: [[-0.92, -0.25, 0.17, 0.27], [0.33, 0.4, 0.99, 0.99], [1.02, 1.02, 1.375, 1.27]], pillar: 'seal', trim: 0.1, arch: null, archGap: 0.045,
  doors: [], handles: [{ z: 0.08, y: 0.812, stuff: paint }, { z: 1.03, y: 0.872, stuff: paint }], bonnet: true,
};

export function golf(level: Level): CarModel {
  const spec = SPECS.golf8;
  const b = buildBody(spec, SHAPE, level);
  const { s } = b;
  const signs: SignAt[] = [];
  const hero = level > 2;
  front(b, signs);
  back(b, signs);

  // The front half of the roof is dark glass, one surface with the windscreen.
  const [g1, end] = [-0.308, 0.62];
  const half = SHAPE.top.x - SHAPE.top.r;
  const [nz, nx] = level > 2 ? [12, 16] : level > 1 ? [6, 8] : level ? [3, 4] : [1, 2];
  s.sheet(Array.from({ length: nz + 1 }, (_, i) => {
    const z = lerp(g1, end, i / nz);
    return Array.from({ length: nx + 1 }, (_, j): P3 => {
      const u = 1 - (2 * j) / nx;
      return [half * 0.97 * u, b.roofY(z) - SHAPE.top.crown * (u * 0.97) ** 2 + 0.003, z];
    });
  }), () => GLASS);
  // Spoiler over the rear window: the roof runs on in white, dark cheeks on both sides carry it.
  if (level) {
    const y = (x: number, z: number) => b.roofY(1.5) + 0.004 - SHAPE.top.crown * (x / 0.58) ** 2 - (z - 1.52) * 0.24;
    const n = hero ? 16 : 6;
    const row = (z: number, dy: number, w = 0.6) => Array.from({ length: n + 1 }, (_, i): P3 => {
      const u = 1 - (2 * i) / n;
      return [w * u, y(w * u, z) - dy - 0.022 * Math.max(0, Math.abs(u) - 0.8) * 5, z + (z > 1.6 ? 0.045 * (1 - u * u) : 0)];
    });
    s.sheet([row(1.32, 0.03, 0.48), row(1.43, 0.012, 0.54), row(1.54, 0.002), row(1.68, 0.002), row(1.703, 0.01), row(1.7, 0.03)], () => paint);
    s.sheet([row(1.7, 0.03), row(1.62, 0.06), row(1.55, 0.075)], () => gloss);
    for (const m of [1, -1]) {
      // The white end of the lip, seen from the side.
      const e = (z: number, d: number): [number, number] => [z, y(0.6, z) - 0.022 - d];
      s.prism([e(1.5, -0.004), e(1.68, -0.002), e(1.703, 0.008), e(1.7, 0.034), e(1.52, 0.03)], m * 0.575, m * 0.606, paint);
      const cheek: P3[][] = [[[m * 0.605, 1.33, 1.5], [m * 0.598, 1.315, 1.672]], [[m * 0.655, 1.26, 1.555], [m * 0.632, 1.255, 1.635]], [[m * 0.695, 1.19, 1.615], [m * 0.69, 1.19, 1.625]]];
      s.sheet(cheek, () => gloss, undefined, { flip: m > 0, back: () => gloss });
    }
    s.box(0, y(0, 1.66) - 0.052, 1.728, 0.36, 0.012, 0.012, stop);
    // Shark fin.
    const Y = b.roofY(1.3);
    s.prism([[1.2, Y - 0.012], [1.26, Y + 0.012], [1.335, Y + 0.046], [1.352, Y + 0.044], [1.372, Y - 0.014]], -0.013, 0.013, black);
    s.box(0, Y - 0.002, 1.295, 0.055, 0.022, 0.17, black, level > 1 ? { round: 0.01 } : {});
  }
  if (level) for (const m of [1, -1]) {
    // The side glass ends in a round corner: sheet metal outside the curve, black rubber along it.
    const edge = curve([[0.99, 1.3], [1.03, 1.322], [1.1, 1.332], [1.16, 1.314], [1.215, 1.272], [1.26, 1.212], [1.295, 1.13], [1.312, 1.05], [1.318, 0.98]]);
    const k = hero ? 22 : level > 1 ? 11 : 6;
    const ys = Array.from({ length: k + 1 }, (_, i) => lerp(1.005, 1.327, 1 - (1 - i / k) ** 1.5));
    const on = (z: number, y: number, up: number): P3 => [m * (b.wall(z, y) + up), y, z];
    const turn = (l: P3[][]) => (m > 0 ? l : l.map((q) => [...q].reverse()));
    s.sheet(turn([0, 0.35, 0.7, 1].map((u) => ys.map((y) => on(lerp(edge(y), 1.4, u), y, 0.004)))), () => paint);
    s.sheet(turn([-0.012, 0.009].map((d) => ys.map((y) => {
      const t = [edge(y + 0.004) - edge(y - 0.004), 0.008];
      const l = Math.hypot(t[0]!, t[1]!);
      return on(edge(y) + (t[1]! / l) * d, y - (t[0]! / l) * d, 0.0055);
    }))), () => dark);
  }
  if (level) mirrors(b, -0.7, { w: 0.19, h: 0.13, arm: 0.06, y: 0.965 });
  if (level > 1) {
    seams(b);
    s.room = 'kapali';
    inside(b, 'golf8');
    // Two screens, one behind the wheel and one beside it.
    const [dx, , sz] = spec.seats[0]!;
    const z = Math.max(SHAPE.glass[0] + 0.3, sz - 0.68);
    s.box(dx, 0.932, z + 0.068, 0.3, 0.12, 0.02, gloss, { rx: -0.2 });
    s.box(dx, 0.932, z + 0.0805, 0.27, 0.095, 0.004, { color: '#17324f', rough: 0.15, light: 'ic' }, { rx: -0.2 });
    s.box(0.03, 0.9, z + 0.05, 0.27, 0.15, 0.02, gloss, { rx: -0.2, ry: -0.08 });
    s.box(0.03, 0.9, z + 0.062, 0.245, 0.125, 0.004, { color: '#285a86', rough: 0.15, light: 'ic' }, { rx: -0.2, ry: -0.08 });
    s.room = false;
    wipers(b, 0.56);
    // Wiper of the rear window: a stubby arm lying to the right.
    const at = (x: number, y: number): P3 => {
      const v = (y - 1.02) / (1.3 - 1.02);
      return [x, y, lerp(1.74, 1.52, v) + 0.12 * (1 - (x / 0.62) ** 2) * (1 - v * 0.8) + 0.055];
    };
    s.pipe([at(0, 1.062), at(0.2, 1.06), at(0.36, 1.056)], 0.012, black, 6);
    s.rod(...at(0, 1.062), 0.024, 0.03, 'z', black, 10);
  }
  return {
    body: s.build(level ? openness([s], [spec.width / 2, spec.height, spec.length / 2]) : undefined), glass: level > 1 ? b.glass.build() : null, signs,
    wheels: [-spec.a, spec.b].flatMap((z) => [-1, 1].map((m) => ({ x: (m * spec.track) / 2, z, r: spec.wheel, w: 0.205, front: z < 0, style: 'golf' as const }))),
  };
}
const COVER: Stuff = { color: '#6d050b', rough: 0.05, light: 'lens' };
const LETTER: Stuff = { color: '#7f858a', rough: 0.2, metal: 0.9 };
const GLASS: Stuff = { color: '#0a0c0e', rough: 0.05 };

/** A piece of the nose (-1) or tail (1) between two curves over q, metres from the middle along the skin, laid `up` above it. */
function piece(b: Body, end: -1 | 1, m: number, q0: number, q1: number, lo: (q: number) => number, hi: (q: number) => number, up: number, stuff: Stuff, into: Shell = b.s, k = 1): void {
  const n = Math.max(1, Math.ceil(((q1 - q0) / (b.level > 2 ? 0.035 : b.level > 1 ? 0.075 : 0.16)) * k));
  const h = b.level > 2 ? 3 : 1;
  const pts: P3[][] = [];
  const ns: P3[][] = [];
  for (let i = 0; i <= n; i++) {
    const q = lerp(q0, q1, i / n);
    const row = Array.from({ length: h + 1 }, (_, j) => b.round(end, q, lerp(lo(q), hi(q), j / h)));
    pts.push(row.map(([p, v]): P3 => [m * (p[0] + v[0] * up), p[1] + v[1] * up, p[2] + v[2] * up]));
    ns.push(row.map(([, v]): P3 => [m * v[0], v[1], v[2]]));
  }
  into.sheet(pts, () => stuff, undefined, { flip: end * m > 0, normals: ns });
}
/** A line along the skin. */
function strip(b: Body, end: -1 | 1, m: number, q0: number, q1: number, y: (q: number) => number, wide: number, up: number, stuff: Stuff): void {
  piece(b, end, m, q0, q1, (q) => y(q) - wide / 2, (q) => y(q) + wide / 2, up, stuff);
}
const line = (l: Line) => curve(l);

function front(b: Body, signs: SignAt[]): void {
  const { s, level, zf } = b;
  // Lamps: a slanted, narrowing shape from the grille round to the wing.
  const lo = line([[0.44, 0.674], [0.51, 0.646], [0.65, 0.638], [0.85, 0.65], [1.02, 0.683], [1.24, 0.752]]);
  const hi = line([[0.44, 0.706], [0.54, 0.713], [0.7, 0.724], [0.9, 0.742], [1.08, 0.761], [1.24, 0.772]]);
  // Lower opening: one low, level band; only its ends widen a little, where the slats sit.
  const top = line([[0, 0.45], [0.5, 0.45], [0.7, 0.454], [0.95, 0.446]]);
  const bottom = line([[0, 0.33], [0.5, 0.328], [0.7, 0.312], [0.95, 0.302]]);
  for (const m of [1, -1]) {
    if (!level) {
      piece(b, -1, m, 0.46, 1.15, lo, hi, 0.006, far);
      piece(b, -1, m, 0, 0.93, bottom, top, 0.004, black);
      piece(b, -1, m, 0, 0.47, () => 0.664, () => 0.716, 0.004, gloss);
      continue;
    }
    // Dark band between the lamps with its chrome line.
    piece(b, -1, m, 0, 0.47, (q) => 0.66 + q * 0.012, () => 0.714, 0.003, gloss);
    strip(b, -1, m, 0.07, 0.47, () => 0.703, 0.008, 0.006, chrome);

    // The surround of the lower opening and three light blades that meet towards the middle, like a C.
    piece(b, -1, m, 0.45, 0.94, bottom, top, 0.003, black);
    piece(b, -1, m, 0, 0.46, () => 0.442, top, 0.003, black);
    piece(b, -1, m, 0, 0.46, bottom, () => 0.338, 0.003, black);
    const blades: [number, Line, number][] = [
      [0.62, [[0.62, 0.392], [0.76, 0.404], [0.92, 0.41]], 0.027],
      [0.6, [[0.6, 0.373], [0.76, 0.37], [0.92, 0.369]], 0.027],
      [0.62, [[0.62, 0.353], [0.76, 0.336], [0.92, 0.328]], 0.026],
    ];
    for (const [q0, l, w] of blades) {
      const y = line(l);
      // Pointed inside, full width at the corner.
      piece(b, -1, m, q0, 0.925, (q) => y(q) - (w / 2) * smooth(q0 - 0.03, q0 + 0.17, q), (q) => y(q) + (w / 2) * smooth(q0 - 0.03, q0 + 0.17, q), 0.013, paint);
    }
    // White lip with a fine dark line above it.
    strip(b, -1, m, 0, 0.96, (q) => 0.283 - 0.012 * smooth(0.5, 1, q), 0.009, 0.003, black);

    if (level < 2) {
      piece(b, -1, m, 0.45, 1.23, lo, hi, 0.004, STUFF.lens);
      piece(b, -1, m, 0.54, 1.05, (q) => lo(q) + 0.012, (q) => lerp(lo(q), hi(q), 0.42), 0.007, far);
      continue;
    }
    // Lamp from the ground up: dark housing, two modules with their lit frames, clear cover, black rim.
    piece(b, -1, m, 0.437, 1.245, (q) => lo(q) - 0.003, (q) => hi(q) + 0.003, 0.0022, gloss);
    piece(b, -1, m, 0.445, 1.235, lo, hi, 0.0034, { color: '#8d959b', rough: 0.24, metal: 0.55 });
    const mix = (v: number) => (q: number) => lerp(lo(q), hi(q), v);
    for (const [q0, q1] of [[0.53, 0.76], [0.795, 1.07]] as const) {
      piece(b, -1, m, q0 + 0.012, q1 - 0.012, mix(0.24), mix(0.82), 0.0048, { color: '#4b545b', rough: 0.1, metal: 0.7 });
      // Lit L: along the lower edge and up the outer one.
      piece(b, -1, m, q0, q1, mix(0.1), mix(0.17), 0.0062, far);
      piece(b, -1, m, q1 - 0.009, q1, mix(0.1), mix(0.82), 0.0062, far, s, 0.5);
      if (level > 2 && q0 > 0.78) for (let i = 0; i < 4; i++) {
        const q = lerp(q0 + 0.035, q1 - 0.07, i / 3);
        piece(b, -1, m, q, q + 0.02, mix(0.32), mix(0.78), 0.006, STUFF.bowl, s, 0.4);
      }
    }
    piece(b, -1, m, 0.44, 1.24, (q) => hi(q) - 0.0025, (q) => hi(q) + 0.0025, 0.0085, chrome);
    piece(b, -1, m, 0.44, 1.24, lo, hi, 0.0095, clear, b.glass);
    // Washer cover, parking sensors.
    const [, n] = b.round(-1, 0.5, 0.55);
    if (level > 2 && m > 0) s.ribbon(Array.from({ length: 17 }, (_, i): P3 => {
      const [r] = b.round(-1, 0.5 + Math.cos((i / 8) * Math.PI) * 0.022, 0.55 + Math.sin((i / 8) * Math.PI) * 0.022);
      return [m * r[0] + n[0] * 0.002, r[1], r[2] + n[2] * 0.002];
    }), n, 0.003, { color: '#8f9294', paint: true, rough: 0.4 });
  }
  if (level > 1) {
    // Slats and uprights in the opening.
    for (const y of [0.35, 0.378, 0.408]) s.pipe(Array.from({ length: 11 }, (_, i): P3 => {
      const x = lerp(-0.43, 0.43, i / 10);
      return [x, y, zf(x, y) + 0.018];
    }), 0.006, black, 5);
    if (level > 2) for (const x of [-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36]) s.box(x, 0.385, zf(x, 0.385) + 0.03, 0.007, 0.12, 0.015, black);
  }
  if (level) badge(b, -1, 0.682, 0.069);
  plate(s, signs, 0.492, zf(0, 0.492) - 0.012, -1, level, PLATE);
}

function back(b: Body, signs: SignAt[]): void {
  const { s, level, zr } = b;
  // Lamps: long and flat, pointed towards the middle, taller at the corner.
  const lo = line([[0.42, 0.902], [0.5, 0.858], [0.6, 0.836], [0.72, 0.83], [0.86, 0.805], [1.1, 0.8]]);
  const hi = line([[0.42, 0.912], [0.47, 0.93], [0.6, 0.94], [0.76, 0.95], [0.9, 0.972], [1.1, 0.965]]);
  const wine: Stuff = { color: '#4a060a', rough: 0.12 };
  for (const m of [1, -1]) {
    // Black lower part, higher at the corners; reflectors above it.
    piece(b, 1, m, 0, 0.99, () => 0.172, line([[0, 0.335], [0.42, 0.34], [0.6, 0.372], [0.82, 0.392], [0.92, 0.36], [0.99, 0.25]]), 0.004, black);
    strip(b, 1, m, 0, 0.5, () => 0.3, 0.012, 0.007, gloss);
    piece(b, 1, m, 0.55, 0.93, line([[0.55, 0.536], [0.75, 0.526], [0.93, 0.545]]), line([[0.55, 0.541], [0.75, 0.55], [0.93, 0.566]]), 0.004, wine);
    if (level < 2) {
      piece(b, 1, m, 0.44, 1.08, lo, hi, 0.005, level ? wine : stop);
      if (level) piece(b, 1, m, 0.52, 1.0, (q) => lerp(lo(q), hi(q), 0.6), (q) => lerp(lo(q), hi(q), 0.75), 0.008, stop);
      continue;
    }
    const mix = (v: number) => (q: number) => lerp(lo(q), hi(q), v);
    piece(b, 1, m, 0.415, 1.095, (q) => lo(q) - 0.005, (q) => hi(q) + 0.005, 0.0022, gloss);
    piece(b, 1, m, 0.43, 1.085, lo, hi, 0.0036, { color: '#4b0508', rough: 0.2, metal: 0.3 });
    // Lit bars: one long over the lid, a hook on the wing; smoked foot with the reversing lamp.
    piece(b, 1, m, 0.5, 0.735, mix(0.7), mix(0.86), 0.0106, stop);
    piece(b, 1, m, 0.55, 0.735, mix(0.16), mix(0.28), 0.0106, stop);
    piece(b, 1, m, 0.77, 1.05, mix(0.74), mix(0.88), 0.0106, stop);
    piece(b, 1, m, 0.77, 0.79, mix(0.36), mix(0.88), 0.0106, stop, s, 0.5);
    piece(b, 1, m, 0.77, 0.98, mix(0.36), mix(0.5), 0.0106, stop);
    piece(b, 1, m, 0.765, 1.07, mix(0.03), mix(0.27), 0.0108, { color: '#1b1d20', rough: 0.12 });
    piece(b, 1, m, 0.8, 0.9, mix(0.08), mix(0.2), 0.0116, { color: '#4a4f54', rough: 0.15, light: 'geri' });
    piece(b, 1, m, 0.42, 1.09, lo, hi, 0.0095, COVER, b.glass);
    piece(b, 1, m, 0.745, 0.753, lo, hi, 0.0105, dark, s, 0.4);
  }
  if (level) badge(b, 1, 0.842, 0.058);
  if (level > 1) {
    letters(b, 'GOLF', 0, 0.752, 0.026, 0.013);
    letters(b, 'eTSI', 0.55, 0.668, 0.022, 0.006);
  }
  plate(s, signs, 0.495, zr(0, 0.495) + 0.012, 1, level, PLATE);
}
/** The round emblem on nose or tail. */
function badge(b: Body, end: -1 | 1, y: number, r: number): void {
  const { s, level } = b;
  const [p, n] = b.round(end, 0, y);
  // Tilted like the sheet metal it sits on.
  const up: P3 = [0, Math.abs(n[2]), -n[1] * Math.sign(n[2])];
  const at = (a: number, c: number, d = 0): P3 => [a * r * end, p[1] + up[1] * c * r + n[1] * d, p[2] + up[2] * c * r + n[2] * d];
  const k = level > 2 ? 32 : 14;
  const disc = (q: number, d: number, stuff: Stuff) => s.sheet([0.001, q].map((e) => Array.from({ length: k + 1 }, (_, i): P3 => at(Math.sin((i / k) * Math.PI * 2) * e, Math.cos((i / k) * Math.PI * 2) * e, d))), () => stuff, undefined, { normals: [0, 1].map(() => Array.from({ length: k + 1 }, () => n)) });
  disc(1.02, 0.011, chrome);
  disc(0.95, 0.0125, gloss);
  if (level > 1) emblem(s, (a, c) => at(a * 0.94, c * 0.94, 0.0145), n, r);
}
const GLYPHS: Record<string, [number, number][][]> = {
  G: [[[1, 0.82], [0.8, 1], [0.2, 1], [0, 0.8], [0, 0.2], [0.2, 0], [0.8, 0], [1, 0.2], [1, 0.48], [0.55, 0.48]]],
  O: [[[0.2, 0], [0, 0.2], [0, 0.8], [0.2, 1], [0.8, 1], [1, 0.8], [1, 0.2], [0.8, 0], [0.2, 0]]],
  L: [[[0, 1], [0, 0], [0.9, 0]]],
  F: [[[0.95, 1], [0, 1], [0, 0]], [[0, 0.52], [0.8, 0.52]]],
  e: [[[0, 0.38], [1, 0.38], [0.95, 0.62], [0.75, 0.74], [0.25, 0.74], [0, 0.55], [0, 0.18], [0.25, 0], [0.9, 0]]],
  T: [[[0, 1], [1, 1]], [[0.5, 1], [0.5, 0]]],
  S: [[[1, 0.86], [0.8, 1], [0.2, 1], [0, 0.8], [0.15, 0.55], [0.85, 0.45], [1, 0.22], [0.8, 0], [0.2, 0], [0, 0.14]]],
  I: [[[0.5, 1], [0.5, 0]]],
};
/** Chrome letters on the tailgate, `x` is their middle. */
function letters(b: Body, text: string, x: number, y: number, h: number, space: number): void {
  const w = h * 1.05;
  const all = text.length * w + (text.length - 1) * space;
  [...text].forEach((c, i) => {
    const x0 = x - all / 2 + i * (w + space);
    for (const l of GLYPHS[c] ?? []) {
      const n = b.round(1, Math.abs(x0), y)[1];
      b.s.ribbon(l.map(([a, v]): P3 => [x0 + a * w, y + v * h, b.zr(x0 + a * w, y + v * h) + 0.004]), [Math.sign(x0) * n[0], n[1], n[2]], h * 0.2, LETTER);
    }
  });
}

/** Doors, tailgate, fuel flap and sill, where they are on the real one. */
function seams(b: Body): void {
  const { s, level } = b;
  const path = (l: Line, n: number): [number, number][] => {
    // Points on straight pieces, close enough together to follow the skin.
    const out: [number, number][] = [];
    for (let i = 0; i + 1 < l.length; i++) for (let k = 0; k < n; k++) out.push([lerp(l[i]![0], l[i + 1]![0], k / n), lerp(l[i]![1], l[i + 1]![1], k / n)]);
    out.push(l.at(-1)!);
    return out;
  };
  const n = level > 2 ? 3 : 1;
  for (const m of [1, -1]) {
    // Front edge of the front door, the split between the doors, the slanted rear edge that bends into the sill line.
    b.sideGap(m, path([[-0.84, 0.885], [-0.825, 0.78], [-0.818, 0.6], [-0.805, 0.4], [-0.785, 0.3], [-0.76, 0.262], [-0.7, 0.252], [0.215, 0.252]], n));
    b.sideGap(m, path([[0.25, 0.945], [0.225, 0.8], [0.215, 0.6], [0.215, 0.42], [0.225, 0.252]], n));
    b.sideGap(m, path([[0.225, 0.252], [0.66, 0.256], [0.77, 0.275], [0.85, 0.33], [0.93, 0.44], [1.02, 0.57], [1.12, 0.72], [1.21, 0.86], [1.285, 1.012]], n));
    b.sideGap(m, path([[-0.88, 0.222], [-0.4, 0.222], [0.4, 0.222], [0.98, 0.222]], n * 2));
    // Bumpers against the wings.
    b.sideGap(m, path([[-1.62, 0.33], [-1.66, 0.5], [-1.72, 0.68]], n));
    b.sideGap(m, path([[1.7, 0.42], [1.75, 0.6], [1.79, 0.79]], n));
    // Tailgate: from the lamp down and round to the middle.
    const lid = path([[0.748, 0.83], [0.745, 0.74], [0.735, 0.685], [0.7, 0.645], [0.64, 0.63], [0.3, 0.622], [0, 0.62]], n);
    const on = lid.map(([q, y]) => b.round(1, q, y));
    gap(s, on.map(([p]): P3 => [m * p[0], p[1], p[2]]), on.map(([, v]): P3 => [m * v[0], v[1], v[2]]), level);
  }
  // The flap is on the right.
  b.sideGap(1, Array.from({ length: 24 }, (_, i): [number, number] => {
    const [c, q] = [Math.cos((i / 24) * Math.PI * 2), Math.sin((i / 24) * Math.PI * 2)];
    return [1.52 + Math.sign(c) * Math.abs(c) ** 0.6 * 0.098, 0.868 + Math.sign(q) * Math.abs(q) ** 0.6 * 0.072];
  }), true);
}
