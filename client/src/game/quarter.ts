import type { WorldData } from '@shared/world';

/** Squares of the map, for quick lookups. */
export const SQUARE = 64;
export const square = (x: number, z: number) => Math.floor(x / SQUARE) * 65536 + Math.floor(z / SQUARE);

const MAIN = /^(motorway|trunk|primary|secondary|tertiary)/;
/** Places for a tractor to stand: between the workshops of the Sanayi, or on the open land at the edge of the town; never beside a main road. */
export function fields(data: WorldData): (x: number, z: number) => boolean {
  const near = (p: number[], x: number, z: number, m: number) => { for (let i = 0; i < p.length; i += 2) if (Math.hypot(p[i]! - x, p[i + 1]! - z) < m) return true; return false; };
  const works = data.buildings.filter((b) => b.kind === 'industrial').map((b) => b.p);
  const homes = data.buildings.filter((b) => b.kind !== 'industrial' && b.kind !== 'shed').map((b) => b.p);
  const big = data.roads.filter((r) => r.car && MAIN.test(r.cls)).map((r) => r.p);
  const zone = zones(data);
  return (x, z) => {
    if (zone(x, z) === 'carsi') return false;
    for (const p of big) for (let i = 0; i + 3 < p.length; i += 2) {
      const [ax, az, dx, dz] = [p[i]!, p[i + 1]!, p[i + 2]! - p[i]!, p[i + 3]! - p[i + 1]!];
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 30) return false;
    }
    let work = 0;
    for (const p of works) if (near(p, x, z, 35) && ++work > 1) return true;
    // A square without a house belongs to its neighbours: car parks and gardens in the middle of the town.
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (zone(x + i * SQUARE, z + j * SQUARE) !== 'dis') return false;
    let n = 0;
    for (const p of homes) if (near(p, x, z, 55) && ++n > 3) return false;
    return true;
  };
}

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
