import type { WorldData } from '@shared/world';

/** Squares of the map, for quick lookups. */
export const SQUARE = 64;
export const square = (x: number, z: number) => Math.floor(x / SQUARE) * 65536 + Math.floor(z / SQUARE);

/** Which quarter a place lies in: that of the nearest building within a square of its grid. */
export function zones(data: WorldData): (x: number, z: number) => string {
  const m = new Map<number, string>();
  const rank = { dis: 0, merkez: 1, carsi: 2 } as Record<string, number>;
  for (const b of data.buildings) {
    const k = square(b.p[0]!, b.p[1]!);
    if ((rank[b.zone] ?? 0) >= (rank[m.get(k) ?? ''] ?? -1)) m.set(k, b.zone);
  }
  return (x, z) => m.get(square(x, z)) ?? 'dis';
}
