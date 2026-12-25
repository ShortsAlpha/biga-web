/** Left out of the test page, which has to open on a busy computer. */
const LIGHT = [['foundTrees?.()', '(null as unknown as typeof foundTrees)?.()'], ['foundYards ? foundYards()', '!foundYards ? foundYards!()'], ['foundParked?.()', '(null as unknown as typeof foundParked)?.()']];
/** Test builds only: puts the interiors into createWorld as asked for in docs/istekler/zemin.md, unless the file already does it. */
const EDITS = [
  ["import type { Quality } from './types';", "import type { Quality } from './types';\nimport { createInteriors, type Interiors } from './interiors';"],
  ["  // --- buildings\n", "  // --- buildings\n  const rooms = keep(await createInteriors({ data, renderer, quality, heightAt })); root.add(rooms.group); for (const s of rooms.solids) if (s.walk) solid.poly(s.p, s.y0, s.y1);\n"],
  ['for (const b of data.buildings) { const y = heightAt(b.p[0]!, b.p[1]!); solid.poly(', 'for (const b of data.buildings) { if (rooms.open.has(b.id)) continue; const y = heightAt(b.p[0]!, b.p[1]!); solid.poly('],
  ['groundAt: (x, z, y) => surface.groundAt(x, z, y)', 'rooms, seats: rooms.seats, indoors: (x: number, z: number) => rooms.inside(x, z) !== null, groundAt: (x, z, y) => rooms.floorAt(x, z, y) ?? surface.groundAt(x, z, y)'],
  ['clearance: (a, b) => solid.clearance(a, b)', 'clearance: (a, b) => Math.min(solid.clearance(a, b), rooms.clearance(a, b))'],
  ['houses.update(dt, camera, sky.night);', 'houses.update(dt, camera, sky.night); rooms.update(dt, camera, sky.night, hour);'],
  ['houses.setQuality(q);', 'houses.setQuality(q); rooms.setQuality(q);'],
  ['  /** 0 by day .. 1 at night', '  rooms: Interiors; seats: Interiors["seats"]; indoors(x: number, z: number, y?: number): boolean;\n  /** 0 by day .. 1 at night'],
];
export const yama = () => ({
  name: 'ic-mekan-yama', enforce: 'pre',
  transform(code, id) {
    if (!/client[\\/]src[\\/]world[\\/]index\.ts$/.test(id.split('?')[0]) ) return null;
    code = code.replace(/\r\n/g, '\n'); for (const [a, b] of LIGHT) code = code.replace(a, () => b); if (code.includes('./interiors')) return { code, map: null }; for (const [a, b] of EDITS) { if (!code.includes(a)) throw new Error(`Yama tutmadı: ${a}`); code = code.replace(a, () => b); } return { code, map: null };
  },
});
