import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { LINE, asProtocol } from '@shared/davet';
import { CLOSE, MSG_ABSURD, PROTOCOL, type ClientMsg, type ServerMsg } from '@shared/protocol';
import { CODE, Client, PORT, Server, sleep } from './harness';

/** Only the owner and his friends play together. What anybody else gets when he tries, also with a page of his own making. */
const server = new Server();
beforeAll(() => server.start());
afterAll(() => server.dispose());
const all: Client[] = [];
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
const TRADES = ['Apt', 'Bobinaj Makina', 'Bobinaj', 'Ekmek Fırını', 'Et Lokantası', 'Kuyumculuk'];
const reveals = (file: string, text: string, name: string) => says(file === SIGNS ? TRADES.reduce((t, trade) => t.replaceAll(`"${name} ${trade}"`, '""'), text) : text, name);

/** Everything a line hears that is opened with these protocols, whatever is sent over it. */
async function knock(protocols: string[], from: string, say: object[] = []): Promise<{ got: ServerMsg[]; code: number }> {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/api/ws`, { protocols, headers: { 'CF-Connecting-IP': from } } as unknown as string[]);
  const got: ServerMsg[] = [];
  ws.onmessage = (e) => got.push(JSON.parse(e.data as string) as ServerMsg);
  const closed = new Promise<number>((done) => (ws.onclose = (e) => done(e.code)));
  await new Promise((done) => ((ws.onopen = done), (ws.onerror = done)));
  for (const m of say) if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
  return { got, code: await Promise.race([closed, sleep(4000).then(() => 0)]) };
}
const hello = { t: 'hello', v: PROTOCOL, name: 'Yabancı', color: '#336699', woman: false, sid: 'yabanci-1234', b: 'dev', p: [0, 0, 0, 0] };

describe('somebody without the invitation', () => {
  it('does not get in, and nobody inside hears of him', async () => {
    const f = await friend('Arkadaş');
    const say = [hello, { t: 'chat', x: 'merhaba' }, { t: 's', k: Date.now(), p: [1, 0, 0, 0], a: 1, v: [0, 0] }, { t: 'fixes' }];
    // The page from before the change offers nothing: it is asked to load again, and stops trying.
    expect(await knock([], '203.0.113.1', say)).toEqual({ got: [{ t: 'err', code: 'surum' }], code: CLOSE.surum });
    expect(await knock([], '203.0.113.1', [{ ...hello, v: 8, key: CODE }])).toEqual({ got: [{ t: 'err', code: 'surum' }], code: CLOSE.surum });
    for (const key of ['', 'tahmin', `${CODE}x`, 'x'.repeat(200)]) expect(await knock([LINE, asProtocol(key)], '203.0.113.2', say)).toEqual({ got: [{ t: 'err', code: 'davet' }], code: CLOSE.davet });
    expect((await knock([LINE, 'davet.%E0%A4%A'], '203.0.113.3', say)).got).toEqual([{ t: 'err', code: 'davet' }]);
    await f.none('join');
    expect(f.got.filter((m) => m.t !== 'pong')).toEqual([]);
  });

  it('is not told after many guesses that one was right; others still get in', async () => {
    for (let i = 0; i < 8; i++) expect((await knock([LINE, asProtocol(`tahmin-${i}`)], '198.51.100.9', [hello])).code).toBe(CLOSE.davet);
    expect((await knock([LINE, asProtocol(CODE)], '198.51.100.9', [hello])).code).toBe(CLOSE.davet);
    const f = await new Client('Arkadaş').connect(CODE, {}, '198.51.100.10');
    all.push(f);
    await f.wait('welcome');
  });

  it('sees nothing personal: no picture, no plate, no word, no note of the friends', async () => {
    const f = await friend('Arkadaş');
    f.send({ t: 'chat', x: 'yalnız biz bizeyken' });
    await f.wait('chat');
    const ask = (path: string, init: RequestInit = {}) => fetch(`http://127.0.0.1:${PORT}${path}`, { ...init, headers: { 'CF-Connecting-IP': '203.0.113.20', ...init.headers } }).then(async (r) => ({ status: r.status, text: await r.text() }));
    for (const n of ['foto-salon', 'foto-portre', 'foto-uyku', 'adlar', 'yok']) for (const key of ['', 'x', 'x'.repeat(36)]) expect(await ask(`/api/foto/${n}`, { headers: { 'X-Anahtar': key } })).toEqual({ status: 403, text: 'Yasak' });
    const heard = (await Promise.all(['/api/sayi', '/api/not', '/api/notlar', '/api/arac/notlar', '/api/ziyaret', '/api/x'].map((p) => ask(p)))).map((r) => r.text).join('\n');
    // The real plate of the friend's car comes with the greeting of the room, and only there.
    await f.connect();
    const w = await f.wait('welcome');
    const plate = lines('data/ref/golf-plaka.txt')[0] ?? '';
    expect(w.plate === plate).toBe(true);
    if (plate) expect(holds(heard, plate)).toBe(false);
    expect(heard).not.toMatch(/biz bize|Arkadaş/);
    // Names of the two people in the shops: to nobody, friends included.
    for (const n of names) expect(says(heard, n) || says(JSON.stringify([w, ...f.got]), n)).toBe(false);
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

  it('sees an invented plate that has no group of digits or letters in common with the real one', () => {
    const shown = /export const PLATE = '([^']+)'/.exec(readFileSync('client/src/game/models/vehicles/golf.ts', 'utf8'))![1]!;
    const groups = (p: string) => p.toUpperCase().match(/\d+|\p{L}+/gu) ?? [];
    const alike = (a: string, b: string) => groups(a).some((x) => groups(b).some((y) => x.includes(y) || y.includes(x) || Number(x) === Number(y)));
    // The check itself, on plates that are nobody's.
    expect([alike('34 ABC 12', '17 XYZ 012'), alike('34 ABC 12', '17 XYZ 5')]).toEqual([true, false]);
    // True or false only: a failing test must not print it.
    for (const real of lines('data/ref/golf-plaka.txt')) expect(alike(real, shown)).toBe(false);
  });

  it('finds no personal words in the code that goes to every browser', () => {
    const plates = lines('data/ref/golf-plaka.txt');
    const files = ['client/src', 'shared', 'worker'].flatMap((d) => readdirSync(d, { recursive: true, encoding: 'utf8' }).filter((n) => /\.(ts|tsx|css|html|json)$/.test(n) && !/(^|[\\/])(ozel|node_modules)[\\/]/.test(n)).map((n) => `${d}/${n.replaceAll('\\', '/')}`));
    expect(files.length).toBeGreaterThan(50);
    const found = files.filter((f) => { const text = readFileSync(f, 'utf8'); return plates.some((s) => holds(text, s)) || names.some((n) => reveals(f, text, n)); });
    expect(found).toEqual([]);
  });

  it('a flood from one address is stopped before the room, and only that address', async () => {
    const ask = (from: string) => fetch(`http://127.0.0.1:${PORT}/api/foto/yok`, { headers: { 'CF-Connecting-IP': from } }).then(async (r) => (await r.text(), r.status));
    const got: number[] = [];
    // Counted by the minute of the clock, and the next one may begin in between.
    for (let i = 0; i < 700 && got.at(-1) !== 429; i++) got.push(await ask('198.51.100.30'));
    // More than a school class needs, and then no more.
    expect(got.slice(0, 200).every((s) => s === 403)).toBe(true);
    expect(got.at(-1)).toBe(429);
    expect(await ask('198.51.100.31')).toBe(403);
  });
});

describe('a changed page of somebody who is in', () => {
  it('is put out for giant messages and floods, and the others play on', async () => {
    const [a, b, c] = [await friend('A'), await friend('B'), await friend('C')];
    a.raw(JSON.stringify({ t: 'chat', x: 'a'.repeat(MSG_ABSURD) }));
    expect(await a.gone()).toBe(CLOSE.mesaj);
    // A busy computer reads slowly, and the room forgives sixteen a second: it goes on until he is out.
    for (let i = 0; i < 20_000 && b.closed === null; i++) {
      b.walk((i % 50) * 0.01);
      if (i % 100 === 99) await sleep(100);
    }
    expect(await b.gone(8000)).toBe(CLOSE.hiz);
    expect(c.closed).toBeNull();
    expect(c.got.filter((m) => m.t === 's').length).toBeLessThan(80);
    c.send({ t: 'admin' } as unknown as ClientMsg);
    await sleep(100);
    expect(c.closed).toBeNull();
  });

  it('gets a clean, short name, and never that of somebody who is here', async () => {
    const f = await friend('Işıl');
    for (const [name, shown] of [['IŞIL', 'IŞIL 2'], ['ışıl', 'ışıl 3']] as const) {
      await friend(name);
      expect((await f.wait('join')).p.name).toBe(shown);
    }
    await friend(`  A\u202e\u0000${'\u0301'.repeat(40)}${'b'.repeat(40)} `);
    const { name } = (await f.wait('join')).p;
    expect([...name].length).toBeLessThanOrEqual(16);
    expect(name).not.toMatch(/[\u202e\u0000]|\p{M}{3}/u);
  });
});
