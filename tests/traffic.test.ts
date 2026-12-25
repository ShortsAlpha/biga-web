import { beforeAll, describe, expect, it } from 'vitest';
import { Flow, PERIOD, buildTraffic, outNow, place, type Loop, type Spot } from '../client/src/game/traffic';
import { blocked, stubData } from '../client/src/game/stub';
import { wrap } from '../client/src/game/math';

const data = stubData();
const spot = (): Spot => ({ x: 0, z: 0, yaw: 0, v: 0, bridge: false });
let loops: Loop[];
beforeAll(async () => {
  loops = await buildTraffic(data, 24, { x: 0, z: 0 });
});

describe('traffic', () => {
  it('is the same for everybody', async () => {
    const other = await buildTraffic(stubData(), 24, { x: 0, z: 0 });
    expect(loops.length).toBeGreaterThan(20);
    expect(other.map((l) => [l.id, l.kind, l.color, l.phase])).toEqual(loops.map((l) => [l.id, l.kind, l.color, l.phase]));
    for (const t of [0, 1766642000.123, 1766649999.9])
      for (let i = 0; i < loops.length; i++) expect(place(other[i]!, t, spot())).toEqual(place(loops[i]!, t, spot()));
  });

  it('moves without jumps, at a believable speed, facing where it goes', () => {
    for (const l of loops) {
      expect(l.t.at(-1)).toBe(PERIOD);
      let last = place(l, 0, spot());
      for (let s = 0.1; s < PERIOD + 1; s += 0.1) {
        const p = place(l, s, spot());
        const d = Math.hypot(p.x - last.x, p.z - last.z);
        expect(d).toBeLessThan(2.1);
        expect(Math.abs(d / 0.1 - p.v)).toBeLessThan(1.2);
        expect(Math.abs(wrap(p.yaw - last.yaw))).toBeLessThan(0.35);
        last = p;
      }
    }
  });

  it('keeps right, on the street, and respects one-way streets', () => {
    let checked = 0;
    for (const l of loops)
      for (let s = 0; s < PERIOD; s += 0.7) {
        const p = place(l, s, spot());
        expect(blocked(data, p.x, p.z)).toBe(false);
        for (const e of data.graph.edges) {
          const [ax, az, bx, bz] = e.p as [number, number, number, number];
          const ux = (bx - ax) / e.len;
          const uz = (bz - az) / e.len;
          const t = (p.x - ax) * ux + (p.z - az) * uz;
          const right = (p.z - az) * ux - (p.x - ax) * uz;
          if (t < 15 || t > e.len - 15 || Math.abs(right) > 5) continue;
          const way = -Math.sin(p.yaw) * ux - Math.cos(p.yaw) * uz;
          expect(Math.abs(way)).toBeGreaterThan(0.95);
          if (e.oneway) expect(Math.sign(way)).toBe(e.oneway);
          else expect(right * Math.sign(way)).toBeGreaterThan(0.4);
          checked++;
        }
      }
    expect(checked).toBeGreaterThan(5000);
  });

  it('cars rarely run through each other', () => {
    let hits = 0;
    let n = 0;
    for (let s = 0; s < PERIOD; s++) {
      const all = loops.map((l) => place(l, s, spot()));
      for (let i = 0; i < all.length; i++, n++) for (let j = 0; j < i; j++) if (Math.hypot(all[i]!.x - all[j]!.x, all[i]!.z - all[j]!.z) < 2) hits++;
    }
    console.log('overlaps', hits, 'of', n);
    expect(hits / n).toBeLessThan(0.01);
  });

  it('stops for a player in the lane, goes round a wreck, and catches up', () => {
    for (const fps of [30, 144]) {
      const l = loops.find((x) => x.kind !== 'traktor')!;
      const flow = new Flow();
      const wall = place(l, 30, spot());
      const drive = (from: number, to: number, still: boolean | null) => {
        let near = Infinity;
        for (let t = from; t < to; t += 1 / fps) {
          const here = place(l, t - flow.lag, spot());
          near = Math.min(near, Math.hypot(here.x - wall.x, here.z - wall.z));
          flow.update(1 / fps, l, t, 4.4, still === null ? [] : [{ x: wall.x, z: wall.z, r: 0.5, still }], here);
        }
        return near;
      };
      expect(drive(18, 34, false)).toBeGreaterThan(2.3);
      expect(flow.rate).toBe(0);
      expect(flow.lag).toBeGreaterThan(3);
      drive(34, 34 + flow.lag * 6 + 30, null);
      expect(flow.lag).toBeLessThan(1);
    }
  });

  it('thins out at night by the real clock', () => {
    expect(outNow(100, Date.UTC(2026, 0, 1, 9))).toBe(100);
    expect(outNow(100, Date.UTC(2026, 0, 1, 0))).toBe(30);
  });
});
