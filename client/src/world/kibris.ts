import { STONE_CROSSINGS } from './isiklar';
import { inPoly } from './geo';
import { OKUL_BAHCE } from './istek';

/**
 * The head of Kıbrıs Şehitleri Caddesi: from the town's main bridge past the schools, the town hall and the roundabout by the mall to the
 * DHL branch (docs/gezi/kibris-bas.md, measured on the satellite picture). The road itself is in tools/overrides.json.
 */
const STREET = 'Kıbrıs Şehitleri Caddesi';
/** Is this piece of the avenue in here? */
export const inHead = (x: number, z: number, name?: string) => (name === undefined || name === STREET) && x > 186 && x < 745 && z > -232 && z < 100;
/** East of the roundabout the median is a bare concrete wall round a lawn; west of it a painted kerb, clipped trees and short palms. */
export const WALLED_FROM = 380, WALL = 0.42;
/** Here Kevser Özengil has no planted strip in the middle, in front of the boarding house down to the avenue. */
export const BARE_MIDDLE = [170, -51, 240, 70] as const;
/** Pale paved crossings over both carriageways and the median. */
export const CROSSINGS: number[][] = [
  [225.2, 60.4, 230.2, 60.5, 229.4, 84.0, 224.0, 83.9],
  [418.9, 27.4, 423.1, 25.1, 434.6, 46.7, 429.8, 49.4],
  [559.0, -74.5, 562.9, -78.0, 579.4, -59.1, 575.4, -55.7],
  ...STONE_CROSSINGS,
];
export const onCrossing = (x: number, z: number) => CROSSINGS.some((p) => inPoly(x, z, p));
/** New striped sidewalk along the shops, from the mosque on: white bars every 1.62 m between dark and brick blocks (measured on the satellite picture: too narrow for parking bays, and the cars stand beside it), and a yellow guiding strip that zigzags beside the kerb, which is not painted. In two parts, the mouth of 309. Sokak between them. */
export const ZIGZAG: number[][] = [
  [395.2, 65.2, 407.2, 59.1, 418.7, 53.0, 430.5, 47.2, 441.8, 40.7, 452.9, 34.6, 464.0, 28.4, 475.4, 21.8, 486.1, 14.7, 496.9, 7.6, 507.4, -0.7, 517.2, -8.7, 526.9, -16.8, 536.7, -24.8, 546.5, -32.9, 556.3, -41.0, 559.7, -37.0, 549.9, -28.8, 540.1, -20.8, 530.3, -12.7, 520.5, -4.6, 510.8, 3.4, 500.0, 11.9, 489.0, 19.1, 478.2, 26.2, 466.6, 33.1, 455.4, 39.2, 444.3, 45.4, 432.9, 51.9, 420.8, 57.9, 409.2, 64.0, 396.9, 70.2],
  [568.6, -51.6, 578.6, -60.3, 588.7, -69.1, 598.7, -77.9, 608.7, -86.7, 618.8, -95.4, 628.9, -104.4, 632.4, -100.4, 622.3, -91.4, 612.2, -82.7, 602.2, -73.9, 592.1, -65.1, 582.1, -56.4, 572.1, -47.6],
];
export const onZigzag = (x: number, z: number) => ZIGZAG.some((p) => inPoly(x, z, p));
/** Cars stand along both edges here: only where the carriageway is this wide. */
export const KERBSIDE = 8.4;
/** Grounds beside the avenue, same tones as in dogankent.ts: 30 pale cast concrete, 24 bare earth, 26 dry grass. */
export const YARDS: { c: number; p: number[] }[] = [
  { c: 20, p: [86.2, 38, 90.6, 38, 90.4, 50, 91.2, 72, 88.4, 92, 88.4, 131, 86.2, 131] }, // asphalt between the parking on the quay and its lane
  { c: 30, p: [251, 8.5, 378, 4.7, 377, 18, 361, 19.7, 336, 34.6, 299, 40.8, 240, 39.6, 242.5, 24.6] }, // the two long school blocks
  { c: 30, p: [527, -137, 559.5, -139.7, 567, -100, 558, -86, 537, -86] }, // Mehmet Akif Ersoy
  { c: 24, p: [381.2, -20, 390, -18, 390.5, -8, 381, -6] }, // bare earth round the spruce, between the hall and the yard
  ...OKUL_BAHCE.map((p) => ({ c: 30, p })), // Biga Ortaokulu: cast concrete from the door to the trees (March 2025)
  { c: 24, p: [238, -46, 256, -50, 254, -14, 249, 8, 241, 24, 239, 36, 226, 36, 230, 28, 238, 28] }, // beside the boarding house
  { c: 26, p: [192, 44, 240, 40.5, 299, 41.8, 337, 35.6, 362, 20.7, 378, 19, 402, 14, 428, 10, 444, 0, 452, 6, 436, 19, 412, 30, 386, 41, 360, 48, 330, 55, 285, 58.5, 225, 58, 192, 55] }, // trees between the yards and the sidewalk
];
/**
 * The bridge, a stone one (data/ref/kibris-bas/sv-kopru-*): beyond the railing beside the road a footpath runs lower, between that railing
 * and a breast wall with a second one. `sill`: narrow sidewalk left beside the road; `wall`: top of the breast wall over that sidewalk.
 */
export const LOW_PATH = { sill: 0.7, drop: 0.85, from: 5, to: 16, wall: 0.32 };
/** How far the footpath lies under the sidewalk, `s` metres along a deck of length `len`. */
export const lowAt = (s: number, len: number) => { const t = Math.max(0, Math.min(1, (Math.min(s, len - s) - LOW_PATH.from) / (LOW_PATH.to - LOW_PATH.from))); return LOW_PATH.drop * t; };
/** Its six arches from west to east, metres along the deck: the road on the quay goes through the first, the river through the next two. `crown` and `foot`: metres under the road. */
export const ARCHES: { a: number; b: number; crown: number; foot: number }[] = [{ a: 4.4, b: 18.2, crown: 0.5, foot: 4.3 }, { a: 20, b: 28.8, crown: 0.75, foot: 4.4 }, { a: 30.6, b: 39, crown: 0.85, foot: 4.4 }, { a: 42.2, b: 51, crown: 0.9, foot: 3.9 }, { a: 53.4, b: 60.6, crown: 1, foot: 3.3 }, { a: 62.8, b: 69, crown: 1.05, foot: 2.7 }];
/** Metres from the road down to the vault, or null where the masonry is solid. */
export const vaultAt = (s: number): number | null => { for (const q of ARCHES) if (s > q.a && s < q.b) { const u = (2 * s - q.a - q.b) / (q.b - q.a); return q.crown + (q.foot - q.crown) * (1 - Math.sqrt(Math.max(0, 1 - u * u))); } return null; };
/** Small posts: x, z and colour (0 yellow, 1 white, 2 orange): down the middle where the median pauses, and along the kerb by the roundabout. */
export const FLEX: [number, number, number][] = [[176.8, 68.6, 0], [179.0, 68.8, 1], [181.2, 69.0, 0], [183.3, 69.2, 1], [185.5, 69.5, 0], [187.7, 69.7, 1], [189.9, 69.9, 0], [192.1, 70.0, 1], [194.3, 70.2, 0], [196.5, 70.4, 1], [321.9, 58.5, 2], [324.8, 58.2, 2], [327.7, 57.7, 2], [330.6, 57.3, 2], [333.5, 56.8, 2], [336.4, 56.4, 2], [339.4, 55.9, 2], [342.4, 55.4, 2], [345.3, 55.0, 2], [387.5, 42.1, 2], [390.1, 41.1, 2], [392.8, 40.1, 2], [395.4, 39.0, 2], [397.9, 37.8, 2], [400.4, 36.5, 2], [402.9, 35.2, 2], [405.6, 33.9, 2], [408.3, 32.6, 2], [410.9, 31.2, 2], [413.5, 30.0, 2], [416.0, 28.7, 2]];
/**
 * The parking level on the quay runs flat to the foot of the big arch and ends at a retaining wall, west of it the street lies more than four
 * metres higher. Measured from both photos of the bridge by the angle of view: that arch spans 12 to 14 m. The ground's own triangles are too
 * wide for a step like this, so this piece has its own level: that of the ground beside its eastern edge.
 */
export const QUAY: number[] = [82.5, 38, 80.3, 44, 79.7, 50, 79.6, 72, 79.4, 90, 79, 112, 79.6, 126, 82, 131, 86.2, 131, 86.2, 38];
export const QUAY_EDGE = 86.2;
/** Points of its wall, from north to south: the first eight of the outline. */
export const QUAY_WALL = QUAY.slice(0, 16);
export const onQuay = (x: number, z: number) => x > 78.5 && x < 86.3 && z > 37.5 && z < 131.5 && inPoly(x, z, QUAY);
/** Cars stand slanting before that wall. */
export const QUAY_CARS: number[] = [41.5, 76.5, 79.4, 85.2, 88.1, 91, 96.8, 99.7, 105.5, 108.4, 111.3, 117.1, 120];
/** The lattice railing goes on round the corner towards İnönü Caddesi, from the end of the inner railing. */
export const CORNER: number[] = [80, 51, 78.7, 49.6, 78, 48];
/** Before the mosque: tall palms behind the sidewalk (x, z, height, radius of the crown) and the big dark conifer by the taxi stand. */
export const MOSQUE_PALMS: [number, number, number, number][] = [[407.5, 66.2, 8.4, 2.5], [412.3, 63.6, 9.6, 2.7], [417.9, 60.8, 8.0, 2.4], [427.9, 56.2, 7.4, 2.3]];
export const MOSQUE_CEDAR = [401.4, 71.6];
/** The two whitewashed conifers at the west corner of the bridge, their trunks bare far above the kiosk. */
export const CORNER_CEDARS: [number, number, number, number][] = [[79.8, 45, 12.5, 4.4], [80, 34.9, 14, 4.8]];
/** The town's white kiosk behind that railing: middle, half width of its front (which looks west) and half length. */
export const KIOSK = { x: 80.2, z: 39.6, w: 1.35, l: 1.1 };
/** East of the river the bank lies low beside the bridge, so that the last three arches stand clear on it: metres along the deck, and how far the ground is under the road there. Up to `flat` metres beside the bridge, then it rises with `slope`. */
export const EAST_BANK = { at: [[30, 4.8], [52, 4.6], [61, 3.9], [70, 2.9], [79, 1.7]] as const, flat: 9, slope: 0.055 };
/** Stop of the Biga Birlik buses before their office: free kerb, painted blue and white, grey and dark red tiles. */
export const STOP: number[] = [281.1, 62.9, 287.7, 62.7, 294.3, 62.0, 301.3, 61.3, 300.9, 57.6, 294.0, 58.3, 287.5, 59.0, 281.1, 59.2];
export const onStop = (x: number, z: number, m = 0) => x > 282 - m && x < 304 + m && z > 56 - m && z < 66 + m;
/** Öndeki otobüsün (burnu batıda) önünde de on beş metre kadar kaldırım kenarı boş: geri gitmeden yola çıksın. */
/** The same at two more stops (minibuses pull in to the kerb there), and one place where a parked car would stand in the way. */
const STOP_GAPS = [[318, 81, 12], [408, 34, 12], [690.4, -190.5, 2]] as const;
export const beforeStop = (x: number, z: number) => (x > 266 && x < 282 && z > 56 && z < 66) || STOP_GAPS.some(([a, b, r]) => Math.hypot(a - x, b - z) < r);
