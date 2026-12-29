import type { Building, WorldData } from '@shared/world';
import { clamp, inside, yawOf } from '../game/math';
import type { Space } from '../game/photocam';
import { has } from './names';
import { isStreet, type Found } from './search';
import * as ui from './state';

export interface Place { x: number; z: number; yaw?: number | undefined; name?: string }
/** Where one can begin. The game looks for free ground around it. */
export const PLACES: (Required<Pick<Place, 'x' | 'z' | 'name'>> & { id: string; yaw?: number })[] = [
  // The pavement of Muammer Aksoy at the head of the main bridge, with Kapalı Çarşı across the square.
  { id: 'carsi', name: 'Çarşı', x: 60.1, z: 72.5, yaw: 1.5 },
  { id: 'ikikapili', name: 'İkikapılı', x: -15, z: 58, yaw: 1.2 },
  { id: 'hukumet', name: 'Hükümet Meydanı', x: -161.8, z: -102.5, yaw: 1.05 },
  // The corner where Bayram comes in: lamp tree, fountain and the climb to the school.
  { id: 'tekel', name: 'Tekel Meydanı', x: -120.4, z: 297.1, yaw: 3.05 },
  // Across İstiklal from the statue.
  { id: 'hamdibey', name: 'Hamdibey Meydanı', x: -470.3, z: -665, yaw: 2.55 },
  { id: 'park', name: 'Şehir Parkı', x: 244.3, z: -302.7, yaw: 0 },
  { id: 'belediye', name: 'Belediye', x: 290, z: 146 },
  { id: 'dogankent', name: 'Doğankent', x: 1504, z: -1129 },
  { id: 'sirintepe', name: 'Şirintepe', x: 2041, z: -1342 },
  { id: 'otogar', name: 'Otogar', x: -1405.1, z: -1717.5, yaw: -0.785 },
];
/** Good spots for what people look for but do not begin at. `needs`: as long as the map has nothing of that name the ground there is another one. */
export const VIEWS: (Required<Place> & { needs?: string })[] = [
  { name: 'Üst Geçit', x: 822, z: 289, yaw: -2.6 },
  { name: 'Dumlupınar Ortaokulu', x: -137.2, z: 388.2, yaw: 3.1 },
  { name: 'Adapark', x: -295.6, z: -798.4, yaw: -1.05, needs: 'Adapark Sosyal Tesisi' },
  { name: 'Adapark Sosyal Tesisi', x: -300.6, z: -817.8, yaw: -1.2, needs: 'Adapark Sosyal Tesisi' },
  { name: 'Çiçeklidede Meydanı', x: -152, z: 694.4, yaw: 1.6, needs: 'Çiçeklidede Meydanı' },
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
/** The wall that belongs to a shop or a building one has looked for, and the way out of it. */
function frontOf(d: WorldData, f: Found): { b: Building; x: number; z: number; nx: number; nz: number } | null {
  let b: Building | undefined;
  let [edge, t] = [0, 0.5];
  for (const q of d.buildings) {
    const s = q.shops?.find((s) => {
      const p = d.places[s.place];
      return p?.name === f.name && Math.hypot(p.x - f.x, p.z - f.z) < 2;
    });
    if (s) {
      [b, edge, t] = [q, s.edge, (s.t0 + s.t1) / 2];
      break;
    }
  }
  if (!b) {
    b = d.buildings.find((q) => q.name === f.name) ?? d.buildings.find((q) => Math.abs(q.p[0]! - f.x) < 120 && Math.abs(q.p[1]! - f.z) < 120 && inside(q.p, f.x, f.z));
    edge = b?.front[0] ?? 0;
  }
  if (!b) return null;
  const { p } = b;
  const [i, j] = [(edge * 2) % p.length, (edge * 2 + 2) % p.length];
  const [dx, dz] = [p[j]! - p[i]!, p[j + 1]! - p[i + 1]!];
  const l = Math.hypot(dx, dz);
  if (l < 0.5) return null;
  const [x, z] = [p[i]! + dx * t, p[i + 1]! + dz * t];
  const side = inside(p, x + (dz / l) * 0.2, z - (dx / l) * 0.2) ? -1 : 1;
  return { b, x, z, nx: (dz / l) * side, nz: (-dx / l) * side };
}
/** Where one stands to see what one has looked for: across the street from a shop, looking at it, with room for the camera behind. */
export function foundPlace(f: Found, d?: WorldData, space?: Space): Place {
  // A place one can begin at is known better than any point of the map.
  const known = PLACES.find((p) => p.name === f.name) ?? VIEWS.find((p) => p.name === f.name && (!p.needs || (!!d && has(d, p.needs))));
  if (known) return { x: known.x, z: known.z, ...(known.yaw === undefined ? {} : { yaw: known.yaw }), name: known.name };
  const at = isStreet(f) || /^(Mahalle|Meydan|Park)/.test(f.sub) || !d ? null : frontOf(d, f);
  if (!at || !space) return { x: f.x, z: f.z, name: f.name };
  const far = clamp(at.b.h * 1.1, 8, 24);
  const y = space.groundAt(at.x + at.nx, at.z + at.nz) + 1.7;
  const point = (m: number) => ({ x: at.x + at.nx * m, y, z: at.z + at.nz * m });
  const free = 1 + space.clearance(point(1), point(far + 5)) * (far + 4);
  const m = clamp(free - 4.2, 3.4, far);
  return { ...(({ x, z }) => ({ x, z }))(point(m)), yaw: yawOf(-at.nx, -at.nz), name: f.name };
}
