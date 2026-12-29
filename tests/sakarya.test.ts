import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { find, indexOf } from '../client/src/ui/search';
import { Plan } from '../client/src/game/npc/ground';
import { share } from '../client/src/game/npc/hours';
import { arrange, type Scene } from '../client/src/game/npc/place';
import { inPoly } from '../client/src/world/geo';
import { KAVAKLIK_PIECES, KAVAKLIK_TREES, SK_CLIMB, SK_PIECES, SK_TREES } from '../client/src/world/sakarya';
import { buildLayout, STRIDE } from '../client/src/world/layout';
import { TAXIS } from '../client/src/world/places';
import { real, town, type Town } from './tarama';

/** Çan Caddesi, Çiçeklidede and Kavaklık as docs/gezi/sakarya.md describes them (client/src/world/sakarya.ts, tools/arazi-hedef.json). */
describe.skipIf(!real)('Sakarya', () => {
  let T: Town;
  beforeAll(() => { T = town(); }, 900_000);
  const h = (x: number, z: number) => T.surface.h(x, z);
  it('Çan Caddesi meydana 3 m kadar çıkar, Çiçeklidede Sokak dikçe', () => {
    const can = h(-149, 701) - h(-28, 497); expect(can).toBeGreaterThan(2.4); expect(can).toBeLessThan(4);
    const climb = h(-155, 650) - h(-164, 699); expect(climb).toBeGreaterThan(4.5); expect(climb).toBeLessThan(8);
    // no step anywhere on the way
    const [p, bad] = [SK_CLIMB.p, [] as string[]]; for (let i = 2; i < p.length; i += 2) { const [ax, az, bx, bz] = [p[i - 2]!, p[i - 1]!, p[i]!, p[i + 1]!], l = Math.hypot(bx - ax, bz - az); for (let t = 0; t + 5 < l; t += 5) { const at = (q: number) => h(ax + ((bx - ax) * q) / l, az + ((bz - az) * q) / l), g = Math.abs(at(t + 5) - at(t)) / 5; if (g > 0.21) bad.push(`${t} ${g.toFixed(2)}`); } } expect(bad).toEqual([]);
  });
  it('ölçülen noktalar tutar, çarşı ve çay yerinde', () => {
    const { yerler } = JSON.parse(readFileSync('tools/arazi-hedef.json', 'utf8')) as { yerler: { ad: string; nokta: [number, number, number, number?][] }[] };
    const off = yerler.filter((q) => q.ad.startsWith('Sakarya')).flatMap((q) => q.nokta).filter(([x, z, y, least]) => (least ? y - h(x, z) : Math.abs(y - h(x, z))) > 0.5).map(([x, z, y]) => `${x} ${z} ${y} ${h(x, z).toFixed(1)}`); expect(off).toEqual([]);
    expect(h(-30, 300)).toBeGreaterThan(27); expect(h(-30, 300)).toBeLessThan(29.5);
  });
  it('meydanın eşyası ve ağaçları yolda durmaz, taksiler cepte', () => {
    expect([...SK_PIECES, ...SK_TREES].filter(([k, x, z]) => k !== 'duba' && T.surface.near(x, z).c < 0.1).map(([k, x, z]) => `${k} ${x} ${z}`)).toEqual([]);
    const l = buildLayout(T.surface).items.sedan!, there = TAXIS.filter(([x, z]) => x > -170 && x < -150 && z > 600); expect(there.length).toBe(3);
    for (const [x, z] of there) { let hit = false; for (let i = 0; i < l.length; i += STRIDE) if (Math.hypot(l[i]! - x, l[i + 2]! - z) < 0.05) hit = true; expect(hit, `${x} ${z}`).toBe(true); }
  });
  it('arama: Kavaklık iki adıyla, fırın, taksi ve muhtarlık bulunur', () => {
    const first = (q: string) => find(indexOf(T.data), q)[0]?.name; expect(first('Kavaklık Caddesi')).toBe('Kavaklık Caddesi'); expect(first('Kavaklık Sokak')).toBe('Kavaklık Caddesi'); expect(first('kavaklık sk')).toBe('Kavaklık Caddesi');
    const oven = find(indexOf(T.data), 'çiçeklidede fırını')[0]!; expect(oven.name).toBe('Çiçeklidede Fırını'); expect(Math.hypot(oven.x + 170, oven.z - 689)).toBeLessThan(12); expect(first('7/24 taksi')).toBe('Biga 7/24 Taksi'); expect(first('sakarya muhtarlık')).toBe('Sakarya Mahallesi Muhtarlığı');
  });
  it('Kavaklık Parkı: çay bahçesi, ağaçlar ve muhtarlık parkın içinde, dik park eden arabalar yolda değil', () => {
    const park = T.data.areas.find((q) => q.name === 'Kavaklık Parkı')!; expect(park).toBeTruthy(); expect(find(indexOf(T.data), 'kavaklık parkı')[0]?.name).toBe('Kavaklık Parkı');
    expect([...KAVAKLIK_PIECES, ...KAVAKLIK_TREES].filter(([, x, z]) => T.surface.near(x, z).c < 0.1).map(([k, x, z]) => `${k} ${x} ${z}`)).toEqual([]);
    expect(KAVAKLIK_PIECES.filter(([k, x, z]) => /^cay/.test(k) && !inPoly(x, z, park.p)).length).toBe(0);
    const l = buildLayout(T.surface).items; let cars = 0; for (const k of ['sedan', 'hatch', 'suv', 'kamyonet'] as const) for (let i = 0; i < (l[k]?.length ?? 0); i += STRIDE) if (l[k]![i]! > 108 && l[k]![i]! < 146 && l[k]![i + 2]! > 580 && l[k]![i + 2]! < 634) cars++; expect(cars).toBeGreaterThan(8);
  });
  it('gerçekte olmayan dükkân ve bina kalmadı', () => {
    const near = (x: number, z: number, r: number, re: RegExp) => T.data.places.filter((p) => re.test(p.name) && Math.hypot(p.x - x, p.z - z) < r).map((p) => p.name); expect(near(-98, 874, 60, /Donanma/)).toEqual([]); expect(near(129, 521, 60, /Semih|Others/)).toEqual([]); expect(near(-242, 654, 40, /Fırını/)).toEqual([]);
    expect(T.data.buildings.filter((b) => ['w1323973145', 'w1323972161', 'w1323973795', 'w1323973814', 'md14774c96f'].includes(b.id))).toEqual([]);
  });
  it('çay bahçesinde gündüz oturanlar var, gece boş', () => {
    const scene: Scene = { people: [], things: [] }, plan = new Plan(T.data, (x, z, r, y) => T.solid.collide(x, z, r, y), (x: number, z: number, y?: number) => T.surface.groundAt(x, z, y));
    for (const _ of arrange({ data: T.data, plan, slots: [], fittings: [] }, scene)) void _;
    const tables = KAVAKLIK_PIECES.filter(([k]) => /^cay/.test(k)), guests = scene.people.filter((p) => p.sit && tables.some(([, x, z]) => Math.hypot(p.x - x, p.z - z) < 1)), here = (h: number) => guests.filter((p) => share(p.curve, h) > p.rank).length;
    expect(guests.length).toBeGreaterThan(10); expect(here(16)).toBeGreaterThan(5); expect(here(4)).toBe(0);
  }, 900_000);
});
