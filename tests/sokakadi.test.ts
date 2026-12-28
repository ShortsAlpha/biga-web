import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import type { WorldData } from '@shared/world';
import { streetAt } from '../client/src/ui/sokak';
import { streetKey, streetName } from '../worker/sokakadi';

describe('the name of a street', () => {
  it.each([
    ['gül sk.', 'Gül Sokak'], ['GÜL SOKAĞI', 'Gül Sokak'], ['Gül', 'Gül Sokak'], ['istiklal cad.', 'İstiklal Caddesi'], ['IŞIK SOK', 'Işık Sokak'], ['451 sokak', '451. Sokak'], ['451.sokak', '451. Sokak'], ['451', '451. Sokak'],
    ['şehit eyüp atan cd', 'Şehit Eyüp Atan Caddesi'], ['Ş. Eyüp Atan Sk', 'Ş. Eyüp Atan Sokak'], ['Hacı-Bayram sokağı', 'Hacı-Bayram Sokak'], ['Belediye Sokak', 'Belediye Sokak'], ['mal pazarı sok', 'Mal Pazarı Sokak'], ['Gül <b>', 'Gül B Sokak'],
  ])('%s is written %s', (raw, name) => expect(streetName(raw)).toBe(name));
  it.each(['', '.', 'sokak', 'Orospu Sokak', 'o.r.o.s.p.u sk', '0532 123 45 67', '😀'])('%s is none', (raw) => expect(streetName(raw)).toBe(''));
  it('is the same however it is written', () => {
    expect(new Set(['Gül Sk.', 'gul sokak', 'GÜL SOKAĞI', 'gül'].map((n) => streetKey(streetName(n)))).size).toBe(1);
    expect(streetKey(streetName('Gül Cd'))).not.toBe(streetKey(streetName('Gül Sk')));
  });
});

describe('the street somebody means', () => {
  const road = (id: string, p: number[], name?: string, cls = 'residential') => ({ id, p, w: 6, cls, ...(name ? { name } : {}) });
  const d = { roads: [road('w1', [0, 0, 50, 0]), road('w1.1', [50, 0, 100, 0]), road('w2', [0, 30, 50, 30], 'Gül Sokak'), road('w2.1', [50, 30, 100, 30]), road('w3', [0, 3, 100, 3], undefined, 'footway')] } as unknown as WorldData;
  it('is the whole way if its pieces go by one name, otherwise the piece', () => {
    expect(streetAt(d, 60, 1)).toMatchObject({ id: 'w1', name: '', x: 60, z: 0 });
    expect(streetAt(d, 20, 28)).toMatchObject({ id: 'w2', name: 'Gül Sokak' });
    expect(streetAt(d, 70, 28)).toMatchObject({ id: 'w2.1', name: '' });
    expect(streetAt(d, 500, 500)).toBeNull();
  });
  it('has an id that tools/build.mjs finds again, for every street of the town', () => {
    const file = 'client/public/world/world.json';
    if (!existsSync(file)) return;
    const { roads } = JSON.parse(readFileSync(file, 'utf8')) as WorldData;
    for (const r of roads) expect(r.id).toMatch(/^(w\d{1,12}(b\d{1,6})?(\.\d{1,4})?|donus\d{1,4})$/);
  });
});
