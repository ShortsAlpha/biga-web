import { clamp, hash2, inPoly, polyDist, segDist } from './geo';
import type { Kind, Species } from './layout';

/**
 * The Şehitlik neighbourhood (docs/gezi/sehitlik-mahallesi.md; satellite picture and Street View of August 2024): the town's social facility under its white tent,
 * the terrace of Ulu Cami above the street, the old graveyard north of it. Pure data; the models are in buildings/sehitlikmah.ts, the memorial cemetery is sehitlik.ts.
 */
type P2 = readonly [number, number];
type H = (x: number, z: number) => number;

// ---------------------------------------------------------------- The old graveyard: walled, no gate is seen on the pictures, so nobody goes in; no names, no writing
/** Middle line of its wall, from the corner on Sezai Suda in the north, counter-clockwise. */
export const HAZIRE: number[] = [-325.8, -44.6, -336, -40, -347, -20, -349.5, -3.8, -340, -3.2, -324, -4.6, -311.6, -6.7];
export const inHazire = (x: number, z: number, margin = 0): boolean => x > -352 && x < -309 && z > -47 && z < -1 && (inPoly(x, z, HAZIRE) || (margin > 0 && polyDist(x, z, HAZIRE) < margin));
export const HAZIRE_TREES: readonly (readonly [Species, number, number, number, number])[] = [
  ['servi', -317.4, -11.6, 14, 2.2], ['servi', -329.6, -8.4, 15, 2.3], ['servi', -337.6, -7.2, 13, 2], ['servi', -345.6, -8.4, 14, 2.1], ['servi', -343.4, -20.6, 13, 2],
  ['ihlamur', -321.6, -16.4, 11, 4.6], ['ihlamur', -324.4, -9.8, 10, 4], ['ihlamur', -333.4, -12.8, 11.5, 4.8], ['ihlamur', -318.6, -21.8, 9.5, 3.8], ['akcaagac', -341.4, -13.4, 8, 3],
  ['zeytin', -322.6, -30.4, 4.6, 2], ['zeytin', -331.8, -41, 4.4, 1.9], ['zeytin', -331.6, -30.2, 4.8, 2.1], ['zeytin', -334.6, -36.4, 4, 1.8],
];
/** The small white house inside. */
export const HAZIRE_HOUSE: P2 = [-328, -36.2];
/** Old stones, each leaning its own way: x, z, turn, lean sideways, lean forwards, height, shape. */
export const HAZIRE_STONES: readonly (readonly [number, number, number, number, number, number, number])[] = (() => {
  const out: [number, number, number, number, number, number, number][] = [];
  for (let i = 0; i < 16; i++) for (let j = 0; j < 17; j++) {
    const a = hash2(i * 3.1 + 7, j * 5.7), b = hash2(j * 2.3, i * 7.9 + 3); if (a < 0.24) continue;
    const x = +(-350 + i * 2.6 + (b - 0.5) * 1.3).toFixed(2), z = +(-45 + j * 2.5 + (a - 0.5) * 1.2).toFixed(2);
    if (!inPoly(x, z, HAZIRE) || -polyDist(x, z, HAZIRE) < 1.5 || Math.hypot(x - HAZIRE_HOUSE[0], z - HAZIRE_HOUSE[1]) < 5 || HAZIRE_TREES.some((t) => Math.hypot(t[1] - x, t[2] - z) < 1.1)) continue;
    out.push([x, z, +(0.36 + (a - 0.6) * 0.5).toFixed(2), +((b - 0.5) * 0.5).toFixed(2), +((hash2(a * 90, b * 70) - 0.5) * 0.44).toFixed(2), +(0.55 + hash2(b * 50, a * 40) * 0.65).toFixed(2), Math.floor(hash2(a * 31, b * 17) * 3)]);
  }
  return out;
})();

// ---------------------------------------------------------------- Ulu Cami: the terrace lies level with the ground at the western wall, 3 to 4 m above Sezai Suda
/** Terrace between the eastern wall of the mosque and the street, from the mosque's north-eastern corner. */
export const ULU_TERRACE: number[] = [-314.3, 2.3, -308, 1.9, -296.9, 22.2, -299.4, 24.4, -308.2, 24.7];
/** Broad steps beside Narlı Sokak, from the street up to the west: `foot` and `top` in x, then level until the ground has caught up. */
export const ULU_STEPS = { foot: -307.9, top: -312.7, p: [-307.9, -0.5, -314.4, -0.55, -319, 0.15, -326.6, 1.4, -326.7, 4.3, -314.3, 2.3, -307.9, 1.9] };
export const uluFloor = (h: H): number => h(-326, 5) + 0.05;
export const ULU_TREES: readonly (readonly [Species, number, number, number, number])[] = [['cam', -304.6, 19.8, 12.5, 4], ['ihlamur', -302.9, 14.6, 9, 3.2]];
const uluLift = (x: number, z: number, h: H): number => {
  if (inPoly(x, z, ULU_TERRACE)) return Math.max(0, uluFloor(h) - h(x, z)); if (!inPoly(x, z, ULU_STEPS.p)) return 0;
  const s = ULU_STEPS, y0 = h(s.foot, 0.7), n = 14, k = Math.ceil(clamp((s.foot - x) / (s.foot - s.top), 0, 1) * n) / n; return Math.max(0, y0 + (uluFloor(h) - y0) * k - h(x, z));
};

// ---------------------------------------------------------------- The social facility: a level yard, held by a wall on its western and northern side
export const TENT = { x: -528, z: -211.5, r: 14.6, top: 9, eave: 4.5, n: 8, turn: -0.07 } as const;
/** The concrete yard, from its corner between the two streets, clockwise; the entrance is the side after the second point. */
export const YARD: number[] = [-552, -240.8, -509.4, -220.5, -505.2, -214.6, -512.5, -197.2, -522, -181.6, -527.2, -179.7, -554.2, -194.9, -574.6, -200.9];
const DOOR = YARD.slice(2, 10);
/** Football pitch: its corners, from the north-west clockwise. */
export const PITCH: readonly P2[] = [[-554, -194], [-527.5, -179], [-536, -163.5], [-562, -179]];
export const inFacility = (x: number, z: number): boolean => x > -596 && x < -503 && z > -243 && z < -137 && (inPoly(x, z, YARD) || inPoly(x, z, PITCH.flat()) || inPoly(x, z, LOT));
export const yardLevel = (h: H): number => h(-528, -205);
/** Height of the concrete: level, and falling to the street over the last four metres before the entrance. */
export function yardY(x: number, z: number, h: H): number {
  let d = 1e9; for (let i = 0; i + 3 < DOOR.length; i += 2) d = Math.min(d, segDist(x, z, DOOR[i]!, DOOR[i + 1]!, DOOR[i + 2]!, DOOR[i + 3]!)); const g = h(x, z); return g + Math.max(0.03, (yardLevel(h) - g) * clamp(d / 4, 0, 1));
}
/** Rows of seats along both long sides of the pitch: from, to, number of steps; they climb away from the pitch. */
export const STANDS: readonly { a: P2; b: P2; n: number }[] = [{ a: PITCH[0]!, b: PITCH[1]!, n: 4 }, { a: PITCH[2]!, b: PITCH[3]!, n: 5 }];
export const STAND = { gap: 1, run: 0.8, rise: 0.48 };
/** Bare ground south of the pitch where people leave their cars. */
export const LOT: number[] = [-562.8, -177.3, -536.8, -161.9, -540.5, -155, -553, -140.5, -585, -143.5, -592.5, -160, -579, -184, -570, -182];
export const FACILITY_TREES: readonly (readonly [Species, number, number, number, number])[] = [
  ['ihlamur', -512.6, -219, 9.5, 5.2], ['ihlamur', -518.4, -221.8, 8.5, 4.4], ['ihlamur', -509.2, -207.4, 6.8, 2.9], ['akcaagac', -521.2, -186.2, 6.4, 2.6], // the big mulberries at the entrance
  ['ihlamur', -572.4, -188.4, 9.5, 4.6], ['ihlamur', -576.6, -181.6, 9, 4.2], ['akcaagac', -568.8, -185.8, 7.6, 3.2], ['sogut', -565.4, -203.6, 6, 2.6], ['akasya', -543.4, -148.4, 6.4, 2.6],
];
export const FACILITY_PIECES: readonly (readonly [Kind, number, number, number, number?])[] = [
  ['kamyonet', -549.4, -158.4, 0.5, 0xe9e9e6], ['sedan', -557.6, -154.2, 2.1, 0xf2f2f0], ['hatch', -563.6, -163, 1.2, 0x9aa0a4], ['sedan', -573.2, -156.4, 0.3, 0x2a2d31], ['hatch', -546.2, -163.6, 2.1, 0xe9e9e6],
  ['cop', -515.8, -203.4, 0], ['cop', -548.8, -207.6, 0],
];

/** Coloured floors, the uppermost first; tones as in adapark.ts: 24 bare earth, 30 pale concrete, 47 cream, 57 artificial turf. */
const at = (u: number, v: number): [number, number] => { const [a, b, , d] = PITCH as readonly [P2, P2, P2, P2]; return [+(a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v).toFixed(2), +(a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v).toFixed(2)]; };
const field = (u0: number, v0: number, u1: number, v1: number): number[] => [...at(u0, v0), ...at(u1, v0), ...at(u1, v1), ...at(u0, v1)];
const box = (u0: number, v0: number, u1: number, v1: number): number[][] => { const a = 0.05 / 15, b = 0.05 / 8.5; return [field(u0, v0 - b, u1, v0 + b), field(u0, v1 - b, u1, v1 + b), field(u0 - a, v0, u0 + a, v1), field(u1 - a, v0, u1 + a, v1)]; };
export const FACILITY_FLOORS: { c: number; p: number[] }[] = [
  ...[...box(0.03, 0.05, 0.97, 0.95), ...box(0.03, 0.27, 0.16, 0.73), ...box(0.84, 0.27, 0.97, 0.73), field(0.497, 0.05, 0.503, 0.95)].map((p) => ({ c: 47, p })),
  { c: 57, p: PITCH.flat() }, { c: 30, p: YARD }, { c: 30, p: ULU_TERRACE }, { c: 24, p: LOT },
];
/** Nothing grows on what is laid; undefined = not ours to say. */
export const mahalleLawn = (x: number, z: number): boolean | undefined => ((x > -596 && x < -503 && z > -243 && z < -137) || (x > -327 && x < -296 && z > -1 && z < 25)) && FACILITY_FLOORS.some((q) => inPoly(x, z, q.p)) ? false : undefined;

/** How far the floor one walks on lies above the ground: terrace and steps of the mosque, yard of the facility. */
export function mahalleLift(x: number, z: number, h: H): number {
  if (x > -327 && x < -296 && z > -1 && z < 25) return uluLift(x, z, h);
  return x > -576 && x < -504 && z > -242 && z < -178 && inPoly(x, z, YARD) ? yardY(x, z, h) - h(x, z) : 0;
}
