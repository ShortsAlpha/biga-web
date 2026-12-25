import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { CODE, Client, PORT, Server, deadLine, sleep } from './harness';

/** The room falls asleep, restarts or is built anew. */
const server = new Server('', '20261225120000');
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

describe('a room that wakes up again', () => {
  it('knows where the cars are and takes no dead line for a player', async () => {
    const { a, b, car } = await pair(1);
    const x = await drive(a, 2, 30, 4);
    a.send({ t: 'away', on: true });
    const old = await deadLine('Zeki', 'zeki-zeki-1');
    const z = new Client('Zeki', 'zeki-zeki-1');
    all.push(z);
    await z.join();
    expect(old.received()).toContain('baska');
    await b.close();
    // Nothing moves for long enough that the runtime puts the room to sleep.
    await sleep(13_000);
    const c = await join('C');
    // The welcome was taken out by join(); ask again with the same tab.
    await c.connect();
    const w = await c.wait('welcome');
    expect(w.vehicles.find((v) => v.id === car)!.p[0]).toBe(x);
    expect(w.players.filter((p) => p.name === 'Zeki')).toHaveLength(1);
    old.socket.destroy();
    await sleep(800);
    expect(c.got.filter((m) => m.t === 'leave')).toEqual([]);
    z.walk(1);
    await c.wait('s', (m) => m.i === z.id);
  }, 90_000);

  it('stores a car when it stops, not only now and then', async () => {
    const { a, car } = await pair(1);
    await sleep(1100);
    const x = await drive(a, 2, 14, 4);
    a.drive(x, 0, undefined, 0);
    // Cars are written at most every two seconds; soon after the stop, not at the next round of SAVE_MS.
    await sleep(2_300);
    await server.stop();
    await server.start();
    const c = new Client('C');
    all.push(c);
    await c.connect();
    expect((await c.wait('welcome')).vehicles.find((v) => v.id === car)!.p[0]).toBe(x);
  }, 180_000);

  it('gives the seats back after a restart, wherever the car was last stored', async () => {
    const { a, b, car } = await pair();
    await drive(a, 2, 20, 4);
    await server.stop();
    await server.start();
    const sit = async (c: Client, seat: 'surucu' | 'yolcu') => {
      await c.connect(CODE, { p: [300, 0, 0, 0] });
      const { you } = await c.wait('welcome');
      c.send({ t: 'in', id: car, seat, kind: 'sedan', color: '#ffffff', p: [300, 0, 0, 0], back: 1 });
      return you;
    };
    const you = await sit(b, 'yolcu');
    const driver = await sit(a, 'surucu');
    const v = (await b.wait('veh', (m) => m.v.seats[0] === driver)).v;
    expect(v.seats[1]).toBe(you);
    expect(v.p[0]).toBe(300);
  }, 180_000);
});

it('turns away a tab that was built with another town', async () => {
  const old = await new Client('Eski sekme').connect(CODE, { b: '20261224090000' });
  expect((await old.wait('err')).code).toBe('surum');
  for (const b of ['20261225120000', 'dev']) {
    const c = await new Client('Yeni sekme').connect(CODE, { b });
    all.push(c);
    await c.wait('welcome');
  }
});

it('shows the personal pictures only to friends who are in', async () => {
  const get = (name: string, key?: string) => fetch(`http://127.0.0.1:${PORT}/api/foto/${name}`, key ? { headers: { 'X-Anahtar': key } } : {});
  expect((await get('foto-salon')).status).toBe(403);
  expect((await get('foto-salon', 'x'.repeat(36))).status).toBe(403);
  // Whether a picture exists is nobody else's business either.
  expect((await get('yok')).status).toBe(403);
  const c = await new Client('A').connect();
  all.push(c);
  const { key } = await c.wait('welcome');
  expect((await get('yok', key)).status).toBe(404);
  expect((await get('__proto__', key)).status).toBe(404);
  // The people in the shops have no names, not even for friends.
  expect((await get('adlar', key)).status).toBe(404);
  if (existsSync('data/ref/ikikapili/foto-salon.jpg')) {
    const r = await get('foto-salon', key);
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toContain('no-store');
    expect(Buffer.from(await r.arrayBuffer()).equals(readFileSync('data/ref/ikikapili/foto-salon.jpg'))).toBe(true);
  }
  await c.close();
  await sleep(100);
  expect((await get('foto-salon', key)).status).toBe(403);
});
