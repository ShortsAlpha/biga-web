import type { WorldData } from '@shared/world';
import { yawOf } from './math';
import { SPECS } from './specs';

/** One white car of its kind: it stands at the kerb of İstiklal Caddesi between the doors of the two İkikapılı shops. */
export const FRIEND = 'golf8' as const;
export const FRIEND_WHITE = '#f6f7f7';
/** Halfway between the two doors. */
const DOORS = { x: -23.55, z: 56.25 };

export interface Place { x: number; z: number; yaw: number; /** Unit vector of the street, in driving direction. */ dx: number; dz: number }
const known = new WeakMap<WorldData, Place | null>();

/** Follows from the street on the map, so it stays at the kerb when the street is corrected. Null in a world without it. */
export function friendPlace(data: WorldData): Place | null {
  let r = known.get(data);
  if (r !== undefined) return r;
  r = null;
  let best = 9;
  for (const e of data.graph.edges) {
    const road = data.roads[e.road]!;
    if (road.name !== 'İstiklal Caddesi') continue;
    for (let k = 0; k + 3 < e.p.length; k += 2) {
      const [ax, az] = [e.p[k]!, e.p[k + 1]!];
      const l = Math.hypot(e.p[k + 2]! - ax, e.p[k + 3]! - az);
      if (l < SPECS[FRIEND].length) continue;
      const s = e.oneway === -1 ? -1 : 1;
      const [ux, uz] = [(e.p[k + 2]! - ax) / l, (e.p[k + 3]! - az) / l];
      const t = (DOORS.x - ax) * ux + (DOORS.z - az) * uz;
      const side = (DOORS.x - ax) * -uz + (DOORS.z - az) * ux;
      if (t < 0 || t > l || Math.abs(side) > best) continue;
      best = Math.abs(side);
      const off = Math.sign(side) * (road.w / 2 - SPECS[FRIEND].width / 2 - 0.12);
      r = { x: ax + ux * t - uz * off, z: az + uz * t + ux * off, yaw: yawOf(ux * s, uz * s), dx: ux * s, dz: uz * s };
    }
  }
  known.set(data, r);
  return r;
}
