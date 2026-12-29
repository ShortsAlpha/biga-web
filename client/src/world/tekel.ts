import type { Kind, Species } from './layout';

/**
 * Tekel Meydanı with Bayram Sokak before it and Okul Sokak up to the school (docs/gezi/tekel-meydani.md): what lies on the ground.
 * Taken over by carsi.ts, places.ts, kerbs.ts, layout.ts and chunk.ts; the roads are in tools/overrides.json (lines marked "tekel"), park, fountain, lamp and school in buildings/tekel.ts.
 */
const BOX = [-174, 226, -100, 456] as const;
export const inTekel = (x: number, z: number) => x > BOX[0] && x < BOX[2] && z > BOX[1] && z < BOX[3];
/** Centre lines, in the drawing direction of the roads. */
export const TEKEL_BAY = { h: 2.6, p: [-81.8, 221.4, -86.1, 235.2, -105.4, 283.1, -107.6, 289.8, -114.8, 299, -121.6, 306.8, -121.8, 310.8, -120.8, 316.4] };
export const TEKEL_OKUL = { h: 2.3, p: [-120.8, 316.4, -120.4, 320.5, -122.3, 336, -132.3, 367.4] };
/** Beside the school: the cars stand on the side of the houses. */
export const TEKEL_UP = { h: 2.1, p: [-132.3, 367.4, -139.4, 386, -145.6, 402.5, -155.6, 430, -161.6, 451.2] };
const LAMP_ISLE = [-118.9, 309.2, -116.8, 308.2, -114.7, 310.1, -114.8, 312.8, -116.6, 314, -118.5, 312.6], rev = (p: number[]) => Array.from({ length: p.length / 2 }, (_, i) => p.slice(p.length - 2 * i - 2, p.length - 2 * i)).flat();
/** Open ground of the square: everything between the mouths of the six streets is one floor of blocks. */
export const TEKEL_STREET: number[][] = [[-133.4, 313.4, -133.4, 308.2, -131.6, 297.8, -126.6, 294.8, -121.2, 298.6, -117, 301.4, -115.2, 304, -113.6, 305.4, -109.8, 306.6, -110.2, 310, -111.8, 313.4, -111, 316, -112.6, 320.4, -117.6, 319, -123.3, 318, -127.9, 315.8, -133.4, 311, /* round the island of the lamp and back */ ...LAMP_ISLE.slice(0, 2), ...rev(LAMP_ISLE), -133.4, 311]];
/** Sidewalk that juts out in front of the grocery, the head of the park round the fountain, and the corner before the coffee house between Bayram and Sezai Suda. */
export const TEKEL_WALK: number[][] = [[-104.2, 291.4, -106.2, 292.4, -112.7, 300.7, -115.2, 304, -113.6, 305.4, -109.8, 306.6, -110.2, 310, -111.8, 313.4, -110.4, 315.4, -104.4, 319.6, -101, 312, -103.6, 300], [-123.3, 318, -127.9, 315.8, -128.4, 317.4, -129.4, 322.4, -125.4, 323.4], [-127, 294.5, -126.6, 294.8, -121.2, 298.6, -119.4, 297.4, -113.4, 291.2, -112.7, 287.8, -118.6, 292.1, -121.7, 291.6, -126.3, 293.35]];
/**
 * Where one kind of paving has to end along a line: the slabs are cut here. Otherwise a triangle with two patterns at its corners runs through all
 * the patterns in between, and the start place at the corner lay in the middle of such stripes. On the pictures the corner before
 * the coffee house is plain slabs up to its walls; the patterns of the two streets begin square to them.
 * One fixed length along the street (chunk.ts) keeps the slabs in one straight grid, without the dark cross bands.
 */
export const TEKEL_TONES: { k: 'levha'; p: number[] }[] = [
  { k: 'levha', p: [-127.2, 293.7, -121.7, 291.6, -118.6, 292.1, -112.7, 287.8, -109.5, 292.2, -114.8, 299, -118.5, 303.2, -129, 297.2] },
  { k: 'levha', p: [-111, 297.6, -99, 297.6, -99, 312, -104, 320.6, -112, 317, -117, 304, -113.6, 300.4] },
  { k: 'levha', p: [-130.6, 314.4, -122.4, 316.8, -122.8, 319.4, -125.3, 319.9, -125.5, 323.5, -131.2, 326] },
];
/** Islands with a low stone kerb: round the lamp, before the optician's, and the bed with the hedge. The last two lie in the sidewalk (0.19 m) and must not be lower, or one sees through the step. */
export const TEKEL_ISLES: { p: number[]; h: number }[] = [
  { h: 0.14, p: LAMP_ISLE }, { h: 0.21, p: [-117.2, 319.6, -114.8, 319, -114.2, 321.2, -116.2, 322.6] }, { h: 0.21, p: [-113, 302.8, -111, 300.8, -107.8, 302.4, -108.6, 304.8, -111.6, 305] },
];
/** Their bare earth. */
export const TEKEL_BARK: number[][] = TEKEL_ISLES.map((q) => q.p);
export const TEKEL_BEDS: number[][] = [[-112.4, 302.8, -111, 301.4, -108.4, 302.7, -109, 304.3, -111.4, 304.5]];
/** 20 black rubber, 24 bare earth, 26 dry grass, 30 pale concrete. */
export const TEKEL_FLOORS: { c: number; p: number[] }[] = [
  { c: 20, p: [-125.4, 323.4, -129.4, 322.4, -132, 335, -135.2, 353, -131.3, 353.4, -129.4, 345, -128, 337] },
  { c: 24, p: [-125.4, 323.4, -128, 337, -129.4, 345, -131.3, 353.4, -130.2, 353.6, -126.6, 341, -124.6, 330] },
  { c: 24, p: [-115.4, 349.6, -119, 351, -127.6, 372.6, -110.6, 378, -106.4, 366, -108, 356] }, // plot of two houses that are gone
  { c: 30, p: [-136.4, 395.2, -132.4, 389.4, -133.8, 385.8, -115.6, 391.6, -110.6, 394.6, -109.9, 397, -114.2, 407.4, -133.6, 401.4, -138.6, 401] },
  { c: 26, p: [-138.6, 401, -133.6, 401.4, -145.7, 434.1, -151.4, 432.6] }, { c: 30, p: [-151.4, 432.6, -145.7, 434.1, -128.8, 440, -131.2, 457.2, -155.6, 448.6, -154.4, 444] },
];
export const TEKEL_NO_ZEBRA = (x: number, z: number) => inTekel(x, z) || (x > -92 && x < -80 && z > 221 && z < 240);
/** Where people leave their cars on the empty plot; the cars are among the pieces below, so that no draw of the layout moves. */
export const TEKEL_LOT = [-117.6, 352, -124.8, 371.4, -118.4, 373.4, -112.4, 354];
/** The taxi rank at the lower end of Cumru Sokak, before the Bilgi Evi. */
export const TEKEL_TAXIS = [[-35.3, 386.1, -2.49], [-33.6, 384.8, -2.49]] as const;
/** Trees and shrubs of the map and of the yards are left out here: what stands here is written down below. */
export const TEKEL_OPEN = (x: number, z: number) => (x > -134 && x < -100 && z > 284 && z < 364) || (x > -158 && x < -108 && z > 380 && z < 457) || (x > -130 && x < -106 && z > 348 && z < 379);
type Piece = readonly [Kind, number, number, number, number?];
export const TEKEL_PIECES: readonly Piece[] = [
  ['yay', -117.6, 294.4, 2.4], ['direk', -124.9, 326.6, -1.35], ['direk', -129.3, 341.2, -1.35], ['direk', -146.6, 412.7, 1.9], ['direk', -154.9, 436.8, 1.9], ['direk', -140.4, 378.6, -1.24],
  ['suv', -116.4, 357, 1.25, 0x2a2d31], ['sedan', -117.9, 361.5, 1.35, 0x8e1b1b], ['kamyonet', -119.8, 367, 1.15, 0xe8e8e8],
  ['sarma', -129.6, 307.4, 1.5], ['sarma', -136.5, 361.9, 1.2], ['saksi', -116.6, 320.6, 0.3],
  ...[[-127.4, 305.6], [-127.1, 303.2]].map(([x, z]) => ['duba', x!, z!, 0, 0xe4561f] as const), ...[[-124.6, 318], [-126.9, 317.1]].map(([x, z]) => ['baba', x!, z!, 0] as const),
  ...Array.from({ length: 6 }, (_, i) => ['moto', -111.3 - i * 0.58, 288.8 + i * 0.75, 2.2 + (i % 3) * 0.07, [0x7fc4c0, 0x202225, 0xb01e22, 0x1d3a8e, 0xe8e8e8, 0x202225][i]!] as const),
];
export const TEKEL_TREES: readonly (readonly [Species, number, number, number, number, 1?])[] = [
  ...[[-126.8, 328.4], [-127.8, 333], [-128.8, 339], [-129.6, 343.6], [-130.7, 348.8], [-132.4, 333.8], [-133.2, 341.4]].map(([x, z], i) => ['akasya', x!, z!, i > 4 ? 4.6 : 5.6, i > 4 ? 1.7 : 2.3] as const),
  ['cinar', -107.7, 315.2, 9.5, 3.9], ['ihlamur', -112.4, 289.3, 6.8, 2.5], ['akcaagac', -130.2, 303.6, 8.6, 3.5], ['akcaagac', -129.4, 298.6, 8, 3.2], ['palmiye', -110.2, 303.2, 2.6, 1], ['cam', -167.4, 447.2, 6.6, 2.2],
];
