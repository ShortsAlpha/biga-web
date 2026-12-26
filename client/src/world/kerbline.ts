import type { Surface } from './surface';

/**
 * Metres to the edge of the nearest carriageway, negative on it: streets, the traced junctions, roundabouts and the lanes of a bridge,
 * without the islands and green strips in between. `y`: which one is meant where a bridge passes over a street.
 */
export const kerbLine = (s: Surface) => (x: number, z: number, y?: number): number => {
  for (const d of s.decksAt(x, z)) {
    const q = s.onDeck(d, x, z);
    if (!q || (y !== undefined && y <= s.deckTop(d, q) - 1.3)) continue;
    let k = Infinity;
    for (const w of d.lanes) k = Math.min(k, Math.max(w.a - q.l, q.l - w.b));
    return k;
  }
  return s.near(x, z).c;
};
