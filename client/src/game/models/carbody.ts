import type { CarKind } from '../specs';
import type { Level } from './vehicles/body';
import { bus } from './vehicles/bus';
import { coach } from './vehicles/coach';
import { car } from './vehicles/cars';
import { city } from './vehicles/city';
import type { CarModel } from './vehicles/model';
import { golf } from './vehicles/golf';
import { scooter } from './vehicles/scooter';
import { tractor } from './vehicles/tractor';

export type { CarModel } from './vehicles/model';
export { buildWheel } from './vehicles/wheels';

const made = new Map<string, CarModel>();
/**
 * `detail`: 3 for the closest, 2 or true near, 1 without its inside and with dark windows, 0 or false a few hundred triangles for
 * cars far away. Built once; the geometries belong to everybody, so copy their attributes before adding own ones.
 */
export function buildCar(kind: CarKind, detail: boolean | Level): CarModel {
  const level: Level = detail === true ? 2 : detail === false ? 0 : detail;
  const key = kind + level;
  let m = made.get(key);
  if (!m) made.set(key, (m = kind === 'traktor' ? tractor(level) : kind === 'otobus' ? bus(level) : kind === 'motor' ? scooter(level) : kind === 'belediye' ? city(level) : kind === 'golf8' ? golf(level) : kind === 'temsa' || kind === 'otokar' ? coach(kind, level) : car(kind, level)));
  return m;
}
