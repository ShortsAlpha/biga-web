/**
 * Traffic lights of the shopping district as they stand there: poles, heads, stop lines and crossings, read off the pictures
 * (data/ref/carsi-sokaklar: yagiz-istiklal-kasaplar-isiklar.webp, sv-istiklal-x9-z-18-*, sv-kasaplar-x26-z-23-*). Pure data.
 * (dx, dz) is always the way of those who look at a head or stop at a line. Group 0 drives down İstiklal, group 1 comes out of Kasaplar.
 */
export interface LitLine { x: number; z: number; dx: number; dz: number; w: number; group: 0 | 1 }
export interface LitWalk { x: number; z: number; dx: number; dz: number; len: number; group: 0 | 1 }
export interface LitHead { /** Index in `lines`: three lamps for cars. */ line?: number; /** Index in `walks`: two lamps for people. */ walk?: number; dx: number; dz: number; /** A digit on top counts the seconds. */ count?: boolean }
export interface LitPlace { id: string; name: string; x: number; z: number; lines: LitLine[]; walks: LitWalk[]; /** Galvanised posts, 3.6 m. */ poles: { x: number; z: number; heads: LitHead[] }[] }

const N: readonly [number, number] = [-0.305, 0.952], K: readonly [number, number] = [-0.951, -0.309];
export const LIT: LitPlace[] = [
  {
    id: 'kasaplar', name: 'İstiklal Caddesi, Kasaplar Sokak', x: 14.7, z: -27.9,
    lines: [{ x: 19, z: -41.4, dx: N[0], dz: N[1], w: 4.6, group: 0 }, { x: 26.7, z: -20.9, dx: K[0], dz: K[1], w: 5.6, group: 1 }],
    walks: [
      { x: 18.2, z: -38.9, dx: 0.952, dz: 0.305, len: 4.6, group: 0 }, // Arçelik to Altınzade, before the posts
      { x: 24.2, z: -21.7, dx: 0.309, dz: -0.951, len: 5.6, group: 1 }, // Filli Boya to Balkan Büfe
      { x: 12.7, z: -22.9, dx: 0.93, dz: 0.367, len: 4.6, group: 0 }, // Erdal Eczanesi to Filli Boya; cars of both groups drive off over it
    ],
    poles: [
      { x: 13.9, z: -38, heads: [{ line: 0, dx: N[0], dz: N[1], count: true }, { walk: 0, dx: -0.952, dz: -0.305 }] }, // Arçelik
      { x: 20.6, z: -35.5, heads: [{ line: 0, dx: N[0], dz: N[1], count: true }, { walk: 0, dx: 0.952, dz: 0.305 }] }, // Altınzade
      { x: 25.7, z: -26, heads: [{ line: 1, dx: K[0], dz: K[1], count: true }, { walk: 1, dx: 0.309, dz: -0.951 }] }, // Balkan Büfe
      { x: 22.8, z: -18.7, heads: [{ line: 1, dx: K[0], dz: K[1], count: true }, { walk: 1, dx: -0.309, dz: 0.951 }] }, // Filli Boya, on Kasaplar
      { x: 15.8, z: -21.7, heads: [{ walk: 2, dx: 0.93, dz: 0.367 }] }, // Filli Boya, on İstiklal
      { x: 9.35, z: -24.2, heads: [{ walk: 2, dx: -0.93, dz: -0.367 }] }, // Erdal Eczanesi
    ],
  },
  { // three posts: isik-ugurmumcu-*.jpg. Set against our kerbs, up to a metre from the measured places; the third, seen from the side only, is taken for one for people
    id: 'ugurmumcu', name: 'İstiklal Caddesi, Uğur Mumcu Caddesi', x: 23.9, z: -69.6,
    lines: [{ x: 19.6, z: -80.8, dx: 0.38, dz: 0.925, w: 4.6, group: 0 }],
    walks: [{ x: 20.6, z: -78.4, dx: 0.925, dz: -0.38, len: 4.6, group: 0 }],
    poles: [{ x: 18.6, z: -75.5, heads: [{ line: 0, dx: 0.38, dz: 0.925 }] }, { x: 24.1, z: -77.7, heads: [{ line: 0, dx: 0.38, dz: 0.925 }] }, { x: 15.2, z: -73.8, heads: [{ walk: 0, dx: 0.991, dz: 0.131 }] }],
  },
];
/** Pale stone crossings, corner by corner as CROSSINGS in kibris.ts wants them: three metres along the street, from kerb to kerb. */
const quad = (x: number, z: number, ex: number, ez: number, len: number, wide: number): number[] => {
  const [ux, uz, a, b] = [-ez, ex, wide / 2, len / 2];
  return [[-a, -b], [a, -b], [a, b], [-a, b]].flatMap(([u, v]) => [x + ux * u! + ex * v!, z + uz * u! + ez * v!].map((q) => +q.toFixed(2)));
};
export const STONE_CROSSINGS: number[][] = [...LIT.flatMap((q) => q.walks.map((w) => quad(w.x, w.z, w.dx, w.dz, w.len, 2.8))), quad(43.7, -15.1, 0.27, -0.963, 5.6, 2.2)]; // the last: Kasaplar before the covered market
/** Small plate under the blue sign: x, z, the way of those who read it, text with an arrow to the right. */
export const BOARDS = [{ x: 18.85, z: -76.1, dx: 0.38, dz: 0.925, text: 'HÜKÜMET MEYDANI' }] as const;
