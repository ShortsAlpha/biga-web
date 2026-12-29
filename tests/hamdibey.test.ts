import { beforeAll, describe, expect, it } from 'vitest';
import { inPoly, polyDist } from '../client/src/world/geo';
import { HAMDIBEY_PIECES, HAMDIBEY_TREES, HB_CROSSING, HB_ISLE, inHamdibey, PARKS_PIECES, PARKS_TREES } from '../client/src/world/hamdibey';
import { buildLayout, STRIDE, TREE_STRIDE } from '../client/src/world/layout';
import { real, town, type Town } from './tarama';

/** The square of Hamdibey: Kozpınar Caddesi goes round the island with the statue (client/src/world/hamdibey.ts, tools/overrides.json "hb"). */
describe.skipIf(!real)('Hamdibey Meydanı', () => {
  let T: Town;
  beforeAll(() => { T = town(); }, 900_000);
  /** Places every metre along a street. */
  const along = (id: string) => { const p = T.data.roads.find((r) => r.id === id)!.p, o: [number, number, number, number][] = []; for (let i = 2; i < p.length; i += 2) { const ax = p[i - 2]!, az = p[i - 1]!, l = Math.hypot(p[i]! - ax, p[i + 1]! - az), dx = (p[i]! - ax) / l, dz = (p[i + 1]! - az) / l; for (let t = 0; t < l; t += 1) o.push([ax + dx * t, az + dz * t, dx, dz]); } return o; };
  it('heykel adanın içinde, yolda hiçbir şey yok', () => {
    const [, x, z] = HAMDIBEY_PIECES.find((q) => q[0] === 'heykel')!; expect(inPoly(x, z, HB_ISLE)).toBe(true);
    expect([...HAMDIBEY_PIECES, ...HAMDIBEY_TREES].filter(([k, a, b]) => k !== 'duba' && T.surface.near(a, b).c < 0.1).map(([k, a, b]) => `${k} ${a} ${b}`)).toEqual([]);
  });
  it('ada yoldan yüksek, iki kol boydan boya boş', () => {
    const y = (x: number, z: number) => T.surface.groundAt(x, z, 99), bad: string[] = []; expect(y(-477, -649) - y(-472.5, -645)).toBeGreaterThan(0.08);
    // the eastern arm has flexible posts on its middle line, so cars keep to its two halves
    for (const [id, offs] of [['w9000070', [-1.2, 0, 1.2]], ['w9000071', [-1.6, 1.6]], ['w9000072', [-1.4, 0, 1.4]]] as const) for (const [x, z, dx, dz] of along(id)) for (const o of offs) { const a = x - dz * o, b = z + dx * o, h = T.solid.collide(a, b, 0.85, y(a, b) + 0.4); if (h && Math.hypot(h.x - a, h.z - b) > 0.02) bad.push(`${id} ${a.toFixed(1)} ${b.toFixed(1)}`); }
    // nor does anything of the street stand there: lamps, trees, benches, parked cars
    const l = buildLayout(T.surface), ways = ['w9000070', 'w9000071', 'w9000072'].flatMap(along);
    for (const [k, v] of Object.entries(l.items)) if (k !== 'duba') for (let i = 0; i < v.length; i += STRIDE) if (ways.some(([x, z]) => Math.hypot(x - v[i]!, z - v[i + 2]!) < 2.2)) bad.push(`${k} ${v[i]!.toFixed(1)} ${v[i + 2]!.toFixed(1)}`);
    for (let i = 0; i < l.trees.length; i += TREE_STRIDE) if (ways.some(([x, z]) => Math.hypot(x - l.trees[i + 1]!, z - l.trees[i + 3]!) < 2.4)) bad.push(`ağaç ${l.trees[i + 1]!.toFixed(1)} ${l.trees[i + 3]!.toFixed(1)}`);
    expect(bad).toEqual([]);
  });
  it('trafik adanın iki yanından geçer', () => {
    const g = T.data.graph, n = (x: number, z: number) => { let b = 1e9, k = 0; for (let i = 0; i < g.nodes.length; i += 2) { const d = Math.hypot(g.nodes[i]! - x, g.nodes[i + 1]! - z); if (d < b) (b = d), (k = i / 2); } expect(b).toBeLessThan(1); return k; };
    const go = (a: number, b: number, only: (x: number, z: number) => boolean) => { const seen = new Set([a]), q = [a]; while (q.length) { const c = q.pop()!; for (const e of g.edges) for (const [s, t, ok] of [[e.a, e.b, e.oneway >= 0], [e.b, e.a, e.oneway <= 0]] as const) if (s === c && ok && !seen.has(t) && only(g.nodes[t * 2]!, g.nodes[t * 2 + 1]!)) { seen.add(t); q.push(t); } } return seen.has(b); };
    const north = n(-487.3, -675.7), south = n(-484.8, -627.9), east = n(-463.2, -651.4); expect(go(north, south, inHamdibey)).toBe(true); expect(go(south, east, inHamdibey)).toBe(true); expect(go(north, east, inHamdibey)).toBe(true);
  });
  it('tapunun önünde bir yaya geçidi var, kaldırım iki ucunda alçalır', () => {
    const [x, z, ex, ez, len] = HB_CROSSING, s = T.surface; expect(s.near(x, z).c).toBeLessThan(-2); for (const g of [-1, 1]) expect(s.near(x + ex * g * (len / 2 + 0.6), z + ez * g * (len / 2 + 0.6)).c).toBeGreaterThan(0);
    expect(s.crossings.zebras.filter((q) => s.crossings.drawn(q) && Math.hypot(q.x + 478, q.z + 650) < 22).length).toBe(1);
  });
  it('iki park: hayalet bina yok, eşya ve ağaçlar yolda ve binada değil, oyun alanı parkın içinde', () => {
    expect(T.data.buildings.some((b) => b.id === 'm9c3d12601e')).toBe(false); expect(T.data.areas.some((q) => q.name === 'Tırtıl Parkı')).toBe(true);
    const parks = T.data.areas.filter((q) => q.kind === 'park'), bad: string[] = [];
    for (const [k, x, z] of [...PARKS_PIECES, ...PARKS_TREES]) { if (T.surface.near(x, z).c < 0.2) bad.push(`yolda ${k} ${x} ${z}`); if (T.data.buildings.some((b) => polyDist(x, z, b.p) < 0.3)) bad.push(`binada ${k} ${x} ${z}`); if (k === 'oyun' && !parks.some((q) => inPoly(x, z, q.p))) bad.push(`dışarıda ${k}`); }
    expect(bad).toEqual([]);
  });
});
