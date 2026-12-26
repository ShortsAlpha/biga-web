import { describe, expect, it } from 'vitest';
import { Border, heart, playArea } from '../client/src/game/border';
import { STEP, forward, makeCar, stepCar } from '../client/src/game/car';
import { buildFleet } from '../client/src/game/fleet';
import { random, slicer } from '../client/src/game/math';
import { buildPeople, strollerAt } from '../client/src/game/people';
import { SPECS } from '../client/src/game/specs';
import { blocked, stubData, stubGround } from '../client/src/game/stub';
import { RUN, makeWalker, stepWalker } from '../client/src/game/walker';
import type { Ground } from '../client/src/game/worldApi';
import { isCoach } from '../client/src/game/birlik';
import { inPoly } from '../client/src/world/geo';
import { TERMINAL_APRON } from '../client/src/world/places';
import { KINDS, STATE_HZ, parseClient } from '@shared/protocol';
import type { WorldData } from '@shared/world';
import { existsSync, readFileSync } from 'node:fs';
import { Lag, Track, type State } from '../client/src/net/track';

const flat: Ground = { groundAt: () => 0, collide: (x, z) => ({ x, z, hit: false, nx: 0, nz: 0 }) };
const data = stubData();
const ground = stubGround(data);

describe('border', () => {
  // A notch, so that there is an inner corner too; far from the origin like the real edges.
  const at = (x: number, z: number) => [x + 3500, z - 2900] as const;
  const area = [at(-200, -200), at(-200, 200), at(200, 200), at(200, 40), at(60, 40), at(60, -40), at(200, -40), at(200, -200)].flat();
  const border = new Border(area);

  it('knows inside from outside', () => {
    expect(border.at(...at(0, 0)).d).toBeCloseTo(60);
    expect(border.at(...at(100, 0)).d).toBeCloseTo(-40);
    expect(border.contains(...at(-190, 0), 5)).toBe(true);
    expect(border.contains(...at(-190, 0), 15)).toBe(false);
  });

  it('stops a car softly from every side at full speed, and lets it leave again', () => {
    for (let i = 0; i < 16; i++) {
      const yaw = (i / 16) * Math.PI * 2;
      const c = makeCar(SPECS.sedan, ...([at(-60, 0)[0], 0, at(-60, 0)[1]] as const), yaw);
      c.vx = -Math.sin(yaw) * 40;
      c.vz = -Math.cos(yaw) * 40;
      let hardest = 0;
      let out = 0;
      for (let n = 0; n < 12 / STEP; n++) {
        stepCar(c, { throttle: border.pull, steer: 0, hand: false }, flat);
        const v = Math.hypot(c.vx, c.vz);
        border.hold(c, STEP);
        hardest = Math.max(hardest, v - Math.hypot(c.vx, c.vz));
        out = Math.min(out, border.at(c.x, c.z).d);
      }
      expect(out).toBeGreaterThan(-6);
      expect(border.at(c.x, c.z).d).toBeGreaterThan(-0.5);
      expect(hardest / STEP).toBeLessThan(29);
      const [x, z] = [c.x, c.z];
      for (let n = 0; n < 4 / STEP; n++) {
        stepCar(c, { throttle: -1, steer: 0.4, hand: false }, flat);
        border.hold(c, STEP);
      }
      const back = Math.hypot(c.x - x, c.z - z);
      for (let n = 0; n < 5 / STEP; n++) {
        stepCar(c, { throttle: border.pull, steer: 1, hand: false }, flat);
        border.hold(c, STEP);
      }
      expect(Math.max(back, Math.hypot(c.x - x, c.z - z))).toBeGreaterThan(4);
    }
  });

  it('carries back whoever is outside', () => {
    const c = makeCar(SPECS.suv, at(-230, 0)[0], 0, at(-230, 0)[1], 0);
    for (let n = 0; n < 25 / STEP; n++) {
      stepCar(c, { throttle: 0, steer: 0, hand: false }, flat);
      border.hold(c, STEP);
    }
    expect(border.at(c.x, c.z).d).toBeGreaterThan(-1);
    const w = makeWalker(at(-230, 0)[0], 0, at(-230, 0)[1], 0);
    for (let n = 0; n < 25 / STEP; n++) stepWalker(w, { dx: 1, dz: 0, run: false, jump: false }, flat, [], border, STEP);
    expect(border.at(w.x, w.z).d).toBeGreaterThan(5);
  });

  it('takes the bounds when the data has no polygon', () => {
    const d = structuredClone(data);
    delete (d.meta as { play?: number[] }).play;
    expect(new Border(playArea(d)).at(0, 0).d).toBeCloseTo(330);
  });
});

describe('walking', () => {
  const go = (dx: number, dz: number, run = false, jump = false) => ({ dx, dz, run, jump });
  it('is quick to start and stop, and jumps', () => {
    const w = makeWalker(0, 0, 0, 0);
    for (let i = 0; i < 0.35 / STEP; i++) stepWalker(w, go(0, -1, true), flat, [], null, STEP);
    expect(-w.vz).toBeGreaterThan(RUN * 0.95);
    for (let i = 0; i < 0.3 / STEP; i++) stepWalker(w, go(0, 0), flat, [], null, STEP);
    expect(Math.abs(w.vz)).toBeLessThan(0.1);
    let high = 0;
    for (let i = 0; i < 1.2 / STEP; i++) {
      stepWalker(w, go(0, 0, false, i === 0), flat, [], null, STEP);
      high = Math.max(high, w.y);
    }
    expect(high).toBeGreaterThan(0.6);
    expect(high).toBeLessThan(1.2);
    expect(w.grounded).toBe(true);
  });
  it('slides along walls and never ends up in a house', () => {
    const b = data.buildings[0]!;
    for (let a = 0; a < 12; a++) {
      const w = makeWalker(b.p[0]! - 2, ground.groundAt(b.p[0]! - 2, (b.p[1]! + b.p[3]!) / 2), (b.p[1]! + b.p[3]!) / 2, 0);
      for (let i = 0; i < 6 / STEP; i++) {
        stepWalker(w, go(Math.cos(a / 2), Math.sin(a / 2), true), ground, [], null, STEP);
        expect(blocked(data, w.x, w.z)).toBe(false);
      }
      expect(Math.hypot(w.x - b.p[0]! + 2, w.z - (b.p[1]! + b.p[3]!) / 2)).toBeGreaterThan(1.6);
    }
  });
  it('goes over and under the bridge', () => {
    const over = makeWalker(205, ground.groundAt(205, 0), 0, 0);
    for (let i = 0; i < 6 / STEP; i++) stepWalker(over, go(1, 0, true), ground, [], null, STEP);
    expect(over.x).toBeGreaterThan(238);
    const under = makeWalker(225, ground.groundAt(225, -20), -20, 0);
    let low = 0;
    for (let i = 0; i < 5 / STEP; i++) {
      stepWalker(under, go(0, 1, true), ground, [], null, STEP);
      if (Math.abs(under.z) < 3) low = under.y;
    }
    expect(under.z).toBeGreaterThan(8);
    expect(low).toBeLessThan(-2.5);
  });
});

describe('people and parked cars', () => {
  const border = new Border(playArea(data));
  it('are the same everywhere, stand in the open and stay inside', async () => {
    const [a, b] = [await buildPeople(data, ground, border, heart(data), slicer()), await buildPeople(stubData(), ground, border, heart(data), slicer())];
    expect(a.strollers.length).toBeGreaterThan(20);
    expect(b.strollers).toEqual(a.strollers);
    for (const s of a.strollers)
      for (const t of [0, 77, 1766642000]) {
        const f = strollerAt(s, t, { x: 0, z: 0, yaw: 0, v: 0 });
        expect(blocked(data, f.x, f.z)).toBe(false);
        expect(border.contains(f.x, f.z)).toBe(true);
      }
    const cars = await buildFleet(data, ground, border, heart(data));
    expect(await buildFleet(stubData(), ground, border, heart(data))).toEqual(cars);
    expect(new Set(cars.map((c) => c.id)).size).toBe(cars.length);
    // Every kind within a short walk of each place where players start.
    for (const s of data.spawns) expect(new Set(cars.filter((c) => Math.hypot(c.x - s.x, c.z - s.z) < 75).map((c) => c.kind)).size).toBeGreaterThanOrEqual(5);
    for (const c of cars) expect(blocked(data, c.x, c.z)).toBe(false);
  });

  const accepted = (cars: Awaited<ReturnType<typeof buildFleet>>) =>
    cars.filter((c) => parseClient(JSON.stringify({ t: 'in', id: c.id, seat: 'surucu', kind: c.kind, color: c.color, p: [c.x, 0, c.z, c.yaw] })) === null).map((c) => c.id);
  it('every car can be asked for, in the real town too', async () => {
    expect(accepted(await buildFleet(data, ground, border, heart(data)))).toEqual([]);
    const file = 'client/public/world/world.json';
    if (!existsSync(file)) return;
    const town = JSON.parse(readFileSync(file, 'utf8')) as WorldData;
    const cars = await buildFleet(town, flat, new Border(playArea(town)), heart(town));
    expect(cars.length).toBeGreaterThan(300);
    expect(accepted(cars)).toEqual([]);
    expect(new Set(cars.map((c) => c.id)).size).toBe(cars.length);
    // Something to drive close to every place where players appear in the middle of the town.
    for (const a of town.areas) {
      if (a.kind !== 'plaza' || !a.name) continue;
      const n = a.p.length / 2;
      const [x, z] = [0, 1].map((k) => a.p.reduce((sum, v, i) => (i % 2 === k ? sum + v / n : sum), 0)) as [number, number];
      expect(cars.filter((c) => Math.hypot(c.x - x, c.z - z) < 75).length).toBeGreaterThanOrEqual(3);
    }
    // Each at the edge of a street: not in a park, a field or the bed of the river.
    for (const c of cars) {
      if (c.kind === 'otobus' || c.kind === 'ikikapili') continue;
      // Four coaches stand at the platforms of the bus terminal.
      if (isCoach(c.kind) && inPoly(c.x, c.z, TERMINAL_APRON)) continue;
      let edge = Infinity;
      for (const r of town.roads) {
        if (!r.car) continue;
        for (let i = 0; i + 3 < r.p.length; i += 2) {
          const [ax, az] = [r.p[i]!, r.p[i + 1]!];
          const [dx, dz] = [r.p[i + 2]! - ax, r.p[i + 3]! - az];
          const t = Math.max(0, Math.min(1, ((c.x - ax) * dx + (c.z - az) * dz) / (dx * dx + dz * dz || 1)));
          edge = Math.min(edge, Math.hypot(c.x - ax - dx * t, c.z - az - dz * t) - r.w / 2);
        }
      }
      expect(edge).toBeLessThan(3);
    }
    // Village buses on their yard, even if the world names no places for them.
    expect(cars.filter((c) => c.kind === 'otobus').length).toBeGreaterThanOrEqual(6);
  });
  it('buses stand exactly where the world keeps room for them', async () => {
    const slots = [{ kind: 'otobus', x: -120, z: -140, yaw: 1 }, { kind: 'otobus', x: -116, z: -140, yaw: 1 }];
    expect((await buildFleet(data, ground, border, heart(data), slots)).filter((c) => c.kind === 'otobus').map(({ x, z, yaw }) => ({ kind: 'otobus', x, z, yaw }))).toEqual(slots);
    expect(KINDS).toContain('otobus');
  });
});

describe('friends on screen', () => {
  const snap = (k: number, x: number, vx = 0, v = '') => ({ k, x, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, vx, vz: 0, steer: 0, a: 0, f: 0, v });
  const out = {} as State;
  it('move evenly between two states and hardly beyond the last', () => {
    const t = new Track();
    for (let i = 0; i < 6; i++) t.push(snap(1000 + i * 83, i * 0.83, 10, 'p1'));
    t.at(1000 + 83 * 2.5, out);
    expect(out.x).toBeCloseTo(0.83 * 2.5, 2);
    t.at(9000, out);
    expect(out.x).toBeCloseTo(0.83 * 5 + 2.5, 1);
  });
  /** A friend seen over a line with this delay, 12 states a second, drawn 60 times a second. After the review's interp.ts. */
  function watch(o: { speed: number; turn: number; delay: number; jitter: number; fps: number }) {
    const rnd = random(7);
    const t = new Track();
    const lag = new Lag();
    const wire: { at: number; k: number; x: number; z: number; yaw: number; vx: number; vz: number }[] = [];
    const seen: number[] = [];
    let since = 0;
    let arrival = 0;
    let last: { x: number; z: number } | null = null;
    for (let tick = 0; tick < 25 * 240; tick++) {
      const ms = (tick * 1000) / 240;
      if (tick % Math.round(240 / o.fps) === 0 && (since += 1 / o.fps) >= 1 / STATE_HZ) {
        since = Math.min(since - 1 / STATE_HZ, 1 / STATE_HZ);
        const yaw = (o.turn * ms) / 1000;
        const r = o.turn ? o.speed / o.turn : 0;
        arrival = Math.max(arrival, ms + o.delay + rnd() * o.jitter);
        wire.push({ at: arrival, k: Math.round(ms), yaw, x: r ? r * (Math.cos(yaw) - 1) : 0, z: r ? -r * Math.sin(yaw) : (-o.speed * ms) / 1000, vx: -Math.sin(yaw) * o.speed, vz: -Math.cos(yaw) * o.speed });
      }
      while (wire[0] && wire[0].at <= ms) {
        const { at: _, ...q } = wire.shift()!;
        lag.note(ms - q.k);
        t.push({ ...q, y: 0, pitch: 0, roll: 0, steer: 0, a: 2, f: 0, v: o.turn ? 'p1' : '' });
      }
      if (tick % 4) continue;
      const back = lag.ms(1 / 60);
      if (!t.at(ms - back, out) || ms < 5000) continue;
      if (last) seen.push(Math.hypot(out.x - last.x, out.z - last.z) * 60);
      last = { x: out.x, z: out.z };
    }
    return { frozen: seen.filter((v) => v < o.speed * 0.2).length / seen.length, worst: Math.max(...seen.map((v) => Math.abs(v - o.speed))) / o.speed };
  }
  it.each([[20, 5], [45, 10], [60, 20], [90, 30], [130, 30]])('run and drive smoothly with %i ms and %i ms of jitter', (delay, jitter) => {
    for (const fps of [30, 60])
      for (const [speed, turn] of [[5, 0], [14, 0.4]] as const) {
        const w = watch({ speed, turn, delay, jitter, fps });
        expect(w.frozen).toBe(0);
        expect(w.worst).toBeLessThan(0.35);
      }
  });
  it('stand until they start, jump when they jump, survive a corrected clock', () => {
    const t = new Track();
    t.push(snap(1000, 0));
    t.push(snap(6000, 1));
    t.at(5800, out);
    expect(out.x).toBe(0);
    t.push(snap(6083, 500), true);
    t.at(6050, out);
    expect(out.x).toBe(500);
    t.push(snap(2000, 7));
    t.at(2000, out);
    expect(out.x).toBe(7);
  });
});

it('a car seen forwards is seen forwards', () => {
  const c = makeCar(SPECS.sedan, 0, 0, 0, Math.PI / 2);
  c.vx = -5;
  expect(forward(c)).toBeCloseTo(5);
});
