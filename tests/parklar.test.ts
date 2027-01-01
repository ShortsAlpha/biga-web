import { beforeAll, describe, expect, it } from 'vitest';
import { PARK_ZEMIN, parkZemini } from '../client/src/world/parklar';
import { newOut } from '../client/src/world/buildings/geo';
import { real } from './hayvan-sehir';
import { solids } from './sokak';
import { town as built } from './tarama';

const ADLAR = ['Gökkuşağı Parkı', '85. Yıl Egemenlik Parkı', 'Avcılar Parkı', 'Üç Taş Parkı', 'Soner Dedeoğlu Parkı', 'Çitlembik Parkı'];
/** "No park here": 157 visitors. The parks, the ship, the school and the mosque of 1 January 2027. */
describe.skipIf(!real)('ziyaretçilerin istediği parklar', () => {
  let S: ReturnType<typeof solids>;
  beforeAll(() => { S = solids(); }, 600_000);
  it('are on the map by name', () => { for (const a of ADLAR) expect(S.surface.data.areas.some((q) => q.kind === 'park' && q.name === a), a).toBe(true); });
  it('no floor of a park lies on a road, and nothing grows on it', () => {
    for (const { p } of PARK_ZEMIN) for (let i = 0; i < p.length; i += 2) { const x = p[i]!, z = p[i + 1]!; expect(S.surface.near(x, z).c, `${x.toFixed(1)},${z.toFixed(1)}`).toBeGreaterThan(0.2); }
    expect(parkZemini(-458, -868)).toBe(true); expect(parkZemini(-458, -890)).toBe(false);
  });
  it('no fence stands on a road or a pavement', () => {
    const bad: string[] = [];
    for (const p of [[-340, -643.6, -319.8, -663.8], [-721.6, -1136.6, -754.4, -1171], [-706, -1144.6, -721.6, -1136.6], [207, 780, 189.4, 758.8], [22.8, 974.6, 28.2, 946], [28.2, 946, 59, 947.6], [-171, 1114.8, -129, 1123], [-33.6, 687, -33.6, 663], [-304.7, 957, -305, 938], [577.2, 99, 589.6, 98.2], [589.6, 98.2, 617, 102.8], [614.6, 105.4, 604.6, 116], [604.6, 116, 590.8, 113.8], [1777.6, -1120.4, 1814.2, -1155.2], [1814.2, -1155.2, 1863.2, -1104.2], [1863.2, -1104.2, 1826.6, -1069.4]] as const)
      for (let t = 0; t <= 1; t += 0.1) { const x = p[0] + (p[2] - p[0]) * t, z = p[1] + (p[3] - p[1]) * t; const n = S.surface.near(x, z); if (Math.min(n.c, n.s) < 0.05) bad.push(`${x.toFixed(1)},${z.toFixed(1)} yol ${n.c.toFixed(2)} kaldırım ${n.s.toFixed(2)}`); }
    expect(bad).toEqual([]);
  });
  it('can be walked into from the street', () => {
    for (const [ad, yol] of [['Gökkuşağı', [[-326, -653], [-329.6, -656.4], [-332.6, -659.4]]], ['85. Yıl', [[-457.4, -827], [-457.2, -838], [-457.4, -850], [-457.8, -857]]], ['Avcılar', [[-734, -1146.4], [-731, -1149.4], [-727, -1153.4]]], ['Dedeoğlu', [[27, 950], [31, 953], [35, 956]]], ['Çitlembik', [[-149.4, 1120.6], [-149.4, 1115], [-149.4, 1109]]]] as const)
      for (const [x, z] of yol) { const y = S.surface.groundAt(x, z, S.surface.h(x, z) + 0.4); expect(S.ground.collide(x, z, 0.3, y).hit, `${ad} ${x},${z}`).toBe(false); }
  });
  it('have their models, near and far', () => {
    const { builder } = built(); for (const id of ['e250', 'e251', 'e252', 'e253', 'e254', 'e255', 'e258', 'e259', 'e256', 'e257', 'w1420705750', 'w1323973843']) { const k = builder.prep.findIndex((p) => p.b.id === id); expect(k, id).toBeGreaterThan(-1); for (const lod of [0, 1, 2]) { const o = newOut(); builder.one(o, k, lod); expect(o.solid.raw().index.length, `${id} ${lod}`).toBeGreaterThan(300); } }
  });
});
