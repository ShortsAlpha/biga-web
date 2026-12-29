/**
 * Buildings whose ground floor one can walk into. Pure data without three.js, so that workers (buildings, layout) can import it.
 * Edge numbers count the sides of `Building.p`, as in `Building.shops`.
 */
export interface OpenBuilding {
  /** Height of the ground storey over the pavement at the main front, m; everything below it on the `ground` sides belongs to interiors/. */
  top: number;
  /** Sides whose ground storey is drawn and made solid by interiors/: front, glass, sign, awning. */
  ground: readonly number[];
  /** Sides that carry a giant picture above the ground storey: only a bare wall there, no windows, balconies, signs, air conditioners. */
  bare: readonly number[];
  /** Sides with shops of others: their windows must not be set back, the room begins right behind the wall. */
  flush: readonly number[];
}
export const OPEN: Readonly<Record<string, OpenBuilding>> = {
  // İkikapılı Kahve; its west side on Kurtuluş Caddesi is the end of the spice shop's long front, a bare wall above it
  w1323975194: { top: 3.7, ground: [2], bare: [0, 2, 3], flush: [4] },
  // İkikapılı Baharat, a door on either street
  w1323975168: { top: 3.7, ground: [1, 3], bare: [1, 3], flush: [] },
};
/**
 * What draws the ground storey of these houses: the rooms, or on small phones only their fronts. There is no third way: buildings/ leaves
 * the storey out at every level, and without interiors/ one looks through the house (tests/dukkan-cephe.test.ts).
 */
export const shopsAs = (tel: { on: boolean; ic: boolean }): 'oda' | 'cephe' => (tel.on && !tel.ic ? 'cephe' : 'oda');
