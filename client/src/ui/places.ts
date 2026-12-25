import type { WorldData } from '@shared/world';
import { yawOf } from '../game/math';
import type { Found } from './search';
import * as ui from './state';

export interface Place { x: number; z: number; yaw?: number | undefined; name?: string }
/** Where one can begin. The game looks for free ground around it. */
export const PLACES: (Required<Pick<Place, 'x' | 'z' | 'name'>> & { id: string; yaw?: number })[] = [
  { id: 'carsi', name: 'Çarşı', x: -160, z: -102, yaw: 0.9 },
  { id: 'ikikapili', name: 'İkikapılı', x: -15, z: 58, yaw: 1.2 },
  { id: 'park', name: 'Şehir Parkı', x: 244.3, z: -302.7, yaw: 0 },
  { id: 'belediye', name: 'Belediye', x: 290, z: 146 },
  { id: 'dogankent', name: 'Doğankent', x: 1504, z: -1129 },
  { id: 'sirintepe', name: 'Şirintepe', x: 2041, z: -1342 },
  { id: 'otogar', name: 'Otogar', x: -1405.1, z: -1717.5, yaw: -0.785 },
];

const LAST = 'biga-yer';
export function lastPlace(): Place | null {
  try {
    const p = JSON.parse(localStorage.getItem(LAST) ?? 'null') as Place | null;
    return p && Number.isFinite(p.x) && Number.isFinite(p.z) ? p : null;
  } catch {
    return null;
  }
}
export const keepPlace = (p: Place) => ui.save(LAST, p);

/** Somewhere on a street with a name, looking along it. */
export function anyPlace(d: WorldData, ok: (x: number, z: number) => boolean): Place | null {
  const list = d.graph.edges.filter((e) => e.len > 30 && d.roads[e.road]?.name);
  for (let i = 0; i < 60 && list.length; i++) {
    const { p } = list[Math.floor(Math.random() * list.length)]!;
    const k = Math.floor((p.length / 2 - 1) / 2) * 2;
    const [x, z] = [(p[k]! + p[k + 2]!) / 2, (p[k + 1]! + p[k + 3]!) / 2];
    if (ok(x, z)) return { x, z, yaw: yawOf(p[k + 2]! - p[k]!, p[k + 3]! - p[k + 1]!) };
  }
  return null;
}
export const foundPlace = (f: Found): Place => ({ x: f.x, z: f.z, name: f.name });
