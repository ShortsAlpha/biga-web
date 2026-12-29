/** No imports and plain types only: tools/yards/build.mjs loads this file as it is. */
/** What of a road matters here; the pieces of one that was cut carry its number and `.901`, `.902`, … (tools/steps/sokaklar.mjs). */
interface Cut { id: string; p: number[]; w: number; name?: string }
const wholes = new WeakMap<object, unknown>();
/**
 * The roads as they were before some were cut in two because their name changes half way: each piece is put back on the end of the one it was cut
 * from. Whatever is strewn along the streets by chance (cars, people, lamps) goes by this list and by the places in it, so that a new name or a cut
 * moves nothing at all. `at` leads from a road of the map to its place here.
 */
export function wholeRoads<R extends Cut>(roads: readonly R[]): { list: R[]; at: number[] } {
  const known = wholes.get(roads);
  if (known) return known as { list: R[]; at: number[] };
  const base = (r: R) => /^w\d+(b\d+)?/.exec(r.id)?.[0] ?? r.id, piece = (r: R) => /\.9\d\d$/.test(r.id);
  const list: R[] = [], at = roads.map(() => -1);
  roads.forEach((r, i) => { if (!piece(r)) at[i] = list.push(r) - 1; });
  for (let left = roads.map((_, i) => i).filter((i) => at[i]! < 0); left.length; ) {
    const rest = left.filter((i) => {
      const r = roads[i]!, k = list.findIndex((q) => base(q) === base(r) && q.w === r.w && q.p.at(-2) === r.p[0] && q.p.at(-1) === r.p[1]);
      if (k < 0) return true;
      list[k] = { ...list[k]!, p: [...list[k]!.p, ...r.p.slice(2)] };
      at[i] = k;
      return false;
    });
    // A piece whose other half is not there stands for itself.
    if (rest.length === left.length) for (const i of rest.splice(0)) at[i] = list.push(roads[i]!) - 1;
    left = rest;
  }
  const out = { list, at };
  wholes.set(roads, out);
  return out;
}
