import { signalsOf } from '../game/signals';
import { bbox, inPoly } from './geo';
import { junctionAt } from './kavsak';
import { RAMP } from './kerbs';
import { GRAVEL_LOTS } from './places';
import type { Surface } from './surface';

/** Free bay of a car park: middle, direction and the largest vehicle it takes, half width and half length. */
export interface Gap { x: number; z: number; yaw: number; hw: number; hl: number }
/** Where vehicles may be left standing. */
export interface Parking { gaps: Gap[]; /** The whole footprint on a carriageway or in a car park, clear of sidewalks, medians, squares, crossings, junctions, gates and bridges. */ fits(x: number, z: number, yaw: number, hw: number, hl: number): boolean }

export function parkingOf(s: Surface, gaps: ArrayLike<number>): Parking {
  const lots = [...s.data.areas.filter((a) => a.kind === 'parking').map((a) => a.p), ...s.bays, ...GRAVEL_LOTS.map((q) => q.ring)].map((p) => ({ p, b: bbox(p) }));
  const lit = signalsOf(s.data), walks = lit.flatMap((j) => j.walks), C = s.crossings;
  const lot = (x: number, z: number) => lots.some(({ p, b }) => x > b[0] && x < b[2] && z > b[1] && z < b[3] && inPoly(x, z, p));
  const across = (x: number, z: number, p: { x: number; z: number; dx: number; dz: number }, u: number, v: number) => Math.abs((x - p.x) * p.dx + (z - p.z) * p.dz) < u && Math.abs((z - p.z) * p.dx - (x - p.x) * p.dz) < v;
  const point = (x: number, z: number): boolean => {
    const n = s.near(x, z); if (s.decksAt(x, z).some((d) => s.onDeck(d, x, z, 0.5))) return false;
    if (n.c > 0 && lot(x, z)) return (n.s > 0 || s.bays.some((b) => inPoly(x, z, b))) && !s.medianH(x, z) && !s.inChannel(x, z);
    if (n.c > -0.03 || n.pl < 0.2 || junctionAt(x, z) || C.junctionNear(x, z, 2.5)) return false;
    if (C.zgrid.near(x - 9, z - 9, x + 9, z + 9).some((k) => across(x, z, C.zebras[k]!, 2.4, C.zebras[k]!.w / 2 + 0.5)) || walks.some((w) => across(x, z, w, w.len / 2 + 0.5, 3)) || lit.some((j) => Math.hypot(j.x - x, j.z - z) < j.r + 9)) return false;
    const f = s.ramps; return !s.rampsNear(x, z, x, z).some((k) => { const o = k * RAMP, dx = x - f[o]!, dz = z - f[o + 1]!, d = dx * f[o + 2]! + dz * f[o + 3]!; return d > -2.6 && d < 0.5 && Math.abs(dz * f[o + 2]! - dx * f[o + 3]!) < f[o + 4]! + 0.2; });
  };
  return {
    gaps: Array.from({ length: gaps.length / 5 }, (_, i) => ({ x: gaps[i * 5]!, z: gaps[i * 5 + 1]!, yaw: gaps[i * 5 + 2]!, hw: gaps[i * 5 + 3]!, hl: gaps[i * 5 + 4]! })),
    fits(x, z, yaw, hw, hl) {
      const q = Math.sin(yaw), c = Math.cos(yaw), n = Math.ceil(hl * 2);
      for (let i = 0; i <= n; i++) for (const r of [-hw, 0, hw]) { const f = -hl + (2 * hl * i) / n; if (!point(x - q * f + c * r, z - c * f - q * r)) return false; }
      return true;
    },
  };
}
