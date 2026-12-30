import { inPoly } from './geo';

/**
 * What the visitors asked for most (December 2026): the grounds of 18 Eylül, of Biga Spor and of the oil wrestlers, and the park with the crocodile.
 * Measured on the satellite picture, seen in Street View of August 2024. Models: buildings/istek.ts.
 */
type P2 = [number, number];
export interface Saha { /** Middle of the short side it begins with, way along it, length, half the width. */ x: number; z: number; tx: number; tz: number; len: number; half: number }
export const STAT: Saha = { x: 391, z: 424.5, tx: 0.106, tz: 0.9944, len: 104, half: 30 };
export const SPOR: Saha = { x: 232.5, z: 176, tx: 0.1372, tz: 0.9905, len: 65, half: 21.7 };
export const ER: Saha = { x: 279, z: 389.3, tx: 0.7071, tz: 0.7071, len: 40, half: 20 };
/** `u` metres along, `d` to the left of it (east, for one who looks south). */
export const on = (s: Saha, u: number, d: number): P2 => [s.x + s.tx * u + s.tz * d, s.z + s.tz * u - s.tx * d];
const kose = (s: Saha, e = 0): number[] => [on(s, -e, -s.half - e), on(s, -e, s.half + e), on(s, s.len + e, s.half + e), on(s, s.len + e, -s.half - e)].flat();
export const TIMSAH = { x: 601, z: 109.5, tx: 0.985, tz: 0.174 } as const;
/** Floors for places.ts PATCHES: 6 artificial turf. */
export const SAHA_ZEMIN: { c: number; p: number[] }[] = [STAT, SPOR, ER].map((s) => ({ c: 6, p: kose(s) }));
/** The soft floor round the crocodile. */
const P = (u: number, d: number): number[] => [TIMSAH.x + TIMSAH.tx * u - TIMSAH.tz * d, TIMSAH.z + TIMSAH.tz * u + TIMSAH.tx * d];
/** Where the gendarmerie stood: trodden earth, now used as a car park (Yağız, 30 December 2026). */
export const KARAKOL = [-117.1, -401.8, -142.4, -430.9, -152.3, -423.7, -143.3, -405.9, -137.5, -394.5, -128.5, -393.5];
/** Biga Ortaokulu, winner of the poll (30 December 2026): its concrete yard, the way in from the crossing, the drive from Aşir Atlı Paşa. */
export const OKUL_BAHCE = [[381, -62, 388.5, -53.4, 408, -56.9, 417.2, -23.7, 438.2, -27.2, 440.8, -28, 443, -7, 441, -1, 428, 9, 400, 13, 384, 8.5, 380, 4.5], [404, 8, 416, 6, 421, 20, 410, 24.5], [394, -125, 403.5, -125, 405.5, -102, 416, -81.5, 385, -76, 392, -100]];
const BOS = [...SAHA_ZEMIN.map((q) => q.p), KARAKOL, [...P(-13, -6), ...P(9.5, -6), ...P(9.5, 5.2), ...P(-13, 5.2)], ...OKUL_BAHCE];
const BOX = BOS.map((p) => { const [x, z] = [0, 1].map((k) => p.filter((_, i) => i % 2 === k)) as [number[], number[]]; return [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)] as const; });
/** Nothing grows and nothing stands on these. */
export const onSaha = (x: number, z: number): boolean => BOX.some((b, i) => x > b[0] && x < b[2] && z > b[1] && z < b[3] && inPoly(x, z, BOS[i]!));
/** No bus stop before the cafés: the pavement is full of tables. */
export const DURAKSIZ = { x: 110, z: 414, r: 32 } as const;
