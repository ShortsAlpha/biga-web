import type { Road } from '@shared/world';

/**
 * Streets where cars stand bumper to bumper along the kerb, as in the street view of August 2024. `side`: 1 right of the traffic, -1 left,
 * 0 both. `fill`: how many of the places are taken. Traffic there drives in one file and keeps away from the row.
 */
const ROWS: readonly { name: string; w: number; side: -1 | 0 | 1; fill: number; z: readonly [number, number] }[] = [
  { name: 'İnönü Caddesi', w: 9, side: 0, fill: 0.92, z: [-1045, -330] },
  { name: 'Muammer Aksoy Caddesi', w: 6.6, side: -1, fill: 0.92, z: [284, 503] }, // from the bend at Bağlar to Hasan Özden, along the shops
  { name: 'Çan Caddesi', w: 5.5, side: -1, fill: 0.8, z: [357, 407] },
  { name: 'İstiklal Caddesi', w: 6.2, side: 1, fill: 0.92, z: [-640, -186] }, // not on the square of Hamdibey, nor in the lanes of the çarşı
];
/** Depth of the row from the kerb, m. */
export const ROW = 2.15;
/** One car and the gap behind it, m. */
export const PLACE = 5.4;

/** Kept free of parked cars: before the greengrocer and the coffee house of Adaspor. */
export const ROW_FREE: readonly { x: number; z: number; r: number }[] = [{ x: -73, z: -364.5, r: 10 }, { x: -101, z: -391, r: 7 }];

export type KerbRow = (typeof ROWS)[number];
export function kerbRow(r: Pick<Road, 'name' | 'w' | 'oneway' | 'p'> & { bridge?: unknown }): KerbRow | undefined {
  const z = (r.p[1]! + r.p.at(-1)!) / 2;
  return r.oneway && !r.bridge ? ROWS.find((q) => q.name === r.name && r.w >= q.w && z > q.z[0] && z < q.z[1]) : undefined;
}
/** Metres right of the middle of a one-way street where its traffic drives: in the middle of what the row leaves. */
export const fileOff = (r: Parameters<typeof kerbRow>[0], w: number): number => {
  const q = kerbRow(r);
  return q ? (q.side * -ROW) / 2 : Math.min(0.6, w * 0.08);
};
