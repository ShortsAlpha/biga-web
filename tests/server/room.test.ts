import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { CLOSE, MAX_PLAYERS, PROTOCOL } from '@shared/protocol';
import { CODE, Client, PORT, Server, sleep } from './harness';

const server = new Server();
beforeAll(() => server.start());
afterAll(() => server.dispose());
const all: Client[] = [];
const join = async (name: string, sid?: string) => {
  const c = new Client(name, sid);
  all.push(c);
  return c.join();
};
afterEach(async () => {
  await Promise.all(all.splice(0).map((c) => c.close()));
  await sleep(50);
});

describe('CityRoom', () => {
  it('knows a friend by the key, however it is written, and shows who is there', async () => {
    const a = await join('Şule');
    const b = new Client('Çağrı');
    all.push(b);
    await b.connect(` ${CODE.toLocaleUpperCase('tr')} `);
    const w = await b.wait('welcome');
    expect(w.players.map((p) => p.name).sort()).toEqual(['Çağrı', 'Şule']);
    expect(Math.abs(w.now - Date.now())).toBeLessThan(2000);
    expect((await a.wait('join')).p.name).toBe('Çağrı');
  });

  it('refuses an old version, a full town and silence before the greeting', async () => {
    const old = new Client('Eski');
    await old.connect(CODE, { v: PROTOCOL + 1 });
    expect((await old.wait('err')).code).toBe('surum');
    expect(await old.gone()).toBe(CLOSE.surum);
    for (let i = 0; i < MAX_PLAYERS; i++) await join(`Oyuncu ${i}`);
    const more = await new Client('Fazla').connect(null);
    expect((await more.wait('err')).code).toBe('dolu');
    expect(await more.gone()).toBe(CLOSE.dolu);
    // Friends always get in.
    await join('Geç kalan');
    const rude = await new Client('Kaba').connect(CODE, { name: '' });
    expect(await rude.gone()).toBe(CLOSE.mesaj);
  });

  it('passes states on to the others only', async () => {
    const [a, b, c] = [await join('A'), await join('B'), await join('C')];
    a.walk(1);
    for (const o of [b, c]) {
      const m = await o.wait('s');
      expect(m).toMatchObject({ i: a.id, p: [1, 0, 0, 0], a: 1 });
    }
    await a.none('s');
    b.send({ t: 'chat', x: 'Selam gençler, ğüşıöç' });
    for (const o of [a, b, c]) expect(await o.wait('chat')).toMatchObject({ n: 'B', x: 'Selam gençler, ğüşıöç' });
    a.send({ t: 'away', on: true });
    expect(await b.wait('away')).toMatchObject({ i: a.id, on: true });
    a.send({ t: 'map', on: true });
    expect(await c.wait('map')).toMatchObject({ i: a.id, on: true });
  });

  it('gives a car one driver, then passengers, then nobody', async () => {
    const list = [];
    for (const n of ['A', 'B', 'C', 'D', 'E']) list.push(await join(n));
    // Both at the same moment.
    list[0]!.getIn('p7');
    list[1]!.getIn('p7');
    const full = await list[2]!.wait('veh', (m) => m.v.seats.filter(Boolean).length === 2);
    expect(full.v.seats[0]).not.toBe(full.v.seats[1]);
    const driver = list.find((c) => c.id === full.v.seats[0])!;
    const rider = list.find((c) => c.id === full.v.seats[1])!;
    // The rider's driving is not believed.
    rider.drive(50);
    driver.drive(3);
    expect((await list[2]!.wait('d')).i).toBe(driver.id);
    await list[2]!.none('d');
    list[2]!.getIn('p7', 'yolcu');
    list[3]!.getIn('p7');
    await list[4]!.wait('veh', (m) => m.v.seats.every(Boolean));
    list[4]!.getIn('p7');
    expect(await list[4]!.wait('deny')).toMatchObject({ id: 'p7', why: 'dolu' });
    // The car stays where it was left, and the next one may drive.
    driver.send({ t: 'out', p: [3, 0, 1, 0] });
    const left = await rider.wait('veh', (m) => m.v.seats[0] === 0);
    expect(left.v.p.slice(0, 3)).toEqual([3, 0, 0]);
    rider.getIn('p7');
    await list[4]!.wait('veh', (m) => m.v.seats[0] === rider.id && m.v.seats[1] === 0);
  });

  it('does not hand over a car from far away', async () => {
    const a = await join('A');
    a.send({ t: 'in', id: 'p99', seat: 'surucu', kind: 'suv', color: '#ffffff', p: [400, 0, 0, 0] });
    expect((await a.wait('deny')).why).toBe('uzak');
  });

  it('checks speed, but allows a marked jump', async () => {
    const [a, b] = [await join('A'), await join('B')];
    a.walk(1);
    await b.wait('s');
    await sleep(60);
    a.walk(900);
    expect((await a.wait('back')).p[0]).toBe(1);
    await b.none('s');
    a.walk(900, 0, 1);
    expect((await b.wait('s')).p[0]).toBe(900);
    a.walk(0, 0, 1);
    await a.wait('back');
  });

  it('drops floods and closes on nonsense', async () => {
    const [a, b] = [await join('A'), await join('B')];
    for (let i = 0; i < 60; i++) a.walk(i * 0.01);
    await sleep(300);
    expect(b.got.filter((m) => m.t === 's').length).toBeLessThan(35);
    for (let i = 0; i < 14; i++) a.raw('{"t":"s","p":"x"}');
    expect(await a.gone()).toBe(CLOSE.mesaj);
    expect((await b.wait('leave')).i).toBe(a.id);
  });

  it('empties the seat when the driver vanishes', async () => {
    const [a, b] = [await join('A'), await join('B')];
    a.getIn('p11');
    await b.wait('veh', (m) => m.v.seats[0] === a.id);
    await sleep(60);
    a.drive(6);
    await b.wait('d');
    await a.close();
    const v = await b.wait('veh', (m) => m.v.seats[0] === 0);
    expect(v.v.p[0]).toBe(6);
    expect((await b.wait('leave')).i).toBe(a.id);
    // Somebody who comes later finds it there.
    const w = await new Client('Geç').connect();
    all.push(w);
    expect((await w.wait('welcome')).vehicles.find((x) => x.id === 'p11')?.p[0]).toBe(6);
  });

  it('takes the same tab back on its old seat and closes the old line', async () => {
    const [a, b] = [await join('A'), await join('B')];
    a.getIn('p12');
    await b.wait('veh', (m) => m.v.seats[0] === a.id);
    const again = new Client('A', a.sid);
    all.push(again);
    await again.connect();
    const w = await again.wait('welcome');
    expect(w.you).toBe(a.id);
    expect(w.vehicles.find((v) => v.id === 'p12')?.seats[0]).toBe(a.id);
    expect(await a.gone()).toBe(CLOSE.baska);
    await b.none('leave');
    await sleep(60);
    again.drive(4);
    expect((await b.wait('d')).i).toBe(a.id);
  });

  it('has one time of day for everybody, and says who changed it', async () => {
    const [a, b] = [await join('Ayşe'), await join('B')];
    const real = (Date.now() / 3.6e6 + 3) % 24;
    a.send({ t: 'hour', h: 21.5 });
    for (const c of [a, b]) {
      const m = await c.wait('hour');
      expect(m).toMatchObject({ n: 'Ayşe', h: 21.5 });
      expect((real + m.shift) % 24).toBeCloseTo(21.5, 1);
    }
    const c = new Client('C');
    all.push(c);
    await c.connect();
    expect(((real + (await c.wait('welcome')).shift) % 24)).toBeCloseTo(21.5, 1);
    b.send({ t: 'hour', h: null });
    expect(await a.wait('hour')).toMatchObject({ n: 'B', h: null, shift: 0 });
  });

  it('tells the others where a held-up traffic car is', async () => {
    const [a, b] = [await join('A'), await join('B')];
    a.send({ t: 'q', k: Date.now(), l: [[14, 7.5, 0, 0]] });
    expect(await b.wait('q')).toMatchObject({ i: a.id, l: [[14, 7.5, 0, 0]] });
  });

  it('answers the clock', async () => {
    const a = await join('A');
    a.send({ t: 'ping', c: 123.5 });
    const p = await a.wait('pong');
    expect(p.c).toBe(123.5);
    expect(Math.abs(p.s - Date.now())).toBeLessThan(2000);
  });

  it('keeps strangers out: other sites, plain requests', async () => {
    expect((await fetch(`http://127.0.0.1:${PORT}/api/ws`)).status).toBe(426);
    expect((await fetch(`http://127.0.0.1:${PORT}/api/x`)).status).toBe(404);
    const Socket = WebSocket as unknown as new (url: string, o: { headers: Record<string, string> }) => WebSocket;
    const ws = new Socket(`ws://127.0.0.1:${PORT}/api/ws`, { headers: { Origin: 'https://evil.example' } });
    expect(await new Promise((done) => ((ws.onopen = () => done('open')), (ws.onerror = () => done('refused'))))).toBe('refused');
  });

  it('remembers cars and chat after a restart', async () => {
    const a = await join('A');
    a.getIn('p20');
    await a.wait('veh', (m) => m.v.id === 'p20');
    a.send({ t: 'chat', x: 'yarın devam' });
    await a.wait('chat');
    await a.close();
    await sleep(200);
    await server.stop();
    await server.start();
    const b = new Client('B');
    all.push(b);
    await b.connect();
    const w = await b.wait('welcome');
    expect(w.vehicles.find((v) => v.id === 'p20')?.seats).toEqual([0, 0, 0, 0]);
    expect(w.chat.at(-1)?.x).toBe('yarın devam');
  }, 180_000);

  // Last: it uses up the guesses of this address.
  it('takes a wrong key for a guest, and after too many also the right one', async () => {
    for (let i = 0; i < 9; i++) {
      const c = await new Client('Meraklı').connect(i < 8 ? `tahmin-${i}` : CODE);
      expect((await c.wait('welcome')).friend).toBe(false);
      await c.close();
    }
  });
});
