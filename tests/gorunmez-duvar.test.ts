import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { standing } from '../client/src/game/birlik';
import { STEP, forward, makeCar, stepCar, type Car } from '../client/src/game/car';
import { yawOf } from '../client/src/game/math';
import { SPECS } from '../client/src/game/specs';
import { makeWalker, stepWalker, type Walker } from '../client/src/game/walker';
import type { Ground } from '../client/src/game/worldApi';
import { Collision } from '../client/src/world/collision';
import { inPoly, polyDist } from '../client/src/world/geo';
import { PLACED, TAXIS, TERMINAL_APRON } from '../client/src/world/places';
import type { Building } from '@shared/world';
import { bodies } from '../client/src/world/bodies';
import type { Kati } from '../client/src/world/buildings/builder';
import { EVLER } from '../client/src/world/buildings/evler';
import { keyOf } from '../client/src/world/buildings/hazir';
import { VILLALAR } from '../client/src/world/buildings/villalar';
import { modelled, R, real, scan, town, type Town } from './tarama';

/** Axes along the walls of Altınbaş, as in buildings/meydan.ts: u to the east, v to the south, from the northwest corner of what hangs over. */
const B = (u: number, v: number): [number, number] => [10.4 + 0.985 * u - 0.172 * v, 56 + 0.172 * u + 0.985 * v];
const back = (x: number, z: number): [number, number] => [0.985 * (x - 10.4) + 0.172 * (z - 56), -0.172 * (x - 10.4) + 0.985 * (z - 56)];

describe('zemin katı farklı yapı', () => {
  const house = { id: 'a', p: [0, 0, 10, 0, 10, 10, 0, 10], h: 9 } as Building;
  const put = (parts: Kati[]) => [...bodies([house], parts, () => 20, () => false)];
  it('zemin katı bildirmeyen yapı haritadaki çevresiyle katıdır', () => {
    expect(put([{ p: [1, 1, 2, 1, 2, 2] }])).toEqual([[house.p, 16, 29.6], [[1, 1, 2, 1, 2, 2], 19, 50]]);
  });
  it('bildirenin çevresi o katın üstünde başlar; altta kendi halkası ya da hiçbir şey', () => {
    const p = [2, 0, 10, 0, 10, 10, 2, 10];
    expect(put([{ p, y0: 16, y1: 23, zemin: 'a' }])).toEqual([[house.p, 23, 29.6], [p, 16, 23]]);
    expect(put([{ p: [], y0: 16, y1: 23, zemin: 'a' }])).toEqual([[house.p, 23, 29.6]]);
    expect(put([{ p, y0: 16, y1: 30, zemin: 'a' }])).toEqual([[p, 16, 30]]);
  });
  it('eski biçimdeki hazır bina dosyası yenisi sanılmaz', () => {
    expect(keyOf('{}')).not.toBe('2');
  });
});

describe.skipIf(!real)('görünmez duvar', () => {
  let T: Town;
  beforeAll(() => { T = town(); }, 900_000);

  describe('Altınbaş', () => {
    /** Walks from one place towards another until it is reached or nothing moves any more; every step of the way. */
    const walk = (from: [number, number], to: [number, number], seconds = 20): { u: number; v: number; w: Walker; rise: number } => {
      const ground = { collide: (x: number, z: number, r: number, y: number) => T.solid.collide(x, z, r, y), groundAt: T.floorAt };
      const [a, b] = [B(...from), B(...to)];
      const w = makeWalker(a[0], T.floorAt(a[0], a[1], T.surface.h(a[0], a[1]) + 0.6), a[1], 0);
      let rise = 0;
      for (let t = 0; t < seconds; t += 1 / 60) {
        const [dx, dz] = [b[0] - w.x, b[1] - w.z];
        const d = Math.hypot(dx, dz);
        if (d < 0.05) break;
        const y = w.y;
        stepWalker(w, { dx: dx / Math.max(d, 0.3), dz: dz / Math.max(d, 0.3), run: false, jump: false }, ground as never, [], null, 1 / 60);
        rise = Math.max(rise, Math.abs(w.y - y));
      }
      const [u, v] = back(w.x, w.z);
      return { u, v, w, rise };
    };
    it('batıda üst katın altından baştan sona geçilir', () => {
      for (const u of [0.4, 0.9, 1.4]) {
        const q = walk([u, -2], [u, 14.4]);
        expect(q.u).toBeCloseTo(u, 1);
        expect(q.v).toBeCloseTo(14.4, 1);
        const home = walk([u, 14.4], [u, -2]);
        expect(home.v).toBeCloseTo(-2, 1);
      }
    });
    it('görünen duvar, ayak ve kepenkte durulur, önce değil', () => {
      for (const v of [2, 5, 8, 11, 14]) {
        const { u } = walk([0.4, v], [6, v], 6);
        expect(u).toBeGreaterThan(2.6 - R - 0.1);
        expect(u).toBeLessThan(2.6 - R + 0.05);
      }
      // u runs to the east, the front of the model to the west: shutters at 7.15..11.15 and 2.85..6.2, posts between them
      for (const u of [4.5, 9]) expect(walk([u, -1.5], [u, 6], 6).v).toBeCloseTo(1.18 - R, 1);
      for (const u of [11.5, 6.68, 2.4]) expect(walk([u, -1.5], [u, 6], 6).v).toBeCloseTo(0.35 - R, 1);
    });
    it('doğuda duvara yaslanılır', () => {
      const house = T.data.buildings.find((b) => b.id === 'w1323975170')!.p;
      for (const v of [2, 4, 6]) {
        const { u, w } = walk([16, v], [6, v], 8);
        expect(u).toBeGreaterThan(11.9);
        expect(polyDist(w.x, w.z, house)).toBeCloseTo(R, 2);
      }
    });
    it('geçidin sonunda kimse binanın içine giremez, sıkışmaz da', () => {
      for (const to of [[6, 20], [2.4, 18], [0.2, 19], [8, 16]] as [number, number][]) {
        const q = walk([1.2, 13.5], to, 8);
        const x = T.solid.collide(q.w.x, q.w.z, R - 0.02, q.w.y);
        expect(x.hit).toBe(false);
        expect(q.v).toBeLessThan(15.3);
        const [u, v] = [q.u, q.v];
        const w = q.w;
        const a = back(w.x, w.z);
        expect(a).toEqual([u, v]);
        const home = walk([u, v], [1, 8]);
        expect(home.v).toBeCloseTo(8, 1);
      }
    });
    it('üst kütle kamerayı durdurur, geçitteki kamerayı durdurmaz', () => {
      const [x, z] = B(1.2, 6);
      const y = T.floorAt(x, z);
      const [ox, oz] = B(-6, 6);
      expect(T.solid.clearance({ x: ox, y: y + 6, z: oz }, { x, y: y + 6, z })).toBeLessThan(0.86);
      const [nx, nz] = B(1.2, 2);
      expect(T.solid.clearance({ x, y: y + 1.6, z }, { x: nx, y: y + 2.2, z: nz })).toBe(1);
      expect(T.solid.clearance({ x, y: y + 1.6, z }, { x: nx, y: y + 5, z: nz })).toBeLessThan(0.6);
    });
  });

  describe('Biga Terminali', () => {
    type Way = [number, number][];
    /** The town with the garden fences of the data, all of them, and with what is set down before the terminal. */
    let ground: Ground;
    const coaches = () => standing(T.data).filter((c) => c.x < -1300);
    beforeAll(() => {
      const yards = JSON.parse(readFileSync('client/public/world/yards.json', 'utf8')) as { duvar: number[] };
      const extra = new Collision(T.surface);
      for (let i = 0; i < yards.duvar.length; i += 7) {
        const [ax, az, bx, bz] = yards.duvar.slice(i, i + 4).map((v) => v / 10) as [number, number, number, number];
        if (Math.hypot(ax + 1410, az + 1760) < 250) extra.wall(ax, az, bx, bz, 0, 99);
      }
      for (const q of PLACED) if (q.x < -1300) extra.post(q.x, q.z, 0.8, 0, 99);
      for (const [x, z] of TAXIS) extra.post(x, z, 2.3, 0, 99);
      ground = {
        groundAt: T.floorAt,
        collide: (x: number, z: number, r: number, y: number) => {
          const a = T.solid.collide(x, z, r, y);
          const b = extra.collide(a.x, a.z, r, y);
          return b.hit ? b : a;
        },
      } as Ground;
    });
    /** Follows a line of places like a careful driver; the hardest knock on the way. */
    const drive = (c: Car, way: Way) => {
      let [at, worst] = [0, 0];
      for (let t = 0; at < way.length && t < 120; t += STEP) {
        const [x, z] = way[at]!;
        const [dx, dz] = [x - c.x, z - c.z];
        if (Math.hypot(dx, dz) < 5) { at++; continue; }
        const off = Math.atan2(dx * -Math.cos(c.yaw) + dz * Math.sin(c.yaw), -dx * Math.sin(c.yaw) - dz * Math.cos(c.yaw)); // to the left
        stepCar(c, { throttle: forward(c) < (Math.abs(off) > 0.5 ? 3 : 6) ? 0.6 : -0.3, steer: Math.max(-1, Math.min(1, off * 2.2)), hand: false }, ground);
        worst = Math.max(worst, c.hit);
        c.hit = 0;
      }
      return { reached: at === way.length, worst };
    };
    it('her midibüs perondan geri çıkar, D200\'e varır', () => {
      expect(coaches().length).toBeGreaterThanOrEqual(3);
      for (const q of coaches()) {
        const c = makeCar(SPECS[q.kind], q.x, T.floorAt(q.x, q.z), q.z, q.yaw);
        let back = 0;
        for (let t = 0; t < 9 && Math.hypot(c.x - q.x, c.z - q.z) < 13; t += STEP) {
          stepCar(c, { throttle: forward(c) > -2.5 ? -0.6 : 0.2, steer: 0, hand: false }, ground);
          back = Math.max(back, c.hit);
          c.hit = 0;
        }
        for (let t = 0; t < 4 && forward(c) < 0; t += STEP) stepCar(c, { throttle: 1, steer: 0, hand: false }, ground);
        const r = drive(c, [[-1445, -1712], [-1470, -1738], [-1484, -1755], [-1494, -1769], [-1491, -1786], [-1470, -1803], [-1440, -1826], [-1416, -1844], [-1398, -1838], [-1370, -1809], [-1340, -1777]]);
        expect({ id: q.id, ...r, worst: Math.max(back, r.worst) < 1 }).toEqual({ id: q.id, reached: true, worst: true });
      }
    });
    it('D200\'den gelen midibüs peronların önüne varır', () => {
      const c = makeCar(SPECS.otokar, -1465, T.floorAt(-1465, -1910), -1910, yawOf(35, 38));
      const r = drive(c, [[-1448, -1892], [-1424, -1862], [-1428, -1839], [-1465, -1809], [-1492, -1787], [-1495, -1768], [-1482, -1750], [-1460, -1722], [-1442, -1700]]);
      expect({ ...r, worst: r.worst < 1 }).toEqual({ reached: true, worst: true });
    });
    it('yürüyen yoldan, taksiden ve otobüsten kapılara varır; döşemede basamak yok', () => {
      const on = (from: [number, number], to: [number, number]) => {
        const w = makeWalker(from[0], T.floorAt(...from), from[1], 0);
        for (let t = 0; t < 90 && Math.hypot(to[0] - w.x, to[1] - w.z) > 0.6; t += 1 / 60) {
          const [dx, dz] = [to[0] - w.x, to[1] - w.z];
          const d = Math.hypot(dx, dz);
          stepWalker(w, { dx: dx / d, dz: dz / d, run: true, jump: false }, ground, [], null, 1 / 60);
        }
        return Math.hypot(to[0] - w.x, to[1] - w.z);
      };
      const front: [number, number] = [-1367.5, -1750.9];
      const rear: [number, number] = [-1405, -1715.6];
      for (const from of [[-1341.5, -1777.5], [-1376, -1762], [-1330, -1725], [-1423, -1818]] as [number, number][]) expect(on(from, front)).toBeLessThan(0.7);
      for (const from of [[-1440, -1700], [-1470, -1745], [-1386, -1660]] as [number, number][]) expect(on(from, rear)).toBeLessThan(0.7);
      let step = 0;
      for (let x = -1500; x < -1320; x += 0.5) for (let z = -1830; z < -1655; z += 0.5) if (inPoly(x, z, TERMINAL_APRON) && inPoly(x + 0.5, z, TERMINAL_APRON)) step = Math.max(step, Math.abs(T.floorAt(x, z) - T.floorAt(x + 0.5, z)));
      expect(step).toBeLessThan(0.25);
    });
  });

  /**
   * What is meant to be as it is. Pools: the rim is lower than the knee, and nobody walks into the water.
   * Everything else that turns up here is a mistake: see docs/istekler/simge.md, "Zemin katı farklı yapı".
   */
  const POOLS: [x: number, z: number, r: number, where: string][] = [
    [1348, -1420.5, 16, 'Havuz Kafe'], [1498.2, -1246.8, 15, 'havuzlu site'], [1375, -964.5, 11, 'krem-bordo site'], [1635.2, -1163.4, 13, 'Sefakent'], [1501.4, -971.4, 7, 'Seda Park Otel'],
    [1540, -1167, 18, 'Doğankent ortak bahçe'], [1441, -1220, 9, 'mb94b6bbf84'], [1365, -1114.6, 7, 'm862de34007'], [1436, -1299, 8, 'm8cb8b44475'], [1417.6, -1097, 6, 'e37'], [1323, -1206.6, 5, 'mf6a3445958'], [1371.6, -1174.6, 5, 'mc5fb2b4ac7'],
  ];
  /** Garden gates are drawn shut but open for everybody. */
  const gate = (q: { id: string; len: number }) => q.len <= 3.5 && (q.id in VILLALAR || q.id in EVLER || q.id === 'w1323975072'); // the last one draws the mosque's garden wall
  /** Things people brush past on purpose; without a place the whole house is meant. */
  const LOOSE: [id: string, why: string, x?: number, z?: number, r?: number][] = [
    ['w1323975862', 'İnönü Caddesi bloğu: genel dükkânların kapı önüne dizdiği kasa ve raflar (shops.ts `goods`), öteki 11 bin yapıda da katı değil'],
    ['m3330181bba', 'OTOPARK yanındaki kafes direk: dört ayağı katı, aralarından geçilir', 1387, -858, 5],
  ];
  const loose = (q: { id: string; x: number; z: number }) => LOOSE.some(([id, , x, z, r]) => id === q.id && (x === undefined || Math.hypot(q.x - x, q.z - z!) < r!));
  it('elle modellenen hiçbir yapıda yok; görünen duvardan da geçilmez', () => {
    const [air, ghost]: string[][] = [[], []];
    let pools = 0;
    const all = modelled(T);
    expect(all.length).toBeGreaterThan(200);
    for (const k of all) {
      const r = scan(T, k);
      const say = (q: (typeof r.air)[0]) => `${q.id} ${q.name} (${q.x}, ${q.z}) ${q.len} m${q.gap ? `, ${q.gap} m boşluk` : ''}`;
      for (const q of r.air) {
        if (q.gap <= 0.6 || q.len < 0.8) continue;
        if (q.by === 'ring' && POOLS.some(([x, z, d]) => Math.hypot(q.x - x, q.z - z) < d)) pools++;
        else air.push(say(q));
      }
      for (const q of r.ghost) if (q.len >= 1.5 && !gate(q) && !loose(q)) ghost.push(say(q));
    }
    expect({ air, ghost }).toEqual({ air: [], ghost: [] });
    expect(pools).toBeGreaterThan(9); // the scan does see what it is there for
  }, 900_000);
});
