/**
 * The steps at the upper end of Yeniyol Caddesi, up to Okul Sokak (Street View, August 2024): one broad flight with a railing in the middle, beds beside it and a
 * small tiled fountain at the top. One data set for the model (buildings/merdiven.ts) and the ground everybody walks on.
 */
type H = (x: number, z: number) => number;
/** Foot of the steps, direction up, length, number of steps, half the width. `d` counts to the side of the school. */
export interface Flight { x: number; z: number; tx: number; tz: number; len: number; n: number; half: number }
export const FLIGHT: Flight = { x: -126.5, z: 464.7, tx: -0.9333, tz: -0.359, len: 33.6, n: 38, half: 2.05 };
/** The blue steps of Merdivenli Sokak, painted from side to side, up from Yıldız Sokak (Street View, August 2024). */
export const MAVI: Flight = { x: -136.76, z: -202.51, tx: -0.858, tz: 0.513, len: 22.7, n: 27, half: 3.4 };
/** Broken concrete steps on the slope across from the school, where Yeniyol Caddesi goes on; no car ever drove up there. */
export const PATIKA: Flight = { x: -165.6, z: 440.4, tx: -0.809, tz: -0.588, len: 25, n: 24, half: 1.15 };
export const FLIGHTS: readonly Flight[] = [FLIGHT, MAVI, PATIKA];
/** Beds: from, to along the flight, inner and outer edge. */
export const BEDS: readonly (readonly [number, number, number, number])[] = [[5, 25.4, 2.05, 3.5], [17, 31, -3.1, -2.05]];
export const flightAt = (u: number, d: number, F: Flight = FLIGHT): [number, number] => [F.x + F.tx * u - F.tz * d, F.z + F.tz * u + F.tx * d];
/** The ground a flight covers and a little beside it: nothing grows or stands there. */
export const flightGround = (F: Flight, e = F === MAVI ? 4.2 : 0.8, v = F === MAVI ? 5 : 1): number[] => [...flightAt(-v, -F.half - e, F), ...flightAt(F.len + 1, -F.half - e, F), ...flightAt(F.len + 1, F.half + e, F), ...flightAt(-v, F.half + e, F)];
/** Top of a step: as high as the hill under it, so nothing of it looks through. */
export function stepY(k: number, h: H, F: Flight = FLIGHT): number {
  const w = F.len / F.n;
  let y = -Infinity;
  for (const u of [k * w, (k + 1) * w]) for (const d of [-F.half, 0, F.half]) y = Math.max(y, h(...flightAt(u, d, F)));
  return y + 0.03;
}
/**
 * Before the first of the blue steps, which lies as high as the hill beside it: some more, from the pavement up. The hill falls to one side, so they run
 * out into it on the other. They end well behind the kerb, which passes at an angle, below as above: once they stood on the asphalt.
 */
export const GIRIS = { n: 4, w: 0.42 } as const;
export function girisY(i: number, h: H, F: Flight = MAVI): number { const g = h(...flightAt(-GIRIS.n * GIRIS.w - 0.1, -F.half, F)); return g + ((stepY(0, h, F) - g) * (i + 1)) / (GIRIS.n + 1); }
/** How far the steps stand above the ground. */
export function flightLift(x: number, z: number, h: H): number {
  if (x < -190 || x > -123) return 0;
  for (const F of FLIGHTS) {
    const [a, b] = [x - F.x, z - F.z], u = a * F.tx + b * F.tz, d = -a * F.tz + b * F.tx;
    if (F === MAVI && u < 0 && u >= -GIRIS.n * GIRIS.w && Math.abs(d) <= F.half) return Math.max(0, girisY(Math.floor(u / GIRIS.w) + GIRIS.n, h) - h(x, z));
    if (u >= 0 && u < F.len && Math.abs(d) <= F.half) return Math.max(0, stepY(Math.floor((u / F.len) * F.n), h, F) - h(x, z));
  }
  return 0;
}
/** Bushes in the beds: x, z, size. */
export const BED_BUSHES: readonly [number, number, number][] = BEDS.flatMap(([a, b, p, q], j) => Array.from({ length: Math.floor((b - a) / 1.3) }, (_, i): [number, number, number] => [...flightAt(a + 0.7 + i * 1.3, (p + q) / 2 + ((i * 7 + j) % 3 - 1) * 0.15), 0.45 + ((i * 5 + j * 3) % 4) * 0.08]));
/** The beds climb in pieces of about two metres: from, to, level of the rim. */
export function bedPieces(j: number, h: H): [number, number, number][] {
  const [a, b] = BEDS[j]!, n = Math.round((b - a) / 2.2), w = (b - a) / n, k = (u: number): number => Math.min(FLIGHT.n - 1, Math.floor((u / FLIGHT.len) * FLIGHT.n));
  return Array.from({ length: n }, (_, i) => [a + i * w, a + (i + 1) * w, Math.max(stepY(k(a + (i + 1) * w), h), h(...flightAt(a + (i + 1) * w, BEDS[j]![3]))) + 0.3]);
}
/** Level of the earth in a bed at a place, for what grows there. */
export function bedAt(x: number, z: number, h: H): number {
  const F = FLIGHT, [a, b] = [x - F.x, z - F.z], u = a * F.tx + b * F.tz, d = -a * F.tz + b * F.tx;
  for (const [j, q] of BEDS.entries()) if (d > q[2] && d < q[3]) for (const p of bedPieces(j, h)) if (u >= p[0] && u < p[1]) return p[2];
  return h(x, z);
}
