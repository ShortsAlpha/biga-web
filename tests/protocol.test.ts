import { describe, expect, it } from 'vitest';
import { Bucket, CHAT_MAX, NAME_MAX, askedFor, cleanText, parseClient } from '@shared/protocol';

const parse = (m: unknown) => parseClient(JSON.stringify(m));
const hello = { t: 'hello', v: 1, code: 'x', name: 'Şule', color: '#aabbcc', woman: true, sid: 'abcdefgh-1', b: 'dev' };
const d = [1, 2, 3, 0, 0, 0, 10, -4, 0.2];

describe('parseClient', () => {
  it('accepts every kind of message', () => {
    expect(parse(hello)).toEqual(hello);
    expect(parse({ t: 's', k: 1, p: [1, 2, 3, 0.5], a: 1, v: [1, 0] })).toEqual({ t: 's', k: 1, p: [1, 2, 3, 0.5], a: 1, v: [1, 0] });
    expect(parse({ t: 'd', k: 1, d, f: 5, tp: 1 })).toEqual({ t: 'd', k: 1, d, f: 5, tp: 1 });
    expect(parse({ t: 'in', id: 'p12', seat: 'surucu', kind: 'sedan', color: '#ffffff', p: [0, 0, 0, 0] })?.t).toBe('in');
    expect(parse({ t: 'out', p: [0, 0, 0, 0] })?.t).toBe('out');
    expect(parse({ t: 'chat', x: '  selam   millet ' })).toEqual({ t: 'chat', x: 'selam millet' });
    expect(parse({ t: 'away', on: true })).toEqual({ t: 'away', on: true });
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
