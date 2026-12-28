import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { WorldData } from '@shared/world';
import { heart } from '../client/src/game/border';
import type { Around, Zoo } from '../client/src/game/hayvan/yerler';
import { settle } from '../client/src/game/hayvan/yerler';
import { surfaceOf, unpack, type Baked } from '../client/src/world/bake';
import { bodies } from '../client/src/world/bodies';
import { Collision } from '../client/src/world/collision';
import { OPEN } from '../client/src/world/interiors/open';
import { kerbLine } from '../client/src/world/kerbline';
import { CARS, STRIDE, TREE_STRIDE } from '../client/src/world/layout';
import { OPEN_STANDS } from '../client/src/world/stadyum';

/** The town for the tests of the animals, from the prepared ground: quick to put together. `people`: places others have. */
const MAP = 'client/public/world/';
const BAKED = 'client/public/zemin/zemin.bin';
export const real = existsSync(MAP + 'world.json') && existsSync(BAKED);
export function town(taken: Around['taken'] = []) {
  const json = readFileSync(MAP + 'world.json', 'utf8');
  const data = JSON.parse(json) as WorldData;
  const b = gunzipSync(readFileSync(BAKED));
  const baked = unpack<Baked>(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
  const surface = surfaceOf(json, baked);
  const groundAt = (x: number, z: number, y?: number) => surface.groundAt(x, z, y) + surface.lift(x, z);
  const heightAt = (x: number, z: number) => surface.groundAt(x, z, surface.h(x, z) + 0.4);
  const solid = new Collision(surface);
  const { layout } = baked;
  for (const w of baked.frame.walls) solid.wall(w.ax, w.az, w.bx, w.bz, w.y0, w.y1);
  for (const q of bodies(data.buildings, [], heightAt, (id) => id in OPEN || OPEN_STANDS.includes(id))) solid.poly(...q);
  for (const [k, it] of Object.entries(layout.items))
    for (let i = 0; i < it.length; i += STRIDE) {
      const [x, y, z, yaw] = [it[i]!, it[i + 1]!, it[i + 2]!, it[i + 3]!];
      if (k === 'saz' || k === 'raf' || k === 'izgara' || k === 'ayrac' || k === 'teker') continue;
      if (k === 'midibus' || k === 'minibus') solid.box(x, z, yaw, 1.05, k === 'midibus' ? 3.6 : 2.9, y - 0.5, y + 2.6);
      else if (CARS.includes(k as never)) solid.box(x, z, yaw, 0.9, 2.2, y - 0.5, y + 1.45);
      else if (k === 'bank') solid.box(x, z, yaw, 0.85, 0.28, y - 0.5, y + 0.85);
      else if (k === 'moto') solid.box(x, z, yaw, 0.25, 0.85, y - 0.5, y + 1);
      else if (k === 'cit' || k === 'parmaklik') solid.box(x, z, yaw, 0.75, k === 'cit' ? 0.28 : 0.04, y - 0.5, y + 0.7);
      else if (k === 'saksi') solid.box(x, z, yaw, 0.47, 0.47, y - 0.5, y + 0.8);
      else if (k === 'durak' || k === 'camdurak') solid.box(x, z, yaw, 2, 0.7, y - 0.5, y + 2.4);
      else if (k !== 'kemer') solid.post(x, z, k === 'cop' ? 0.2 : 0.12, y - 0.5, y + 2);
    }
  const trees: { x: number; y: number; z: number; h: number; r: number }[] = [];
  for (let k = 0, t = layout.trees; k < t.length; k += TREE_STRIDE) {
    trees.push({ x: t[k + 1]!, y: t[k + 2]!, z: t[k + 3]!, h: t[k + 4]!, r: t[k + 5]! });
    solid.post(t[k + 1]!, t[k + 3]!, 0.07 + t[k + 4]! * 0.018, t[k + 2]! - 1, t[k + 2]! + 3);
  }
  const yards = JSON.parse(readFileSync(MAP + 'yards.json', 'utf8')) as NonNullable<Around['yards']>;
  for (let i = 0; i < yards.duvar.length; i += 7) {
    const [ax, az, bx, bz, h] = [yards.duvar[i]! / 10, yards.duvar[i + 1]! / 10, yards.duvar[i + 2]! / 10, yards.duvar[i + 3]! / 10, yards.duvar[i + 5]! / 10];
    const y = heightAt(ax, az);
    solid.wall(ax, az, bx, bz, y - 1, y + h);
  }
  const bank = layout.items.bank ?? new Float32Array(0);
  const around: Around = {
    data, groundAt, collide: (x, z, r, y) => solid.collide(x, z, r, y), kerb: kerbLine(surface), center: heart(data), trees, yards, taken,
    cars: { ...(layout.items.hatch ? { hatch: layout.items.hatch } : {}), ...(layout.items.suv ? { suv: layout.items.suv } : {}) },
    benches: Array.from({ length: bank.length / STRIDE }, (_, i) => ({ x: bank[i * STRIDE]!, z: bank[i * STRIDE + 2]!, yaw: bank[i * STRIDE + 3]! })),
  };
  return { data, surface, solid, around, layout };
}
export type Town = ReturnType<typeof town>;
export function zooOf(a: Around): { zoo: Zoo; ms: number; longest: number; steps: number } {
  const zoo: Zoo = { walkers: [], flocks: [], gliders: [] };
  let [ms, longest, steps] = [0, 0, 0];
  for (const work = settle(a, zoo); ; steps++) {
    const t = performance.now();
    const { done } = work.next();
    const d = performance.now() - t;
    ms += d;
    longest = Math.max(longest, d);
    if (done) break;
  }
  return { zoo, ms, longest, steps };
}
