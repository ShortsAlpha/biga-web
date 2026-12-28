import { beforeAll, describe, expect, it } from 'vitest';
import { awkward } from './awkward';
import { heart } from '../client/src/game/border';
import { SPECS } from '../client/src/game/specs';
import { PERIOD, buildTraffic, place, trafficFor, type Loop, type Spot } from '../client/src/game/traffic';
import { laidOut, real, town } from './laidout';

const R = 0.95;
/** Two cars that cross at 20 m/s are past each other in a third of a second, so it looks twenty times a second. Every meeting of two cars that touch, all over the map during one period; after that everything comes again. Sees the cars only from outside. */
function meetings(all: Loop[], step = 0.05): { pairs: string[]; seconds: number } {
  const spots = all.map((): Spot => ({ x: 0, z: 0, yaw: 0, v: 0, bridge: false }));
  const half = all.map((l) => SPECS[l.kind].length / 2 - R);
  const pairs: string[] = [];
  let now = new Set<string>();
  let seconds = 0;
  for (let n = 0; n * step < PERIOD; n++) {
    all.forEach((l, i) => place(l, n * step, spots[i]!));
    const order = spots.map((_, i) => i).sort((a, b) => spots[a]!.x - spots[b]!.x);
    const last = now;
    now = new Set();
    for (let a = 0; a < order.length; a++)
      for (let b = a + 1; b < order.length; b++) {
        const [i, j] = [order[a]!, order[b]!];
        const [p, q] = [spots[i]!, spots[j]!];
        if (q.x - p.x > 13) break;
        if (Math.abs(q.z - p.z) > 13) continue;
        let d = Infinity;
        for (const u of [-1, 0, 1]) for (const w of [-1, 0, 1]) d = Math.min(d, Math.hypot(p.x - Math.sin(p.yaw) * half[i]! * u - q.x + Math.sin(q.yaw) * half[j]! * w, p.z - Math.cos(p.yaw) * half[i]! * u - q.z + Math.cos(q.yaw) * half[j]! * w));
        if (d > R * 2 - 0.1) continue;
        const k = `${all[Math.min(i, j)]!.id} ${all[Math.max(i, j)]!.id}`;
        seconds += step;
        now.add(k);
        if (!last.has(k)) pairs.push(`${k} @${(n * step).toFixed(1)} ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
      }
  }
  return { pairs, seconds };
}

describe('cars on time', () => {
  // 167 meetings and 409 seconds inside each other before the timetable knew all cars of the town, with 236 of them (26 December, 15:30).
  describe.skipIf(!real)('in the whole town', () => {
    let all: Loop[];
    beforeAll(async () => {
      const t = await laidOut();
      all = [...t.lines.loops, ...t.loops];
    }, 600_000);
    it('never drive through each other', () => {
      const { pairs, seconds } = meetings(all);
      console.log(`${all.length} araç, ${pairs.length} çakışma, ${seconds.toFixed(0)} araç-sn`);
      expect(pairs).toEqual([]);
    }, 60_000);
    // An older map has a junction with lights there.
    const ring = real && town.roads.some((r) => r.round && Math.hypot(r.p[0]! - 373.3, r.p[1]! - 64.8) < 16);
    it.runIf(ring)('give way on the roundabout by the mall and go round it the right way', () => {
      // With its lights nobody touched here either; now nobody holds them back but the ring itself.
      const mid = { x: 373.3, z: 64.8 };
      const by = all.filter((l) => l.x.some((x, i) => l.bridge[i]! & 2 && Math.hypot(x - mid.x, l.z[i]! - mid.z) < 16));
      const [p, q] = [0, 1].map((): Spot => ({ x: 0, z: 0, yaw: 0, v: 0, bridge: false })) as [Spot, Spot];
      const outer = (s: Spot) => (s.x - mid.x) * -Math.cos(s.yaw) - (s.z - mid.z) * -Math.sin(s.yaw);
      let [entries, wrong, rude] = [0, 0, 0];
      for (const l of by) {
        let was = true;
        for (let t = 0; t < l.period; t += 0.1) {
          place(l, t, p);
          const here = !!p.ring && Math.hypot(p.x - mid.x, p.z - mid.z) < 16;
          // Seen from above it turns to the left: the island is on the driver's left.
          if (here && outer(p) > 0) wrong++;
          if (here && !was) {
            entries++;
            // Whoever is on the ring already needs at least a second to get to this place.
            for (const o of by) if (o !== l && place(o, t, q).ring && [0.3, 0.6, 0.9].some((s) => (place(o, t + s, q), Math.hypot(q.x - p.x, q.z - p.z) < 2.2))) rude++;
          }
          was = here;
        }
      }
      console.log(`AVM kavşağı: ${by.length} araç, ${entries} giriş, önünü kesen ${rude}`);
      expect(entries).toBeGreaterThan(20);
      expect({ wrong, rude }).toEqual({ wrong: 0, rude: 0 });
    });
    it('are half as many again as on 26 December, most of them in the centre, of every kind', () => {
      const free = all.filter((l) => !l.fixed);
      expect(trafficFor(town)).toBeGreaterThanOrEqual(345);
      expect(free.length).toBeGreaterThanOrEqual(trafficFor(town) * 0.98);
      expect(all.length - free.length).toBeGreaterThanOrEqual(10);
      const share = (...kinds: string[]) => free.filter((l) => kinds.includes(l.kind)).length / free.length;
      expect(share('taksi')).toBeGreaterThan(0.07);
      expect(share('motor')).toBeGreaterThan(0.07);
      expect(share('ticari', 'pikap', 'minibus')).toBeGreaterThan(0.15);
      expect(share('hatchback', 'sedan', 'suv', 'eski')).toBeGreaterThan(0.45);
      // Cars at once within so many metres, on average; the last number is what it was before.
      const h = heart(town);
      const places: [string, number, number, number, number][] = [['merkez', h.x, h.z, 500, 49.5], ['çarşı', -10, 90, 180, 10.9], ['köprü-AVM', 230, 65, 170, 8], ['AVM kavşağı', 373, 65, 60, 3.2], ['İnönü başı', 70, -60, 110, 3.6]];
      const p: Spot = { x: 0, z: 0, yaw: 0, v: 0, bridge: false };
      const seen = places.map(() => 0);
      let stand = 0;
      for (let t = 0; t < PERIOD; t += 4)
        for (const l of all) {
          place(l, t, p);
          if (p.v < 0.3) stand++;
          places.forEach(([, x, z, r], i) => Math.hypot(p.x - x, p.z - z) < r && seen[i]!++);
        }
      console.log(places.map(([n, , , , was], i) => `${n} ${((seen[i]! * 4) / PERIOD).toFixed(1)} (${was})`).join(', '), `duran %${((stand * 400) / PERIOD / all.length).toFixed(1)}`);
      places.forEach(([n, , , , was], i) => expect((seen[i]! * 4) / PERIOD, n).toBeGreaterThan(was * 1.35));
      // They flow: hardly anybody stands, and only at lights and stops.
      expect((stand * 4) / PERIOD / all.length).toBeLessThan(0.05);
    });
  });

  it('do not on roads that nobody should draw like that either', async () => {
    for (const seed of [3, 8, 21]) {
      const loops = await buildTraffic(awkward(seed), 16, { x: 0, z: 0 });
      expect(loops.length).toBeGreaterThan(5);
      expect(meetings(loops).pairs).toEqual([]);
    }
  }, 120_000);
});
