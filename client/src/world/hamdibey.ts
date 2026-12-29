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
/**
 * The two small parks of the quarter (docs/gezi/hamdibey.md). On Bağ Sokak: a stone wall with wire along the street, a concrete yard, a playground on the
 * second level under dark trees; no name was seen there. Tırtıl Parkı: marble stone with its name at the corner, planes, red path, a yard with a hoop.
 */
export const PARKS_PIECES: readonly (readonly [Kind, number, number, number, number?])[] = [
  ...Array.from({ length: 14 }, (_, i) => ['tasset', +(-833.1 - i * 0.9).toFixed(2), +(-704.4 - i * 1.79).toFixed(2), -1.1] as const),
  // the green triangle between Gün Caddesi and Mehmet Eren Sokak (pictures of 2014, so only what lasts: play sets, benches, trees)
  ['oyun', -908, -1150, 0.4], ['oyun', -901.4, -1129.6, 0.4], ['bank', -914.4, -1149, 1.4], ['bank', -903.6, -1141.6, 0.3], ['bank', -910.4, -1129, 1.4], ['bank', -917.6, -1160.4, 0.9], ['cop', -913.6, -1144.6, 0], ['yay', -905.6, -1139.4, 0.8],
  ['oyun', -852.4, -703.4, -1.1], ['bank', -843.6, -716.6, 0.4], ['bank', -840.4, -710.6, -1.1], ['bank', -846.8, -711.8, 2.04], ['bank', -849.6, -700.4, 2.6], ['cop', -838.8, -707.4, 0], ['yay', -841.8, -704.4, 2.2],
  ['tirtiltas', -652.6, -674.9, 0.55], ['reklam', -655.2, -670.2, -0.6], ['oyun', -641.4, -655.4, 0.4], ['pota', -654, -657.4, -1.75], ['sporalet', -647.6, -656.4, 0.3], ['bank', -647.8, -667.2, 2.9], ['bank', -642.8, -663.8, 1.4], ['bank', -652, -665.8, 0.6], ['cop', -645.6, -672.6, 0], ['yay', -650.4, -660.6, 2.4],
];
export const PARKS_TREES: readonly (readonly [Species, number, number, number, number, boolean?])[] = [
  ['cam', -924.8, -1167.4, 9, 3], ['akcaagac', -921.4, -1162.4, 8, 3], ['cam', -921.4, -1151.8, 10, 3.2], ['fistikcami', -917.6, -1141.4, 9.5, 3.8], ['cam', -916.8, -1133.2, 10, 3.2], ['akcaagac', -914.4, -1124, 8, 3], ['cam', -913.4, -1158.4, 8.5, 2.8], ['meyve', -897.6, -1141, 5, 2], ['cam', -908.6, -1120.6, 9, 3], ['meyve', -893.4, -1129.6, 4.6, 1.8],
  ['sedir', -838, -714.6, 9, 3.4], ['sedir', -835.6, -709, 7.5, 2.8], ['sedir', -850.8, -714.2, 7, 2.6],
  ['cam', -857.4, -721.4, 11, 3.6], ['cam', -852.4, -723.6, 11.5, 3.6], ['cam', -860.6, -715.4, 11, 3.4], ['akcaagac', -855.6, -714, 9, 3.2], ['cam', -847.4, -725.4, 10.5, 3.2], ['ihlamur', -846.4, -695.4, 9.5, 3.4], ['ihlamur', -852.4, -692.2, 9, 3.2], ['akcaagac', -841.4, -696.8, 8, 2.8],
  ['cinar', -648.6, -671.6, 12, 4.8], ['cinar', -657.8, -665.4, 12.5, 4.8], ['cinar', -640.4, -670.6, 11.5, 4.4], ['cinar', -659.6, -657.4, 11, 4.2], ['cinar', -640.6, -659.4, 12, 4.4],
];
/** Cars nose-in along Papatya Sokak. */
export const PARKS_CARS = { p: [-665.6, -659.9, -658.9, -671.1], step: 2.7 };
