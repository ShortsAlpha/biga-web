/**
 * The steps at the upper end of Yeniyol Caddesi, up to Okul Sokak (Street View, August 2024): one broad flight with a railing in the middle, beds beside it and a
 * small tiled fountain at the top. One data set for the model (buildings/merdiven.ts) and the ground everybody walks on.
 */
type H = (x: number, z: number) => number;
/** Foot of the steps, direction up, length, number of steps, half the width. `d` counts to the side of the school. */
export const FLIGHT = { x: -126.5, z: 464.7, tx: -0.9333, tz: -0.359, len: 33.6, n: 38, half: 2.05 } as const;
/** Beds: from, to along the flight, inner and outer edge. */
export const BEDS: readonly (readonly [number, number, number, number])[] = [[5, 14, 2.05, 3.5], [15, 25.5, 2.05, 3.3], [17, 31, -3.1, -2.05]];
export const flightAt = (u: number, d: number): [number, number] => [FLIGHT.x + FLIGHT.tx * u - FLIGHT.tz * d, FLIGHT.z + FLIGHT.tz * u + FLIGHT.tx * d];
/** Top of a step: as high as the hill under it, so nothing of it looks through. */
export function stepY(k: number, h: H): number {
  const w = FLIGHT.len / FLIGHT.n;
  let y = -Infinity;
  for (const u of [k * w, (k + 1) * w]) for (const d of [-FLIGHT.half, 0, FLIGHT.half]) y = Math.max(y, h(...flightAt(u, d)));
  return y + 0.03;
}
/** How far the steps stand above the ground. */
export function flightLift(x: number, z: number, h: H): number {
  if (x < -162 || x > -123 || z < 448 || z > 470) return 0;
  const F = FLIGHT, [a, b] = [x - F.x, z - F.z], u = a * F.tx + b * F.tz, d = -a * F.tz + b * F.tx;
  return u < 0 || u >= F.len || Math.abs(d) > F.half ? 0 : Math.max(0, stepY(Math.floor((u / F.len) * F.n), h) - h(x, z));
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
