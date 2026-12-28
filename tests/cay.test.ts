import { existsSync, readFileSync } from 'node:fs';
import type { WorldData } from '@shared/world';
import { describe, expect, it } from 'vitest';
import { afloat, coursesOf, flowOf, pace, PACE, placeAt, rocksOf, roofsOf, spotAt, type Afloat } from '../client/src/world/akinti';
import { buildChannels } from '../client/src/world/structures';
import { Surface } from '../client/src/world/surface';

const MAP = 'client/public/world/world.json', NAME = 'Biga Çayı';

/** The river of the real town: it has to run from the south (z +) to the north (z -), without a break. */
describe.runIf(existsSync(MAP))('çay', () => {
  const data = JSON.parse(readFileSync(MAP, 'utf8')) as WorldData, raw = readFileSync(`client/public/world/${data.terrain.file}`);
  const surface = new Surface(data, new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)), { parts } = buildChannels(surface), { courses, of } = coursesOf(parts, data.water);
  const river = courses.filter((c) => c.river), brooks = courses.filter((c) => !c.river);

  it('her parçası güneyden kuzeye akar, parçalar sırayla birbirine bağlanır', () => {
    const named = data.water.filter((w) => w.name === NAME); expect(named.length).toBeGreaterThan(3);
    for (const w of named) {
      const n = w.p.length, [ax, az, bx, bz] = [w.p[0]!, w.p[1]!, w.p[n - 2]!, w.p[n - 1]!], a = spotAt(river, ax, az, 12)!, b = spotAt(river, bx, bz, 12)!;
      expect(a, `${ax},${az}`).toBeTruthy(); expect(b.c).toBe(a.c); expect(b.run).toBeGreaterThan(a.run); expect(bz).toBeLessThanOrEqual(az); // the first one is a bend that leaves the map where it came in
    }
    const main = river.reduce((a, b) => (a.x.length > b.x.length ? a : b)); expect(main.z[0]!).toBeGreaterThan(2600); expect(main.z.at(-1)!).toBeLessThan(-3000); expect(main.sign).toBe(1);
    // Over any stretch longer than its bends it gets further north
    let far = Infinity; for (let i = 0; i < main.z.length; i++) { far = Math.min(far, main.z[i]!); expect(main.z[i]! - far).toBeLessThan(260); }
  });
  it('yol akış boyunca kesintisiz artar, hız olağan sınırlarda kalır', () => {
    for (const c of courses) for (let i = 1; i < c.run.length; i++) { const d = (c.run[i]! - c.run[i - 1]!) * c.sign, l = Math.hypot(c.x[i]! - c.x[i - 1]!, c.z[i]! - c.z[i - 1]!); expect(d).toBeGreaterThan(0); const v = (l / d) * PACE; expect(v).toBeLessThan(1.3); expect(v).toBeGreaterThan(c.river ? 0.35 : 0.2); }
    expect(pace(2, 0, true)).toBeGreaterThan(pace(4, 0, true)); expect(pace(2, 0, true)).toBeGreaterThan(pace(2, 0, false));
  });
  it('komşu parçaların köşeleri aynı değerleri taşır, yön oku aşağıyı gösterir', () => {
    const ends = new Map<string, number[]>(); let shared = 0;
    for (const [p, o] of of) {
      const { flow, dir } = flowOf(p, o), w = p.water!, n = w.uv.length / 4;
      for (const i of [0, n - 1]) for (const e of [0, 1]) { const a = i * 2 + e, key = `${(p.x + w.pos[a * 3]!).toFixed(1)} ${(p.z + w.pos[a * 3 + 2]!).toFixed(1)}`, v = [...flow.slice(a * 4, a * 4 + 4), ...dir.slice(a * 2, a * 2 + 2)], old = ends.get(key); if (old) { shared++; v.forEach((q, k) => expect(q).toBeCloseTo(old[k]!, 3)); } else ends.set(key, v); }
      for (let i = 0; i + 1 < n; i++) { const a = i * 2, b = a + 2, dx = w.pos[b * 3]! - w.pos[a * 3]! + w.pos[b * 3 + 3]! - w.pos[a * 3 + 3]!, dz = w.pos[b * 3 + 2]! - w.pos[a * 3 + 2]! + w.pos[b * 3 + 5]! - w.pos[a * 3 + 5]!, on = Math.sign(flow[b * 4 + 1]! - flow[a * 4 + 1]!); expect((dx * dir[a * 2]! + dz * dir[a * 2 + 1]!) * on).toBeGreaterThan(0); }
    }
    expect(shared).toBeGreaterThan(40);
  });
  it('adsız kollar da aşağı akar', () => { expect(brooks.length).toBeGreaterThan(0); for (const c of brooks) { const [a, b] = c.sign > 0 ? [0, c.y.length - 1] : [c.y.length - 1, 0]; expect(c.y[b]!).toBeLessThanOrEqual(c.y[a]! + 0.3); } });
  it('yapraklar suyun içinde kalır, aşağı gider, köprünün altından yine çıkar', () => {
    const roofs = roofsOf(courses, surface.decks), rocks = rocksOf(courses, surface.decks, []); expect(roofs.length).toBeGreaterThan(8); expect(rocks.length).toBeGreaterThan(0); // the wall between two arches of the stone bridge
    const stone = roofs.reduce((a, b) => (Math.hypot(a.x - 107, a.z - 67) < Math.hypot(b.x - 107, b.z - 67) ? a : b)), at = spotAt(courses, stone.x, stone.z, 12)!, T = 1_798_000_000, a: Afloat[] = [], b: Afloat[] = []; const south = new Set<string>(), through = new Set<string>(); let seen = 0;
    for (let s = 0; s < 160; s += 2) {
      afloat(at, 50, T + s, rocks, a); afloat(at, 50, T + s + 0.1, rocks, b); const next = new Map(b.map((q) => [`${q.v} ${q.size}`, q])); expect(a.length).toBeGreaterThan(8); expect(a.length).toBeLessThan(56);
      for (const q of a) { const w = spotAt(courses, q.x, q.z, 12)!, id = `${q.v} ${q.size}`; if (w.run < stone.from) south.add(id); else if (w.run > stone.to && south.has(id)) through.add(id); expect(w.d).toBeLessThan(w.c.half[w.i]! + 0.05); const e = next.get(id); if (!e) continue; seen++; const u = spotAt(courses, e.x, e.z, 12)!; expect(u.run).toBeGreaterThan(w.run - 0.06); expect(Math.hypot(e.x - q.x, e.z - q.z)).toBeLessThan(0.4); }
    }
    expect(seen).toBeGreaterThan(500); expect(through.size).toBeGreaterThan(2); expect(placeAt(at.c, at.run, 0)!.x).toBeCloseTo(stone.x, -1);
  });
});
