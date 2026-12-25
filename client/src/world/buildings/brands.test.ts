import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { WorldData } from '@shared/world';
import { brandColours, brandOf, BRANDS, dealer } from './brands';
import { hasGlyphs } from './text';

const low = (s: string) => s.toLocaleLowerCase('tr-TR'), name = (s: string) => brandOf(low(s))?.name;
describe('markalar', () => {
  it('adı tanır, benzer yerel adı karıştırmaz', () => {
    for (const [a, b] of [['A101', 'A101'], ['BİM', 'BİM'], ['ŞOK', 'ŞOK'], ['Ziraat Bankası', 'Ziraat Bankası'], ['Arçelik-Beko', 'arçelik'], ['Shell', 'Shell'], ['Türk Telekom Uzman İletişim', 'Türk Telekom'], ["Domino's", "Domino's"]] as const) expect(name(a)).toBe(b);
    for (const a of ['Arslan Ziraat', 'Biga Ziraat Odası', 'Plaza Telekom', 'Doğtaş Lokali', 'Huzur Çay Evi', 'Biga Taş Mahal', 'Şokoladem', 'MAĞAZA', 'Öz Karaca Mobilya']) expect(name(a)).toBeUndefined();
  });
  it('bayi adı ve renk çeşidi', () => {
    const v = brandOf('vodafone')!; expect(dealer(v, 'Vodafone Coşkun İletişim')).toBe('Coşkun İletişim'); expect(dealer(v, 'Vodafone')).toBeUndefined(); for (const a of ['Türkiye İş Bankası', 'Garanti BBVA', 'Kuveyt Türk', 'CarrefourSA', 'Ziraat Bankası', 'Yapı Kredi']) expect(dealer(brandOf(low(a))!, a), a).toBeUndefined();
    expect(brandColours(brandOf('turkcell')!, '#f4f3ef')[0]).toEqual([255, 255, 255]); expect(brandColours(v, '#4b2f20')[0]).toEqual([230, 0, 0]); for (const b of BRANDS) expect(hasGlyphs(b.name), b.name).toBe(true);
  });
  const world = fileURLToPath(new URL('../../../public/world/world.json', import.meta.url));
  it.skipIf(!existsSync(world))('gerçek veri', () => {
    const P = (JSON.parse(readFileSync(world, 'utf8')) as WorldData).places, hit = new Map<string, string[]>(); for (const p of P) { const b = brandOf(low(p.name), p.brand && p.cat !== 'cayevi' ? low(p.brand) : ''); if (b) hit.set(b.name, [...(hit.get(b.name) ?? []), p.name]); }
    console.log([...hit].map(([k, v]) => `${k} ${v.length}: ${[...new Set(v)].join(', ')}`).join('\n')); expect(hit.get('A101')!.length).toBeGreaterThan(5);
  });
});
