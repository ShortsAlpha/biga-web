import type { Kind, Species } from './layout';

/**
 * Çiçeklidede Meydanı as it is (docs/gezi/sakarya.md, pictures in data/ref/sakarya/sv, August 2024): the bakery on the corner with the six-sided
 * fountain before it, taxis at the foot of the climb, and the wooded hill with the resting place of Mustafa Münib Efendi behind the low café building.
 */
export const SAKARYA = [-206, 634, -86, 746] as const;
export const inSakarya = (x: number, z: number) => x > SAKARYA[0] && x < SAKARYA[2] && z > SAKARYA[1] && z < SAKARYA[3];
/** Çiçeklidede Sokak up the hill, south to north, and half its width. */
export const SK_CLIMB = { h: 3.2, p: [-164.1, 706.5, -163.7, 695.9, -152.8, 647.4] };
/** Forecourts: round the fountain, and before the café building up to the green island. */
export const SK_APRONS: number[][] = [
  [-179, 692.4, -168.6, 692, -167.2, 697, -168.6, 701.6, -179, 701.6],
  [-160.6, 699.4, -158.6, 689.6, -153, 682.4, -150.6, 689.3, -139.6, 684, -125.6, 679, -119, 688.6, -139.8, 697.6, -156.6, 699.6],
];
export const SK_PIECES: readonly (readonly [Kind, number, number, number, number?])[] = [
  ['sebil', -173.4, 696.8, 0], ['firinci', -168.7, 692.8, -2.36], ['kitabe', -154.2, 692, 2.75], ['taksi', -154.8, 687.2, 1.35], ['duvarresmi', -147.18, 646.7, 1.45], ['direk', -150.4, 698.6, 0.1], ['direk', -168.6, 700.6, 0.3],
  ['kabirlevha', -148.3, 651.4, 1.35], ['cop', -156.2, 697.6, 0], ['bank', -129.4, 684.6, 2.75], ['bank', -136.4, 687.4, 2.75],
  // the taxis stand behind flexible posts
  ...[[-159, 688.8], [-157.5, 682.2], [-156.1, 675.8], [-154.6, 669.3]].map(([x, z]) => ['duba', x!, z!, 0, 0xe4561f] as const),
  // green painted wall along the foot of the hill, two metres a piece
  ...Array.from({ length: 8 }, (_, i) => ['yesilset', +(-148 - i * 0.44).toFixed(2), +(653.4 + i * 1.95).toFixed(2), 1.35] as const),
  // narrow concrete stairs from the stele up to the trees
  ...Array.from({ length: 16 }, (_, i) => ['basamak', +(-152 + i * 0.08).toFixed(2), +(690.2 - i * 0.5).toFixed(2), 0.2] as const),
];
/** Clipped bed on the island with the painted rim. */
export const SK_BEDS: number[][] = [[-158.6, 698, -157.8, 693.6, -155.6, 694, -155.4, 698.2]];
/** Dark pines, cedars and cypresses with whitewashed trunks on the hill; one very big plane before the bakery and one by the taxis. */
export const SK_TREES: readonly (readonly [Species, number, number, number, number, boolean?])[] = [
  ['cinar', -178.6, 699.6, 13, 5.6], ['cinar', -156.4, 690.4, 14, 6.4],
  ['cam', -145.6, 657.6, 14, 4.2, true], ['sedir', -140.6, 660.4, 15, 4.6, true], ['cam', -135.6, 663.6, 13, 4, true], ['servi', -130.6, 666.2, 12, 1.5, true],
  ['fistikcami', -147.2, 664.4, 12.5, 4.6, true], ['cam', -141.8, 667.2, 14.5, 4.2, true], ['servi', -137.4, 669.6, 13, 1.6, true], ['sedir', -132, 669.6, 13, 3.6, true],
  ['servi', -149.4, 671.6, 12.5, 1.5, true], ['cam', -144.8, 673.4, 13.5, 4, true], ['cam', -150.4, 678.2, 12.5, 3.8, true],
];
/**
 * Kavaklık Parkı: tea garden with red and blue plastic chairs under big planes, playground, the office of the muhtar at the corner with its flag
 * and flower bed. The ground, the fence and the lawn come from the areas in tools/overrides.json ("sk").
 */
export const KAVAKLIK_PIECES: readonly (readonly [Kind, number, number, number, number?])[] = [
  ...[[94.6, 603.4], [98.4, 600.8], [102.4, 598.6], [96.2, 608.2], [100.2, 606], [104.4, 603.4], [98.2, 613], [102.4, 611], [106.6, 608.2], [101.4, 617.6], [105.8, 615.4], [110.2, 612.8], [109.6, 618], [114, 615.6]].map(([x, z], i) => [i % 3 === 1 ? 'caymavi' : 'caykirmizi', x!, z!, (i * 0.7) % 1.57] as const),
  ['golgelik', 91.6, 607.6, 0.5], ['oyun', 110.6, 596.6, 0.5], ['bayrak', 108.2, 582.6, 0], ['direk', 116.6, 604.6, 0.5], ['yay', 92.4, 596.4, 2.2], ['yay', 113.6, 609.4, -0.6],
  ['bank', 97.6, 594.8, 3.6], ['bank', 108.4, 605, 0.5], ['bank', 117.4, 622.6, 0.4], ['bank', 126.4, 621.8, 2], ['bank', 122.6, 633.4, 3.6], ['cop', 99.6, 593.6, 0], ['cop', 119.6, 618.6, 0],
  ...[[109.4, 583.2], [110.2, 585], [110.2, 587], [109.2, 588.8]].map(([x, z], i) => ['beyazcit', x!, z!, 1.2 + i * 0.35] as const),
];
export const KAVAKLIK_TREES: readonly (readonly [Species, number, number, number, number, boolean?])[] = [
  ['cinar', 100.2, 609.4, 15, 6, true], ['cinar', 111.8, 621.4, 16, 6.6, true], ['cinar', 85.6, 602.6, 14, 5.4, true], ['cinar', 119.4, 612.2, 15, 5.8, true],
  ['ihlamur', 91.4, 613.8, 10, 4, true], ['ihlamur', 104.6, 626.2, 10, 4, true], ['cam', 116.4, 628, 13, 4, true], ['cam', 124.8, 627.4, 14, 4.2, true], ['ihlamur', 129.6, 634.4, 10, 4, true], ['cam', 122.4, 638.4, 13, 4, true],
  ['ladin', 98.4, 589.6, 5.5, 2.2], ['ladin', 94.6, 591.8, 5.5, 2.2], ['ladin', 90.8, 593.8, 5.2, 2.1], ['akcaagac', 112.6, 600.2, 4.6, 1.7],
];
/** Cars stand nose-in along the park: middle of the row, and how far apart they are. */
export const KAVAKLIK_CARS = { p: [115, 584, 123.4, 598.7, 140.6, 629.8], step: 2.8 };
