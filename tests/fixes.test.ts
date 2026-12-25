import { describe, expect, it } from 'vitest';
import { FIX_TEXT_MAX, MSG_MAX, parseClient, type Fix, type FixDraft } from '@shared/protocol';
import { exportFixes } from '@shared/fixes';
import type { Building, WorldData } from '@shared/world';
import { pick, shopsOf } from '../client/src/ui/pick';
import { fold, search } from '../client/src/ui/search';

const draft: FixDraft = {
  id: 'a1b2c3d4e5f6', b: 'w1323974805', k: 'kat', at: [10, 3, -20], p: [4, 0.2, -30, 1.2, -0.1], e: 2, t: 0.4, v: '4', s: '', x: 'Çatı katı da var',
  now: { f: 6, h: 18.2, kind: 'apt', look: 'plaster', wc: '#efe5cc', roof: 'hip', rc: '#a4583c', name: '', signs: 'Eczane Şifa, Diş Hekimi@1' },
};
const sent = (d: unknown) => parseClient(JSON.stringify({ t: 'fix', d }));

describe('a note about a building', () => {
  it('arrives as it was written', () => expect(sent(draft)).toEqual({ t: 'fix', d: draft }));
  it('loses strange fields, control characters and what is too long', () => {
    const m = sent({ ...draft, x: `a\u0000\u202eb${'ş'.repeat(400)}`, bad: 1, now: { ...draft.now, extra: 'x' } });
    expect(m).not.toBeNull();
    const d = (m as { d: FixDraft }).d;
    expect([...d.x]).toHaveLength(FIX_TEXT_MAX);
    expect(d.x.startsWith('a b')).toBe(true);
    expect(d).not.toHaveProperty('bad');
    expect(d.now).not.toHaveProperty('extra');
  });
  it('has no building data when it is about a spot', () => expect((sent({ ...draft, b: '', k: 'agac', e: -1 }) as { d: FixDraft }).d.now).toBeNull());
  it.each([
    ['no id', { id: '' }], ['a path as id', { id: '../../../etc' }], ['a strange building', { b: '<b>' }], ['an unknown kind', { k: 'boya' }], ['a place outside', { at: [1e9, 0, 0] }],
    ['a short place', { at: [1, 2] }], ['no direction', { p: [1, 2, 3] }], ['half a side', { e: 1.5 }], ['nothing said', { k: 'diger', x: ' ' }],
  ])('is refused with %s', (_, bad) => expect(sent({ ...draft, ...bad })).toBeNull());
  it('is refused when the whole message is too long', () => expect(parseClient(JSON.stringify({ t: 'fix', d: { ...draft, x: 'a'.repeat(MSG_MAX) } }))).toBeNull());
  it('needs a proper id to be deleted', () => {
    expect(parseClient('{"t":"fixdel","id":"a1b2c3d4e5f6"}')).toEqual({ t: 'fixdel', id: 'a1b2c3d4e5f6' });
    expect(parseClient('{"t":"fixdel","id":7}')).toBeNull();
  });
  it('is written out for bina.mjs', () => {
    const f: Fix = { ...draft, n: 'Deniz', c: Date.UTC(2026, 11, 25, 15) };
    const out = exportFixes([f, { ...f, id: 'x'.repeat(9), b: '', now: null }], 0) as { adet: number; duzeltmeler: Record<string, unknown>[] };
    expect(out.adet).toBe(2);
    expect(out.duzeltmeler[0]).toMatchObject({ konu: 'kat', bina: 'w1323974805', dogrusu: '4', komut: 'node tools/bina.mjs w1323974805', kenar: 2, simdiki: { kat: 6 }, zaman: '2026-12-25T15:00:00.000Z' });
    expect(out.duzeltmeler[1]).toMatchObject({ bina: null, komut: 'node tools/bina.mjs 10 -20', simdiki: null });
  });
});

describe('the line of sight', () => {
  const box = (id: string, x: number, z: number, h: number): Building => ({ id, p: [x, z, x + 10, z, x + 10, z + 8, x, z + 8], f: 2, h, kind: 'shop', roof: 'flat', rc: '#888888', wc: '#eeeeee', zone: 'carsi', front: [2], shops: [{ edge: 2, t0: 0, t1: 0.5, place: 0 }, { edge: 2, t0: 0.5, t1: 1, place: 1 }] });
  const data = { buildings: [box('w1', -5, -20, 6), box('w2', -5, -40, 20)], places: [{ name: 'Fırın', cat: 'firin' }, { name: 'Kasap', cat: 'kasap' }] } as unknown as WorldData;
  const land = { data, groundAt: () => 0 };
  const eye = { x: 0, y: 1.7, z: 0 };
  const to = (x: number, y: number, z: number) => {
    const l = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
    return { x: (x - eye.x) / l, y: (y - eye.y) / l, z: (z - eye.z) / l };
  };
  it('meets the nearest wall and knows the shop there', () => {
    const h = pick(land, eye, to(2, 1.7, -12))!;
    expect(h.b?.id).toBe('w1');
    expect(h.e).toBe(2);
    expect(h.z).toBeCloseTo(-12);
    expect(shopsOf(h.b!, data, h).looked?.name).toBe('Fırın');
    const left = pick(land, eye, to(-3, 1.7, -12))!;
    expect(shopsOf(left.b!, data, left).looked?.name).toBe('Kasap');
  });
  it('passes over a low roof to the building behind', () => expect(pick(land, eye, to(0, 17, -32))?.b?.id).toBe('w2'));
  it('finds the ground, and nothing in the sky', () => {
    const h = pick(land, eye, to(0, 0, -6))!;
    expect(h.b).toBeNull();
    expect(h.z).toBeCloseTo(-6, 1);
    expect(pick(land, eye, to(0, 50, -20))).toBeNull();
  });
});

describe('the search', () => {
  const town = { roads: [{ name: 'İstiklal Caddesi', p: [0, 0, 10, 0] }, { name: 'Şirintepe Sokağı', p: [5, 5, 6, 6] }], areas: [], buildings: [], places: [{ name: 'Çağdaş Kırtasiye', cat: 'kirtasiye', x: 1, z: 2, conf: 0.9 }, { name: 'Işık Optik', cat: 'optik', x: 3, z: 4, conf: 0.5 }] } as unknown as WorldData;
  it.each([['istiklal', 'İstiklal Caddesi'], ['ISTIKLAL', 'İstiklal Caddesi'], ['SIRIN', 'Şirintepe Sokağı'], ['cagdas kirt', 'Çağdaş Kırtasiye'], ['ışik', 'Işık Optik'], ['IŞIK', 'Işık Optik']])('finds %s', (q, name) => expect(search(town, q)[0]?.name).toBe(name));
  it('waits for two letters', () => expect(search(town, 'i')).toEqual([]));
  it('folds every Turkish letter', () => expect(fold('ĞÜŞİÖÇ ığüşöç')).toBe('gusioc igusoc'));
});
