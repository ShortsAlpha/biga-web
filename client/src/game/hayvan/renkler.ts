import type { Coat } from './cizim';
import type { Cins } from './govde';

/** Coats one sees in the streets, with how often. Colours: main, second, light, eyes. */
type Row = [share: number, kind: number, main: number, second: number, light: number, eyes: number, dark: boolean];
const CATS: Row[] = [
  [0.3, 1, 0x86796a, 0x332b25, 0xb9ab96, 0x8f9440, false], // tabby
  [0.1, 1, 0x6f6a62, 0x26241f, 0xa8a298, 0x868f46, false], // grey tabby
  [0.2, 1, 0xc09060, 0x94582c, 0xdfc8a4, 0xb08a34, false], // ginger
  [0.13, 2, 0x1c1a19, 0x1c1a19, 0xe6e2da, 0x9a9848, false], // black and white
  [0.08, 4, 0x1b1918, 0x1b1918, 0xe6e2da, 0x939c48, true], // black with a bib
  [0.1, 3, 0xc27a35, 0x211d1b, 0xe8e3d9, 0xb08a30, false], // three colours
  [0.09, 0, 0x6c7078, 0x4a4d54, 0x8a8d94, 0xb98f2c, true], // grey
];
const DOGS: Row[] = [
  [0.3, 5, 0xa38a68, 0x2a211b, 0xcdbd9f, 0x5a3210, true], // fawn with a dark face
  [0.2, 6, 0x9a6c42, 0x1f1b19, 0xc99a66, 0x4a2a0e, true], // black saddle on tan
  [0.18, 2, 0x7c583c, 0x7c583c, 0xe2dccf, 0x5a3412, true], // white with brown
  [0.1, 2, 0x24211f, 0x24211f, 0xdfd9cd, 0x4a2a10, true], // white with black
  [0.14, 5, 0xcabda6, 0xb0a084, 0xe4dccb, 0x4a2c12, true], // cream
  [0.08, 6, 0x2a2523, 0x1a1716, 0x5c4a3a, 0x4a2a10, true], // nearly black
];
const REST: Partial<Record<Cins, Row[]>> = {
  esek: [[1, 7, 0x7d7168, 0x2c2622, 0xc9bfb0, 0x1c120a, true]],
  guvercin: [[0.62, 20, 0x8f959c, 0x3c4148, 0xb9bcc0, 0xc2571a, false], [0.2, 20, 0x565b62, 0x2b2e33, 0x8a8d92, 0xc2571a, false], [0.1, 20, 0x9a7a66, 0x6a463a, 0xc9b5a6, 0xb8621c, false], [0.08, 20, 0xdedcd8, 0xb9bcc0, 0xeeecea, 0xa8561c, false]],
  marti: [[1, 21, 0x9aa2aa, 0x17181a, 0xeceae6, 0xc7b25a, false]],
  serce: [[1, 22, 0x86643f, 0x33261b, 0xb0a593, 0x0e0a08, false]],
  karga: [[1, 23, 0x8f8c88, 0x131316, 0x9a9792, 0x100c0a, false]],
  tavuk: [[0.55, 24, 0x7e4a2a, 0x4a2a18, 0xa87c4e, 0xb5601a, false], [0.25, 24, 0xd9d2c4, 0xb9ae9a, 0xe9e4d8, 0xb5601a, false], [0.2, 24, 0x2c2826, 0x5a5048, 0x7a7068, 0xb5601a, false]],
  horoz: [[1, 25, 0x6e3018, 0x16191a, 0xb0742e, 0xb5601a, false]],
};
/** The coat for a number 0..1; the same number is always the same animal. */
export function coatOf(k: Cins, seed: number): Coat {
  const rows = k === 'kedi' ? CATS : k === 'kopek' ? DOGS : REST[k]!;
  const sum = rows.reduce((a, r) => a + r[0], 0);
  let at = seed * sum;
  const r = rows.find((q) => (at -= q[0]) < 0) ?? rows[0]!;
  // Within a coat the number starts over, for spots, socks and the mark in the ear.
  const own = (seed * 7919) % 1;
  const shade = 0.88 + 0.24 * ((seed * 104729) % 1);
  const dim = (c: number) => ((Math.min(255, Math.round((c >> 16) * shade)) << 16) | (Math.min(255, Math.round(((c >> 8) & 255) * shade)) << 8) | Math.min(255, Math.round((c & 255) * shade)));
  return { kind: r[1], colours: [dim(r[2]), dim(r[3]), r[4], r[5]], seed: own, dark: r[6] };
}
