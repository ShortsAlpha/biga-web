import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { Bucket, CHAT_MAX, EDGE, NAME_MAX, askedFor, cleanText, parseClient } from '@shared/protocol';

const parse = (m: unknown) => parseClient(JSON.stringify(m));
const hello = { t: 'hello', v: 1, name: 'Şule', color: '#aabbcc', woman: true, sid: 'abcdefgh-1', b: 'dev' };
const d = [1, 2, 3, 0, 0, 0, 10, -4, 0.2];

it('EDGE lies around the whole town, but not far beyond', () => {
  const file = 'client/public/world/world.json';
  if (!existsSync(file)) return;
  const b = (JSON.parse(readFileSync(file, 'utf8')) as { meta: { bounds: { minX: number; maxX: number; minZ: number; maxZ: number } } }).meta.bounds;
  for (const d of [b.minX - EDGE.minX, EDGE.maxX - b.maxX, b.minZ - EDGE.minZ, EDGE.maxZ - b.maxZ]) {
    expect(d).toBeGreaterThan(50);
    expect(d).toBeLessThan(600);
  }
});

it('the page leaves an open line before it sends anything, except at home', () => {
  const script = /<script>([\s\S]*?)<\/script>/.exec(readFileSync('client/index.html', 'utf8'))![1]!;
  const visit = (href: string) => {
    let to = '';
    const { protocol, hostname } = new URL(href);
    new Function('location', script)({ protocol, hostname, href, replace: (x: string) => (to = x) });
    return to;
  };
  expect(visit('http://biga.example.com/?a=1#davet=x')).toBe('https://biga.example.com/?a=1#davet=x');
  for (const same of ['https://biga.example.com/', 'http://localhost:5190/', 'http://127.0.0.1:5190/?solo=1', 'http://[::1]:5190/']) expect(visit(same)).toBe('');
});

it('the page is loaded once more when its script is missing, then it says so', () => {
  const script = [...readFileSync('client/index.html', 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)][1]![1]!;
  const kept = new Map<string, string>();
  const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
  /** One loading of the page; says how often it asks for another, and what the plain page is told (client/public/kapi.js). */
  const at = 'https://biga.example.com';
  const game = { tagName: 'SCRIPT', type: 'module', src: `${at}/assets/index-AbCd1234.js` };
  const door = { tagName: 'SCRIPT', type: '', src: `${at}/kapi.js` };
  const visit = (what: 'error' | 'load', target: object = game, sessionStorage: object = store, window: object | null = null) => {
    const on: Record<string, (e: object) => void> = {};
    const said: string[] = [];
    let again = 0;
    new Function('addEventListener', 'sessionStorage', 'location', 'setTimeout', 'window', script)(
      (k: string, f: (e: object) => void, early: boolean) => early && (on[k] = f), sessionStorage, { origin: at, reload: () => again++ }, (f: () => void) => f(), window ?? { kapi: (why: string) => said.push(why) });
    on[what]!({ target });
    return [again, ...said];
  };
  expect(visit('error', { tagName: 'IMG', src: `${at}/kapi-1.webp` })).toEqual([0]);
  // What others put into the page and blockers stop: neither another loading nor the plain page, however often, and no note either.
  const foreign = ['https://static.cloudflareinsights.com/beacon.min.js/v8c78df7c7c0f484497ecbca7046644da', `${at}/cdn-cgi/challenge-platform/scripts/jsd/main.js`, 'chrome-extension://abc/x.js', `${at}.evil.example/x.js`, ''];
  for (const src of foreign) for (const type of ['module', '']) expect([visit('error', { ...game, type, src }), visit('error', { ...game, type, src })], src).toEqual([[0], [0]]);
  expect(kept.size).toBe(0);
  // Once more by itself; after that a plain page with a button.
  expect([visit('error'), visit('error'), visit('error')]).toEqual([[1], [0, 'dosya'], [0, 'dosya']]);
  // The small script before the game always comes; it must not wipe out the note, or the page would be loaded for ever.
  expect(visit('load', door)).toEqual([0]);
  // Nor may a foreign one that did come.
  expect(visit('load', { ...game, src: foreign[0]! })).toEqual([0]);
  expect(visit('error')).toEqual([0, 'dosya']);
  // When that small script is what is missing, there is nobody to tell.
  expect(visit('error', door, store, {})).toEqual([0]);
  expect(visit('error', undefined, store, {})).toEqual([0]);
  // It came after all: the next update may do it again.
  expect(visit('load')).toEqual([0]);
  expect([visit('error'), visit('error')]).toEqual([[1], [0, 'dosya']]);
  const shut = { getItem() { throw new Error('zu'); } };
  expect(visit('error', undefined, shut)).toEqual([0]);
});

describe('parseClient', () => {
  it('accepts every kind of message', () => {
    expect(parse(hello)).toEqual(hello);
    expect(parse({ t: 's', k: 1, p: [1, 2, 3, 0.5], a: 1, v: [1, 0] })).toEqual({ t: 's', k: 1, p: [1, 2, 3, 0.5], a: 1, v: [1, 0] });
    expect(parse({ t: 'd', k: 1, d, f: 5, tp: 1 })).toEqual({ t: 'd', k: 1, d, f: 5, tp: 1 });
    expect(parse({ t: 'in', id: 'p12', seat: 'surucu', kind: 'sedan', color: '#ffffff', p: [0, 0, 0, 0] })?.t).toBe('in');
    expect(parse({ t: 'out', p: [0, 0, 0, 0] })?.t).toBe('out');
    expect(parse({ t: 'chat', x: '  selam   millet ' })).toEqual({ t: 'chat', x: 'selam millet' });
    expect(parse({ t: 'away', on: true })).toEqual({ t: 'away', on: true });
    expect(parse({ t: 'q', k: 5, l: [[12, 3.25, 0, -290]] })).toEqual({ t: 'q', k: 5, l: [[12, 3.25, 0, -290]] });
    // The speed of a car that drives faster than its timetable (flow.ts `share`): four numbers as ever, 99 per cent to an older release.
    expect(parse({ t: 'q', k: 5, l: [[23, 53.38, 99.053, 0]] })).toEqual({ t: 'q', k: 5, l: [[23, 53.38, 99.053, 0]] });
    expect(parse({ t: 'q', k: 5, l: Array(25).fill([1, 1, 1, 1]) })).toBeNull();
    expect(parse({ t: 'q', k: 5, l: [[1.5, 1, 1, 1]] })).toBeNull();
    expect(parse({ t: 'hour', h: 21.5 })).toEqual({ t: 'hour', h: 21.5 });
    expect(parse({ t: 'hour', h: null })).toEqual({ t: 'hour', h: null });
    expect(parse({ t: 'hour', h: 24 })).toBeNull();
    expect(parse({ t: 'ping', c: 5 })).toEqual({ t: 'ping', c: 5 });
  });

  it('drops unknown fields', () => {
    expect(parse({ t: 'away', on: true, admin: 1 })).toEqual({ t: 'away', on: true });
  });

  it.each([
    ['not JSON', '{'], ['an array', '[]'], ['null', 'null'], ['a number', '3'], ['a binary message', new ArrayBuffer(4)],
    ['an unknown type', '{"t":"x"}'], ['too long', JSON.stringify({ t: 'chat', x: 'a'.repeat(2000) })],
  ])('refuses %s', (_, raw) => expect(parseClient(raw)).toBeNull());

  it.each([
    ['NaN as null', { t: 's', k: 1, p: [null, 0, 0, 0], a: 0, v: [0, 0] }], ['a place outside the world', { t: 's', k: 1, p: [99999, 0, 0, 0], a: 0, v: [0, 0] }],
    ['too few numbers', { t: 's', k: 1, p: [0, 0, 0], a: 0, v: [0, 0] }], ['an unknown animation', { t: 's', k: 1, p: [0, 0, 0, 0], a: 9, v: [0, 0] }],
    ['a walker without speed', { t: 's', k: 1, p: [0, 0, 0, 0], a: 0 }], ['a greeting without build', { ...hello, b: undefined }], ['a car that is too fast', { t: 'd', k: 1, d: [1, 2, 3, 0, 0, 0, 200, 0, 0], f: 0 }], ['broken flags', { t: 'd', k: 1, d, f: 1.5 }],
    ['a strange vehicle', { t: 'in', id: '__proto__', seat: 'surucu', kind: 'sedan', color: '#ffffff', p: [0, 0, 0, 0] }],
    ['a strange colour', { ...hello, color: 'red;}' }], ['an empty name', { ...hello, name: ' \u200b ' }], ['empty chat', { t: 'chat', x: '\n' }],
  ])('refuses %s', (_, m) => expect(parse(m)).toBeNull());

  it('still knows which car a broken request was about', () => {
    expect(askedFor('{"t":"in","id":"p1234567"}')).toBe('p1234567');
    expect(askedFor('{"t":"chat","id":"p1"}')).toBeNull();
    expect(askedFor('null')).toBeNull();
    expect(askedFor('{')).toBeNull();
  });

  it('cuts names and chat by character and cleans them', () => {
    expect([...cleanText('😀'.repeat(50), NAME_MAX)]).toHaveLength(NAME_MAX);
    expect(cleanText('İğdır\u202e\u0000 Çağ', 20)).toBe('İğdır Çağ');
    // Nothing but signs without a shape is no name; between letters they are a space.
    for (const c of ['\u2800', '\u115f', '\u1160', '\uffa0', '\u3164']) {
      expect(cleanText(c.repeat(3), NAME_MAX)).toBe('');
      expect(cleanText(`Ali${c}`, NAME_MAX)).toBe('Ali');
      expect(parse({ ...hello, name: c })).toBeNull();
    }
    expect((parse({ t: 'chat', x: 'ş'.repeat(500) }) as { x: string }).x).toHaveLength(CHAT_MAX);
  });
});

it('Bucket allows a burst and then its rate', () => {
  const b = new Bucket(10, 5);
  const count = (from: number, to: number, step: number) => {
    let n = 0;
    for (let t = from; t < to; t += step) if (b.take(t)) n++;
    return n;
  };
  expect(count(1000, 1001, 0.05)).toBe(5);
  expect(count(2000, 4000, 5)).toBeGreaterThanOrEqual(23);
  expect(count(5000, 7000, 5)).toBeLessThanOrEqual(26);
});
