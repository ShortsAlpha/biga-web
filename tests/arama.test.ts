import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { WorldData } from '@shared/world';
import { labelsOf, squareAt } from '../client/src/ui/names';
import { PLACES, VIEWS, foundPlace } from '../client/src/ui/places';
import { find, indexOf, openIndex, packIndex, slips } from '../client/src/ui/search';
import { solids } from './sokak';

const json = readFileSync(new URL('../client/public/world/world.json', import.meta.url), 'utf8');
const town0 = JSON.parse(json) as WorldData;
const index = indexOf(town0);
const first = (q: string) => find(index, q)[0]?.name;

describe('looking for one’s street or shop', () => {
  it.each([
    // Without Turkish letters, in capitals, with the wrong i.
    ['kibris sehitleri', 'Kıbrıs Şehitleri Caddesi'], ['KIBRIS ŞEHİTLERİ CADDESİ', 'Kıbrıs Şehitleri Caddesi'], ['ISTIKLAL', 'İstiklal'], ['ISTIKLAL CAD', 'İstiklal Caddesi'], ['cinarli', 'Çınarlı Sokak'], ['ıhlamur', 'Ihlamur Sokak'], ['İHLAMUR', 'Ihlamur Sokak'],
    // Slips of the finger.
    ['istikal caddesi', 'İstiklal Caddesi'], ['itsiklal caddesi', 'İstiklal Caddesi'], ['kasplar sokak', 'Kasaplar Sokak'], ['kıbrs şehitleri', 'Kıbrıs Şehitleri Caddesi'], ['mumcluar', 'Mumcular Caddesi'], ['barış manco', 'Barış Manço Caddesi'],
    ['uzunkışk', 'Uzunkışık Sokak'], ['shrintepe', 'Şirintepe'],
    // Street or avenue, long or short, in one word, with the number of a house.
    ['kasaplar caddesi', 'Kasaplar Sokak'], ['kasaplarsokak', 'Kasaplar Sokak'], ['312 sk', '312. Sokak'], ['312.sokak', '312. Sokak'], ['istiklal cad no:45', 'İstiklal Caddesi'], ['mumcular cd. 12', 'Mumcular Caddesi'], ['şht kanibey', 'Şehit Kanibey Sokak'],
    ['dr muammer kuralay', 'Doktor Muammer Kuralay Sokak'],
    // As people call it.
    ['garaj', 'Otogar'], ['sirintepe mahallesi', 'Şirintepe'], ['a 101', 'A101'], ['adliye', 'Biga Adalet Sarayı'],
  ])('%s', (q, name) => expect(first(q)).toBe(name));

  // The most requested square had only its taxi stand; the bridge was not to be found at all.
  it.each([
    ['tekel', 'Tekel Meydanı'], ['tekel meydani', 'Tekel Meydanı'], ['TEKEL MEYDANI', 'Tekel Meydanı'], ['tekel meydan', 'Tekel Meydanı'], ['tekelmeydani', 'Tekel Meydanı'], ['tekel mey', 'Tekel Meydanı'], ['tekl meydani', 'Tekel Meydanı'],
    ['ust gecit', 'Üst Geçit'], ['üstgeçit', 'Üst Geçit'], ['üst geçit', 'Üst Geçit'], ['yaya köprüsü', 'Üst Geçit'], ['yaya koprusu', 'Üst Geçit'], ['kemerli köprü', 'Üst Geçit'],
    ['dumlupinar', 'Dumlupınar Ortaokulu'], ['dumlupınar ortaokulu', 'Dumlupınar Ortaokulu'], ['hamdibey meydani', 'Hamdibey Meydanı'], ['hamdibey meydan', 'Hamdibey Meydanı'], ['hamdibey', 'Hamdibey'], ['tekel taksi', 'Tekel Meydan Taksi'],
  ])('a place everybody knows: %s', (q, name) => expect(first(q)).toBe(name));
  it('finds a school for whoever types only that', () => {
    expect(find(index, 'okul').map((f) => f.name)).toContain('Dumlupınar Ortaokulu');
    expect(find(index, 'ortaokul').map((f) => f.name)).toContain('Dumlupınar Ortaokulu');
  });
  it('shows what everybody knows once, in the search and on the map', () => {
    for (const n of ['Tekel Meydanı', 'Hamdibey Meydanı', 'Üst Geçit', 'Dumlupınar Ortaokulu', 'Adapark']) {
      expect(find(index, n, 20).filter((f) => f.name === n), n).toHaveLength(1);
      expect(labelsOf(town0).filter((l) => l.text === n).length, n).toBe(1);
    }
  });
  it('a place that is still to come appears with the map that has it', () => {
    const later = structuredClone(town0);
    later.places = later.places.filter((p) => p.name !== 'Çiçeklidede Meydanı' && p.name !== 'Adapark Sosyal Tesisi');
    later.buildings.forEach((b) => b.name === 'Adapark Sosyal Tesisi' && delete b.name);
    const before = structuredClone(later);
    later.places.push({ name: 'Çiçeklidede Meydanı', cat: 'anit', x: -152, z: 698, conf: 1 } as (typeof later.places)[number]);
    later.buildings[0]!.name = 'Adapark Sosyal Tesisi';
    const [a, b] = [indexOf(before), indexOf(later)];
    expect(find(a, 'çiçeklidede meydanı').some((f) => f.name === 'Çiçeklidede Meydanı')).toBe(false);
    for (const q of ['ciceklidede meydani', 'çiçeklidede meydan']) expect(find(b, q)[0]).toMatchObject({ name: 'Çiçeklidede Meydanı', sub: 'Bilinen yer' });
    expect(find(b, 'ciceklidede meydani', 20).filter((f) => f.name === 'Çiçeklidede Meydanı')).toHaveLength(1);
    // Until then the park is only a point on the map; afterwards one stands before its gate.
    const [p, q] = [find(a, 'adapark')[0]!, find(b, 'adapark')[0]!];
    expect([p.name, q.name]).toEqual(['Adapark', 'Adapark']);
    expect(foundPlace(p, before)).toEqual({ x: p.x, z: p.z, name: 'Adapark' });
    expect(foundPlace(q, later)).toMatchObject({ x: -295.6, z: -798.4, yaw: -1.05 });
  });
  it('never takes one numbered street for another', () => {
    expect(find(index, '312').every((f) => f.name.includes('312'))).toBe(true);
    expect(find(index, '999. sokak').some((f) => /^\d/.test(f.name))).toBe(false);
  });
  it('finds shops by what they sell', () => expect(find(index, 'kuaför').length).toBeGreaterThan(5));
  it('tells shops with the same name apart', () => {
    const all = find(index, 'a101').filter((f) => f.name === 'A101');
    expect(all.length).toBeGreaterThan(3);
    expect(new Set(all.map((f) => f.sub)).size).toBeGreaterThan(all.length / 2);
  });
  it('shows a shop once for each street', () => {
    for (const q of ['garanser', 'a101', 'vodafone', 'bim', 'imaj']) {
      const all = find(index, q, 20).map((f) => f.name + '|' + f.sub);
      expect(new Set(all).size, all.join('; ')).toBe(all.length);
    }
  });
  it('sends nobody to a shop that has no front', () => expect(find(index, 'Napoli Pizza').some((f) => f.name === 'Napoli Pizza')).toBe(false));
  it('knows the çarşı and the square before the Kaymakamlık apart', () => {
    const [a, b] = [find(index, 'çarşı')[0]!, find(index, 'hükümet meydanı')[0]!];
    expect([a.name, b.name]).toEqual(['Çarşı', 'Hükümet Meydanı']);
    expect(foundPlace(a)).toMatchObject({ x: PLACES[0]!.x, z: PLACES[0]!.z, name: 'Çarşı' });
    expect(foundPlace(b).x).toBeLessThan(-150);
    expect(find(index, 'cumhuriyet meydanı')[0]!.name).toBe('Hükümet Meydanı');
    expect(find(index, 'hükümet meydanı').filter((f) => f.name === 'Hükümet Meydanı')).toHaveLength(1);
  });
  it('the sign on a square bears the name of the square', () => {
    const h = PLACES.find((p) => p.id === 'hukumet')!;
    expect(squareAt(town0, h.x, h.z)).toBe('Hükümet Meydanı');
    expect(squareAt(town0, -166, -121)).toBeNull();
    expect(squareAt(town0, PLACES[0]!.x, PLACES[0]!.z)).toBeNull();
  });
  it('shows a place once', () => expect(find(index, 'köy otobüsleri').filter((f) => f.name === 'Köy Otobüsleri')).toHaveLength(1));
  it('puts signs without a name last', () => expect(find(index, 'market')[0]!.name).not.toBe('MARKET'));
  it('says nothing rather than nonsense', () => {
    for (const q of ['', ' ', 'x', 'qqqqqq', '....', 'zxcvbnm']) expect(find(index, q)).toEqual([]);
  });
  it('answers between two keystrokes', () => {
    // Time of this process, not of the clock: the computer may be busy with other things.
    const from = process.cpuUsage();
    for (let i = 0; i < 20; i++) find(index, `itsiklal cadesi${i % 2 ? 'x' : ''}`);
    const { user, system } = process.cpuUsage(from);
    expect((user + system) / 1000 / 20).toBeLessThan(40);
  });
  it('is the same from its own small file', () => {
    const text = packIndex(json);
    const small = openIndex(text);
    expect(small).toHaveLength(index.length);
    for (const q of ['istiklal', 'garaj', 'a101', 'kasplar']) expect(find(small, q).map((f) => f.name)).toEqual(find(index, q).map((f) => f.name));
    expect(text.length).toBeLessThan(220_000);
  });
});

describe('the places one can begin at', () => {
  const S = solids();
  /** Clear of everything solid, and not on the carriageway. */
  const good = (x: number, z: number) => !S.ground.collide(x, z, 0.45, S.ground.groundAt(x, z) + 0.1).hit && S.surface.near(x, z).c > 0.1;
  it.each(PLACES.filter((p) => ['tekel', 'hamdibey'].includes(p.id)).map((p) => [p.name, p] as const))('%s: on free pavement, with the square in sight', (_, p) => {
    expect(good(p.x, p.z)).toBe(true);
    // From behind the player, where the camera is, to eight metres before him nothing is in the way.
    const [dx, dz] = [-Math.sin(p.yaw!), -Math.cos(p.yaw!)];
    for (let m = -2.5; m < 8; m += 0.25) expect(S.ground.collide(p.x + dx * m, p.z + dz * m, 0.2, S.ground.groundAt(p.x + dx * m, p.z + dz * m) + 0.6).hit, `${m} m`).toBe(false);
  });
  it('the good spots for what one has found are free as well', () => {
    for (const v of VIEWS) if (!v.needs || indexOf(town0).some((e) => e.name === v.needs)) expect(good(v.x, v.z), v.name).toBe(true);
  });
  it('fit on a phone: four rows of three, with the last place and the lucky draw', () => expect(PLACES.length + 2).toBeLessThanOrEqual(12));
});

describe('slips', () => {
  it.each([['istik', 'istiklal', 0], ['itsik', 'istiklal', 1], ['istklal', 'istiklal', 1], ['kasapplar', 'kasaplar', 1], ['kesap', 'kasaplar', 1]])('%s, %s', (a, b, n) => expect(slips(a, b, 2)).toBe(n));
  it('gives up early', () => expect(slips('mumcular', 'istiklal', 2)).toBe(Infinity));
});

describe('where one comes down', () => {
  // A shop 10 m wide whose door looks south, at z = 0; the street is before it.
  const house = { id: 'a', name: '', p: [0, 0, 10, 0, 10, -8, 0, -8], h: 7, front: [0], shops: [{ edge: 0, t0: 0, t1: 1, place: 0 }] };
  const town = (ring: number[]) => ({ places: [{ name: 'Fırın', cat: 'firin', x: 5, z: -1, conf: 1 }], buildings: [{ ...structuredClone(house), p: ring }] }) as unknown as WorldData;
  const f = { name: 'Fırın', sub: 'Fırın', x: 5, z: -1 };
  /** Nothing gets through a wall across the street at this z. */
  const space = (wall: number) => ({ groundAt: () => 0, clearance: (a: { z: number }, b: { z: number }) => (b.z > wall && a.z < wall ? (wall - a.z) / (b.z - a.z) : 1) });
  it.each([['one way round', house.p], ['the other way round', [0, -8, 10, -8, 10, 0, 0, 0]]])('before the shop, looking at it, whichever way the walls are written: %s', (_, ring) => {
    const d = town(ring);
    if (ring !== house.p) d.buildings[0]!.shops![0]!.edge = 2;
    const p = foundPlace(f, d, space(Infinity));
    expect(p.x).toBeCloseTo(5);
    expect(p.z).toBeGreaterThan(6);
    // yaw 0 looks north, to the shop.
    expect(Math.abs(p.yaw!)).toBeLessThan(0.01);
  });
  it('on this side of the houses opposite', () => {
    const p = foundPlace(f, town(house.p), space(9));
    expect(p.z).toBeLessThan(6);
    expect(p.z).toBeGreaterThan(3);
  });
  it('a street is only a place', () => expect(foundPlace({ name: 'Kasaplar Sokak', sub: 'Sokak', x: 1, z: 2 }, town(house.p), space(9))).toEqual({ x: 1, z: 2, name: 'Kasaplar Sokak' }));
});
