import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PRESETS, encode } from '@shared/look';
import { PROTOCOL } from '@shared/protocol';

/** The room without Cloudflare, to count what it writes. Everything else about it is tested against the real thing in server/. */
vi.mock('cloudflare:workers', () => ({ DurableObject: class { constructor(readonly ctx: unknown, readonly env: unknown) {} } }));
vi.mock('../worker/ozel/fotolar', () => ({ PHOTOS: {}, PLATE: '' }));

// Only Cloudflare has it.
Object.assign(crypto.subtle, { timingSafeEqual: (a: Uint8Array, b: Uint8Array) => a.every((x, i) => x === b[i]) });

interface Room { webSocketMessage(ws: unknown, raw: string): void; webSocketClose(ws: unknown, code: number): void }
const socket = () => ({ readyState: 1, got: [] as { t: string }[], send(x: string) { this.got.push(JSON.parse(x) as { t: string }); }, close() {}, serializeAttachment() {}, deserializeAttachment: () => null });
let writes: string[][];
let kept: Record<string, unknown>;
async function open(): Promise<Room> {
  const file = '../worker/room';
  const { CityRoom } = (await import(/* @vite-ignore */ file)) as { CityRoom: new (ctx: unknown, env: unknown) => Room };
  let ready: Promise<unknown> = Promise.resolve();
  const put = (a: string | Record<string, unknown>, b?: unknown) => {
    const all = typeof a === 'string' ? { [a]: b } : a;
    writes.push(Object.keys(all));
    Object.assign(kept, structuredClone(all));
    return Promise.resolve();
  };
  const ctx = {
    storage: { get: (k: string) => Promise.resolve(kept[k]), list: ({ prefix }: { prefix: string }) => Promise.resolve(new Map(Object.entries(kept).filter(([k]) => k.startsWith(prefix)))), put, delete: () => Promise.resolve(true) },
    blockConcurrencyWhile: (f: () => Promise<unknown>) => (ready = f()), getWebSockets: () => [], getTags: () => ['yerel'],
  };
  const room = new CityRoom(ctx, { ROOM_CODE: 'x', ASSETS: { fetch: () => Promise.reject(new Error('yok')) } });
  await ready;
  return room;
}
const hello = (room: Room, ws: unknown, name: string) => room.webSocketMessage(ws, JSON.stringify({ t: 'hello', v: PROTOCOL, name, color: '#336699', woman: false, sid: `${name}-12345678`, b: 'dev', p: [0, 0, 0, 0] }));
const say = (room: Room, ws: unknown, m: object) => room.webSocketMessage(ws, JSON.stringify(m));
const count = (what: string) => writes.filter((w) => w.includes(what)).length;

beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 25, 18) });
  writes = [];
  kept = {};
});
afterEach(() => void vi.useRealTimers());

it('writes the cars at most every two seconds, however fast somebody changes between them', async () => {
  const room = await open();
  const ws = socket();
  hello(room, ws, 'Ali');
  for (let i = 0; i < 80; i++) {
    say(room, ws, { t: 'in', id: `p${1 + (i % 2)}`, seat: 'surucu', kind: 'sedan', color: '#ffffff', p: [1, 0, 0, 0] });
    say(room, ws, { t: 'away', on: i % 2 === 0 });
    say(room, ws, { t: 'chat', x: `${i}` });
    await vi.advanceTimersByTimeAsync(250);
  }
  // Twenty seconds.
  expect(ws.got.filter((m) => m.t === 'veh').length).toBeGreaterThan(20);
  expect(count('vehicles')).toBeGreaterThan(5);
  expect(writes.length).toBeLessThanOrEqual(11);
});

it('forgets nothing: the last change is written soon, and nothing keeps the room awake afterwards', async () => {
  const room = await open();
  const ws = socket();
  hello(room, ws, 'Ali');
  for (const id of ['p1', 'p2', 'p3']) say(room, ws, { t: 'in', id, seat: 'surucu', kind: 'sedan', color: '#ffffff', p: [1, 0, 0, 0] });
  expect(vi.getTimerCount()).toBe(1);
  await vi.advanceTimersByTimeAsync(2_000);
  expect((kept.vehicles as { id: string; seats: number[] }[]).find((v) => v.id === 'p3')!.seats[0]).toBe(1);
  expect(vi.getTimerCount()).toBe(0);
});

it('writes at once when the last one leaves', async () => {
  const room = await open();
  const ws = socket();
  hello(room, ws, 'Ali');
  say(room, ws, { t: 'in', id: 'p1', seat: 'surucu', kind: 'sedan', color: '#ffffff', p: [1, 0, 0, 0] });
  say(room, ws, { t: 'chat', x: 'iyi geceler' });
  room.webSocketClose(ws, 1000);
  expect((kept.vehicles as { seats: number[] }[])[0]!.seats[0]).toBe(0);
  expect((kept.chat as { x: string }[])[0]!.x).toBe('iyi geceler');
  expect(vi.getTimerCount()).toBe(0);
});

it('keeps what release 5 has stored: notes of "Binayı düzelt", chat and cars', async () => {
  const fix = { id: 'eskinot00001', b: 'w12', k: 'kat', at: [1, 2, 3], p: [0, 0, 0, 1, 0], e: 0, t: 0.5, v: '4', s: '', x: 'Üç katlı', now: null, n: 'Ayşe', c: 1 };
  kept = {
    'fix:eskinot00001': fix, turned: 5, chat: [{ i: 1, n: 'Ayşe', c: '#336699', x: 'yarın devam', s: 1 }],
    vehicles: [{ id: 'p1', kind: 'sedan', color: '#ffffff', p: [5, 0, 0, 0], seats: [0, 0, 0, 0], used: Date.now(), sids: ['', ''], kept: true }],
  };
  const room = await open();
  const ws = socket();
  hello(room, ws, 'Ali');
  say(room, ws, { t: 'fixes' });
  expect(ws.got.find((m) => m.t === 'fixes')).toEqual({ t: 'fixes', list: [fix] });
  expect(ws.got[0]).toMatchObject({ t: 'welcome', chat: [{ x: 'yarın devam' }], vehicles: [{ id: 'p1', p: [5, 0, 0, 0] }] });
});

it('passes on new clothes only as often as others can sew them', async () => {
  const room = await open();
  const [a, b] = [socket(), socket()];
  hello(room, a, 'Ali');
  hello(room, b, 'Can');
  const codes = [0, 1, 2, 3].map((i) => encode(PRESETS[i]!.look));
  // Four a second for a minute, never the same twice.
  for (let i = 0; i < 240; i++) {
    say(room, a, { t: 'look', x: codes[i % 4]! });
    await vi.advanceTimersByTimeAsync(250);
  }
  const n = b.got.filter((m) => m.t === 'look').length;
  expect(n).toBeGreaterThan(8);
  expect(n).toBeLessThanOrEqual(15);
});
