import type { Road, WorldData } from '@shared/world';

/** The street somebody means: the id under which tools/overrides.json takes a name for it (`roadNames`), and the name it has now. */
export interface Street { id: string; name: string; x: number; z: number }

const base = (id: string) => /^w\d+/.exec(id)?.[0];
const ways = new WeakMap<WorldData, Map<string, Road[]>>();
/** One way of the map is cut into pieces (w123.1). They get their name together, unless they have different ones already. */
export function streetId(d: WorldData, r: Road): string {
  let all = ways.get(d);
  if (!all) {
    ways.set(d, (all = new Map()));
    for (const q of d.roads) {
      const b = base(q.id);
      if (b) all.has(b) ? all.get(b)!.push(q) : all.set(b, [q]);
    }
  }
  const b = base(r.id);
  return b && all.get(b)!.every((q) => q.name === r.name) ? b : r.id;
}

/** The street at a place, or the nearest one up to `reach` metres from its edge. Footpaths and yards only if there is nothing else. */
export function streetAt(d: WorldData, x: number, z: number, reach = 12): Street | null {
  let best: { r: Road; x: number; z: number } | null = null;
  let least = reach;
  for (const r of d.roads) {
    const minor = /^(footway|path|steps|cycleway|service|track)$/.test(r.cls) ? 4 : 0;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const [ax, az] = [r.p[i]!, r.p[i + 1]!];
      const [ex, ez] = [r.p[i + 2]! - ax, r.p[i + 3]! - az];
      const t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
      const [px, pz] = [ax + ex * t, az + ez * t];
      const far = Math.max(0, Math.hypot(x - px, z - pz) - r.w / 2) + minor;
      if (far < least || (far === least && best && Math.hypot(x - px, z - pz) < Math.hypot(x - best.x, z - best.z))) (least = far), (best = { r, x: px, z: pz });
    }
  }
  return best && { id: streetId(d, best.r), name: best.r.name ?? '', x: best.x, z: best.z };
}
