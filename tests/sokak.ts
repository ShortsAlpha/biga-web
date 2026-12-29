import { readFileSync } from 'node:fs';
import { Border, heart, playArea } from '../client/src/game/border';
import { shapeOf, type Obstacle } from '../client/src/game/car';
import { buildFleet, type Home } from '../client/src/game/fleet';
import { SPECS } from '../client/src/game/specs';
import type { Ground, Slot } from '../client/src/game/worldApi';
import { DIKIM_AGAC } from '../client/src/world/dikim';
import { inPoly } from '../client/src/world/geo';
import { buildLayout, CARS, SPECIES, STRIDE, type Kind } from '../client/src/world/layout';
import { parkingOf } from '../client/src/world/parking';
import { FORECOURTS, GRAVEL_LOTS } from '../client/src/world/places';
import { inGrounds, poleFree } from '../client/src/world/stadyum';
import { buildChannels, buildDeck } from '../client/src/world/structures';
import { trunkRadius } from '../client/src/world/trees/yerlestir';
import { laidOut } from './laidout';
import { town } from './tarama';

/** world/index.ts'deki SOLID ile aynı. */
const POSTS: Partial<Record<Kind, number>> = { ulucinar: 1.75, anitcesme: 1.6, cesme: 1, taksi: 1.4, servili: 0.35, sarmal: 0.3, top: 0.4 };

/** Katı olan her şey, araç filosu dışında: evler, dükkân önü eşyası, duvarlar, direkler, ağaçlar, dekor arabaları. Trafiği beklemez. */
export function solids() {
  const { data, surface, solid, floorAt, heightAt } = town();
  const layout = buildLayout(surface);
  for (const f of [buildChannels(surface), ...surface.decks.map((d) => buildDeck(surface, d))]) {
    for (const w of f.walls) solid.wall(w.ax, w.az, w.bx, w.bz, w.y0, w.y1);
    if ('piers' in f) for (const p of f.piers) solid.post(p.x, p.z, p.r, p.y0, p.y1);
  }
  const tree = (kind: (typeof SPECIES)[number], x: number, y: number, z: number, h: number, r: number) => solid.post(x, z, trunkRadius({ kind, x, y, z, h, r, seed: 0 }), y - 1, y + 3);
  for (let i = 0, t = layout.trees; i < t.length; i += 8) tree(SPECIES[t[i]!]!, t[i + 1]!, t[i + 2]!, t[i + 3]!, t[i + 4]!, t[i + 5]!);
  for (const [kind, x, z, h, r] of DIKIM_AGAC) tree(kind as (typeof SPECIES)[number], x, heightAt(x, z), z, h, r);
  for (const [k, v] of Object.entries(layout.items) as [Kind, Float32Array][]) for (let i = 0; i < v.length; i += STRIDE) {
    const [x, y, z, yaw] = [v[i]!, v[i + 1]!, v[i + 2]!, v[i + 3]!];
    const [c, q] = [Math.cos(yaw), Math.sin(yaw)];
    const box = (hw: number, hl: number, top: number) => solid.box(x, z, yaw, hw, hl, y - 0.5, y + top);
    if (k === 'saz') continue;
    if (k === 'midibus' || k === 'minibus') box(1.05, k === 'midibus' ? 3.6 : 2.9, 2.6);
    else if (k === 'kemer') for (const e of [-4.6, 4.6]) solid.post(x + c * e, z - q * e, 0.5, y - 1, y + 4);
    else if (k === 'oyun') solid.post(x, z, 1.1, y - 1, y + 2.5);
    else if (k === 'parkcit') box(1, 0.14, 1.3);
    else if (k === 'halatcit') box(1, 0.07, 0.9);
    else if (POSTS[k]) solid.post(x, z, POSTS[k]!, y - 1, y + 3);
    else if (CARS.includes(k)) box(0.9, 2.2, 1.45);
    else if (k === 'bank') box(0.85, 0.28, 0.85);
    else if (k === 'moto') box(0.25, 0.85, 1);
    else if (k === 'bariyer') box(2, 0.12, 0.8);
    else if (k === 'cit' || k === 'parmaklik') box(0.75, k === 'cit' ? 0.28 : 0.04, 0.7);
    else if (k === 'saksi') box(0.47, 0.47, 0.8);
    else if (k === 'pano') box(0.3, 0.25, 1);
    else if (k === 'durak') {
      solid.box(x + q * 0.6, z + c * 0.6, yaw, 1.75, 0.08, y - 0.5, y + 2.4);
      for (const e of [-1.7, 1.7]) solid.box(x + c * e, z - q * e, yaw, 0.08, 0.6, y - 0.5, y + 2.4);
    } else solid.post(x, z, k === 'cop' ? 0.2 : k === 'direk' || k === 'cift' ? 0.12 : 0.09, y - 0.5, y + (k === 'baba' ? 0.85 : k === 'cop' ? 1 : 4));
  }
  // Bahçe duvarları ve direkler, world/yards/index.ts'deki gibi.
  const yards = JSON.parse(readFileSync('client/public/world/yards.json', 'utf8')) as { duvar: number[]; direk: number[] };
  for (let i = 0; i < yards.duvar.length; i += 7) {
    const [ax, az, bx, bz] = yards.duvar.slice(i, i + 4).map((v) => v / 10) as [number, number, number, number];
    const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
    if (inGrounds(x, z) || FORECOURTS.some((q) => inPoly(x, z, q))) continue;
    const y = heightAt(x, z);
    solid.wall(ax, az, bx, bz, y - 1, y + yards.duvar[i + 5]! / 10);
  }
  for (let i = 0; i < yards.direk.length; i += 5) {
    const [x, z] = [yards.direk[i]! / 10, yards.direk[i + 1]! / 10];
    if (yards.direk[i + 3]! < 3 && !poleFree(x, z) && !inGrounds(x, z)) solid.post(x, z, yards.direk[i + 3] === 2 ? 0.34 : 0.14, heightAt(x, z) - 1, heightAt(x, z) + 8);
  }
  const ground = { groundAt: floorAt, collide: (x: number, z: number, r: number, y: number) => solid.collide(x, z, r, y) } as Ground;
  return { data, surface, layout, ground };
}
/** Sokaklar, direksiyondakinin karşılaştığı gibi: katı olan her şey ve bırakılmış araçlar. */
export async function streets() {
  const { data, surface, layout, ground } = solids();
  const { loops, lines } = await laidOut();
  const slots: Slot[] = Array.from({ length: layout.slots.length / 3 }, (_, i) => ({ kind: 'otobus', x: layout.slots[i * 3]!, z: layout.slots[i * 3 + 1]!, yaw: layout.slots[i * 3 + 2]! }));
  for (const q of GRAVEL_LOTS) if (q.van) slots.push({ kind: 'ikikapili', ...q.van });
  const fleet = await buildFleet(data, ground, new Border(playArea(data)), heart(data), slots, undefined, { ...parkingOf(surface, layout.gaps), loops: [...lines.loops, ...loops] });
  /** Biri dışında bırakılmış bütün araçlar, game.ts'in stepCar'a verdiği biçimde. */
  const standingBut = (own: Home, reach = 120): Obstacle[] => fleet.filter((v) => v !== own && Math.hypot(v.x - own.x, v.z - own.z) < reach).flatMap((v) => {
    const { at, r } = shapeOf(SPECS[v.kind]);
    return at.map((f) => ({ id: v.id, x: v.x - Math.sin(v.yaw) * f, z: v.z - Math.cos(v.yaw) * f, r: r - 0.03, vx: 0, vz: 0 }));
  });
  return { data, surface, layout, ground, fleet, standingBut };
}
