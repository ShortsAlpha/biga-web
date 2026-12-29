import type { Baked } from './bake';
import type { KitData } from './kit';
import type { MeshData } from './layers';
import { STRIDE, TREE_STRIDE } from './layout';
import { FORM } from './bake';
import { pack, unpack } from './pack';
import type { Structure } from './structures';

/**
 * The ground for phones, made by the build from the same zemin.bin that computers read (tools/hazirla.mjs). What stands in the whole town is
 * in one small file; the 49 bridges and stretches of the river, two thirds of the memory, lie in files of their own and come with the ground
 * tiles they belong to. No three.js here.
 */
export interface KitSmall { pos: Float32Array; no: Int8Array; co: Uint8Array; idx: Uint16Array | Uint32Array }
/** One bridge or stretch of river bank. */
export interface PartFile { ground: MeshData; paint?: MeshData; kit?: KitSmall; panels?: { pos: Float32Array; uv: Float32Array } }

/** Equal corners once, slopes in one byte each, colour and material in four bytes together: 40 bytes a corner become 20, and a third of the corners go. */
export function shrink(k: KitData): KitSmall {
  const n = k.mt.length, no = new Int8Array(n * 4), co = new Uint8Array(n * 4), idx = new Uint32Array(n), first: number[] = [], seen = new Map<string, number>(), P = new Uint32Array(k.pos.buffer, k.pos.byteOffset, n * 3);
  for (let i = 0; i < n; i++) {
    const a = i * 3, b = i * 4;
    for (let q = 0; q < 3; q++) (no[b + q] = Math.round(Math.min(1, Math.max(-1, k.nrm[a + q]!)) * 127)), (co[b + q] = Math.round(Math.min(1, Math.max(0, k.col[a + q]!)) * 255));
    co[b + 3] = k.mt[i]!;
    const key = `${P[a]},${P[a + 1]},${P[a + 2]},${no[b]},${no[b + 1]},${no[b + 2]},${co[b]},${co[b + 1]},${co[b + 2]},${co[b + 3]}`;
    let at = seen.get(key);
    if (at === undefined) seen.set(key, (at = first.push(i) - 1));
    idx[i] = at;
  }
  const m = first.length, out = { pos: new Float32Array(m * 3), no: new Int8Array(m * 4), co: new Uint8Array(m * 4) };
  first.forEach((i, o) => (out.pos.set(k.pos.subarray(i * 3, i * 3 + 3), o * 3), out.no.set(no.subarray(i * 4, i * 4 + 4), o * 4), out.co.set(co.subarray(i * 4, i * 4 + 4), o * 4)));
  return { ...out, idx: m < 65536 ? Uint16Array.from(idx) : idx };
}
/** Millimetres nobody sees cost a third of the file: places in steps of 1/`per` metre. */
const steps = (a: Float32Array, per = 256): Float32Array => Float32Array.from(a, (v) => Math.round(v * per) / per);
/** Half as many steps each way; the pools of light are 15 to 30 m wide. */
export function half(d: Uint8Array, w: number, h: number): Uint8Array {
  const [W, H] = [w >> 1, h >> 1], o = new Uint8Array(W * H);
  for (let y = 0, q = 0; y < H; y++) for (let x = 0; x < W; x++, q++) { const p = y * 2 * w + x * 2; o[q] = (d[p]! + d[p + 1]! + d[p + w]! + d[p + w + 1]! + 2) >> 2; }
  return o;
}
const flat = (m: MeshData): MeshData => ({ ...m, pos: steps(m.pos, 512), run: steps(m.run, 64) });

export function forPhones(ground: ArrayBuffer): { start: Uint8Array; parts: Uint8Array[] } {
  const b = unpack<Baked>(ground), l = b.layout, map = l.lampMap;
  const light = b.frame.parts.map(({ x, z, r, water }) => ({ x, z, r, ...(water ? { water } : {}) }));
  const layout = {
    ...l,
    trees: l.trees.map((v, i) => (i % TREE_STRIDE < 1 || i % TREE_STRIDE > 5 ? v : Math.round(v * 256) / 256)),
    items: Object.fromEntries(Object.entries(l.items).map(([k, a]) => [k, a.map((v, i) => (i % STRIDE === 5 ? v : Math.round(v * (i % STRIDE > 2 ? 2048 : 256)) / (i % STRIDE > 2 ? 2048 : 256)))])),
    lights: steps(l.lights, 64), bays: flat(l.bays), stains: { pos: steps(l.stains.pos, 128), uv: steps(l.stains.uv, 1024) },
    lampMap: { ...map, data: half(map.data, map.w, map.h), w: map.w >> 1, h: map.h >> 1, cell: map.cell * 2 },
  };
  return {
    start: pack({ ...b, form: FORM, layout, frame: { ...b.frame, parts: light } }, new Map([[b.grid.a, b.grid.cols]])),
    parts: b.frame.parts.map((p: Structure) => pack({ ground: flat(p.ground), ...(p.paint?.idx.length ? { paint: flat(p.paint) } : {}), ...(p.kit.pos.length ? { kit: shrink({ ...p.kit, pos: steps(p.kit.pos, 512) }) } : {}), ...(p.panels ? { panels: p.panels } : {}) } satisfies PartFile)),
  };
}
