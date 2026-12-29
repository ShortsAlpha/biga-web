import { expect, it } from 'vitest';
import { lineAt, lineLen } from '../client/src/world/geo';
import { inTekel } from '../client/src/world/tekel';
import { real, town } from './tarama';

/** Nothing solid stands where cars drive: also checks what is modelled by hand in buildings/, which a moved road does not move along. */
it.skipIf(!real)('taşıt yolunun ortasında katı bir şey yok', () => {
  const T = town();
  const bad = new Map<string, string>();
  for (const r of T.surface.data.roads) {
    if (!r.car || r.bridge || !/^(primary|secondary|tertiary|residential|unclassified|living_street)$/.test(r.cls)) continue;
    const lanes = r.oneway || r.lanes < 2 ? [0] : [-r.w / 4, r.w / 4];
    for (let t = 4, L = lineLen(r.p); t < L - 4; t += 1) {
      const [x0, z0, dx, dz] = lineAt(r.p, t);
      for (const o of lanes) {
        const [x, z] = [x0 - dz * o, z0 + dx * o];
        if ((x < -112 || x > 92 || z < -45 || z > 345) && !inTekel(x, z)) continue; // the shopping streets and Tekel Meydanı; the rest of the town follows street by street
        const y = T.floorAt(x, z, T.surface.h(x, z) + 0.6);
        if (T.solid.collide(x, z, 0.85, y).hit) bad.set(`${r.name ?? r.id} ${Math.round(x / 3)},${Math.round(z / 3)}`, `${r.name ?? r.id} ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
  }
  expect([...bad.values()]).toEqual([]);
}, 900_000);
