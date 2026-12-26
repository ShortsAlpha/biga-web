import type { Building } from '@shared/world';
import type { Kati } from './buildings/builder';

/** Every solid body of the houses: the outline on the map over the full height, except where a model says that its ground storey is another one (`zemin`), and what the models add. */
export function* bodies(buildings: readonly Building[], parts: readonly Kati[], heightAt: (x: number, z: number) => number, open: (id: string) => boolean): Generator<[p: number[], y0: number, y1: number]> {
  const from = new Map<string, number>(); for (const c of parts) if (c.zemin !== undefined && c.y1 !== undefined) from.set(c.zemin, Math.max(from.get(c.zemin) ?? -Infinity, c.y1));
  for (const b of buildings) if (!open(b.id)) { const y = heightAt(b.p[0]!, b.p[1]!), y0 = from.get(b.id) ?? y - 4, y1 = y + b.h + 0.6; if (y1 > y0) yield [b.p, y0, y1]; }
  for (const c of parts) if (c.p.length >= 6) { const y = heightAt(c.p[0]!, c.p[1]!); yield [c.p, c.y0 ?? y - 1, c.y1 ?? y + 30]; }
}
