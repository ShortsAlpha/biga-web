import type { GreenItem, TreeItem, TreeKind } from './index';

/** Turns the ground code's lists (x, y, z, yaw, scale, tint) into trees with a species. Neighbours along a street share a species, as planted rows do. */
type Lists = Partial<Record<string, Float32Array>>;
export type Place = 'su' | 'okul' | 'park' | 'orman' | 'mezarlik' | 'sokak' | 'dis';
const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const pick = <T,>(v: number, list: readonly (readonly [T, number])[]): T => { let s = 0; for (const l of list) s += l[1]; v *= s; for (const [k, w] of list) if ((v -= w) <= 0) return k; return list[0]![0]; };
const ROUND: Record<Place, readonly (readonly [TreeKind, number])[]> = {
  sokak: [['akcaagac', 5], ['ihlamur', 5], ['akasya', 3], ['meyve', 1]], okul: [['fistikcami', 3], ['akcaagac', 3], ['ihlamur', 2], ['akasya', 1]], park: [['ihlamur', 4], ['akcaagac', 4], ['akasya', 3], ['sedir', 1]],
  su: [['sogut', 5], ['akasya', 3], ['akcaagac', 2]], orman: [['cam', 6], ['akcaagac', 2]], mezarlik: [['servi', 1]], dis: [['meyve', 5], ['zeytin', 4], ['akcaagac', 3], ['akasya', 2]] };
const PINE: Record<Place, readonly (readonly [TreeKind, number])[]> = { sokak: [['fistikcami', 7], ['cam', 2], ['sedir', 2], ['ladin', 1]], okul: [['fistikcami', 9], ['cam', 1]], park: [['fistikcami', 6], ['cam', 3], ['sedir', 3], ['ladin', 2]], su: [['cam', 1]], orman: [['cam', 9], ['fistikcami', 2]], mezarlik: [['cam', 1]], dis: [['cam', 5], ['fistikcami', 2]] };
const HEIGHT: Partial<Record<TreeKind, number>> = { fistikcami: 11.5, cam: 11, sedir: 10.5, ladin: 9, akcaagac: 6.8, ihlamur: 7.6, akasya: 8, meyve: 4, zeytin: 4.4, sogut: 8, servi: 9 };

export function treeItems(items: Lists, where: (x: number, z: number) => Place = () => 'sokak'): TreeItem[] {
  const out: TreeItem[] = [], add = (list: Float32Array | undefined, f: (x: number, z: number, s: number, v: number, row: number) => { kind: TreeKind; h: number; r?: number; kirec?: boolean }) => { if (list) for (let i = 0; i + 5 < list.length; i += 6) { const x = list[i]!, y = list[i + 1]!, z = list[i + 2]!, v = hash(x, z), row = hash(Math.floor(x / 55), Math.floor(z / 55)), t = f(x, z, list[i + 4]!, v, v < 0.25 ? hash(z, x) : row); out.push({ x, y, z, r: 0, seed: v, yaw: list[i + 3]!, ...t }); } };
  add(items.cinar, (x, z, s, v) => (where(x, z) === 'su' && v < 0.55 ? { kind: 'sogut', h: 8.5 * s } : { kind: 'cinar', h: 11 * s }));
  add(items.ulucinar, (_x, _z, s) => ({ kind: 'cinar', h: 18 * s }));
  add(items.yuvarlak, (x, z, s, v, row) => { const kind = pick(row, ROUND[where(x, z)]); return { kind, h: (HEIGHT[kind] ?? 7) * s, kirec: kind === 'meyve' || (v < 0.3 && kind !== 'sogut') }; });
  add(items.cam, (x, z, s, v, row) => { const kind = pick(where(x, z) === 'orman' ? v : row, PINE[where(x, z)]); return { kind, h: (HEIGHT[kind] ?? 11) * s }; });
  add(items.kavak, (_x, _z, s) => ({ kind: 'kavak', h: 16 * s })); add(items.selvi, (_x, _z, s) => ({ kind: 'servi', h: 9.5 * s }));
  add(items.palmiye, (_x, _z, s, v) => ({ kind: 'palmiye', h: (v < 0.8 ? 6.4 : 8.6) * s, kirec: true })); add(items.fidan, (_x, _z, s) => ({ kind: 'fidan', h: 3.8 * s, kirec: true }));
  return out;
}
export function greenItems(items: Lists): GreenItem[] {
  const out: GreenItem[] = []; for (const [from, kind, h] of [['sarmal', 'sarmal', 2.4], ['top', 'top', 1], ['bulut', 'bulut', 2.3], ['cit', 'cit', 1], ['cicek', 'cicek', 0.4]] as const) { const l = items[from]; if (l) for (let i = 0; i + 5 < l.length; i += 6) { const v = hash(l[i]!, l[i + 2]!); out.push({ kind: kind === 'sarmal' && v < 0.3 ? 'bulut' : kind, x: l[i]!, y: l[i + 1]!, z: l[i + 2]!, yaw: l[i + 3]!, h: h * l[i + 4]!, seed: v }); } } return out;
}
/** Trunk radius for the collision circle. */
const TRUNK: Partial<Record<TreeKind, number>> = { cinar: 0.026, fistikcami: 0.026, zeytin: 0.045, palmiye: 0.05, sogut: 0.04, fidan: 0.02 };
export const trunkRadius = (t: TreeItem) => Math.max(0.08, (TRUNK[t.kind] ?? 0.018) * t.h * (t.kind === 'cinar' && t.h > 14 ? 1.5 : 1));
