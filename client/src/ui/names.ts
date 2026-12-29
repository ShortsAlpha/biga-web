import { QUARTERS } from '@shared/mahalle';
import type { WorldData } from '@shared/world';
import { clamp, inside } from '../game/math';

export { QUARTERS };
/** What is written over the town when one sees it from above. `top`: only below this camera height. */
export interface Label { text: string; kind: 'mahalle' | 'yer' | 'sokak' | 'dukkan'; x: number; z: number; /** Smaller goes first where there is no room for all. */ rank: number; top: number }

/**
 * Known to everybody; written in the yellow of the road signs. The first ones are read from any height. A fourth word: only where
 * the map has something of that name, because the place itself is still to come.
 */
const SIGHTS: [name: string, x: number, z: number, needs?: string][] = [
  ['Çarşı Camii', -131, -58], ['Belediye', 299, 129], ['Şehir Parkı', 290, -290], ['Atatürk Köprüsü', 53, -325], ['İkikapılı', -23, 56], ['Hükümet Meydanı', -166, -106], ['Tekel Meydanı', -119, 311], ['Kaymakamlık', -213, -94], ['Stadyum', 1062, -400], ['Otogar', -1400, -1705], ['Devlet Hastanesi', 1850, -1330],
  ['Köy Otobüsleri', 151, -190], ['Ulu Cami', -327, 4], ['Kapalı Pazar Yeri', 425, 357], ['Kapalı Çarşı', 10, 100], ['Biga 7/24 Taksi', -160, 686],
  ['Hamdibey Meydanı', -478, -653], ['Adapark', -250, -790, 'Adapark Sosyal Tesisi'], ['Çiçeklidede Meydanı', -165, 692, 'Çiçeklidede Meydanı'], ['Üst Geçit', 833, 312], ['Dumlupınar Ortaokulu', -132, 418],
];
const FAR = SIGHTS.findIndex(([name]) => name === 'Köy Otobüsleri');
/** Has the map a shop, an area or a building of this name? */
export const has = (d: WorldData, name: string): boolean => [d.places, d.areas, d.buildings].some((l) => l.some((q) => q.name === name));
export const sightsOf = (d: WorldData): [name: string, x: number, z: number][] => SIGHTS.filter(([, , , needs]) => !needs || has(d, needs)).map(([name, x, z]) => [name, x, z]);
/** Squares that everybody calls by another name than the map does. */
const SAID: Record<string, string> = { 'Cumhuriyet Meydanı': 'Hükümet Meydanı' };
export const saidName = (name: string): string => SAID[name] ?? name;
/** The square somebody stands on: there the name of the street that passes it would be wrong. */
export function squareAt(d: WorldData, x: number, z: number): string | null {
  const a = d.areas.find((q) => q.kind === 'plaza' && q.name && inside(q.p, x, z));
  if (!a) return null;
  // The square of the map reaches to the middle of the streets around it; on the carriageway one is in the street.
  for (const r of d.roads)
    if (r.car && r.name)
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const [ax, az, dx, dz] = [r.p[i]!, r.p[i + 1]!, r.p[i + 2]! - r.p[i]!, r.p[i + 3]! - r.p[i + 1]!];
        const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        if (Math.hypot(x - ax - dx * t, z - az - dz * t) < r.w / 2) return null;
      }
  return saidName(a.name!);
}
const known = new WeakMap<WorldData, Label[]>();

export function labelsOf(d: WorldData): Label[] {
  let list = known.get(d);
  if (list) return list;
  list = [];
  const out = list;
  const inTown = d.meta.bounds;
  const put = (l: Label) => l.x > inTown.minX && l.x < inTown.maxX && l.z > inTown.minZ && l.z < inTown.maxZ && out.push(l);
  QUARTERS.forEach(([text, x, z], i) => put({ text, kind: 'mahalle', x, z, rank: 100 + i, top: Infinity }));
  const sights = sightsOf(d);
  sights.forEach(([text, x, z], i) => put({ text, kind: 'yer', x, z, rank: i, top: i < FAR ? Infinity : 900 }));
  // A long street is named again and again, so that one always reads where one is.
  const placed: { text: string; x: number; z: number }[] = [];
  const major = /^(motorway|trunk|primary|secondary|tertiary)/;
  for (const r of [...d.roads].filter((q) => q.name && (q.car || q.w > 2)).sort((a, b) => Number(major.test(b.cls)) - Number(major.test(a.cls)) || b.w - a.w)) {
    const big = major.test(r.cls);
    let run = 0;
    let next = 30;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const [ax, az, bx, bz] = [r.p[i]!, r.p[i + 1]!, r.p[i + 2]!, r.p[i + 3]!];
      const l = Math.hypot(bx - ax, bz - az);
      for (; next < run + l; next += 60) {
        const t = (next - run) / l;
        const [x, z] = [ax + (bx - ax) * t, az + (bz - az) * t];
        if (placed.some((p) => p.text === r.name && Math.hypot(p.x - x, p.z - z) < (big ? 260 : 170))) continue;
        placed.push({ text: r.name!, x, z });
        put({ text: r.name!, kind: 'sokak', x, z, rank: big ? 200 : 300 - Math.min(20, r.w), top: big ? 620 : 330 });
      }
      run += l;
    }
  }
  // What is known to everybody is written there already.
  const said = new Set(sights.map(([name]) => name));
  for (const p of d.places) if (!said.has(p.name)) put({ text: p.name, kind: 'dukkan', x: p.x, z: p.z, rank: 500 - p.conf * 50, top: 185 });
  known.set(d, out);
  return out;
}
