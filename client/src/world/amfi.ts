/**
 * The open-air theatre in the city park (docs/gezi/not-resimleri.md: satellite and one picture from the car park, September 2023): seven rows of pale concrete round the
 * north of a circle, four stairways, a low half-round stage in the south-south-west. One data set for the model (buildings/amfi.ts), the ground everybody walks on and the seats.
 * Directions are compass degrees. The height of a row is worked out from the outer wall (3.2 m), that of the stage is a guess.
 */
export const AMFI = { x: 219.8, z: -387.2, in: 10.7, out: 18.5, rows: 7, rise: 0.44, from: -69, to: 107, /** Half circle of the stage: radius, direction it lies in, round bay in its front. */ stage: { r: 7.3, dir: 199, bay: 2.3, up: 0.44 } } as const;
export const ROW_DEPTH = (AMFI.out - AMFI.in) / AMFI.rows;
/** Stairways: middle and half width in degrees. */
export const STAIRS: readonly number[] = [AMFI.from + 3.2, -14, 46, AMFI.to - 3.2], STAIR_HALF = 3.2;
const RAD = Math.PI / 180;
export const amfiAt = (r: number, dir: number): [number, number] => [AMFI.x + Math.sin(dir * RAD) * r, AMFI.z - Math.cos(dir * RAD) * r];
export const onStair = (dir: number): boolean => STAIRS.some((s) => Math.abs(dir - s) < STAIR_HALF);
export const inAmfi = (x: number, z: number, margin = 0): boolean => Math.hypot(x - AMFI.x, z - AMFI.z) < AMFI.out + 0.3 + margin;
/** How far rows, steps and stage stand above the ground. */
export function amfiLift(x: number, z: number): number {
  const [dx, dz] = [x - AMFI.x, z - AMFI.z];
  if (Math.abs(dx) > AMFI.out || Math.abs(dz) > AMFI.out) return 0;
  const r = Math.hypot(dx, dz), dir = Math.atan2(dx, -dz) / RAD, S = AMFI.stage;
  if (r < S.r) return dx * Math.sin(S.dir * RAD) - dz * Math.cos(S.dir * RAD) > 0 && r > S.bay ? S.up : 0;
  if (r < AMFI.in || r > AMFI.out || dir < AMFI.from || dir > AMFI.to) return 0;
  return onStair(dir) ? Math.min(AMFI.rows * 2, Math.floor(((r - AMFI.in) / ROW_DEPTH) * 2) + 1) * (AMFI.rise / 2) : Math.min(AMFI.rows, Math.floor((r - AMFI.in) / ROW_DEPTH) + 1) * AMFI.rise;
}
/** Places to sit: on the edge of every row, feet on the one below, looking at the stage. */
export interface RowSeat { id: string; room: string; kind: 'sandalye'; x: number; z: number; yaw: number; /** Where one stands after getting up. */ out: [number, number] }
export const AMFI_SEATS: readonly RowSeat[] = Array.from({ length: AMFI.rows }, (_, k) => {
  const r = AMFI.in + k * ROW_DEPTH - 0.12, step = 0.75 / r / RAD, out: RowSeat[] = [];
  for (let d = AMFI.from + step; d < AMFI.to - step / 2; d += step) if (!onStair(d - step * 0.4) && !onStair(d + step * 0.4)) { const [x, z] = amfiAt(r, d); out.push({ id: `amfi-${k}-${out.length}`, room: '', kind: 'sandalye', x, z, yaw: Math.atan2(x - AMFI.x, z - AMFI.z), out: amfiAt(r + 0.55, d) }); }
  return out;
}).flat();
