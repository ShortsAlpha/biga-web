import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error araç dosyası, türü yok
import { izi, kaldirilan } from '../tools/lib/kaldirilan.mjs';

const MAP = 'client/public/world/world.json';
const list = (JSON.parse(readFileSync('tools/overrides.json', 'utf8')) as { kaldirilan: { iz: string; x: number; z: number; r: number; yerine: string }[] }).kaldirilan;
describe('oyundan çıkarılan işletmeler', () => {
  it('ad büyük harfle, ekle ya da noktalama ile yazılsa da tanınır, başka yerde karışmaz', () => {
    const k = [{ iz: izi('Örnek Işık'), x: 0, z: 0, r: 100, yerine: 'AYDINLATMA' }];
    for (const n of ['Örnek Işık', 'ÖRNEK IŞIK', 'Örnek-Işık Elektrik', 'Yeni Örnek Işık Ltd.']) expect(kaldirilan(k, n, 10, 10)?.yerine, n).toBe('AYDINLATMA');
    expect(kaldirilan(k, 'Örnek Elektrik', 0, 0)).toBe(null);
    expect(kaldirilan(k, 'Örnek Işık', 500, 0)).toBe(null);
  });
  it.skipIf(!existsSync(MAP))('hiçbiri haritada değildir', () => {
    const w = JSON.parse(readFileSync(MAP, 'utf8')) as { places: { name: string; x: number; z: number }[]; buildings: { name?: string; p: number[] }[] };
    expect(list.length).toBeGreaterThan(0);
    const back = [...w.places, ...w.buildings.map((b) => ({ name: b.name ?? '', x: b.p[0]!, z: b.p[1]! }))].filter((p) => kaldirilan(list, p.name, p.x, p.z));
    expect(back.map((p) => [p.x, p.z])).toEqual([]);
  });
  it('hiçbiri cephelerdeki tabela ve panolarda değildir', () => {
    const yazi = (v: unknown): string[] => (Array.isArray(v) ? v.flatMap((q) => (typeof q === 'string' ? [q] : yazi(q))) : v && typeof v === 'object' ? Object.values(v).flatMap((q) => (typeof q === 'string' ? [q] : yazi(q))) : []);
    const all = yazi(JSON.parse(readFileSync('client/src/world/cepheler.json', 'utf8')));
    expect(all.length).toBeGreaterThan(1000);
    // Cephelerin yeri burada yok: liste yakınlığa bakmadan, her kaydın kendi yerinde sorulur.
    expect(all.filter((t) => list.some((k) => kaldirilan([k], t, k.x, k.z))).length).toBe(0);
  });
});
