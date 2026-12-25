import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { WorldData } from '@shared/world';
import { Builder } from './builder';
import { newOut } from './geo';
import { landmarkFor } from './registry';
import { LAYER_COUNT, LAYER_NAMES } from './layers';

const world = fileURLToPath(new URL('../../../public/world/world.json', import.meta.url));
describe.skipIf(!existsSync(world))('bütün binalar', () => {
  const d = JSON.parse(readFileSync(world, 'utf8')) as WorldData, n = d.buildings.reduce((a, b) => a + b.p.length / 2, 0);
  const ground = new Float32Array(n); for (let i = 0; i < n; i++) ground[i] = 20 + Math.sin(i * 0.7) * 0.4; // hafif eğimli zemin
  const B = new Builder({ buildings: d.buildings, places: d.places, roads: d.roads, areas: d.areas, ground, hm: { minX: -4000, minZ: -4000, step: 8000, cols: 2, rows: 2, h: new Float32Array(4).fill(20) }, photos: {}, cell: 64 });
  for (const [lod, every] of [[2, 4], [1, 16], [0, 40]] as const) it(`ayrıntı ${lod}: hata ve bozuk sayı yok`, () => {
    const bad: string[] = []; let tris = 0, count = 0, most = 0, who = '';
    B.prep.forEach((P, k) => {
      if (k % every && !landmarkFor(P) && !(P.type === 'atolye' && k % 5 === 0)) return; const o = newOut();
      try { B.one(o, k, lod); } catch (e) { bad.push(`${P.b.id} ${String(e).slice(0, 80)}`); return; }
      let t = 0; for (const g of [o.solid, o.cut, o.text]) { const r = g.raw(); t += r.index.length / 3; for (const a of [r.position, r.uv]) for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i]!)) { bad.push(`${P.b.id} bozuk sayı`); i = a.length; } for (let i = 0; i < r.aData.length; i += 4) if (r.aData[i]! >= LAYER_COUNT) { bad.push(`${P.b.id} katman ${r.aData[i]}`); break; } }
      tris += t; count++; if (t > most) { most = t; who = P.b.id; }
    });
    console.log(`ayrıntı ${lod}: ${count} bina, ortalama ${Math.round(tris / count)} üçgen, en çok ${most} (${who}), sorun ${bad.length}`, [...new Set(bad)].slice(0, 6));
    expect(bad).toEqual([]);
  }, 240_000);
  it('katman adları tekrarsız', () => { expect(new Set(LAYER_NAMES).size).toBe(LAYER_NAMES.length); });
  it('türler', () => { const c: Record<string, number> = {}; for (const P of B.prep) c[P.type] = (c[P.type] ?? 0) + 1; console.log(c); expect(c.atolye).toBeGreaterThan(100); expect(c.villa).toBeGreaterThan(100); expect(c.site).toBeGreaterThan(100); });
});
