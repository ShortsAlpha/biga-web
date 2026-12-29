import type { Building } from '@shared/world';
import type { Kati } from './buildings/builder';

/** Every solid body of the houses: the outline on the map over the full height, except where a model says that its ground storey is another one (`zemin`), and what the models add. */
export function* bodies(buildings: readonly Building[], parts: readonly Kati[], heightAt: (x: number, z: number) => number, open: (id: string) => boolean): Generator<[p: number[], y0: number, y1: number]> {
  for (const [p, a, b, fixed] of footed(buildings, parts, open)) { const y = heightAt(p[0]!, p[1]!), y0 = fixed & 1 ? a : y + a, y1 = fixed & 2 ? b : y + b; if (y1 > y0 || fixed & 4) yield [p, y0, y1]; }
}
/** The same without asking the ground: metres from the ground under the first corner; `fixed` as in collision.ts, and 4 for what a model adds. */
export function* footed(buildings: readonly Building[], parts: readonly Kati[], open: (id: string) => boolean): Generator<[p: number[], y0: number, y1: number, fixed: number]> {
  const from = new Map<string, number>(); for (const c of parts) if (c.zemin !== undefined && c.y1 !== undefined) from.set(c.zemin, Math.max(from.get(c.zemin) ?? -Infinity, c.y1));
  for (const b of buildings) if (!open(b.id)) { const low = from.get(b.id); yield [b.p, low ?? -4, b.h + 0.6, low === undefined ? 0 : 1]; }
  for (const c of parts) if (c.p.length >= 6) yield [c.p, c.y0 ?? -1, c.y1 ?? 30, (c.y0 === undefined ? 0 : 1) + (c.y1 === undefined ? 0 : 2) + 4];
}
