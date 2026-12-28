import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import type { Pose } from '@shared/protocol';
import { Client, PORT, Server, sleep } from './harness';

/** The door is open to everybody: what a guest gets to see, and what he cannot do to the others. */
const server = new Server();
beforeAll(() => server.start());
afterAll(() => server.dispose());
const all: Client[] = [];
let last = 1;
/** Every guest comes from his own address unless told otherwise. */
const guest = async (name: string, from = `203.0.113.${last++}`, p: Pose = [0, 0, 0, 0]) => {
  const c = await new Client(name).connect(null, { p }, from);
  all.push(c);
  return c;
};
const friend = async (name: string) => {
  const c = new Client(name);
  all.push(c);
  return c.join();
};
afterEach(async () => {
  await Promise.all(all.splice(0).map((c) => c.close()));
  await sleep(50);
});

const lines = (f: string) => (existsSync(f) ? readFileSync(f, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean) : []);
/** Compared as true or false, so that a failing test does not print what it is about. */
const holds = (text: string, secret: string) => text.includes(secret) || text.includes(JSON.stringify(secret).slice(1, -1));

/** Names of real people, one per line, in a folder that is not in the repository. */
const names = lines('data/ref/gizli-sozler.txt');
/** As a word of its own, also written with escapes. One is a model of Tofaş too, and that one may be said. */
const says = (text: string, name: string) => {
  const word = (n: string) => new RegExp(`(?<![\\p{L}]|Tofaş )${n.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}(?!\\p{L})`, 'u').test(text);
  return word(name) || word(name.replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`));
};

/** The only file where such a word may also belong to a real sign in the street, and only as the whole text of that sign: name, then trade. */
const SIGNS = 'client/src/world/cepheler.json';
const TRADES = ['Apt', 'Et Lokantası', 'Kuyumculuk'];
const reveals = (file: string, text: string, name: string) => says(file === SIGNS ? TRADES.reduce((t, trade) => t.replaceAll(`"${name} ${trade}"`, '""'), text) : text, name);

describe('a guest', () => {
  it('gets in with a name only and receives nothing personal', async () => {
    const f = await friend('Arkadaş');
    f.send({ t: 'chat', x: 'yalnız biz bizeyken' });
    await f.wait('chat');
    const g = await guest('Misafir');
    const w = await g.wait('welcome');
    expect(w).toMatchObject({ friend: false, key: '', chat: [] });
    g.getIn('p301');
    g.walk(1);
    f.send({ t: 'chat', x: 'selam' });
    await g.wait('chat');
    const heard = JSON.stringify([w, ...g.got]);
    // Names of the two people in the shops: to nobody, friends included. The pictures: to friends only.
    const told = JSON.stringify(f.got);
    for (const n of names) expect(says(heard, n) || says(told, n)).toBe(false);
    for (const n of ['foto-salon', 'foto-portre', 'foto-uyku', 'adlar', 'yok']) for (const key of ['', w.key || 'x', 'x'.repeat(36)]) {
      const r = await fetch(`http://127.0.0.1:${PORT}/api/foto/${n}`, { headers: { 'X-Anahtar': key } });
      expect(r.status).toBe(403);
      expect(await r.text()).toBe('Yasak');
    }
    // The plate on the friend's car is for everybody who is in, but not on the open part of the site.
    const plate = lines('data/ref/golf-plaka.txt')[0] ?? '';
    expect(w.plate === plate).toBe(true);
  });

  it('knows a name when it sees one', () => {
    // Otherwise the checks around this one would pass whatever happens. The words here are made up.
    expect(says('const a = "Zuhtu";', 'Zuhtu')).toBe(true);
    expect(says('{"n":"Z\\u00fcht\\u00fc"}', 'Zühtü')).toBe(true);
    expect(says('Zühtüoğlu Sokak, Tofaş Zühtü', 'Zühtü')).toBe(false);
    // On this project's own computer the list has to be there; elsewhere nobody has it.
    if (existsSync('data/ref/ikikapili')) expect(names.length).toBeGreaterThanOrEqual(2);
  });

  it('lets a shop sign keep its name in the list of house fronts, and nothing else', () => {
    const on = (file: string, text: string) => reveals(file, text, 'Zühtü');
    expect(on(SIGNS, '{"ad":"Zühtü Kuyumculuk"},{"ad":"Zühtü Apt"}')).toBe(false);
    // The bare name, the name in a sentence, another word behind it, and one more beside a proper sign.
    for (const t of ['"Zühtü"', '"Zühtü bey"', '"Zühtü Aptal"', '"Zühtü Kuyumculuk önünde"', 'Zühtü Apt', '"Zühtü Kuyumculuk","Zühtü"']) expect(on(SIGNS, t)).toBe(true);
    // Nowhere else, not even as a sign.
    expect(on('client/src/game/game.ts', '"Zühtü Kuyumculuk"')).toBe(true);
  });

  it('finds no personal words in the code that goes to every browser', () => {
    const plates = lines('data/ref/golf-plaka.txt');
    const files = ['client/src', 'shared', 'worker'].flatMap((d) => readdirSync(d, { recursive: true, encoding: 'utf8' }).filter((n) => /\.(ts|tsx|css|html|json)$/.test(n) && !/(^|[\\/])(ozel|node_modules)[\\/]/.test(n)).map((n) => `${d}/${n.replaceAll('\\', '/')}`));
    expect(files.length).toBeGreaterThan(50);
    const found = files.filter((f) => { const text = readFileSync(f, 'utf8'); return plates.some((s) => holds(text, s)) || names.some((n) => reveals(f, text, n)); });
    expect(found).toEqual([]);
  });

  it('turns the clock once a minute, however often he comes back; a friend whenever he likes', async () => {
    const [f, g] = [await friend('F'), await guest('G')];
    g.send({ t: 'hour', h: 22 });
    expect((await f.wait('hour')).h).toBe(22);
    g.send({ t: 'hour', h: 5 });
    await g.wait('wait');
    const other = await guest('Başka');
    other.send({ t: 'hour', h: 6 });
    await other.wait('wait');
    expect(f.got.some((m) => m.t === 'hour')).toBe(false);
    f.send({ t: 'hour', h: 12 });
    expect((await f.wait('hour')).h).toBe(12);
  });

  it('cannot fetch a car from far away or move one he does not drive', async () => {
    const f = await friend('F');
    f.getIn('p310');
    await f.wait('veh', (m) => m.v.seats[0] === f.id);
    f.send({ t: 'out', p: [2, 0, 0, 0] });
    await f.wait('veh', (m) => !m.v.seats[0]);
    const g = await guest('G', undefined, [500, 0, 0, 0]);
    await g.wait('welcome');
    // "I sat in it before the line broke" counts only for those who did.
    g.send({ t: 'in', id: 'p310', seat: 'surucu', kind: 'sedan', color: '#ffffff', p: [500, 0, 0, 0], back: 1 });
    expect(await g.wait('deny')).toMatchObject({ id: 'p310', why: 'uzak' });
    g.drive(505);
    await sleep(150);
    const seen = await friend('S');
    seen.getIn('p310');
    expect((await seen.wait('veh', (m) => m.v.id === 'p310')).v.p[0]).toBe(2);
    expect(f.got.some((m) => m.t === 'd')).toBe(false);
  });

  it('cannot push the cars of the others out of the list by taking new ones', async () => {
    const f = await friend('F');
    f.getIn('p320');
    await f.wait('veh', (m) => m.v.id === 'p320');
    f.send({ t: 'out', p: [2, 0, 0, 0] });
    const g = await guest('G');
    for (let i = 0; i < 12; i++) {
      g.getIn(`p${400 + i}`);
      await sleep(260);
    }
    const taken = new Set(f.got.flatMap((m) => (m.t === 'veh' && m.v.id.startsWith('p4') ? [m.v.id] : [])));
    expect(taken.size).toBeLessThanOrEqual(7);
    expect(g.got.some((m) => m.t === 'deny')).toBe(true);
    expect(f.got.some((m) => m.t === 'gone')).toBe(false);
  });

  it('cannot fill the town alone or knock without end', async () => {
    const from = '198.51.100.7';
    const got: string[] = [];
    for (let i = 0; i < 10; i++) {
      const c = await guest(`Kişi ${i}`, from);
      got.push(await Promise.race([c.wait('welcome').then(() => 'içeride'), c.wait('err').then((m) => m.code)]));
    }
    expect(got.filter((x) => x === 'içeride')).toHaveLength(6);
    expect(got.slice(6, 8)).toEqual(['dolu', 'dolu']);
    expect(got.at(-1)).toBe('bekle');
    // Somebody else still gets in.
    expect((await (await guest('Komşu', '198.51.100.8')).wait('welcome')).friend).toBe(false);
  });

  it('is not believed about the traffic, a friend is', async () => {
    const [f, g, h] = [await friend('F'), await guest('G'), await guest('H')];
    await g.wait('welcome');
    g.send({ t: 'q', k: Date.now(), l: [[3, 250, 0, 0]] });
    f.send({ t: 'q', k: Date.now(), l: [[4, 7, 0, 0]] });
    expect((await h.wait('q')).l).toEqual([[4, 7, 0, 0]]);
    await sleep(200);
    expect([...f.got, ...h.got].filter((m) => m.t === 'q')).toEqual([]);
  });

  it('cannot take the name of somebody who is here', async () => {
    const f = await friend('Işıl');
    const g = await guest('IŞIL');
    expect((await f.wait('join')).p.name).toBe('IŞIL 2');
    const h = await guest('ışıl');
    expect((await f.wait('join')).p.name).toBe('ışıl 3');
    const long = 'Abdurrahmangazi1';
    await guest(long);
    await f.wait('join');
    await guest(long);
    const { name } = (await f.wait('join')).p;
    expect(name).toBe('Abdurrahmangaz 2');
    // The same tab once more is still himself.
    await g.close();
    await h.close();
    await f.connect();
    const w = await f.wait('welcome');
    expect(w.players.find((p) => p.id === w.you)!.name).toBe('Işıl');
  });

  it('cannot turn a car into another one for good: a friend knows better', async () => {
    const [f, g] = [await friend('F'), await guest('G')];
    await g.wait('welcome');
    g.getIn('p350', 'surucu', 2, 'traktor');
    await f.wait('veh', (m) => m.v.id === 'p350' && !!m.v.seats[0]);
    g.send({ t: 'out', p: [2, 0, 0, 0] });
    await f.wait('veh', (m) => m.v.id === 'p350' && !m.v.seats[0]);
    f.getIn('p350', 'surucu', 2, 'golf8');
    const { v } = await g.wait('veh', (m) => m.v.id === 'p350' && m.v.seats[0] === f.id);
    expect(v.kind).toBe('golf8');
    expect(v.seats).toHaveLength(5);
  });

  it('who opens lines and says nothing keeps nobody out', async () => {
    const from = '198.51.100.20';
    const mute: WebSocket[] = [];
    for (let i = 0; i < 9; i++) {
      const ws = new WebSocket(`ws://127.0.0.1:${PORT}/api/ws`, { headers: { 'CF-Connecting-IP': from } } as unknown as string[]);
      await new Promise((done, fail) => ((ws.onopen = done), (ws.onerror = fail)));
      mute.push(ws);
    }
    expect((await (await guest('Aynı evden', from)).wait('welcome')).friend).toBe(false);
    await sleep(100);
    expect(mute.filter((ws) => ws.readyState === WebSocket.OPEN).length).toBeLessThanOrEqual(4);
    for (const ws of mute) ws.close();
  });

  it('a flood from one address is stopped before the room, and only that address', async () => {
    const ask = (from: string) => fetch(`http://127.0.0.1:${PORT}/api/foto/yok`, { headers: { 'CF-Connecting-IP': from } }).then(async (r) => (await r.text(), r.status));
    const got: number[] = [];
    for (let i = 0; i < 200; i++) got.push(await ask('198.51.100.30'));
    // More than a whole family needs, and then no more.
    expect(got.slice(0, 60).every((s) => s === 403)).toBe(true);
    expect(got.at(-1)).toBe(429);
    expect(await ask('198.51.100.31')).toBe(403);
  });

  it('gets a clean, short name', async () => {
    const f = await friend('F');
    await guest(`  A\u202e\u0000${'\u0301'.repeat(40)}${'b'.repeat(40)} `);
    const { name } = (await f.wait('join')).p;
    expect([...name].length).toBeLessThanOrEqual(16);
    expect(name).not.toMatch(/[\u202e\u0000]|\p{M}{3}/u);
  });
});
