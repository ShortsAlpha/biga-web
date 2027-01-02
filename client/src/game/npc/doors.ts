import type { Building, Place } from '@shared/world';
import recorded from '../../world/cepheKimlik.json';
import { planShop, type ShopSlot } from '../../world/buildings/shopPlan';

/** Buildings modelled by hand (buildings/registry.ts) have no tables of the façade generator; npc.test.ts finds missing ones. */
const BY_HAND = new Set(['w1323974768', 'w1323972505', 'w1323972514', 'w1323975595', 'e258', 'e259', 'e250', 'e251', 'e252', 'e253', 'e254', 'e255', 'e256', 'e257', 'w1420705750', 'w1323973843', 'mf1a25e1105', 'e230', 'e231', 'e232', 'e240', 'e241', 'e242', 'm08c747cacb', 'w1590127599', 'e15', 'w1323975862', 'w1323975031', 'w1323975170', 'w1323975178', 'm658009c1b8', 'w1258522292', 'w1588831876', 'w1323975566', 'e22', 'e23', 'e24', 'e42', 'e43', 'e44', 'w1588831836', 'm23566499dd', 'm1de8064a43', 'w1323975072', 'w1323975286', 'w1323975377', 'w1323975413', 'w1323975457', 'w1323975493', 'w1323975542', 'w1323975598', 'w1323975644', 'w1323975677', 'w1323975731', 'w1323975765', 'w1323975800', 'w1323975833', 'w1323975861', 'w1323975889', 'w1323975937', 'w1323975973', 'w1323976024', 'w1323975499', 'w1323975510', 'w1323975680', 'w1323975950', 'm6dbb592f89', 'm0595c70f4c', 'w1323975978', 'm70b4cfafe3', 'e46', 'e50']);
/** Houses whose roof may be another one than the map says. */
export const oddHouses = (): ReadonlySet<string> => new Set([...BY_HAND, ...RECORDED]);
/** Fronts drawn from the street records (tools/cepheler): what stands before them is in the record. */
const RECORDED = new Set<string>(recorded);
/** The fish lane beside Halkbank, `balikcilar` in buildings/landmarks2.ts: counters in the open, tables along the bank's wall. `u` runs along the shop
 *  row from the east as a share of its length `L`, `d` out of it. If the model moves its counters or tables, this follows. */
export const FISH_LANE = { building: 'e16', edge: 0, tables: [0.07, 0.21, 0.35, 0.52, 0.68, 0.84, 0.96], tableAt: 3.38, piers: [0.49 * 0.62, 0.49, 0.83], customers: [0.373, 0.58, 0.635, 0.755], step: 0.17, floor: 0.04 } as const;
/** Where a shop has its door and the tables in front of it, in metres along the wall. */
export interface Front { u0: number; u1: number; door: number; doorWidth: number; tables: number[]; goods: boolean }
/** Cafés in a glass front built out to the sidewalk (buildings/avm.ts): guests sit inside, nothing and nobody stands before the wall of the map. */
const GLAZED = new Set(['w1323975031']);
export function frontOf(b: Building, s: ShopSlot, length: number, place: Place, clear: number, room: number): Front | null {
  if (GLAZED.has(b.id)) return null;
  const p = planShop(b.id, s, length, place, clear, room);
  if (p.u1 - p.u0 < 0.75) return null;
  return { u0: p.u0, u1: p.u1, door: p.door[0], doorWidth: p.door[1] - p.door[0], tables: BY_HAND.has(b.id) || RECORDED.has(b.id) ? [] : p.tables, goods: p.goods };
}
