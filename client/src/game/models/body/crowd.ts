import * as THREE from 'three';
import { SLOT, figure } from './figure';
import { shiftOf, worn } from './gather';
import type { Corners } from './loft';
import { BOTTOM, FACE, HIGH, TOP, WIDE } from './paint';

/** Corners of the resting body for people drawn in one call: with everything they might wear, sorted out by the shader. */
export function wardrobe(level: 0 | 1): THREE.BufferGeometry {
  const base = figure(level, { fem: 0, fat: 0, cut: 0 });
  const fem = figure(level, { fem: 1, fat: 0, cut: 0 });
  const fat = figure(level, { fem: 0, fat: 1, cut: 0 });
  const cut = figure(level, { fem: 0, fat: 0, cut: 1 });
  const n = base.slot.length;
  const g = new THREE.BufferGeometry();
  const set = (name: string, size: number, f: (v: number, a: Float32Array, i: number) => void) => {
    const a = new Float32Array(n * size);
    for (let v = 0; v < n; v++) f(v, a, v * size);
    g.setAttribute(name, new THREE.BufferAttribute(a, size));
  };
  const delta = (o: Corners) => (v: number, a: Float32Array, i: number) => {
    for (let k = 0; k < 3; k++) a[i + k] = o.pos[v * 3 + k]! - base.pos[v * 3 + k]!;
  };
  g.setAttribute('position', new THREE.Float32BufferAttribute(base.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(base.nor, 3));
  set('uv', 2, (v, a, i) => ((a[i] = base.uv[v * 2]! / WIDE), (a[i + 1] = base.uv[v * 2 + 1]! / HIGH)));
  set('aSlot', 2, (v, a, i) => ((a[i] = base.slot[v]!), (a[i + 1] = base.style[v]!)));
  set('aBone', 3, (v, a, i) => ((a[i] = base.bone[v * 2]!), (a[i + 1] = base.bone[v * 2 + 1]!), (a[i + 2] = base.weight[v]!)));
  // Condition, shift in the picture, how far wide clothes stand off, roughness.
  set('aVar', 4, (v, a, i) => {
    let off = 0;
    for (let k = 0; k < 3; k++) off += (cut.pos[v * 3 + k]! - base.pos[v * 3 + k]!) * base.nor[v * 3 + k]!;
    a.set([base.need[v]!, base.shift[v]! / WIDE, off, base.rough[v]!], i);
  });
  set('aFem', 3, delta(fem));
  set('aFat', 3, delta(fat));
  return g;
}

/**
 * The body in one plain outfit, shirt and cloth trousers, for people who bring their own clothes and shader (npc/). `aSlot`
 * holds colour slot and head wear, `uv` the place in the picture of `paint()`.
 */
export function crowdGeometry(detail: boolean, woman = false): THREE.BufferGeometry {
  const c = figure(detail ? 1 : 0, { fem: woman ? 1 : 0, fat: 0, cut: 0.3 });
  const wear = { top: TOP.gomlek as number, bottom: BOTTOM.kumas as number, cut: 0, face: woman ? FACE.kadin as number : FACE.erkek };
  const keep: number[] = [];
  for (let v = 0; v < c.slot.length; v++) if ([0, 1, 2, 3, 4].some((style) => worn(c, v, { style, wear }))) keep.push(v);
  const g = new THREE.BufferGeometry();
  const set = (name: string, size: number, f: (v: number) => number[]) => g.setAttribute(name, new THREE.Float32BufferAttribute(keep.flatMap(f), size));
  // Their shader knows no eyes and soles; the nearest slot stands in until it reads the picture.
  const slot = (s: number) => (s === SLOT.eye ? SLOT.dark : s === SLOT.sole ? SLOT.shoe : s);
  set('position', 3, (v) => c.pos.slice(v * 3, v * 3 + 3));
  set('normal', 3, (v) => c.nor.slice(v * 3, v * 3 + 3));
  set('uv', 2, (v) => [(c.uv[v * 2]! + shiftOf(c, v, wear)) / WIDE, c.uv[v * 2 + 1]! / HIGH]);
  set('aSlot', 4, (v) => [slot(c.slot[v]!), c.style[v]!, 0, 0]);
  set('aBone', 3, (v) => [c.bone[v * 2]!, c.bone[v * 2 + 1]!, c.weight[v]!]);
  return g;
}
