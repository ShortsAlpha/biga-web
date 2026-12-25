import type { VehicleInfo } from '@shared/protocol';

/** The car somebody has just left. Until the server has heard of it, its lists may still show him inside. */
export interface Left { id: string; until: number }

/**
 * What the server says about a vehicle, without a seat one has already given up. When several people get out together, the
 * first answer still has the second one aboard; taking that literally would put him back in for a moment.
 */
export function readSeats(i: VehicleInfo, me: number, left: Left | null, now: number): { info: VehicleInfo; left: Left | null } {
  if (left?.id !== i.id) return { info: i, left };
  if (!i.seats.includes(me) || now >= left.until) return { info: i, left: null };
  return { info: { ...i, seats: i.seats.map((s) => (s === me ? 0 : s)) }, left };
}

/**
 * Whether to put the vehicle where the server's list has it. While somebody drives, his own states say it better, except in
 * the full list after connecting (`all`): a driver whose tab sleeps sends nothing that would correct an old place.
 */
export function placeCounts(i: VehicleInfo, o: { all: boolean; mine: boolean; driving: boolean }): boolean {
  if (o.mine && o.driving) return false;
  return o.all || !i.seats[0];
}
