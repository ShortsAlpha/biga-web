import { expect, it } from 'vitest';
import { ChunkBuilder } from '../client/src/world/chunk';
import { L } from '../client/src/world/layers';
import { CHUNK } from '../client/src/world/surface';
import { real, town } from './tarama';

/** Where two carriageways of different paving lie side by side. A visitor saw a line of kerbs run into the middle of the first one. */
const PLACES = [[-26.4, -325.3], [235.9, -134.7], [162.4, -409.7], [486.2, 426.6], [145.2, -298], [-29, 401.8], [-791, -1252.1], [643, 435.8], [-514.4, 1511.5], [188.2, -617.4], [2272.4, -160.3], [765.7, -226.4]] as const;

it.skipIf(!real)('has no kerbs standing in the carriageway', () => {
  const { surface: s } = town(), g = s.grid, b = new ChunkBuilder(s), bad: string[] = []; let kerbs = 0;
  const tiles = new Map(PLACES.map(([x, z]) => { const q = [g.minX + Math.floor((x - g.minX) / CHUNK) * CHUNK, g.minZ + Math.floor((z - g.minZ) / CHUNK) * CHUNK] as const; return [q.join(), q]; }));
  for (const [ox, oz] of tiles.values()) {
    const m = b.build(ox, oz).ground;
    for (let i = 0; i < m.idx.length; i += 3) {
      const v = [m.idx[i]!, m.idx[i + 1]!, m.idx[i + 2]!]; if (m.lay[v[0]! * 4] !== L.kerb) continue;
      const P = v.map((j) => [m.pos[j * 3]!, m.pos[j * 3 + 1]!, m.pos[j * 3 + 2]!] as const), ys = P.map((q) => q[1]); if (Math.max(...ys) - Math.min(...ys) < 0.08) continue;
      const area = Math.abs((P[1]![0] - P[0]![0]) * (P[2]![2] - P[0]![2]) - (P[2]![0] - P[0]![0]) * (P[1]![2] - P[0]![2])), long = Math.max(...P.map((p, k) => Math.hypot(p[0] - P[(k + 1) % 3]![0], p[2] - P[(k + 1) % 3]![2]))); if (area > 1e-3 || long < 0.3) continue;
      const x = ox + (P[0]![0] + P[1]![0] + P[2]![0]) / 3, z = oz + (P[0]![2] + P[1]![2] + P[2]![2]) / 3; kerbs++;
      if (s.decks.some((k) => s.onDeck(k, x, z, 1.5))) continue; // below the end of a bridge, nobody sees it
      if (s.near(x, z).c < -0.25 && !s.medianH(x, z, 0.5)) bad.push(`${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
  }
  expect(kerbs).toBeGreaterThan(1000); // the real ones are still there
  expect(bad).toEqual([]);
}, 120_000);
