import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { WorldData } from '@shared/world';
// @ts-expect-error araç dosyası, türü yok
import { fold } from '../tools/lib/text.mjs';

/** What has been taken out or put in by hand (tools/overrides.json) must be so in the finished map, whatever source it came from. */
const MAP = 'client/public/world/world.json';
interface Rule { ad: string; x: number; z: number; r: number }
const { dropPlaces, addPlaces, buildings } = JSON.parse(readFileSync('tools/overrides.json', 'utf8')) as { dropPlaces: (string | Rule)[]; addPlaces: { name: string; x: number; z: number; cat: string }[]; buildings: Record<string, { drop?: boolean }> };

describe.skipIf(!existsSync(MAP))('elle çıkarılan ve konanlar', () => {
  const w = JSON.parse(readFileSync(MAP, 'utf8')) as WorldData;
  it('yeri yazılı çıkarma kuralları haritada tutar', () => {
    const rules = dropPlaces.filter((q): q is Rule => typeof q !== 'string'); expect(rules.length).toBeGreaterThan(10);
    expect(rules.flatMap((q) => w.places.filter((p) => new RegExp(q.ad).test(fold(p.name)) && Math.hypot(p.x - q.x, p.z - q.z) < q.r).map((p) => `${p.name} ${p.x} ${p.z}`))).toEqual([]);
  });
  it('her yerde geçerli kurallarda yalnız elle yeniden konan ad kalır', () => {
    const byHand = fold(['tools/overrides.json', 'tools/gozlem.json', 'client/src/world/cepheler.json'].map((f) => readFileSync(f, 'utf8').replace(/"dropPlaces": \[[\s\S]*?\n  \]/, '')).join(' ')) as string;
    expect(dropPlaces.filter((q): q is string => typeof q === 'string').flatMap((q) => w.places.filter((p) => new RegExp(q).test(fold(p.name)) && !byHand.includes(fold(p.name))).map((p) => p.name))).toEqual([]);
  });
  it('çıkarılan bina yok, elle konan anıt ve okul yazıldığı yerde', () => {
    const gone = Object.entries(buildings).filter(([, q]) => q.drop).map(([id]) => id); expect(w.buildings.filter((b) => gone.includes(b.id)).map((b) => b.id)).toEqual([]);
    expect(addPlaces.filter((q) => /^(anit|okul)$/.test(q.cat) && !w.places.some((p) => p.name === q.name && Math.hypot(p.x - q.x, p.z - q.z) < 1)).map((q) => q.name)).toEqual([]);
  });
});
