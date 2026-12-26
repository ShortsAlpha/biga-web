import type { Look } from '../human';
import { SLOT } from './figure';
import { OWN, type Corners } from './loft';
import { HIGH, STEP, WIDE } from './paint';

// Without three.js, so that a worker can do it.

/** Is a corner part of what this person wears? */
export const worn = (c: Corners, v: number, l: { style: number; wear: Look['wear'] }): boolean => {
  if (c.style[v]! >= 0 && c.style[v] !== l.style) return false;
  const n = c.need[v]!;
  if (!n) return true;
  const k = n >> 8 === 1 ? l.wear.top : n >> 8 === 2 ? l.wear.bottom : l.wear.cut;
  return ((n >> k) & 1) === 1;
};
export const shiftOf = (c: Corners, v: number, w: Look['wear']): number => {
  const s = c.shift[v]!;
  return s === STEP.face ? s * w.face : c.slot[v] === SLOT.top ? s * w.top : s * Math.min(w.bottom, 2);
};

/** From the colours of a page to those light is calculated with. */
const linear = (hex: string): [number, number, number] => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v < 0.04045 ? v * 0.0773993808 : (v * 0.9478672986 + 0.0521327014) ** 2.4; }) as [number, number, number];

/** The corners of a person as the graphics card wants them; made in a worker for players. */
export interface Arrays { pos: Float32Array; nor: Float32Array; uv: Float32Array; col: Float32Array; bi: Uint16Array; bw: Float32Array; rough: Float32Array }
/** `more`: colours of further slots; `size`: pixels of his own picture. */
export function gather(c: Corners, look: Look, more: ReadonlyMap<number, string> = new Map(), size = 1): Arrays {
  const colours = new Map<number, [number, number, number]>(([[SLOT.skin, look.skin], [SLOT.top, look.top], [SLOT.bottom, look.bottom], [SLOT.shoe, look.shoe], [SLOT.hair, look.hair], [SLOT.dark, '#17100d'], [SLOT.eye, '#f1ede6'], [SLOT.sole, look.shoe === '#d9d8d4' ? '#e8e6e0' : '#2a2725']] as const).map(([k, v]) => [k, linear(v)]));
  for (const [k, v] of more) colours.set(k, linear(v));
  const out = { pos: [] as number[], nor: [] as number[], uv: [] as number[], col: [] as number[], bi: [] as number[], bw: [] as number[], rough: [] as number[] };
  for (let v = 0; v < c.slot.length; v++) {
    if (!worn(c, v, look)) continue;
    out.pos.push(c.pos[v * 3]!, c.pos[v * 3 + 1]!, c.pos[v * 3 + 2]!);
    out.nor.push(c.nor[v * 3]!, c.nor[v * 3 + 1]!, c.nor[v * 3 + 2]!);
    if (c.uv[v * 2]! >= OWN) out.uv.push(2 + (c.uv[v * 2]! - OWN) / size, c.uv[v * 2 + 1]! / size);
    else out.uv.push((c.uv[v * 2]! + shiftOf(c, v, look.wear)) / WIDE, c.uv[v * 2 + 1]! / HIGH);
    const k = colours.get(c.slot[v]!)!;
    out.col.push(...k);
    out.bi.push(c.bone[v * 2]!, c.bone[v * 2 + 1]!, 0, 0);
    out.bw.push(1 - c.weight[v]!, c.weight[v]!, 0, 0);
    out.rough.push(c.rough[v]!);
  }
  const f = (a: number[]) => new Float32Array(a);
  return { pos: f(out.pos), nor: f(out.nor), uv: f(out.uv), col: f(out.col), bi: new Uint16Array(out.bi), bw: f(out.bw), rough: f(out.rough) };
}
