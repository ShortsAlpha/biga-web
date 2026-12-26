import type { Kind } from '@shared/protocol';
import type { WorldData } from '@shared/world';
import { yawOf } from './math';
import { SPECS } from './specs';

/**
 * The white midibuses of Biga Birlik, the coach company to Çanakkale: before its office on Kıbrıs Şehitleri Caddesi, among the
 * village buses, and at the platforms of the bus terminal. Two models; an Otokar's id decides whether it has the stripe with the
 * mountains and red letters or is plain with blue ones (`lookOf` in models/vehicles/signs.ts), hence ids of their own.
 */
export const COACHES = ['temsa', 'otokar'] as const satisfies readonly Kind[];
export const isCoach = (kind: string): boolean => (COACHES as readonly string[]).includes(kind);
export const COACH_WHITE = '#f4f5f5';
/** Ids far above those of the other parked vehicles. */
export const COACH_IDS = { temsa: ['p900001', 'p900002', 'p900006'], striped: ['p900019', 'p900013', 'p900028'], plain: ['p900020', 'p900033', 'p900037'] } as const;

export interface Coach { id: string; kind: (typeof COACHES)[number]; x: number; z: number; yaw: number }

/** Before the office: middles of the two along the street, in driving direction; its door lies between them. */
const OFFICE = [287.2, 296.75];
/** Platform side of the terminal, dark glass towards the south-west: one end, the unit vector along it, the one away from it. */
const PLATFORM = { x: -1423.6, z: -1738.8, ux: 0.7095, uz: 0.7047, nx: -0.7047, nz: 0.7095 };
/** Metres along it, clear of the entrance in its middle and of the hut at its end; noses this far from the glass, with a sidewalk's width between. */
const BAYS = [35.6, 40.2, 44.8, 49.4];
const BEFORE = 3.6;

/** Those whose place is known by itself. The ones in the village bus lot take free bays there, see fleet.ts. */
export function standing(data: WorldData): Coach[] {
  const out: Coach[] = [];
  for (const [i, x] of OFFICE.entries()) {
    const kind = i ? 'temsa' : 'otokar';
    const p = kerb(data, x, SPECS[kind].width / 2 + 0.16);
    if (p) out.push({ id: i ? COACH_IDS.temsa[0] : COACH_IDS.plain[0], kind, ...p });
  }
  if (data.buildings.some((b) => Math.hypot(b.p[0]! + 1385, b.p[1]! + 1733) < 90)) for (const [i, u] of BAYS.entries()) {
    const kind = i === 1 ? 'temsa' : 'otokar';
    const d = BEFORE + SPECS[kind].length / 2;
    const { x, z, ux, uz, nx, nz } = PLATFORM;
    out.push({ id: [COACH_IDS.striped[0], COACH_IDS.temsa[1], COACH_IDS.plain[1], COACH_IDS.striped[1]][i]!, kind, x: x + ux * u + nx * d, z: z + uz * u + nz * d, yaw: yawOf(-nx, -nz) });
  }
  return out;
}
/** For the village bus lot: where to look, and who comes. */
export const LOT_COACHES: { x: number; z: number; list: readonly { id: string; kind: Coach['kind'] }[] } = {
  x: 158, z: -193, list: [{ id: COACH_IDS.striped[2], kind: 'otokar' }, { id: COACH_IDS.temsa[2], kind: 'temsa' }, { id: COACH_IDS.plain[2], kind: 'otokar' }],
};

/** At the right-hand kerb of the carriageway that leads west there. */
function kerb(data: WorldData, x: number, off: number): { x: number; z: number; yaw: number } | null {
  for (const r of data.roads) {
    if (r.name !== 'Kıbrıs Şehitleri Caddesi' || !r.oneway) continue;
    for (let k = 0; k + 3 < r.p.length; k += 2) {
      const [ax, az, bx, bz] = [r.p[k]!, r.p[k + 1]!, r.p[k + 2]!, r.p[k + 3]!];
      if (bx >= ax || x > ax || x < bx) continue;
      const l = Math.hypot(bx - ax, bz - az);
      const [dx, dz] = [(bx - ax) / l, (bz - az) / l];
      const t = (x - ax) / dx;
      const o = r.w / 2 - off;
      return { x: ax + dx * t - dz * o, z: az + dz * t + dx * o, yaw: yawOf(dx, dz) };
    }
  }
  return null;
}
