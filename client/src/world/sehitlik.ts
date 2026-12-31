/**
 * Biga Şehitliği: a real memorial cemetery (Street View August 2024, docs/gezi/sehitlik.md). The plot, its rows of stones, the wooden terrace and the trees, for
 * everybody who has to know about them: the model (buildings/sehitlik.ts), the ground, people, animals, cars, planting.
 * The place stays quiet: nobody of the town sits, sells or waits in there, no animal, no vehicle; visitors walk (game.ts), they do not run or jump.
 * No names anywhere: neither here nor in the game.
 */
import { inPoly, polyDist, segDist } from './geo';
import { inMezarlik } from './mezarlik';
import { inHazire } from './sehitlikmah';

type P2 = readonly [number, number];
/** Middle line of the wall, clockwise from the western corner on the street. */
export const MEMORIAL: number[] = [-502, -226, -502.5, -240, -491, -265.5, -447, -245, -459.5, -216, -463, -212, -465.5, -212.3];
/** Gatehouse in the south-eastern corner: `t` along its front; it looks to the south and a little to the west. One leaf stands open, wide enough for a person and for no vehicle. */
export const GATE = { x: -464, z: -212, t: [0.906, 0.423] as P2, half: 1.5, leg: 0.75, deep: 0.9, open: 0.74 };
export const MONUMENT = { x: -475, z: -238.5 };
/** Wooden terrace from the eastern railing to the monument, `up` metres above the ground. */
export const TERRACE = { up: 0.32, p: [-462, -222, -457, -222, -453.8, -233, -457, -238, -470, -240, -468, -235, -461.5, -230] };
/** Wall of upright planks that carries the panels, facing east. */
export const SCREEN: readonly [P2, P2] = [[-463, -221.5], [-462.3, -226.6]];
export const TREES: readonly (readonly ['cam' | 'servi' | 'sedir' | 'akasya', number, number, number, number, (readonly [number, number])?])[] = [
  ['cam', -497, -231, 13, 4.2, [0.1, 0.05]], ['cam', -484, -225, 12.5, 4, [0.16, 0.06]], ['cam', -481, -233, 13.5, 4.2, [-0.08, 0.05]], ['cam', -466.6, -232.4, 13, 4, [0.06, -0.08]], ['cam', -464.6, -225, 14, 3.3, [-0.05, 0.08]], ['cam', -459, -227.6, 15, 3.3, [0.12, 0.05]], ['cam', -474, -245, 12.5, 4, [0.05, -0.06]],
  ['servi', -500, -238.4, 12, 1.7], ['servi', -489, -240, 11, 1.6], ['servi', -493, -225.4, 12.5, 1.8], ['servi', -467.6, -217, 11.5, 1.6], ['servi', -478, -219.6, 12, 1.7], ['servi', -478.4, -243, 6.5, 1.2],
  ['sedir', -452.4, -242, 13, 5], ['akasya', -471, -256, 9, 3.2], ['akasya', -470, -251, 9.5, 3.4], ['akasya', -487, -260, 9, 3.2], ['akasya', -492, -253, 8.5, 3],
];
/** Graves with a marble frame of their own, along the southern railing: middle and direction. */
export const FRAMED: readonly P2[] = Array.from({ length: 5 }, (_, i): P2 => [-470.4 - i * 2.95 * 0.936, -216.1 - i * 2.95 * 0.351]);
export const FRAMED_T: P2 = [0.936, 0.351];

export const inMemorial = (x: number, z: number, margin = 0): boolean => x > -506 && x < -443 && z > -269 && z < -208 && (inPoly(x, z, MEMORIAL) || (margin > 0 && polyDist(x, z, MEMORIAL) < margin));
/** All graveyards, this one, the old one beside Ulu Cami and Karaçayır: nobody of the town has a place in there, no animal, no vehicle; a visitor walks. */
export const inQuiet = (x: number, z: number, margin = 0): boolean => inMemorial(x, z, margin) || inHazire(x, z, margin) || inMezarlik(x, z, margin);
/** How far the terrace stands above the ground. */
export const terraceLift = (x: number, z: number): number => (x > -470.5 && x < -453 && z > -240.5 && z < -221.5 && inPoly(x, z, TERRACE.p) ? TERRACE.up : 0);

/** Rows run beside the eastern street, `ALONG`; the stones look `FACE`, to the east. */
export const ALONG: P2 = [-0.396, 0.918], FACE: P2 = [0.918, 0.396];
/** Distance from stone to stone and from row to row. */
export const STEP = 1.4, ROW = 2.2;
export interface Stone { x: number; z: number; /** Does the row go on before and after it? */ from: boolean; to: boolean }
/** Where the pictures show rows: south-west and south, west and north of the monument, north-east. x and z from, x and z to. */
const FIELDS = [[-498.5, -235, -469, -219], [-494, -251, -472, -238.4], [-467.5, -255, -451, -242.2]] as const;
/** The same small white stone over and over; 120 to 150 of them can be counted from the streets. */
export const STONES: readonly Stone[] = (() => {
  const free = (x: number, z: number): boolean => {
    if (!FIELDS.some((f) => x > f[0] && z > f[1] && x < f[2] && z < f[3]) || !inPoly(x, z, MEMORIAL) || -polyDist(x, z, MEMORIAL) < 2 || Math.hypot(x - MONUMENT.x, z - MONUMENT.z) < 3.6) return false;
    if (inPoly(x, z, TERRACE.p) || polyDist(x, z, TERRACE.p) < 1.4) return false;
    // The way in from the gate, and the strip of the framed graves.
    if (segDist(x, z, GATE.x, GATE.z, -460.5, -222) < 3 || x > -461.5 && z > -236 || segDist(x, z, FRAMED[0]![0], FRAMED[0]![1], FRAMED[4]![0], FRAMED[4]![1]) < 1.9 && x < -467) return false;
    if (segDist(x, z, SCREEN[0][0], SCREEN[0][1], SCREEN[1][0], SCREEN[1][1]) < 2) return false;
    return !TREES.some((t) => Math.hypot(t[1] - x, t[2] - z) < 1.05);
  };
  const out: Stone[] = [];
  for (let r = -16; r <= 16; r++) {
    const at = (i: number): P2 => [MONUMENT.x + FACE[0] * r * ROW + ALONG[0] * i * STEP, MONUMENT.z + FACE[1] * r * ROW + ALONG[1] * i * STEP];
    const has = (i: number) => free(...at(i));
    for (let i = -26; i <= 26; i++) if (has(i) && (has(i - 1) || has(i + 1))) out.push({ x: at(i)[0], z: at(i)[1], from: has(i - 1), to: has(i + 1) });
  }
  return out;
})();
