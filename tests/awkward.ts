import type { WorldData } from '@shared/world';
import { random } from '../client/src/game/math';
import { stubData } from '../client/src/game/stub';

/** The small town with roads as nobody should draw them: crumbs of a few centimetres, points that come twice, kinks, spurs, lengths that are wrong. */
export function awkward(seed: number): WorldData {
  const data = structuredClone(stubData());
  const rnd = random(seed);
  const { edges, nodes } = data.graph;
  const node = (x: number, z: number) => nodes.push(x, z) / 2 - 1;
  const out: typeof edges = [];
  for (const e of edges) {
    const [ax, az] = [nodes[e.a * 2]!, nodes[e.a * 2 + 1]!];
    const [bx, bz] = [nodes[e.b * 2]!, nodes[e.b * 2 + 1]!];
    const l = Math.hypot(bx - ax, bz - az);
    const [ux, uz] = [(bx - ax) / l, (bz - az) / l];
    const way = Math.floor(rnd() * 5);
    const p: number[] = [ax, az];
    for (let s = 0; s < l - 1; ) {
      s += way === 0 ? 0.05 + rnd() * 0.4 : way === 1 ? 1 + rnd() * 3 : way === 2 ? 8 + rnd() * 20 : 15;
      if (s >= l - 1) break;
      // A saw, a sudden step to the side, or nearly straight.
      const o = way === 1 ? (rnd() - 0.5) * 3 : way === 2 ? (rnd() - 0.5) * 14 : (rnd() - 0.5) * 0.1;
      p.push(ax + ux * s - uz * o, az + uz * s + ux * o);
      if (rnd() < 0.2) p.push(p.at(-2)!, p.at(-1)!);
      // And back a little.
      if (way === 3 && rnd() < 0.3) p.push(ax + ux * (s - 2), az + uz * (s - 2));
    }
    p.push(bx, bz);
    const speed = [0, 5, 10, 90, 200][Math.floor(rnd() * 5)]!;
    if (way === 4 && !e.oneway) {
      // A chain of edges that are hardly longer than a metre, with a spur that ends nowhere.
      const [m, k] = [node(ax + ux * (l / 2), az + uz * (l / 2)), node(ax + ux * (l / 2 + 1.2), az + uz * (l / 2 + 1.2))];
      const end = node(ax + ux * (l / 2) - uz * 9, az + uz * (l / 2) + ux * 9);
      for (const [a, b] of [[e.a, m], [m, k], [k, e.b], [m, end]] as const) {
        const q = [a, b].flatMap((i) => [nodes[i * 2]!, nodes[i * 2 + 1]!]);
        out.push({ ...e, a, b, p: q, len: Math.hypot(q[2]! - q[0]!, q[3]! - q[1]!), speed });
      }
      continue;
    }
    // The length does not fit what is drawn.
    out.push({ ...e, p, len: l * (0.5 + rnd()), speed });
  }
  data.graph.edges = out;
  return data;
}
