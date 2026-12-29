import type { Kind, Species } from './layout';

/**
 * Hamdibey Meydanı as it is (docs/gezi/hamdibey.md, pictures in data/ref/hamdibey/sv, August 2024): Kozpınar Caddesi goes round a small paved island
 * with the statue of Hamdibey, the bus stop, flags and flower beds. Pure data; the streets themselves are in tools/overrides.json ("hb").
 */
export const HAMDIBEY = [-545, -742, -425, -585] as const;
export const inHamdibey = (x: number, z: number) => x > HAMDIBEY[0] && x < HAMDIBEY[2] && z > HAMDIBEY[1] && z < HAMDIBEY[3];
/** The island inside its kerb, which is painted yellow and white. */
export const HB_ISLE: number[] = [-480.4, -663.4, -472.4, -655.4, -470.6, -652.2, -477, -647, -481.8, -642.4, -484.9, -645.2, -484.8, -653.9, -483, -660.6];
/** What stands there: kind, x, z, heading, tint. The statue looks across İstiklal to the northeast. */
export const HAMDIBEY_PIECES: readonly (readonly [Kind, number, number, number, number?])[] = [
  ['heykel', -478.6, -652.8, -0.6], ['bayrak', -481.4, -655.6, 0], ['flama', -482.2, -654.4, 0], ['kemerdurak', -473.6, -651.9, -0.78], ['vezne', -480.6, -646.3, -2.35],
  ['dortkol', -479, -658.7, 0.4], ['yay', -481.3, -644, 2.3], ['bank', -476.6, -656.4, -0.78], ['bank', -481.6, -651.2, 1.57], ['bank', -476.4, -649.6, 2.4],
  ['fici', -483.9, -648.4, 0], ['fici', -484, -651.6, 0], ['fici', -483.6, -655.8, 0],
  ['cesme', -545.4, -828.4, 1.05], // the old fountain before the cooperative
  // the two directions of the eastern arm are held apart by flexible orange posts
  ...[[-480.2, -636.7], [-478.6, -638.9], [-476.9, -640.6], [-475.2, -642.3], [-473.5, -644]].map(([x, z]) => ['duba', x!, z!, 0, 0xe4561f] as const),
];
/** Clipped beds at the northern tip and round the magnolia. */
export const HAMDIBEY_BEDS: number[][] = [[-481.2, -661.6, -479.6, -660.1, -480, -659.2, -481.6, -659.9], [-483.4, -646.2, -481.9, -644.9, -480.9, -645.6, -482.4, -647.2]];
/** Trees: kind, x, z, height, radius of the crown. The linden before the corner shop is the biggest of the square. */
export const HAMDIBEY_TREES: readonly (readonly [Species, number, number, number, number])[] = [
  ['ihlamur', -491.4, -641.6, 11.5, 5.4], ['meyve', -482.2, -645.9, 4.4, 1.5], ['ihlamur', -499.4, -671.2, 7.5, 3], ['ihlamur', -494.8, -674.6, 7, 2.8], ['meyve', -506.5, -653.8, 4.6, 2],
];
/** İstiklal north of the square, north to south, and half its width: cars stand nose-in on both sides. */
export const HB_IST = { h: 3.2, p: [-523.8, -734.1, -521, -727.6, -510.5, -706.8, -490.2, -679.8, -487.3, -675.7, -481.6, -668.4] };
/** Zebra across İstiklal, from the tip of the island to the land registry: middle, direction across, length. */
export const HB_CROSSING = [-476.7, -663.9, 0.679, -0.734, 8] as const;
/** The street reaches up to the kerb of the island all round, and the two arms are one open space south of it. */
export const HB_ROUND: number[][] = [
  ...HB_ISLE.flatMap((_, i) => { if (i % 2) return []; const n = HB_ISLE.length, q = [...HB_ISLE.slice(i, i + 2), HB_ISLE[(i + 2) % n]!, HB_ISLE[(i + 3) % n]!] as [number, number, number, number], dx = q[2] - q[0], dz = q[3] - q[1], l = Math.hypot(dx, dz), ox = (dz / l) * 2.4, oz = (-dx / l) * 2.4, r = HB_ISLE[(i + 4) % n]! - q[2], t = HB_ISLE[(i + 5) % n]! - q[3], m = Math.hypot(r, t); return [[...q, q[2] + (t / m) * 2.4, q[3] - (r / m) * 2.4, q[2] + ox, q[3] + oz, q[0] + ox, q[1] + oz]]; }), // with the wedge at the corner
  [-487.6, -645.6, -484.9, -645.2, -481.8, -642.4, -479.4, -640.2, -481.6, -634, -484.8, -628, -487.6, -634],
];
/** Where the streets run together the blocks lie in one plain pattern: before the tip of the island and at the mouth of Bekir Düven. */
export const HB_PLAIN: number[][] = [[-488.4, -676, -481.6, -668.6, -478.6, -664.6, -482.6, -659.4, -488.4, -659.4], [-464.4, -656.6, -457.4, -648.6, -452.6, -653.4, -459.6, -661.4]];
