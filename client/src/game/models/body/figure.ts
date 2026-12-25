import { clamp, smooth } from '../../math';
import { Corners, need, type Pull, type Ring, type V3 } from './loft';
import { AREA, BOTTOM, SPAN, STEP, TOP, warp } from './paint';

export const BONES = ['hips', 'torso', 'head', 'armL', 'foreL', 'armR', 'foreR', 'legL', 'shinL', 'legR', 'shinR', 'footL', 'footR'] as const;
export const B = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<(typeof BONES)[number], number>;
/** What a surface is coloured by. `eye` and `sole` have colours of their own. */
export const SLOT = { skin: 0, top: 1, bottom: 2, shoe: 3, hair: 4, dark: 5, eye: 8, sole: 9 } as const;
/** Hair cuts of men and women, for channel 3. */
export const CUT = { kisa: 0, yana: 1, kivircik: 2, seyrek: 3, uzun: 0, topuz: 1, at: 2 } as const;

/** Proportions: 0 man, 1 woman; belly and breadth from -0.5 (thin) to 1.2; width of the clothes. */
export interface Shape { fem: number; fat: number; cut: number }
export type Level = 0 | 1 | 2;
interface Detail { sides: number; rings: number; head: [number, number]; fine: boolean }
const DETAIL: Record<Level, Detail> = {
  2: { sides: 30, rings: 30, head: [46, 40], fine: true },
  1: { sides: 16, rings: 16, head: [22, 22], fine: true },
  0: { sides: 8, rings: 8, head: [9, 10], fine: false },
};
const R = (c: V3, rx: number, rf: number, rb: number, w: Pull, p = 1): Ring => ({ c, rx, rf, rb, w, p });
const bell = (x: number, y: number, x0: number, y0: number, sx: number, sy: number) => Math.exp(-(((x - x0) / sx) ** 2) - ((y - y0) / sy) ** 2);

/** The whole wardrobe on one body, 1.76 m tall, looking towards -z, arms hanging. Variants that are not worn are left out later. */
export function figure(level: Level, s: Shape, only?: ConstructorParameters<typeof Corners>[0]): Corners {
  const c = new Corners(only);
  const d = DETAIL[level];
  const mix = (man: number, woman: number) => man + (woman - man) * s.fem;
  const f = s.fat;
  const belly = Math.max(-0.3, f);
  const { hips, torso, head } = B;
  const trunk = (t: number): Pull => ({ [hips]: 1 - t, [torso]: t });

  // ------------------------------------------------------------ trunk
  const chest: [number, number, number, number, number, number][] = [
    // y, half width, front, back, z, roundness
    [0.918, mix(0.181, 0.193) + f * 0.026, mix(0.12, 0.121) + belly * 0.03, mix(0.13, 0.144) + f * 0.018, 0.002, 0.88],
    [0.985, mix(0.174, 0.182) + f * 0.028, mix(0.118, 0.116) + belly * 0.045, mix(0.122, 0.13) + f * 0.014, 0.001, 0.88],
    [1.06, mix(0.158, 0.143) + f * 0.032, mix(0.109, 0.099) + belly * 0.056, mix(0.101, 0.094) + f * 0.014, 0, 0.88],
    [1.14, mix(0.161, 0.143) + f * 0.028, mix(0.112, 0.102) + belly * 0.05, mix(0.102, 0.095) + f * 0.012, 0, 0.88],
    [1.22, mix(0.171, 0.151) + f * 0.02, mix(0.12, 0.111) + belly * 0.034, mix(0.109, 0.1) + f * 0.01, 0, 0.88],
    [1.295, mix(0.18, 0.157) + f * 0.014, mix(0.124, 0.115) + belly * 0.016, mix(0.115, 0.104) + f * 0.008, 0.001, 0.88],
    [1.35, mix(0.174, 0.151) + f * 0.01, mix(0.117, 0.107) + belly * 0.008, mix(0.115, 0.103) + f * 0.006, 0.003, 0.9],
    [1.405, mix(0.157, 0.137) + f * 0.008, mix(0.099, 0.091), mix(0.106, 0.095), 0.006, 0.92],
    [1.443, mix(0.126, 0.11) + f * 0.006, mix(0.083, 0.077), mix(0.093, 0.085), 0.01, 0.96],
    [1.472, mix(0.092, 0.08), 0.067, 0.076, 0.013, 1],
    [1.494, mix(0.063, 0.057), 0.056, 0.059, 0.012, 1],
  ];
  const pullTop = (y: number): Pull => trunk(smooth(0.93, 1.14, y));
  const wide = s.cut * 0.012;
  const topRings = chest.map(([y, rx, rf, rb, z, p]) => R([0, y, z], rx + wide * smooth(1.35, 0.95, y), rf + wide * smooth(1.35, 0.95, y), rb + wide * smooth(1.35, 0.95, y), pullTop(y), p));
  // Turned in at the hem and at the neck, so that the cloth has a thickness.
  const first = topRings[0]!;
  topRings.unshift({ ...first, c: [0, 0.94, first.c[2]], rx: first.rx - 0.013, rf: first.rf - 0.013, rb: first.rb - 0.013 });
  const last = topRings.at(-1)!;
  topRings.push({ ...last, c: [0, 1.486, 0.012], rx: last.rx - 0.008, rf: last.rf - 0.008, rb: last.rb - 0.008 });
  const bust = (u: number, v: number) => {
    const x = (0.5 - u) * 1.02;
    const y = 0.94 + v * 0.62;
    const folds = d.fine ? Math.sin(u * 38 + v * 9) * 0.0022 * smooth(0.45, 0.05, v) + Math.sin(u * 17 - v * 21) * 0.0016 : 0;
    const breast = s.fem * 0.034 * (bell(x, y, 0.105, 1.275, 0.075, 0.062) + bell(x, y, -0.105, 1.275, 0.075, 0.062));
    const pecs = (1 - s.fem) * 0.009 * (bell(x, y, 0.09, 1.3, 0.08, 0.05) + bell(x, y, -0.09, 1.3, 0.08, 0.05));
    const blades = 0.006 * (bell(Math.abs(u - 0.5) * 2, y, 0.76, 1.31, 0.12, 0.07));
    return folds + breast + pecs + blades;
  };
  const top = { slot: SLOT.top, shift: STEP.top };
  byHeight(c, topRings, { ...top, steps: d.rings, sides: d.sides, area: AREA.top, push: bust }, SPAN.top);

  // ------------------------------------------------------------ neck and collars
  c.tube([
    R([0, 1.425, 0.012], 0.066, 0.056, 0.062, { [torso]: 1 }), R([0, 1.475, 0.012], mix(0.055, 0.0475), mix(0.051, 0.045), 0.054, { [torso]: 0.85, [head]: 0.15 }),
    R([0, 1.515, 0.008], mix(0.0505, 0.042), mix(0.0485, 0.041), 0.051, { [torso]: 0.45, [head]: 0.55 }), R([0, 1.555, 0.004], mix(0.052, 0.044), 0.05, 0.055, { [head]: 1 }), R([0, 1.6, 0.006], 0.055, 0.04, 0.066, { [head]: 1 }),
  ], { slot: SLOT.skin, rough: 0.6, steps: d.fine ? 9 : 4, sides: Math.max(8, d.sides - 8), area: AREA.skin });
  if (d.fine) {
    // Rib of a T-shirt or jumper.
    const rib = (need_: number, h: number, out: number) =>
      c.tube([R([0, 1.479, 0.012], 0.066 + out, 0.06 + out, 0.063 + out, { [torso]: 1 }), R([0, 1.487 + h * 0.4, 0.012], 0.066 + out, 0.061 + out, 0.0625 + out, { [torso]: 1 }), R([0, 1.487 + h, 0.012], 0.06 + out * 0.6, 0.055 + out * 0.5, 0.0585 + out * 0.5, { [torso]: 0.9, [head]: 0.1 }), R([0, 1.48, 0.012], 0.055, 0.05, 0.055, { [torso]: 1 })],
        { slot: SLOT.top, need: need_, steps: 7, sides: d.sides, area: AREA.collar });
    rib(need(1, TOP.tisort), 0.012, -0.002);
    rib(need(1, TOP.kazak), 0.018, 0.002);
    // Shirt collar: open at the front, folded over, with two points.
    const n = level === 2 ? 26 : 14;
    const tall = (need_: number, h: number, fall: number, gap: number) => {
      const rows: V3[][] = [];
      for (const [up, out] of [[0, 0.002], [h * 0.75, 0.0], [h, 0.004], [h * 0.8, 0.0105], [h * 0.35 - fall, 0.0135 + fall * 0.5]] as const)
        rows.push(Array.from({ length: n + 1 }, (_, j): V3 => {
          const u = gap + ((1 - gap * 2) * j) / n;
          const g = -Math.PI / 2 + u * Math.PI * 2;
          const front = smooth(0.24, gap, Math.min(u, 1 - u));
          const r = 0.0585 + out + (out > 0.01 ? front * 0.008 : 0);
          // The points hang lower than the rest.
          const drop = out > 0.01 ? front * (0.026 + fall) : 0;
          return [Math.cos(g) * r * 1.04, 1.485 + up - drop - front * 0.008, 0.012 + Math.sin(g) * r * 0.95 - (out > 0.01 ? front * 0.012 : 0)];
        }));
      const uv = (i: number, j: number): [number, number] => [AREA.collar.x + (AREA.collar.w * j) / n, AREA.collar.y + (AREA.collar.h * i) / 4];
      const w = (i: number): Pull => (i === 2 ? { [torso]: 0.8, [head]: 0.2 } : { [torso]: 1 });
      const part = { slot: SLOT.top, need: need_ };
      c.grid(rows, uv, w, part, { flip: true });
      c.grid(rows, uv, w, part);
    };
    tall(need(1, TOP.gomlek), 0.036, 0.004, 0.035);
    tall(need(1, TOP.mont), 0.046, 0.0, 0.05);
  }

  // ------------------------------------------------------------ arms
  for (const m of [-1, 1] as const) {
    const [arm, fore] = m < 0 ? [B.armL, B.foreL] : [B.armR, B.foreR];
    const sh = mix(1, 0.9);
    // From the hand up to the neck, so that the cloth runs over the shoulder in one piece.
    const line: [number, number, number, number, number, Pull][] = [
      // x, y, z, half width, depth
      [0.257, 0.9, 0.002, 0.029, 0.033, { [fore]: 1 }], [0.2535, 0.95, 0.005, 0.0345, 0.0385, { [fore]: 1 }], [0.246, 1.04, 0.011, 0.0405, 0.0445, { [fore]: 1 }],
      [0.24, 1.095, 0.014, 0.0425, 0.0455, { [fore]: 0.85, [arm]: 0.15 }], [0.235, 1.137, 0.016, 0.0425, 0.0455, { [fore]: 0.5, [arm]: 0.5 }], [0.231, 1.18, 0.014, 0.0435, 0.047, { [fore]: 0.12, [arm]: 0.88 }],
      [0.2205, 1.26, 0.012, 0.0465, 0.0515, { [arm]: 1 }], [0.2065, 1.335, 0.01, 0.0485, 0.056, { [arm]: 0.95, [torso]: 0.05 }], [0.187, 1.387, 0.009, 0.0475, 0.0565, { [arm]: 0.72, [torso]: 0.28 }],
      [0.153, 1.42, 0.01, 0.0425, 0.0545, { [arm]: 0.35, [torso]: 0.65 }], [0.112, 1.44, 0.012, 0.0335, 0.0485, { [torso]: 1 }], [0.075, 1.447, 0.013, 0.023, 0.04, { [torso]: 1 }],
    ];
    const at = (x: number, y: number) => m * (x - (1 - sh) * 0.2 * smooth(1.0, 1.4, y) - (1 - sh) * 0.1);
    const ring = (k: (typeof line)[number], thick: number): Ring => {
      const [x, y, z, rx, r, w] = k;
      const q = mix(1, 0.88) * (1 + f * 0.13 * smooth(0.95, 1.3, y));
      return R([at(x, y), y, z], rx * q + thick, r * q + thick, r * q + thick, w);
    };
    const skinRough = 0.6;
    // Bare arm under everything; the sleeves hide what they cover.
    c.tube(line.slice(0, 8).map((k) => ring(k, -0.0055)), { slot: SLOT.skin, rough: skinRough, need: need(1, TOP.tisort), steps: Math.round(d.rings * 0.6), sides: Math.max(6, d.sides - 12), area: AREA.skin });
    const bunch = (v: number, u: number) => (d.fine ? (Math.sin(v * 95 + Math.sin(u * 6.28) * 2.2) * 0.0024 * (Math.exp(-(((v - 0.33) / 0.09) ** 2)) + Math.exp(-(((v - 0.05) / 0.05) ** 2))) + Math.sin(v * 31 + u * 11) * 0.0016) : 0);
    const loose = 0.0055 + s.cut * 0.006;
    const cuff = ring(line[0]!, loose - 0.012);
    c.tube([{ ...cuff, c: [cuff.c[0], 0.915, cuff.c[2]] }, ...line.map((k) => ring(k, loose))], { slot: SLOT.top, need: need(1, TOP.gomlek, TOP.kazak, TOP.mont), shift: STEP.sleeve, steps: d.rings, sides: Math.max(6, d.sides - 8), area: AREA.sleeve, push: (u, v) => bunch(v, u) });
    if (d.fine || level === 0) {
      const short: Ring[] = line.slice(5).map((k) => ring(k, 0.006));
      const edge = R([at(0.229, 1.205), 1.205, 0.014], 0.055, 0.0615, 0.0615, { [arm]: 1 });
      short.splice(0, 1, { ...edge, rx: edge.rx - 0.011, rf: edge.rf - 0.011, rb: edge.rb - 0.011, c: [edge.c[0], 1.215, edge.c[2]] }, edge);
      c.tube(short, { slot: SLOT.top, need: need(1, TOP.tisort), steps: Math.round(d.rings * 0.6), sides: Math.max(6, d.sides - 8), area: { ...AREA.sleeve, y: AREA.sleeve.y, h: AREA.sleeve.h * 0.55 }, push: (u, v) => (d.fine ? Math.sin(v * 17 + u * 12.6) * 0.0018 : 0) });
    }

    // ---------------------------------------------------------- hands: palm, four bent fingers, thumb
    const hw: Pull = { [fore]: 1 };
    const skin = { slot: SLOT.skin, rough: 0.58 };
    const hz = mix(1, 0.88);
    const X = m * 0.2585 - m * (1 - sh) * 0.1;
    c.tube([
      R([X, 0.835 - 0.032, -0.006], 0.0125 * hz, 0.036 * hz, 0.034 * hz, hw, 0.8), R([X, 0.835, -0.004], 0.0145 * hz, 0.039 * hz, 0.035 * hz, hw, 0.82),
      R([X, 0.868, -0.001], 0.0165 * hz, 0.033 * hz, 0.031 * hz, hw, 0.9), R([X - m * 0.001, 0.892, 0.001], 0.0195 * hz, 0.0245 * hz, 0.0255 * hz, hw), R([X - m * 0.0015, 0.925, 0.003], 0.0215 * hz, 0.0265 * hz, 0.0275 * hz, hw),
    ], { ...skin, steps: d.fine ? 9 : 4, sides: d.fine ? 14 : 6, area: { ...AREA.hand, y: AREA.hand.y + 128, h: 128 }, caps: 1 });
    if (level === 2) {
      for (const [i, len] of [[0, 0.068], [1, 0.077], [2, 0.072], [3, 0.057]] as const) {
        const z = (-0.03 + i * 0.0205) * hz;
        const curl = 0.0075 + i * 0.002;
        const r = (i === 3 ? 0.0088 : 0.0103) * hz;
        const y0 = 0.812 - (i === 3 ? -0.006 : 0) - (i === 0 ? -0.002 : 0);
        c.tube([0, 0.38, 0.72, 0.94, 1].map((t) => R([X - m * curl * t * t * 3.6, y0 - len * t, z * (1 - t * 0.1)], r * (1 - t * 0.2) * (t === 1 ? 0.45 : 1), r * (1 - t * 0.2) * (t === 1 ? 0.45 : 1), r * (1 - t * 0.2) * (t === 1 ? 0.45 : 1), hw)).reverse(),
          { ...skin, steps: 8, sides: 8, area: { x: AREA.hand.x + 96, y: AREA.hand.y, w: 30, h: 100 }, caps: 1 });
      }
    } else {
      c.tube([R([X - m * 0.019, 0.742, -0.004], 0.006, 0.026, 0.024, hw, 0.8), R([X - m * 0.012, 0.76, -0.004], 0.0085, 0.033, 0.031, hw, 0.75), R([X, 0.812, -0.005], 0.0118, 0.0375, 0.035, hw, 0.8)].map((r) => ({ ...r, rf: r.rf * hz, rb: r.rb * hz })),
        { ...skin, steps: d.fine ? 5 : 3, sides: d.fine ? 12 : 5, area: { ...AREA.hand, h: 128 }, caps: 1 });
    }
    if (d.fine) c.tube([
      R([X - m * 0.012, 0.797, -0.058], 0.0052, 0.0052, 0.0052, hw), R([X - m * 0.0105, 0.806, -0.0555], 0.0085, 0.0085, 0.0085, hw), R([X - m * 0.007, 0.834, -0.045], 0.0098, 0.0098, 0.0098, hw), R([X - m * 0.003, 0.866, -0.024], 0.0125, 0.0125, 0.0125, hw),
    ], { ...skin, steps: level === 2 ? 9 : 5, sides: level === 2 ? 9 : 6, area: { x: AREA.hand.x + 96, y: AREA.hand.y, w: 30, h: 100 }, caps: 1 });
  }

  // ------------------------------------------------------------ trousers
  const [legL, legR] = [B.legL, B.legR];
  const seat: Ring[] = [
    R([0, 0.812, 0.012], 0.045, 0.04, 0.05, { [hips]: 1 }), R([0, 0.84, 0.008], 0.115, 0.082, 0.1, { [hips]: 1 }), R([0, 0.88, 0.004], mix(0.158, 0.17) + f * 0.02, mix(0.103, 0.104) + belly * 0.016, mix(0.12, 0.135) + f * 0.014, { [hips]: 1 }, 0.9),
    R([0, 0.94, 0.002], mix(0.16, 0.168) + f * 0.024, mix(0.103, 0.102) + belly * 0.026, mix(0.111, 0.122) + f * 0.012, { [hips]: 1 }, 0.88), R([0, 1.0, 0.001], mix(0.153, 0.15) + f * 0.026, mix(0.101, 0.096) + belly * 0.034, mix(0.099, 0.1) + f * 0.012, trunk(0.3), 0.88),
  ];
  c.tube(seat, { slot: SLOT.bottom, steps: Math.max(6, d.rings >> 1), sides: d.sides, area: AREA.pelvis, push: (u, v) => 0.008 * (bell(Math.min(u, 1 - u), v, 0.09, 0.42, 0.06, 0.2)) });
  for (const m of [-1, 1] as const) {
    const [leg, shin, foot] = m < 0 ? [legL, B.shinL, B.footL] : [legR, B.shinR, B.footR];
    const w = s.cut;
    const g = 1 + f * 0.11;
    const thigh = mix(1, 1.05) * g;
    const line: Ring[] = [
      R([m * 0.0965, 0.088, 0.006], 0.051 + w * 0.016, 0.058 + w * 0.014, 0.056 + w * 0.014, { [shin]: 1 }), R([m * 0.0965, 0.07, 0.006], 0.058 + w * 0.02, 0.067 + w * 0.018, 0.064 + w * 0.016, { [shin]: 0.9, [foot]: 0.1 }),
      R([m * 0.0965, 0.12, 0.007], 0.0555 + w * 0.019, 0.0625 + w * 0.017, 0.0625 + w * 0.016, { [shin]: 1 }), R([m * 0.096, 0.21, 0.011], 0.0545 + w * 0.016, 0.0565 + w * 0.015, 0.0635 + w * 0.012, { [shin]: 1 }),
      R([m * 0.0945, 0.35, 0.009], (0.0605 + w * 0.011) * g, (0.0585 + w * 0.012) * g, (0.0745 + w * 0.006) * g, { [shin]: 1 }), R([m * 0.0935, 0.45, 0.003], 0.0605 + w * 0.01, 0.0645 + w * 0.009, 0.0635 + w * 0.009, { [shin]: 0.85, [leg]: 0.15 }),
      R([m * 0.093, 0.505, 0], 0.0615 + w * 0.009, 0.0685 + w * 0.007, 0.063 + w * 0.009, { [shin]: 0.5, [leg]: 0.5 }), R([m * 0.092, 0.56, 0], 0.065 + w * 0.008, 0.07 + w * 0.007, 0.066 + w * 0.008, { [shin]: 0.12, [leg]: 0.88 }),
      R([m * 0.0905, 0.68, 0], (0.0755 + w * 0.006) * thigh, (0.084 + w * 0.005) * thigh, (0.081 + w * 0.006) * thigh, { [leg]: 1 }), R([m * 0.0885, 0.8, 0.001], (0.0855 + w * 0.004) * thigh, (0.0945 + w * 0.003) * thigh, (0.1 + w * 0.003) * thigh, { [leg]: 0.9, [hips]: 0.1 }),
      R([m * 0.084, 0.875, 0.003], 0.0845 * thigh, 0.1 * g, mix(0.116, 0.125) * g, { [leg]: 0.6, [hips]: 0.4 }), R([m * 0.074, 0.935, 0.003], 0.07 * g, 0.088 * g, 0.095 * g, { [leg]: 0.15, [hips]: 0.85 }),
    ];
    const folds = (u: number, v: number) => (d.fine ? Math.sin(v * 120 + Math.sin(u * 6.28 + m) * 2.5) * 0.0032 * Math.exp(-(((v - 0.05) / 0.055) ** 2)) + Math.sin(v * 88 + u * 5) * 0.0022 * Math.exp(-(((v - 0.5) / 0.05) ** 2)) + Math.sin(u * 19 + v * 13 * m) * 0.0013 : 0);
    byHeight(c, line, { slot: SLOT.bottom, shift: STEP.leg, steps: Math.round(d.rings * 1.15), sides: Math.max(6, d.sides - 6), area: AREA.leg, push: folds }, SPAN.leg);

    // ---------------------------------------------------------- shoes: along the foot, over a sole
    const X = m * 0.0985;
    const fw: Pull = { [foot]: 1 };
    const up: V3 = [0, 1, 0];
    const t = (z: number, half: number, h: number, y = 0.014): Ring => R([X + m * (z < -0.05 ? (0.05 + z) * -0.04 : 0), y, z], half, 0.004, h, fw, 0.86);
    c.tube([t(0.083, 0.02, 0.03), t(0.076, 0.0305, 0.062), t(0.05, 0.0365, 0.088), t(0.012, 0.0385, 0.1), t(-0.03, 0.0395, 0.084), t(-0.075, 0.0435, 0.062), t(-0.12, 0.0475, 0.0475), t(-0.158, 0.0445, 0.0385), t(-0.181, 0.033, 0.0285), t(-0.19, 0.014, 0.014)],
      { slot: SLOT.shoe, rough: 0.55, steps: d.fine ? 16 : 6, sides: d.fine ? Math.max(12, d.sides - 12) : 6, area: AREA.shoe, back: up, caps: 3 });
    if (d.fine) c.tube([0.09, 0.083, 0.045, -0.02, -0.08, -0.13, -0.17, -0.192, -0.199].map((z, i) => R([X + m * (z < -0.05 ? (0.05 + z) * -0.04 : 0), 0.0115, z], [0.018, 0.0335, 0.0405, 0.041, 0.0475, 0.0515, 0.046, 0.03, 0.012][i]!, 0.0115, 0.0115, fw, 0.45)), { slot: SLOT.sole, rough: 0.8, steps: 11, sides: 10, area: AREA.plain, back: up, caps: 3 });
  }
  // Skirt over both legs, down to the calves.
  const swing = (x: number): Pull => ({ [legL]: smooth(0.12, -0.12, x), [legR]: smooth(-0.12, 0.12, x) });
  {
    const rings: Ring[] = [[0.27, 0.196, 0.172, 0.182], [0.25, 0.208, 0.184, 0.194], [0.48, 0.2, 0.168, 0.18], [0.72, 0.196, 0.146, 0.163], [0.86, 0.19, 0.13, 0.15], [0.95, 0.177, 0.115, 0.13], [1.0, 0.16, 0.105, 0.11]].map(([y, rx, rf, rb]) => R([0, y!, 0.004], rx! + f * 0.02, rf! + belly * 0.02, rb! + f * 0.014, { [hips]: 1 }, 0.94));
    const n = d.fine ? d.sides + 6 : 9;
    const before = c.pos.length / 3;
    c.tube(rings, { slot: SLOT.bottom, need: need(2, BOTTOM.etek), steps: d.fine ? Math.round(d.rings * 0.7) : 6, sides: n, area: { ...AREA.leg, x: AREA.leg.x + STEP.leg * BOTTOM.etek }, push: (u, v) => (d.fine ? (Math.sin(u * Math.PI * 2 * 7 + 0.6) * 0.009 + Math.sin(u * Math.PI * 2 * 12) * 0.0035) * (1 - v) ** 1.2 : 0) });
    // Hangs from the hips and follows whichever leg is nearer.
    for (let i = before; i < c.pos.length / 3; i++) {
      const [x, y] = [c.pos[i * 3]!, c.pos[i * 3 + 1]!];
      const down = smooth(0.92, 0.72, y);
      const [a, b] = [swing(x)[legL]!, swing(x)[legR]!];
      if (down > 0.5) (c.bone[i * 2] = legL), (c.bone[i * 2 + 1] = legR), (c.weight[i] = b / (a + b || 1));
      else (c.bone[i * 2] = hips), (c.bone[i * 2 + 1] = a > b ? legL : legR), (c.weight[i] = down * Math.abs(a - b));
    }
  }

  heads(c, level, s, d);
  return c;
}

function byHeight(c: Corners, rings: Ring[], o: Parameters<Corners['tube']>[1], span: readonly [number, number]): void {
  const before = c.uv.length / 2;
  c.tube(rings, o);
  for (let i = before; i < c.uv.length / 2; i++) c.uv[i * 2 + 1] = o.area.y + o.area.h * clamp(1 - (c.pos[i * 3 + 1]! - span[0]) / (span[1] - span[0]), 0.004, 0.996);
}

// -------------------------------------------------------------- head

/** Outline of the skull from the chin up: height, half width, depth to face and nape, centre. */
const SKULL: [number, number, number, number, number][] = [
  [1.546, 0.02, 0.03, 0.012, -0.04], [1.55, 0.036, 0.048, 0.03, -0.03], [1.563, 0.0485, 0.0605, 0.05, -0.021], [1.583, 0.0565, 0.0705, 0.066, -0.013], [1.61, 0.0635, 0.0795, 0.079, -0.006],
  [1.64, 0.0695, 0.0865, 0.0885, -0.001], [1.672, 0.0735, 0.0905, 0.0945, 0.002], [1.705, 0.0745, 0.0895, 0.0965, 0.005], [1.734, 0.0685, 0.0805, 0.0895, 0.007], [1.756, 0.0535, 0.0615, 0.0705, 0.009], [1.769, 0.033, 0.0375, 0.043, 0.01], [1.7745, 0.012, 0.013, 0.015, 0.011],
];
const skull = (y: number, s: Shape): [number, number, number, number] => {
  let i = 0;
  while (i < SKULL.length - 2 && y > SKULL[i + 1]![0]) i++;
  const [a, b] = [SKULL[i]!, SKULL[i + 1]!];
  const t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
  const k = t * t * (3 - 2 * t) * 0.35 + t * 0.65;
  const v = (n: 1 | 2 | 3 | 4) => a[n] + (b[n] - a[n]) * k;
  const jaw = 1 - s.fem * 0.075 * smooth(1.63, 1.56, y) + s.fat * 0.07 * smooth(1.68, 1.58, y);
  return [v(1) * jaw * (1 - s.fem * 0.02), v(2) * (1 - s.fem * 0.02), v(3), v(4)];
};
/** Nose, brow, eyes, cheeks, lips and chin, as a push outwards at x (sideways) and y (height). */
function features(x: number, y: number, s: Shape): number {
  const ax = Math.abs(x);
  const nose = smooth(1.685, 1.631, y) * smooth(1.6135, 1.6225, y);
  const width = 0.0062 + 0.0052 * smooth(1.655, 1.625, y);
  const small = 1 - s.fem * 0.2;
  return (
    nose * 0.0225 * small * Math.exp(-((x / width) ** 2)) + 0.0065 * bell(ax, y, 0.0115, 1.6245, 0.005, 0.0055) * small +
    0.0045 * (1 - s.fem * 0.7) * bell(ax, y, 0.027, 1.687, 0.02, 0.0065) -
    0.0118 * bell(ax, y, 0.0295, 1.6655, 0.0185, 0.0122) - 0.003 * bell(x, y, 0, 1.679, 0.011, 0.009) +
    0.0045 * bell(ax, y, 0.047, 1.643, 0.017, 0.013) - 0.0035 * (1 - s.fat) * bell(ax, y, 0.047, 1.603, 0.016, 0.016) +
    (0.0058 + s.fem * 0.0014) * bell(x, y, 0, 1.6025, 0.0165, 0.0042) + (0.0062 + s.fem * 0.0014) * bell(x, y, 0, 1.592, 0.0145, 0.0044) - 0.0042 * bell(x, y, 0, 1.5975, 0.024, 0.0016) - 0.003 * bell(x, y, 0, 1.5825, 0.018, 0.0045) +
    0.0065 * (1 - s.fem * 0.3) * bell(x, y, 0, 1.5665, 0.018, 0.0105) - 0.0014 * bell(x, y, 0, 1.612, 0.003, 0.0045)
  );
}

function heads(c: Corners, level: Level, s: Shape, d: Detail): void {
  const w: Pull = { [B.head]: 1 };
  const [cols, rows] = d.head;
  const heights = Array.from({ length: rows + 1 }, (_, i) => {
    // Rows are closest where the face is.
    const t = i / rows;
    return 1.546 + (1.7745 - 1.546) * (t + Math.sin(t * Math.PI * 2) * 0.055);
  });
  /** Turn around the head; more corners at the front. */
  const turn = (j: number, n: number) => {
    const u = j / n;
    return u + (Math.sin(u * Math.PI * 2) * 0.62) / (Math.PI * 2) * (level ? 1 : 0.5);
  };
  const surface = (u: number, y: number, out = 0, face = true): V3 => {
    const [rx, rf, rb, z] = skull(y, s);
    const g = Math.PI / 2 + u * Math.PI * 2;
    const [co, si] = [Math.cos(g), Math.sin(g)];
    const x = co * rx;
    const push = face && si < 0 ? features(x, y, s) * smooth(0, -0.45, si) : 0;
    // The nose points forwards, everything else away from the middle.
    const fwd = push > 0 && Math.abs(x) < 0.03 ? push : 0;
    // Hair stands off sideways at the temples and upwards at the crown; sideways up there would tear a hole into its top.
    const up = smooth(1.69, 1.768, y);
    const k = push - fwd + out * Math.sqrt(1 - up * up);
    const r = si < 0 ? rf : rb;
    return [co * Math.max(0, rx + k), y + out * up, z + si * Math.max(0, r + k) - fwd];
  };
  const face = heights.map((y) => Array.from({ length: cols + 1 }, (_, j) => surface(turn(j, cols), y)));
  heights.push(heights.at(-1)! + 0.0008);
  c.grid(crownOf(face, 0.0008), (i, j) => [AREA.face.x + AREA.face.w * warp(turn(j, cols)), AREA.face.y + AREA.face.h * (1 - (heights[i]! - SPAN.face[0]) / (SPAN.face[1] - SPAN.face[0]))], () => w, { slot: SLOT.skin, rough: 0.55, shift: STEP.face }, { wrap: true });
  if (level) for (const m of [-1, 1] as const) {
    eye(c, m, w, level, s);
    ear(c, m, w, level);
  }
  hair(c, level, s, d, (rows, over) => crownOf(rows, over), surface, turn);
}
/** Closes a shell at the top with a last ring that is a single point. */
function crownOf(rows: V3[][], over: number): V3[][] {
  // All the way round: the last corner is the first one, whatever the locks do there.
  for (const r of rows) r[r.length - 1] = r[0]!;
  const last = rows.at(-1)!;
  const n = last.length - 1;
  const mid = last.slice(0, n).reduce<V3>((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n, a[2] + p[2] / n], [0, 0, 0]);
  return [...rows, last.map((): V3 => [mid[0], mid[1] + over, mid[2]])];
}

/** Ball with iris, and two lids that leave an almond open. */
function eye(c: Corners, m: number, w: Pull, level: Level, s: Shape): void {
  const o: V3 = [m * 0.0312, 1.6655, -0.0728];
  const r = 0.0126;
  const at = (lon: number, lat: number, q: number): V3 => [o[0] + Math.sin(lon) * Math.cos(lat) * q, o[1] + Math.sin(lat) * q, o[2] - Math.cos(lon) * Math.cos(lat) * q];
  const [n, k] = level === 2 ? [12, 8] : [6, 4];
  const ball = Array.from({ length: k + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => at((0.5 - j / n) * -2.3, (i / k - 0.5) * 1.5, r)));
  c.grid(ball, (i, j) => {
    const [x, y] = [ball[i]![j]![0] - o[0], ball[i]![j]![1] - o[1]];
    return [AREA.eye.x + 64 + (x / r) * 62, AREA.eye.y + 64 - (y / r) * 62];
  }, () => w, { slot: SLOT.eye, rough: 0.12 });
  // Opening: highest a little towards the nose, corners at ±65°.
  const lid = (upper: boolean, lon: number) => {
    const t = clamp(1 - (lon / 1.12) ** 2, 0, 1);
    const tilt = lon * m * 0.07;
    return upper ? 0.02 + 0.3 * t ** 0.75 * (1 + s.fem * 0.18) + tilt : 0.0 - 0.25 * t ** 0.9 + tilt;
  };
  for (const upper of [true, false]) {
    const rows = [0, 0.25, 0.6, 1].map((q) =>
      Array.from({ length: n + 1 }, (_, j) => {
        const lon = (0.5 - j / n) * -2.5;
        const from = lid(upper, lon);
        const to = upper ? 1.25 : -1.25;
        return at(lon, from + (to - from) * q, r * (q === 0 ? 1.03 : q < 0.5 ? 1.09 : q < 1 ? 1.06 : 0.86));
      }));
    c.grid(rows, () => [AREA.skin.x + 40, AREA.skin.y + 40], () => w, { slot: SLOT.skin, rough: 0.55 }, { flip: !upper });
    if (!upper) continue;
    // Lashes along the edge of the upper lid.
    const lash = [0, 1].map((q) => Array.from({ length: n + 1 }, (_, j) => {
      const lon = (0.5 - j / n) * -2.35;
      return at(lon, lid(true, lon) + (q ? -0.02 : 0.1), r * (q ? 1.17 + s.fem * 0.12 : 1.13));
    }));
    c.grid(lash, () => [AREA.plain.x + 9, AREA.plain.y + 9], () => w, { slot: SLOT.dark, rough: 0.9 });
    c.grid(lash, () => [AREA.plain.x + 9, AREA.plain.y + 9], () => w, { slot: SLOT.dark, rough: 0.9 }, { flip: true });
  }
}

/** Shell of the ear: a rim around a hollow. */
function ear(c: Corners, m: number, w: Pull, level: Level): void {
  const n = level === 2 ? 14 : 7;
  const rows: V3[][] = [];
  const uv = (): [number, number] => [AREA.skin.x + 64, AREA.skin.y + 64];
  for (const [q, out] of [[1.04, -0.008], [1.06, 0.004], [1, 0.0105], [0.8, 0.0085], [0.55, 0.002], [0.05, 0.001]] as const)
    rows.push(Array.from({ length: n + 1 }, (_, j): V3 => {
      const g = (j / n) * Math.PI * 2;
      const [a, b] = [Math.cos(g), Math.sin(g)];
      const lobe = b < 0 ? 0.82 : 1;
      return [m * (0.0705 + out * (1 + 0.35 * a)), 1.6465 + b * 0.0305 * q + a * 0.004 * q, 0.0125 + a * 0.0175 * q * lobe + b * 0.004 * q];
    }));
  c.grid(rows, uv, () => w, { slot: SLOT.skin, rough: 0.6, style: -1 }, { wrap: true, flip: m > 0 });
}

function hair(c: Corners, level: Level, s: Shape, d: Detail, close: (rows: V3[][], over: number) => V3[][], surface: (u: number, y: number, out?: number, face?: boolean) => V3, turn: (j: number, n: number) => number): void {
  const w: Pull = { [B.head]: 1 };
  const [cols, rows] = [Math.max(10, d.head[0] - 6), Math.max(8, Math.round(d.head[1] * 0.8))];
  /**
   * A cap of hair: as thick as `thick` says, and below the hairline just under the skin, so that the edge is where both meet.
   * `line` gives the height of the hairline for a turn u (0.5 = forehead, 0 = nape).
   */
  const shell = (part: { style: number; need?: number }, line: (u: number) => number, thick: (u: number, y: number) => number, bottom = 1.56) => {
    const p = Array.from({ length: rows + 1 }, (_, i) => {
      const t = i / rows;
      const y = bottom + (1.7745 - bottom) * (t + Math.sin(t * Math.PI) * 0.1);
      return Array.from({ length: cols + 1 }, (_, j) => {
        const u = turn(j, cols);
        const edge = smooth(-0.006, 0.012, y - line(u));
        const rough = level === 2 ? (Math.sin(u * 190 + y * 260) + Math.sin(u * 83 - y * 410)) * 0.0007 : 0;
        // Fades in behind the hairline instead of standing on it like a brim.
        const grown = 0.35 + 0.65 * smooth(0, 0.034, y - line(u));
        return surface(u, y, -0.022 + edge * (0.022 + thick(u, y) * grown + rough), false);
      });
    });
    c.grid(close(p, 0.0012), (i, j) => [AREA.hair.x + 8 + (AREA.hair.w - 16) * (1 - Math.abs(((turn(j, cols) * 4) % 2) - 1)), AREA.hair.y + 6 + (AREA.hair.h - 12) * Math.max(0, 1 - i / rows)], () => w, { slot: SLOT.hair, rough: 0.8, ...part }, { wrap: true });
  };
  const front = (u: number) => 1 - Math.min(1, Math.abs(u - 0.5) * 2);
  /** Hairline of a man: forehead, temples, in front of the ears, around them, nape. */
  const mans = (high = 0) => (u: number) => {
    const a = Math.abs(u - 0.5) * 2;
    if (a < 0.24) return 1.7235 + high - a * a * 0.1;
    if (a < 0.4) return 1.7177 + high * 1.5 - (a - 0.24) * 0.14 + Math.sin(((a - 0.24) / 0.16) * Math.PI) * 0.007;
    if (a < 0.5) return 1.655;
    if (a < 0.62) return 1.683;
    return 1.683 - smooth(0.62, 0.8, a) * 0.093;
  };
  const crown = (y: number) => smooth(1.69, 1.752, y);
  const man = (...cuts: number[]) => ({ style: 0, need: need(3, ...cuts) });
  // From afar all full heads of hair look alike.
  shell(level ? man(CUT.kisa) : man(CUT.kisa, CUT.yana, CUT.kivircik), mans(), (u, y) => 0.0055 + crown(y) * 0.0125 + front(u) * crown(y) * 0.006);
  if (level) {
    // Parted on the side and brushed over.
    shell(man(CUT.yana), mans(), (u, y) => 0.0065 + crown(y) * (0.014 + Math.sin((u - 0.4) * 9) * 0.009 * front(u)) + 0.007 * front(u) ** 2 * smooth(1.725, 1.75, y) * smooth(1.775, 1.755, y));
    // Dense curls.
    shell(man(CUT.kivircik), mans(-0.003), (u, y) => 0.01 + crown(y) * 0.015 + (Math.sin(u * 75) * Math.sin(y * 330) + Math.sin(u * 47 + 2) * Math.sin(y * 230 + 1)) * 0.0028);
    // Only a wreath is left.
    shell(man(CUT.seyrek), (u) => (front(u) > 0.48 ? 1.79 : mans()(u)), (_u, y) => 0.0055 - smooth(1.715, 1.745, y) * 0.0125);
  }
  // Women: from a parting over the ears and down the back.
  const lady = (u: number) => {
    const a = Math.abs(u - 0.5) * 2;
    return a < 0.32 ? 1.7235 - a * a * 0.14 : 1.709 - smooth(0.32, 0.5, a) * 0.17;
  };
  const part = (u: number, y: number) => 0.0085 + crown(y) * 0.009 - 0.008 * Math.exp(-(((u - 0.47) / 0.012) ** 2)) * crown(y);
  shell({ style: 1, need: need(3, CUT.uzun) }, lady, part);
  // Combed back: the ears are free.
  const back = (u: number) => {
    const a = Math.abs(u - 0.5) * 2;
    return a < 0.42 ? 1.7245 - a * a * 0.09 : a < 0.62 ? 1.7086 - smooth(0.42, 0.62, a) * 0.026 : 1.6826 - smooth(0.62, 0.82, a) * 0.085;
  };
  shell({ style: 1, need: need(3, CUT.topuz, CUT.at) }, back, (_u, y) => 0.0055 + crown(y) * 0.007);
  const n = level === 2 ? 22 : level ? 12 : 6;
  const fall = (style: { style: number; need: number }, rings: Ring[], waves: number, open?: [number, number]) =>
    c.tube(rings, { slot: SLOT.hair, rough: 0.6, ...style, steps: level === 2 ? 14 : 6, sides: n, area: AREA.hair, caps: 1, ...(open ? { from: open[0], to: open[1] } : {}), push: (u, v) => (level ? Math.sin(u * waves + v * 5) * 0.0028 * (1 - v * 0.6) : 0) });
  fall({ style: 1, need: need(3, CUT.uzun) }, [
    R([0, 1.385, 0.088], 0.07, 0.014, 0.018, { [B.torso]: 1 }), R([0, 1.42, 0.084], 0.092, 0.024, 0.026, { [B.torso]: 0.9, [B.head]: 0.1 }), R([0, 1.5, 0.062], 0.094, 0.044, 0.044, { [B.torso]: 0.45, [B.head]: 0.55 }),
    R([0, 1.58, 0.034], 0.0885, 0.05, 0.072, { [B.head]: 1 }), R([0, 1.65, 0.016], 0.084, 0.035, 0.088, { [B.head]: 1 }), R([0, 1.7, 0.01], 0.076, 0.02, 0.09, { [B.head]: 1 }),
  ], 44);
  if (level) {
    fall({ style: 1, need: need(3, CUT.at) }, [
      R([0, 1.42, 0.128], 0.01, 0.01, 0.01, { [B.head]: 0.6, [B.torso]: 0.4 }), R([0, 1.47, 0.135], 0.024, 0.02, 0.02, { [B.head]: 0.8, [B.torso]: 0.2 }), R([0, 1.57, 0.138], 0.03, 0.024, 0.025, { [B.head]: 1 }),
      R([0, 1.65, 0.128], 0.025, 0.021, 0.021, { [B.head]: 1 }), R([0, 1.682, 0.108], 0.016, 0.015, 0.015, { [B.head]: 1 }), R([0, 1.69, 0.085], 0.024, 0.02, 0.02, { [B.head]: 1 }),
    ], 30);
    fall({ style: 1, need: need(3, CUT.topuz) }, [R([0, 1.615, 0.11], 0.012, 0.012, 0.012, w), R([0, 1.625, 0.115], 0.032, 0.026, 0.028, w), R([0, 1.65, 0.118], 0.038, 0.032, 0.032, w), R([0, 1.676, 0.112], 0.03, 0.026, 0.026, w), R([0, 1.685, 0.105], 0.01, 0.01, 0.01, w)], 50);
  }

  // Headscarf: close around the face, a fold at the forehead, over the shoulders and knotted under the chin.
  const veil = { slot: SLOT.hair, style: 2, rough: 0.85 };
  {
    const cl = Math.max(10, d.head[0] - 8);
    const face = (u: number) => {
      const a = Math.abs(u - 0.5) * 2;
      return a < 0.42 ? 1.7215 - (a / 0.42) ** 2 * 0.012 : 1.5;
    };
    const p = Array.from({ length: rows + 1 }, (_, i) => {
      const y = 1.546 + (1.7745 - 1.546) * (i / rows);
      return Array.from({ length: cl + 1 }, (_, j) => {
        const u = turn(j, cl);
        const edge = smooth(-0.008, 0.008, y - face(u)) * smooth(0.36, 0.46, Math.abs(u - 0.5) * 2 + (y > 1.7 ? 1 : 0));
        return surface(u, y, -0.024 + edge * (0.0395 + Math.sin(u * 40 + y * 60) * 0.0014), false);
      });
    });
    c.grid(close(p, 0.0012), (i, j) => [AREA.scarf.x + 8 + (AREA.scarf.w - 16) * (j / cl), AREA.scarf.y + 6 + AREA.scarf.h * 0.5 * Math.max(0, 1 - i / rows)], () => w, veil, { wrap: true });
    const n2 = level === 2 ? 34 : level ? 18 : 8;
    c.tube([
      R([0, 1.362, 0.004], mix2(0.178, 0.16, s) , 0.134, 0.134, { [B.torso]: 1 }, 0.92), R([0, 1.375, 0.004], mix2(0.182, 0.164, s), 0.137, 0.136, { [B.torso]: 1 }, 0.92), R([0, 1.43, 0.008], 0.142, 0.112, 0.112, { [B.torso]: 1 }), R([0, 1.475, 0.008], 0.1, 0.09, 0.093, { [B.torso]: 0.8, [B.head]: 0.2 }),
      R([0, 1.525, 0.0], 0.083, 0.081, 0.092, { [B.torso]: 0.25, [B.head]: 0.75 }), R([0, 1.565, -0.004], 0.081, 0.079, 0.098, w), R([0, 1.6, 0.012], 0.084, 0.045, 0.094, w), R([0, 1.64, 0.022], 0.084, 0.018, 0.09, w),
    ], { ...veil, steps: level === 2 ? 20 : level ? 11 : 6, sides: n2, area: { ...AREA.scarf, y: AREA.scarf.y + 200, h: 312 }, push: (u, v) => (level ? Math.sin(u * 44 + v * 13) * 0.0032 * (1 - v * 0.8) + Math.sin(u * 19 - v * 22) * 0.003 * smooth(0.1, 0.5, v) : 0) });
    if (level) c.tube([R([0, 1.4, -0.13], 0.012, 0.004, 0.006, { [B.torso]: 1 }), R([0, 1.46, -0.112], 0.022, 0.008, 0.01, { [B.torso]: 1 }), R([0, 1.5, -0.094], 0.013, 0.01, 0.01, { [B.torso]: 0.6, [B.head]: 0.4 }), R([0, 1.525, -0.084], 0.012, 0.01, 0.01, w)], { ...veil, steps: 7, sides: 8, area: AREA.scarf, caps: 1 });
  }

  // Flat cap: a soft disc that leans over a stiff peak; short hair shows below.
  const capped = { style: 3, rough: 0.92 };
  if (level) shell({ style: 3 }, mans(), () => 0.006);
  const cs = level === 2 ? 28 : level ? 16 : 8;
  c.tube([R([0, 1.7, 0.004], 0.077, 0.092, 0.098, w), R([0, 1.698, 0.004], 0.0845, 0.1, 0.104, w), R([0, 1.717, 0.003], 0.0905, 0.108, 0.109, w), R([0, 1.74, 0], 0.0975, 0.119, 0.111, w), R([0, 1.761, -0.004], 0.0905, 0.116, 0.1, w), R([0, 1.778, -0.004], 0.06, 0.082, 0.068, w), R([0, 1.7835, -0.002], 0.008, 0.01, 0.01, w)],
    { slot: SLOT.hair, ...capped, steps: level === 2 ? 16 : level ? 9 : 5, sides: cs, area: AREA.cap, caps: 2, push: (u) => (level ? Math.abs(Math.sin(u * Math.PI * 4)) * -0.0016 : 0) });
  if (level) {
    const peak = (y: number) => [0, 0.35, 0.7, 1].map((q) => Array.from({ length: 13 }, (_, j): V3 => {
      const a = ((j / 12 - 0.5) * 2) * 1.12;
      const r = 0.086 + q * 0.05 * Math.cos(a * 0.9);
      return [Math.sin(a) * r * 0.92, 1.7065 - q * 0.02 + y - Math.abs(Math.sin(a)) * 0.004, -0.003 - Math.cos(a) * (0.092 + q * 0.066)];
    }));
    for (const [y, flip] of [[0.003, true], [-0.003, false]] as const) c.grid(peak(y), (i, j) => [AREA.cap.x + j * 20, AREA.cap.y + 180 + i * 14], () => w, { slot: SLOT.hair, ...capped }, { flip });
  }
}
const mix2 = (man: number, woman: number, s: Shape) => man + (woman - man) * s.fem + s.fat * 0.01;
