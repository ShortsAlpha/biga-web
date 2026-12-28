import { pack, unpack } from '../../world/pack';
import { KBONES, birdOf, type Kanatli } from './kuslar';
import { BONES } from './kemik';
import type { Net } from './sekil';
import { turOf, type Dortayak } from './turler';

/** Nets of all animals in one file (govde.bin), worked out beforehand by tools/hayvan/bake.mjs: making them takes a second or two. */
export type Cins = Dortayak | Kanatli;
export const FOURS: readonly Dortayak[] = ['kedi', 'kopek', 'esek'];
export const BIRDS: readonly Kanatli[] = ['guvercin', 'marti', 'serce', 'karga', 'tavuk', 'horoz'];
export const bonesOf = (k: Cins): number => ((FOURS as readonly string[]).includes(k) ? BONES : KBONES);
export interface Body { /** Place in steps of `s` metres, slope of the surface, bones, part and its two numbers. */ s: number; p: Int16Array; n: Int8Array; h: Uint8Array; i: Uint8Array; x: Uint16Array }
export type Bodies = Record<string, Body[]>;

function press(n: Net): Body {
  const most = n.pos.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
  const s = most / 32767;
  const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
  const info = new Uint8Array(n.count * 4);
  for (let i = 0; i < n.count; i++) info.set([n.info[i * 3]!, byte((n.info[i * 3 + 1]! + 1) / 2), byte((n.info[i * 3 + 2]! + 1) / 2), 0], i * 4);
  const hang = new Uint8Array(n.count * 4);
  for (let i = 0; i < n.count; i++) hang.set([n.bone[i * 3]!, n.bone[i * 3 + 1]!, byte(n.bone[i * 3 + 2]!), 0], i * 4);
  const nor = new Int8Array(n.count * 4);
  for (let i = 0; i < n.count; i++) for (let k = 0; k < 3; k++) nor[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, n.nor[i * 3 + k]!)) * 127);
  const pos = new Int16Array(n.count * 4);
  for (let i = 0; i < n.count; i++) for (let k = 0; k < 3; k++) pos[i * 4 + k] = Math.round(n.pos[i * 3 + k]! / s);
  return { s, p: pos, n: nor, h: hang, i: info, x: Uint16Array.from(n.idx) };
}
export function bakeBodies(): Uint8Array {
  const all: Bodies = {};
  for (const k of FOURS) all[k] = [...turOf(k).nets()].map(press);
  for (const k of BIRDS) all[k] = [...birdOf(k).nets()].map(press);
  return pack(all);
}
export const openBodies = (b: ArrayBuffer): Bodies => unpack<Bodies>(b);
