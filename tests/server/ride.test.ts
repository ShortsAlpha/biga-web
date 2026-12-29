import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { ClientMsg } from '@shared/protocol';
import { CODE, Client, Server, sleep } from './harness';

/** Riding together while lines break, tabs sleep and the room itself falls asleep: what the review of 2026-12-25 found. */
const server = new Server("SILENT_MS='4000'\n");
beforeAll(() => server.start());
afterAll(() => server.dispose());
const all: Client[] = [];
const join = async (name: string) => {
  const c = new Client(name);
  all.push(c);
  return c.join();
};
afterEach(async () => {
  await Promise.all(all.splice(0).map((c) => c.close()));
  await sleep(50);
});
const backs = (c: Client) => c.got.filter((m) => m.t === 'back').length;
/** Every test has its own car, because cars stay where they were left. */
let next = 100;
async function pair(seats = 2): Promise<{ a: Client; b: Client; car: string }> {
  const car = `p${next++}`;
  const [a, b] = [await join('A'), await join('B')];
  a.getIn(car);
  await b.wait('veh', (m) => m.v.seats[0] === a.id);
  if (seats > 1) {
    // One step first: the room compares every later state with it.
    b.walk(1);
    b.getIn(car, 'yolcu');
    await a.wait('veh', (m) => m.v.seats[1] === b.id);
    await a.wait('s');
  }
  return { a, b, car };
}
const drive = async (c: Client, from: number, n: number, step: number) => {
  let x = from;
  for (let i = 0; i < n; i++) {
    x += step;
    c.drive(x);
    await sleep(83);
  }
  return x;
};

describe('passengers', () => {
  it('go where the car goes, also while their tab sleeps, and get out beside it', async () => {
    const { a, b } = await pair();
    const x = await drive(a, 2, 45, 5);
    b.walk(x);
    await sleep(100);
    expect(backs(b)).toBe(0);
    b.send({ t: 'out', p: [x + 1.5, 0, 0, 0] });
    expect((await a.wait('s')).p[0]).toBe(x + 1.5);
    expect(backs(b)).toBe(0);
  });

  it('come along when the driver jumps on the map', async () => {
    const { a, b } = await pair();
    a.drive(3);
    await sleep(100);
    a.drive(1000, 0, 1);
    await sleep(100);
    b.send({ t: 'out', p: [1001.5, 0, 0, 0] });
    expect((await a.wait('s')).p[0]).toBe(1001.5);
    expect(backs(b)).toBe(0);
  });

  it('cannot get out far away from the car', async () => {
    const { a, b } = await pair();
    b.send({ t: 'out', p: [90, 0, 0, 0] });
    expect((await a.wait('s')).p[0]).toBe(2);
    expect((await b.wait('back')).p[0]).toBe(2);
  });
});

describe('a broken line', () => {
  it('does not cost the driver his seat, even if the car rolled on', async () => {
    const { a, b, car } = await pair();
    const x = await drive(a, 2, 10, 2);
    await a.close(true);
    await b.wait('leave');
    // Somebody aboard does not get behind the wheel by accident.
    b.getIn(car);
    expect(await b.wait('deny')).toMatchObject({ id: car, why: 'dolu' });
    await a.connect(CODE, { p: [x + 20, 0, 0, 0] });
    const w = await a.wait('welcome');
    const v = w.vehicles.find((q) => q.id === car)!;
    expect(v.seats[0]).toBe(w.you);
    expect(v.p[0]).toBe(x + 20);
    expect((await b.wait('veh', (m) => m.v.seats[0] === w.you)).v.seats).toContain(b.id);
  });

  it('does not cost the passenger his seat while the car drives on', async () => {
    const { a, b, car } = await pair();
    const x = await drive(a, 2, 10, 2);
    await b.close(true);
    const y = await drive(a, x, 12, 2);
    await b.connect(CODE, { p: [x, 0, 0, 0] });
    const w = await b.wait('welcome');
    expect(w.vehicles.find((q) => q.id === car)!.seats).toEqual([a.id, w.you, 0, 0]);
    expect(w.players.find((p) => p.id === w.you)!.p[0]).toBe(y);
  });

  it('keeps no seat for somebody who closed the tab', async () => {
    const { a, b, car } = await pair();
    await a.close();
    await b.wait('leave');
    b.getIn(car);
    await b.wait('veh', (m) => m.v.seats[0] === b.id);
  });

  it('that stalls and delivers everything at once does not throw the car back', async () => {
    const { a, b } = await pair(1);
    await sleep(1600);
    const step = 28 / 12;
    let x = await drive(a, 2, 12, step);
    await sleep(3500);
    for (let i = 0; i < 42; i++) a.drive((x += step), 0, undefined, 28);
    x = await drive(a, x, 6, step);
    // The last place arrives, however busy this computer is, and nothing after it says otherwise.
    await b.wait('d', (m) => Math.abs(m.d[0] - x) < 0.05, 10_000);
    await sleep(150);
    expect(backs(a)).toBe(0);
    expect(b.got.filter((m) => m.t === 'd').every((m) => m.d[0] < x)).toBe(true);
  });

  it('that is silent for too long is closed in a way that lets the client return', async () => {
    const [a, b] = [await join('Uykucu'), await join('B')];
    for (let i = 0; i < 6; i++) {
      await sleep(900);
      b.send({ t: 'ping', c: 1 });
    }
    expect((await a.wait('err')).code).toBe('sessiz');
  });
});

describe('getting in', () => {
  it('works with the long ids of a large town, and always gets an answer', async () => {
    const a = await join('A');
    a.getIn('p123456');
    await a.wait('veh', (m) => m.v.id === 'p123456');
    a.send({ t: 'in', id: 'p7', seat: 'surucu', kind: 'ucan-hali', color: '#ffffff', p: [0, 0, 0, 0] } as unknown as ClientMsg);
    expect(await a.wait('deny')).toMatchObject({ id: 'p7', why: 'olmaz' });
  });

  it('fits everybody into the village bus', async () => {
    const list = [];
    for (let i = 0; i < 8; i++) list.push(await join(`Yolcu ${i}`));
    for (const c of list) c.getIn('p500', 'surucu', 2, 'otobus');
    const v = (await list[0]!.wait('veh', (m) => m.v.seats.filter(Boolean).length === 8)).v;
    expect(v.seats.length).toBeGreaterThanOrEqual(8);
    expect(new Set(v.seats.filter(Boolean)).size).toBe(8);
  });
});

it('takes the key in capitals from any keyboard', async () => {
  for (const code of [CODE.toUpperCase(), CODE.toLocaleUpperCase('tr'), CODE.toLowerCase(), CODE.replaceAll('ı', 'i')]) {
    const c = await new Client('A').connect(code);
    all.push(c);
    await c.wait('welcome');
    await c.close();
  }
});
