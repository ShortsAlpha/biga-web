import type { Kind, Species } from './layout';

/** Single places without a file of their own. Stairs, railings and walls of the ramp to the car park at the Kasaplar footbridge (docs/gezi/not-resimleri.md, "Otopark rampası"); its slope is RAMPS in places.ts. */
const [AX, AZ, DX, DZ] = [84, -5.4, 0.9908, -0.1351];
/** Bays at the mouth of the ramp and at the foot of its stairs: marked, never taken. */
export const RAMP_FREE: readonly (readonly [number, number])[] = [[103.7, -12.2], [104.4, -14.7], [95.7, -1.9]];
/** `t` metres down the ramp, `o` metres beside its middle: north is negative. */
const at = (t: number, o: number): [number, number] => [+(AX + DX * t - DZ * o).toFixed(2), +(AZ + DZ * t + DX * o).toFixed(2)];
const YAW = 0.1355, row = (kind: Kind, o: number, n: number, step: number, t0: number) => Array.from({ length: n }, (_, i) => [kind, ...at(t0 + i * step, o), YAW] as const);
export const RAMP_PIECES: readonly (readonly [Kind, number, number, number, number?])[] = [
  // north: fifteen concrete steps between two railings; south: a footpath of long steps, railings as well
  ...row('rampabasamak', -3.62, 15, 0.735, 0.4), ...row('uzunbasamak', 3.62, 8, 1.375, 0.7), ...[-4.55, -2.78, 2.78, 4.55].flatMap((o) => row('ramparay', o, 10, 1.11, 0.5)),
  // red brick retaining wall north of the stairs, bushes behind its top
  ...Array.from({ length: 5 }, (_, i) => ['tuglaset', +(95.6 + i * 0.16).toFixed(2), +(-12.6 - i * 1.98).toFixed(2), -1.65] as const),
  // stacks of big tyres on both sides of 501. Sokak (docs/gezi/isikkent.md)
  ...[[1537, -661], [1539.4, -663.6], [1549, -677], [1552, -683], [1552, -655], [1554.2, -657.6], [1558, -666]].map(([x, z], i) => ['lastik', x!, z!, i * 0.9] as const),
  // fountain across the street from the octagonal mosque, spruces before it (docs/gezi/not-resimleri.md)
  ['tascesme', -1396, -352.4, 2.9],
  ['yesiltotem', 1489.6, -601.4, -0.5],
  ['girilmez', 95.6, -11.2, -1.45], ['baba', 80.9, -1.3, 0], ['baba', 82, -1, 0],
];
/** Row of spruces between the mosque and 613. Sokak. */
export const TOKI_TREES: readonly (readonly [Species, number, number, number, number, boolean?])[] = [[-1366.4, -326.6, 9], [-1370.4, -327.6, 11], [-1385.6, -328.4, 10], [-1389.4, -328.8, 12.5], [-1393.6, -329.8, 9.5]].map(([x, z, h]) => ['ladin', x!, z!, h!, h! * 0.24] as const);
/** Only these trees stand there: x0, z0, x1, z1. */
export const TOKI_ROW = [-1404, -360, -1360, -322] as const;
