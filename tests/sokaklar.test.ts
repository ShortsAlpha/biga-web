import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { WorldData } from '@shared/world';
import { find, indexOf, isStreet } from '../client/src/ui/search';
import { streetAt } from '../client/src/ui/sokak';
// @ts-expect-error araç dosyası, türü yok
import { answered } from '../tools/lib/sokaknot.mjs';

const MAP = 'client/public/world/world.json';
/** Names read off Google's map and Street View, see docs/gezi/hamdibey.md. Way, a point on it, name. */
const { ad } = JSON.parse(readFileSync('tools/sokaklar.json', 'utf8')) as { ad: [string, number, number, string][] };

describe.skipIf(!existsSync(MAP))('names of the streets', () => {
  const town = JSON.parse(readFileSync(MAP, 'utf8')) as WorldData;
  const index = indexOf(town);
  const street = (q: string) => find(index, q).filter(isStreet)[0];

  it('every street of the list bears its name, on the sign and in the search', () => {
    const wrong = ad.filter(([way, x, z, name]) => !town.roads.some((r) => r.id.startsWith(way) && r.name === name && r.p.some((_, i) => i % 2 === 0 && i > 0 && near(x, z, r.p.slice(i - 2, i + 2)) < 6)));
    expect(wrong).toEqual([]);
    expect(ad.length).toBeGreaterThan(350);
    // The sign at the bottom and the question for the name of a street ask for the nearest one.
    const other = ad.filter(([, x, z, name]) => streetAt(town, x, z)?.name !== name);
    expect(other.length / ad.length, JSON.stringify(other.slice(0, 8))).toBeLessThan(0.02);
    expect([...new Set(ad.map((q) => q[3]))].filter((n) => !find(index, n).some((f) => f.name === n))).toEqual([]);
  });

  // Typed by visitors in the first night, and nothing was found.
  it.each([
    ['ayazma', 'Ayazma Caddesi'], ['ayazma caddesi', 'Ayazma Caddesi'], ['206', '206. Sokak'], ['206 sokak', '206. Sokak'], ['206. sokak', '206. Sokak'], ['206 sk', '206. Sokak'], ['215', '215. Sokak'], ['216', '216. Sokak'],
    ['615', '615. Sokak'], ['626', '626. Sokak'], ['624', '624. Sokak'], ['bademlik', 'Bademlik Caddesi'], ['halil serezli', 'Halil Serezli Sokak'], ['comlekci', 'Çömlekçi Sokak'], ['kozpinar', 'Kozpınar Caddesi'], ['225', '225. Sokak'], ['326', '326. Sokak'],
  ])('%s', (q, name) => expect(street(q)?.name).toBe(name));

  it('knows which notes about a name are answered by the map', () => {
    const note = (y: string, name: string, h = 'yeni') => ({ k: 'sokak', id: y + name, y, ad: name, h });
    const list = [note('w322513859', 'Çömlekçi So Sokak'), note('w322513868', 'Halil Serezli Sokak', 'kabul'), note('w322513856', '225. Sokak'), note('w1331433425', 'Sakarya Mahalle Eski Çan Caddesi'),
      note('w114113706', 'Erbaş Sokak', 'kabul'), note('w322513856', '22. Sokak'), note('w322513868', 'Halil Serezli Sokak', 'bitti'), { ...note('w322513868', 'Halil Serezli Sokak'), k: 'yol' }];
    expect((answered(list, town.roads) as { ad: string }[]).map((n) => n.ad)).toEqual(['Çömlekçi So Sokak', 'Halil Serezli Sokak', '225. Sokak', 'Sakarya Mahalle Eski Çan Caddesi']);
  });

  it('puts the corrected ones where they are', () => {
    const at = (x: number, z: number) => streetAt(town, x, z)?.name;
    expect([at(-583, -819), at(-704, -693), at(-560, -516), at(-740, -535)]).toEqual(['Çömlekçi Sokak', 'Halil Serezli Sokak', 'Kozpınar Caddesi', 'Kültür Sokak']);
    // Zümrüt becomes Papatya at the corner of the little park.
    expect([at(-690, -807), at(-610, -663)]).toEqual(['Papatya Sokak', 'Zümrüt Sokak']);
    // İstiklal keeps its name, whatever somebody wrote about it.
    expect(at(-9, 38)).toBe('İstiklal Caddesi');
  });
});

function near(x: number, z: number, [ax, az, bx, bz]: number[]): number {
  const [dx, dz] = [bx! - ax!, bz! - az!];
  const t = Math.min(1, Math.max(0, ((x - ax!) * dx + (z - az!) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax! - dx * t, z - az! - dz * t);
}
