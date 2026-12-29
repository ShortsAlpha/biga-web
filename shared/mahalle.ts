import yapiliyor from './yapiliyor.json';

/**
 * Quarters: places of OpenStreetMap, two of them moved to the middle of the addresses that carry their name, and the three
 * parts of the town that everybody calls by their own name.
 */
export const QUARTERS: [string, number, number][] = [
  ['Hamdibey', -470, -700], ['İstiklal', 26, -110], ['Turan', -260, -20], ['Gazikemal', -190, 190], ['Sakarya', 200, 210], ['Cumhuriyet', -230, 690], ['Yeniceköy', 1030, 458], ['Şirintepe', 2046, -1391], ['Esentepe', 2180, -1900],
  ['Sanayi', 925, -890], ['Açıkgöz', 2170, -290], ['Doğankent', 1504, -1129],
];
/** Farther from every quarter than this one is outside the town. */
const FAR = 1300;
export const DISI = 'Şehir dışı';

/** A place that is being rebuilt at the moment (yapiliyor.json; x and z in metres, `r` the radius). It leaves the list with the release that brings it. */
export interface Yapilan { ad: string; x: number; z: number; r: number; /** What the visitor reads there. */ metin: string }
export const YAPILIYOR: readonly Yapilan[] = yapiliyor;
export const yapilan = (x: number, z: number, list: readonly Yapilan[] = YAPILIYOR): Yapilan | undefined => list.find((y) => Math.hypot(x - y.x, z - y.z) <= y.r);

/** Under which name the owner finds a note: what is in work goes by its own name, everything else by the nearest quarter. */
export function mahalle(x: number, z: number, list: readonly Yapilan[] = YAPILIYOR): string {
  const y = yapilan(x, z, list);
  if (y) return y.ad;
  let best = DISI;
  let least = FAR;
  for (const [name, qx, qz] of QUARTERS) {
    const d = Math.hypot(x - qx, z - qz);
    if (d < least) (least = d), (best = name);
  }
  return best;
}
