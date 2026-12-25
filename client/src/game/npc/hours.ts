/** How full a place is over the day: hour, share, hour, share, ... The first and last value also hold before and after. */
const CURVES = {
  dukkan: [7.6, 0, 8.6, 0.5, 10, 0.95, 12.5, 0.8, 14, 0.95, 18, 0.95, 19.2, 0.5, 20.5, 0.08, 21.5, 0],
  lokanta: [8.5, 0, 10, 0.6, 12, 1, 14, 0.9, 16, 0.7, 19, 1, 21, 0.7, 22.5, 0.15, 23.5, 0],
  firin: [5.2, 0, 6.2, 0.9, 10, 1, 17, 0.9, 19.5, 0.6, 21, 0],
  kafe: [8, 0, 10, 0.35, 13, 0.55, 17, 0.75, 20, 1, 22, 0.8, 23.8, 0.1, 24, 0],
  // Tea houses fill up when the shops close.
  kahve: [0, 0.12, 0.8, 0, 5.8, 0, 7, 0.25, 9.5, 0.45, 13, 0.55, 16, 0.6, 18, 0.8, 19.5, 1, 22, 0.95, 23.2, 0.45, 24, 0.12],
  otobus: [5.8, 0, 7, 0.7, 9, 1, 12, 0.8, 15, 1, 17.5, 0.9, 18.8, 0.3, 19.8, 0],
  taksi: [0, 0.3, 5, 0.25, 7, 0.7, 9, 1, 20, 1, 22, 0.6, 24, 0.3],
  tezgah: [6.2, 0, 7.2, 1, 18, 1, 19.5, 0],
  bank: [6.5, 0, 8.5, 0.35, 10.5, 0.85, 13, 0.6, 16, 1, 19.5, 0.9, 21.5, 0.35, 23, 0.04, 23.6, 0],
  minibus: [6, 0, 7, 0.8, 9, 0.9, 12, 0.7, 16, 1, 18.5, 1, 20, 0.5, 22, 0.15, 23, 0],
  // The fish lane is fullest in the evening.
  balik: [8.5, 0, 9.5, 0.4, 12.5, 0.65, 15, 0.45, 18, 0.8, 20, 1, 22, 0.9, 23.5, 0.1, 24, 0],
  atm: [6, 0, 8, 0.45, 10, 1, 17, 1, 19, 0.6, 22, 0.25, 23.5, 0],
  durak: [5.6, 0, 7, 0.9, 9, 0.7, 13, 0.6, 17, 1, 19, 0.7, 22, 0.2, 23.5, 0],
} satisfies Record<string, number[]>;
export type Curve = keyof typeof CURVES;

export function share(curve: Curve, hour: number): number {
  const c = CURVES[curve];
  const h = ((hour % 24) + 24) % 24;
  if (h <= c[0]!) return c[1]!;
  for (let i = 2; i < c.length; i += 2)
    if (h < c[i]!) return c[i - 1]! + ((c[i + 1]! - c[i - 1]!) * (h - c[i - 2]!)) / (c[i]! - c[i - 2]!);
  return c.at(-1)!;
}
