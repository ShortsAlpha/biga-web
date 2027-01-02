import { HAMDIBEY, HB_ISLE, HB_IST, inHamdibey } from './hamdibey';
import { inSakarya, SAKARYA, SK_APRONS, SK_CLIMB } from './sakarya';
import { inPoly, lineAt } from './geo';
import type { Kind, Species } from './layout';
import { ADA_FENCES, ADA_FLOORS, ADA_PIECES } from './adapark';
import { FACILITY_FLOORS, FACILITY_PIECES } from './sehitlikmah';
import { inTekel, TEKEL_BARK, TEKEL_BAY, TEKEL_BEDS, TEKEL_FLOORS, TEKEL_ISLES, TEKEL_OKUL, TEKEL_PIECES, TEKEL_STREET, TEKEL_TREES, TEKEL_UP, TEKEL_WALK } from './tekel';

/**
 * The shopping streets the owner outlined (docs/gezi/carsi-sokaklar.md): what each one is paved with and what stands along it.
 * Measured by projecting the Street View pictures (August 2024) onto the ground. The course and width of the roads are in
 * tools/overrides.json (lines marked "cs"); the centre lines below are the same. A street listed here gets nothing by chance.
 */
export const CARSI = [-112, -126, 92, 345] as const;
/** South of it: Çan, Kavaklık and Muammer Aksoy down to the bend at Bağlar. */
export const HALKA = [-45, 345, 60, 510.5] as const;
const inHalka = (x: number, z: number) => x > HALKA[0] && x < HALKA[2] && z >= HALKA[1] && z < HALKA[3];
/** The shopping quarter, or a square further out that is laid out by hand. */
export const inside = (x: number, z: number) => (x > CARSI[0] && x < CARSI[2] && z > CARSI[1] && z < CARSI[3]) || inHalka(x, z) || inHamdibey(x, z) || inTekel(x, z) || inSakarya(x, z);
/** Centre line and half width, in the drawing direction of the road. */
const IST = { h: 2.3, p: [14.7, -27.9, 10.6, -17.5, 7.4, -7, 3.6, 3, 0.9, 11, -2.6, 21.5, -7, 33, -11, 41, -13.7, 47, -19, 62, -24.2, 74, -30.8, 88.9] };
const BAY = { h: 2.25, p: [-35.6, 105, -41.6, 116, -44.2, 121.5, -44.9, 127, -48, 136, -51.7, 145.7, -81.8, 221.4] };
const CAN = { h: 2, p: [-27, 248.7, -28.4, 222, -29.2, 203, -29.7, 187, -30, 147, -30.1, 127.6, -30.7, 115, -35.6, 105] };
/** İstiklal before Kasaplar, coming down past Uğur Mumcu. */
const ISN = { h: 2.3, p: [-14.2, -130.1, 12.7, -92.4, 18.5, -83.4, 21.5, -76.1, 23.9, -69.6, 24.4, -58.4, 18.9, -41, 14.7, -27.9] };
const PAR = { h: 2.1, p: [-35.6, 105, 5.3, 114.3, 65.9, 126] };
const HAS = { h: 2, p: [-81.8, 221.4, -27, 248.7, 15, 267.5, 49.7, 282] };
/** On from Hasan Özden to the bend at Bağlar, down Çan and up Muammer Aksoy (the owner's drawing of 31 December 2026). */
const CANG = { h: 2.6, p: [-27, 248.7, -26.5, 278, -28, 316, -26.1, 356, -25.5, 410, -27.3, 451, -27.4, 485, -23.3, 511.5] }, MUAG = { h: 3.4, p: [-23.3, 511.5, 12.4, 462.8, 26, 440.6, 33.6, 422.4, 38.2, 378, 43, 344.5, 46.4, 300, 49.7, 282] };
const MUA = { h: 2.6, p: [49.7, 282, 50.5, 250, 52, 220, 56.5, 190, 58.5, 175, 60.5, 160, 63.6, 146, 66.2, 133, 65.9, 126] };
const MUK = { h: 3.5, p: [65.9, 126, 65.7, 95, 66, 72, 67.3, 54.2] };
const INO = { h: 6, p: [67.3, 54.2, 69.6, 42, 71.5, 30, 72.2, 20, 73, 5, 73.2, -3.5] };
/** Kurtuluş from Uğur Mumcu down to the tip, Atatürk down to İstiklal and Kesenkes between the two (docs/gezi/kurtulus.md). The pale arrows of Atatürk really point uphill, against the traffic (August 2024): `back`. */
const KUR = { h: 2, p: [-39.7, -78.2, -37.3, -45.6, -36, -20.5, -35.4, 10, -34.9, 42.4, -34.7, 56, -34, 66, -32.8, 77, -30.8, 88.9] };
const ATA = { h: 2.2, back: 1000, p: [-87.9, -52.1, -36, -20.5, 3.6, 3] };
const KES = { h: 1.45, p: [-37.3, -45.6, 14.7, -27.9] };
const KAS = { h: 2.8, p: [14.7, -27.9, 21.5, -22.6, 29.5, -20, 43.4, -15.2, 52, -12.9, 60, -10.5, 66.6, -6.9, 73.2, -3.5] };
type Line = { h: number; p: number[]; /** What points along the lane is turned round, because cars drive (or the painted arrows point) against the drawing direction: metres are counted down from here. */ back?: number };
/** Metres along a line of the point nearest to x, z. */
function along(p: number[], x: number, z: number) { let best = 1e9, at = 0, run = 0; for (let i = 2; i < p.length; i += 2) { const ax = p[i - 2]!, az = p[i - 1]!, dx = p[i]! - ax, dz = p[i + 1]! - az, l = Math.hypot(dx, dz), t = Math.max(0, Math.min(l, ((x - ax) * dx + (z - az) * dz) / l)), d = Math.hypot(ax + (dx * t) / l - x, az + (dz * t) / l - z); if (d < best) (best = d), (at = run + t); run += l; } return at; }
/** Strip beside a street, from `a` to `b` metres out of the kerb (g: 1 = right of the drawing direction), between two places; `cut` slants its ends. */
function strip(q: Line, g: 1 | -1, a: number, b: number, from: readonly [number, number], to: readonly [number, number], cut = 0): number[] {
  const t0 = along(q.p, ...from), t1 = along(q.p, ...to), s0 = Math.min(t0, t1), s1 = Math.max(t0, t1), n = Math.max(1, Math.ceil((s1 - s0) / 4)), out: number[] = [], at = (t: number, o: number) => { const [x, z, dx, dz] = lineAt(q.p, t), w = g * (q.h + o); out.push(+(x - dz * w).toFixed(2), +(z + dx * w).toFixed(2)); };
  for (let i = 0; i <= n; i++) at(s0 + ((s1 - s0) * i) / n, a); for (let i = n; i >= 0; i--) at(s0 + cut + ((s1 - s0 - 2 * cut) * i) / n, b); return out;
}
/** A place `o` metres out of the kerb, beside the given point of the street. */
const spot = (q: Line, g: 1 | -1, o: number, x: number, z: number): [number, number] => { const [px, pz, dx, dz] = lineAt(q.p, along(q.p, x, z)), w = g * (q.h + o); return [+(px - dz * w).toFixed(2), +(pz + dx * w).toFixed(2)]; };
/** Lay-bys and bays cut into the sidewalk, level with the street. c: 0 blocks, 1 the street's own cobbles, 2 pale and dark cross bands (loading). */
export const POCKETS: { c: 0 | 1 | 2; p: number[] }[] = [
  { c: 0, p: strip(SK_CLIMB, 1, -0.05, 2.2, [-161.6, 687], [-155.4, 659.6], 1) }, { c: 0, p: strip(HB_IST, 1, -0.05, 4.7, [-519, -724], [-491.4, -681.4], 0.8) }, { c: 0, p: strip(HB_IST, -1, -0.05, 4.7, [-519, -724], [-485.6, -673.5], 0.8) },
  { c: 0, p: strip(IST, 1, -0.05, 2.1, [-3, 23], [-11, 41.5], 1) }, { c: 0, p: strip(BAY, 1, -0.05, 1.75, [-60.6, 168], [-78, 212], 1) },
  { c: 2, p: strip(CAN, -1, -0.05, 1.5, [-30, 134], [-30, 150], 0.4) }, { c: 2, p: strip(CAN, 1, -0.05, 1.5, [-29, 206], [-28.4, 222], 0.4) },
  { c: 1, p: strip(MUA, -1, -0.05, 2.15, [50.2, 262], [65, 138], 1) }, 
  { c: 0, p: [67.6, -2, 67.3, 5, 66.5, 20, 65.8, 30, 64.9, 39.6, 61.4, 38.6, 60.8, 27, 60, 23.5, 60, 2, 62.4, -1] }, { c: 0, p: [75.3, 43.4, 76, 46.4, 77.2, 48.8, 79, 50.7, 72, 51.5, 73, 47] }, // taxi rank on the open blocks; the wide corner towards the bridge
  { c: 0, p: strip(HAS, 1, -0.05, 1.6, [-68, 228.4], [-57, 233.8], 0.5) }, { c: 0, p: strip(HAS, -1, -0.05, 2, [27, 272.5], [43, 279.2], 0.8) },
  ...TEKEL_STREET.map((p) => ({ c: 1 as const, p })), { c: 1, p: strip(TEKEL_OKUL, 1, -0.05, 2.1, [-121.6, 327], [-128.4, 354.6], 1) }, { c: 1, p: strip(TEKEL_OKUL, -1, -0.05, 2.1, [-127.4, 352], [-131.4, 364.6], 1) }, { c: 1, p: strip(TEKEL_UP, 1, -0.05, 2.1, [-139.8, 387], [-157.4, 436], 1) },
  { c: 0, p: strip(KAS, -1, -0.05, 5, [36.4, -17.6], [42.9, -15.4]) }, { c: 0, p: strip(KAS, -1, -0.05, 5, [44.6, -14.9], [47.6, -14.1]) }, { c: 0, p: strip(KAS, -1, -0.05, 5, [54.6, -12.1], [57.4, -11.3]) }, { c: 0, p: strip(KAS, -1, -0.05, 5, [58.8, -10.8], [61.8, -9.4]) },
];
/** Junctions that are one open space: İstiklal runs on into Bayram, Çan leaves it with a wide mouth, Park comes in from the east. Kerbs read off the street pictures laid on the ground. */
export const OPEN_SPACE: { at: readonly [number, number]; p: number[] }[] = [{ at: [-35.6, 105], p: [-29.9, 96.4, -30.3, 98.2, -30.2, 100.2, -29.7, 101.9, -28.6, 103.5, -26.9, 104.7, -24.8, 105.35, -22.8, 105.75, -22.8, 108, -22.8, 110, -24.9, 109.65, -26.6, 109.9, -27.8, 110.8, -28.5, 112.3, -28.72, 114.2, -28.75, 117.2, -31, 117.2, -32.8, 117.2, -33, 115.2, -33.5, 113.6, -34.3, 112.4, -35.3, 111.8, -36.3, 111.8, -37.1, 112.3, -37.8, 113.4, -38.4, 114.7, -41, 114.7, -43.4, 114.7, -42.7, 112.8, -41.8, 110.4, -40.2, 106.2, -38.4, 101.6, -36.9, 97.4, -33, 96.4] }];
/** More sidewalk than a strip along the road: forecourts, the square round the plane tree, the island with the pool. */
export const APRONS: number[][] = [
  ...SK_APRONS, HB_ISLE, strip(HB_IST, 1, 0, 8, [-523, -732], [-489, -678]), strip(HB_IST, -1, 0, 7.6, [-523, -732], [-484, -671.5]),
  ...TEKEL_WALK,
  strip(MUA, -1, 3.6, 10, [50.2, 263], [65.5, 132]), strip(KAS, -1, 1.2, 9.5, [31, -19.5], [67, -6.7]), strip(IST, 1, 3, 5, [14, -26], [-9, 37]), strip(IST, -1, 3, 4.6, [14, -26], [-28, 82]),
  [76, -3, 84.8, 0.5, 84.6, 37.5, 82.2, 39.8, 81.4, 46, 80, 50.4, 72, 50.4, 74, 36, 77, 20], [36.1, -13.6, 37.3, -13.2, 37, -4, 35.9, -4.4], [57.4, -2, 68, -3, 66, 20, 64, 46, 61, 49, 55, 46, 55.4, 23, 57.4, 12], // both sides of İnönü Caddesi before the bridge
  strip(KUR, 1, 2.6, 4.4, [-34.7, 56], [-31.4, 86]), strip(KUR, 1, 2.6, 3.4, [-37.3, -45], [-36.6, -33]), strip(KUR, -1, 2.6, 3.6, [-37.6, -50], [-36.2, -25]), strip(ATA, 1, 2.8, 4.6, [-30.5, -17.2], [-18.6, -10.2]), strip(ATA, 1, 2.8, 3.4, [-18.6, -10.2], [-2, -0.4]), strip(KES, -1, 0.9, 2.4, [-33.5, -44.3], [-17, -38.7]), // Kurtuluş and its two side streets, up to the houses
  [-37.4, 50, -20, 49.5, -20.6, 60, -26, 73.6, -31.6, 85.6, -33.4, 86, -36, 80], [-33, 111.4, -38.4, 111.4, -43, 121, -47, 131, -45.6, 133, -36, 133, -31.8, 128, -31.8, 116],
];
/** Lawns with a low kerb between the sidewalk and the concrete fence above the car park; paved nooks reach into them. */
export const LAWNS: { p: number[]; h: number }[] = [[[60, 149], [55.2, 195.5]], [[54.6, 199.5], [52.8, 214.5]], [[52.4, 219.5], [51.4, 233]]].map(([a, b]) => ({ h: 0.12, p: strip(MUA, 1, 3.9, 8.9, [a![0]!, a![1]!], [b![0]!, b![1]!], 0.3) })).concat({ h: 0.12, p: [-82.2, 213, -83.9, 217.6, -84.8, 220, -86.4, 223.2, -87.2, 221.5, -88.2, 217.6, -89.2, 213.4] }, { h: 0.12, p: strip(MUK, 1, 3.4, 8.6, [65.8, 101], [66, 73], 0.4) }, ...TEKEL_ISLES);
/** Ground beside the streets, tones of the ground shader: 24 bare earth, 26 dry grass. */
/** The strip under the cedars by the square is covered with bark. */
export const BARK: number[][] = [...TEKEL_BARK, strip(MUK, 1, 3.2, 8.8, [65.8, 101.4], [66, 72.6], 0.2), [-82, 212.8, -83.6, 217.6, -84.6, 220, -86.4, 223.6, -87.4, 221.5, -88.4, 217.6, -89.4, 213.2]];
export const GROUND: { c: number; p: number[] }[] = [...TEKEL_FLOORS, ...ADA_FLOORS, ...FACILITY_FLOORS, { c: 24, p: [-16.4, -2.4, -19.2, -3.4, -20.4, -1.6, -18.2, 0.4, -16.8, 0.2] }, { c: 24, p: [-25.6, 5.3, -23.9, 5, -23, 8, -23.6, 12, -22, 14.8, -24.5, 14.9, -25.7, 13.6] }, { c: 26, p: [-25.7, 7.4, -24.6, 7.8, -24.5, 11.6, -25.7, 12] }, { c: 24, p: [-14.4, 5.2, -15.8, 4.4, -17.6, 7, -19.4, 11.8, -20.6, 14.6, -19.5, 14.9] }, { c: 30, p: [-19.4, -5, -26.9, 4.8, -25.9, 5, -25.8, 14.4, -24.6, 15, -19.4, 15, -13.7, 5.9, -10.6, 0] }, // the car park beside VakıfBank: worn concrete with bare earth
  { c: 34, p: [36.2, -13, 43, -13, 41.5, 11, 37.4, 12, 37.4, 19.3, 27.3, 19.3, 28.2, 14.5, 35.8, -5] }, { c: 24, p: [25.5, 264, 41.5, 265.2, 42.5, 277.6, 27.5, 271.5] }];

/** Sidewalk patterns, as numbers the ground shader knows: grey slabs with a yellow strip and pinkish slabs (Park Sokak); the usual one with dark cross bands and a brick strip along the houses; dark slabs with cream bands (Bayram); pink and grey fields with slanting bands; pink blocks (both Muammer Aksoy). */
export const WALKS = { gri: 0, plaka: 160, bant: 180, krem: 215, alan: 235, pembe: 247, /** Tekel Meydanı and Okul Sokak: the same as bant and pembe, paler, no yellow strip */ levha: 192, parke: 251 } as const;
/**
 * How traffic flows in the middle of the town, as the owner drew it on the satellite picture (data/ref/trafik-akisi-carsi.webp): beginning and
 * end of every street, all of them one-way. This drawing wins over the map; the directions themselves are in tools/overrides.json, and
 * tests/akis.test.ts holds the two together. `sign`: signs stand at its ends (layout.ts).
 */
export const FLOW: { name: string; from: readonly [number, number]; to: readonly [number, number]; sign?: boolean; /** The sign at the far end stands so many metres inside: at the corner it would seem to close the next street. */ deep?: number }[] = [
  { name: 'İstiklal Caddesi', from: [14.7, -27.9], to: [-13.7, 47] }, { name: 'İstiklal Caddesi', from: [-13.7, 47], to: [-35.6, 105], sign: true },
  { name: 'Kıbrıs Şehitleri Caddesi', from: [-13.7, 47], to: [67.3, 54.2], sign: true },
  { name: 'Kıbrıs Şehitleri Caddesi', from: [67.3, 54.2], to: [170.7, 73.6] }, { name: 'Kıbrıs Şehitleri Caddesi', from: [171.6, 64.9], to: [67.3, 54.2] }, // the main bridge
  { name: 'İnönü Caddesi', from: [67.3, 54.2], to: [73.2, -3.5] },
  { name: 'Kasaplar Sokak', from: [73.2, -3.5], to: [14.7, -27.9], sign: true },
  { name: 'Muammer Aksoy Caddesi', from: [49.7, 282], to: [65.9, 126] }, { name: 'Muammer Aksoy Caddesi', from: [65.9, 126], to: [67.3, 54.2], sign: true },
  { name: 'Park Sokak', from: [65.9, 126], to: [-35.6, 105], sign: true, deep: 9 },
  { name: 'Bayram Sokak', from: [-35.6, 105], to: [-81.8, 221.4], sign: true },
  { name: 'Hasan Özden Sokak', from: [-81.8, 221.4], to: [-27, 248.7], sign: true }, { name: 'Hasan Özden Sokak', from: [-27, 248.7], to: [49.7, 282], sign: true },
  { name: 'Çan Caddesi', from: [-35.6, 105], to: [-27, 248.7], sign: true },
];
/** Block paving with pale arrows across it, close together or every eight metres; old cobbles laid in fans. */
export const ROADS = { sik: 212, /** lighter blocks, as in Hasan Özden Sokak */ acik: 222, ok: 228, /** the same blocks without arrows, at junctions */ duz: 237, /** no gutter either: the open space before the bridge */ acikalan: 239, kup: 190, /** the same stones, paler: Kesenkeş */ acikkup: 165, /** smooth, pale old asphalt */ soluk: 120 } as const;
/** Metres along the whole street, across its pieces: bands and arrows run on without a jump. */
const LINES: Record<string, Line[]> = { 'İstiklal Caddesi': [IST, { h: 3.4, p: [-30.8, 88.9, -33.4, 98, -35.6, 105] }, ISN], 'Bayram Sokak': [BAY, TEKEL_BAY], 'Okul Sokak': [TEKEL_OKUL, TEKEL_UP], 'Çan Caddesi': [{ ...CAN, back: 400 }, CANG], 'Hasan Özden Sokak': [HAS], 'Muammer Aksoy Caddesi': [MUA, MUK, MUAG], 'Kasaplar Sokak': [{ ...KAS, back: 400 }], 'Park Sokak': [{ ...PAR, back: 400 }], 'İnönü Caddesi': [INO], 'Kurtuluş Caddesi': [KUR], 'Atatürk Caddesi': [ATA], 'Kesenkes Sokak': [KES] };
export function runOf(name: string, x: number, z: number): number | undefined { const l = LINES[name]; if (!l || !inside(x, z)) return undefined; let best = 1e9, run = 0; for (const q of l) { const t = along(q.p, x, z), [px, pz] = lineAt(q.p, t), d = Math.hypot(px - x, pz - z); if (d < best) (best = d), (run = q.back ? q.back - t : t); } return best < 14 ? run : undefined; }
export interface Row { k: Kind; /** 1 = right of the drawing direction, -1 = left. */ g: 1 | -1; /** Metres from the kerb, negative on the carriageway. */ off: number; step: number; /** First one after so many metres of street. */ t?: number; tint?: readonly number[]; yaw?: number; /** Only inside x0, z0, x1, z1. */ in?: readonly number[] }
export interface Look { name: string; in?: readonly number[]; road?: keyof typeof ROADS; walk?: keyof typeof WALKS; /** Left side, where it differs. */ left?: keyof typeof WALKS; /** Yellow and white kerb on the right side. */ kerb?: boolean; rows: Row[]; cars?: { g: 1 | -1; off: number; step: number; fill: number; in: readonly number[]; /** Nose to the kerb instead of nose to tail. */ nose?: true }[] }
const posts = (step: number, ...more: Partial<Row>[]): Row[] => ([1, -1] as const).map((g, i) => ({ k: 'baba' as const, g, off: 0.32, step, t: 3 + i * step * 0.5, ...more[i] }));
export const LOOKS: Look[] = [
  { name: 'İstiklal Caddesi', in: [-45, -28, 14, 110], road: 'ok', walk: 'bant', rows: [...posts(4.6), { k: 'yay', g: 1, off: 0.5, step: 27, t: 12 }, { k: 'kova', g: -1, off: 0.7, step: 47, t: 33 }], cars: [{ g: 1, off: 1.05, step: 5.6, fill: 0.85, in: [-14, 24, 0, 41] }] },
  { name: 'İstiklal Caddesi', in: [-14, -126, 40, -26], road: 'ok', walk: 'bant', rows: [{ k: 'baba', g: 1, off: 0.32, step: 4.6, t: 3, in: [0, -61, 40, -26] }, { k: 'baba', g: -1, off: 0.32, step: 4.6, t: 5, in: [0, -61, 40, -26] }, { k: 'yay', g: -1, off: 0.5, step: 27, t: 14 }, { k: 'kova', g: 1, off: 0.7, step: 44, t: 38 }] },
  { name: 'Çan Caddesi', in: [-40, 100, -20, 250], road: 'soluk', walk: 'bant', rows: [...posts(4.5), { k: 'direk', g: 1, off: 0.5, step: 18, t: 8, in: [-40, 118, -20, 250] }, { k: 'kova', g: -1, off: 0.7, step: 52, t: 30, in: [-40, 132, -20, 250] }] },
  { name: 'Çan Caddesi', in: [-40, 250, -15, 513], road: 'duz', walk: 'bant', rows: [...posts(3.2), { k: 'yay', g: 1, off: 0.5, step: 27, t: 12 }] },
  { name: 'Muammer Aksoy Caddesi', in: [-30, 345, 60, 513], road: 'kup', walk: 'bant', rows: [{ k: 'direk', g: -1, off: 0.5, step: 28, t: 12 }] },
  { name: 'Kavaklık Caddesi', in: [-30, 405, 22, 460], road: 'duz', walk: 'bant', rows: [{ k: 'baba', g: 1, off: 0.32, step: 3, t: 4 }, { k: 'baba', g: -1, off: 0.32, step: 3, t: 4 }] },
  { name: 'Bayram Sokak', in: [-90, 100, -30, 226], road: 'ok', walk: 'krem', rows: [{ k: 'teker', g: 1, off: 0.2, step: 7.5, t: 4 }, { k: 'teker', g: -1, off: 0.2, step: 7.5, t: 6, in: [-72, 100, -30, 194] }, { k: 'baba', g: -1, off: 0.32, step: 1.5, in: [-90, 195, -60, 219] }, { k: 'yay', g: -1, off: 0.5, step: 25, t: 14 }], cars: [{ g: 1, off: 0.8, step: 5.8, fill: 0.7, in: [-80, 170, -57, 210] }] },
  { name: 'Bayram Sokak', in: [-126, 226, -80, 318], road: 'ok', walk: 'levha', rows: [{ k: 'teker', g: 1, off: 0.2, step: 2.6, t: 14 }, { k: 'teker', g: -1, off: 0.2, step: 2.6, t: 14 }, { k: 'yay', g: 1, off: 0.5, step: 26, t: 20 }] },
  { name: 'Okul Sokak', in: [-140, 314, -112, 372], road: 'ok', walk: 'parke', rows: [], cars: [{ g: 1, off: 1.05, step: 5.7, fill: 0.8, in: [-134, 331, -120, 349] }, { g: -1, off: 1.05, step: 5.7, fill: 0.7, in: [-130, 356, -116, 361.5] }] },
  { name: 'Okul Sokak', in: [-174, 366, -128, 456], road: 'duz', walk: 'parke', rows: [], cars: [{ g: 1, off: 1.05, step: 5.6, fill: 0.7, in: [-164, 389, -138, 428] }] },
  { name: 'Hasan Özden Sokak', road: 'acik', walk: 'bant', rows: [...posts(3.6), { k: 'yay', g: -1, off: 0.5, step: 24, t: 11 }, { k: 'kova', g: -1, off: 0.7, step: 44, t: 25 }], cars: [{ g: 1, off: 0.4, step: 5.4, fill: 1, in: [-65.5, 229, -60, 240] }, { g: -1, off: 1, step: 5.4, fill: 0.8, in: [28, 266, 43, 280] }] },
  { name: 'Muammer Aksoy Caddesi', in: [40, 128, 80, 345], road: 'kup', walk: 'alan', left: 'pembe', kerb: true, rows: [{ k: 'direk', g: -1, off: 2.7, step: 30, t: 15 }, { k: 'duba', g: -1, off: 1.9, step: 31, t: 22, tint: [0xe4561f] }], cars: [{ g: -1, off: 1.05, step: 5.7, fill: 0.86, in: [44, 139, 64, 261] }] },
  { name: 'Muammer Aksoy Caddesi', in: [55, 50, 80, 128], road: 'duz', walk: 'bant', rows: [{ k: 'direk', g: -1, off: 0.5, step: 20, t: 9 }] },
  { name: 'İnönü Caddesi', in: [55, -5, 85, 56], road: 'acikalan', walk: 'bant', rows: [] },
  { name: 'Kıbrıs Şehitleri Caddesi', in: [-16, 40, 84, 68], road: 'duz', rows: [] }, // its lamps and motorcycles come with the square (places.ts, buildings/meydan.ts)
  { name: 'İstiklal Caddesi', in: HAMDIBEY, road: 'duz', walk: 'bant', kerb: true, rows: [], cars: ([1, -1] as const).map((g) => ({ g, off: 2.3, step: 2.75, fill: 0.82, in: g > 0 ? [-522, -720, -499, -682] : [-512, -722, -482.5, -678], nose: true as const })) }, { name: 'Kozpınar Caddesi', in: HAMDIBEY, road: 'duz', walk: 'bant', rows: [] }, { name: 'Çan Caddesi', in: SAKARYA, road: 'duz', walk: 'bant', kerb: true, rows: [] }, { name: 'Mumcular Caddesi', in: SAKARYA, road: 'duz', walk: 'bant', rows: [] }, { name: 'Çiçeklidede Sokak', in: SAKARYA, road: 'duz', walk: 'plaka', rows: [] }, { name: 'Zümrüt Sokak', in: HAMDIBEY, road: 'duz', walk: 'plaka', rows: [] },
  { name: 'Kasaplar Sokak', road: 'ok', walk: 'bant', rows: [] },
  { name: 'Kurtuluş Caddesi', in: [-62, -80, -20, 92], road: 'sik', walk: 'bant', rows: [{ k: 'baba', g: 1, off: 0.32, step: 2.7, t: 2, in: [-60, -80, -20, -34] }, { k: 'baba', g: 1, off: 0.32, step: 2.7, t: 2, in: [-60, -20, -20, 40] }, { k: 'baba', g: 1, off: 0.32, step: 2.7, t: 2, in: [-60, 46.5, -20, 87] }, { k: 'baba', g: -1, off: 0.32, step: 2.7, t: 1, in: [-60, -80, -20, -48.5] }, { k: 'baba', g: -1, off: 0.32, step: 2.7, t: 1, in: [-60, -41, -20, -26] }, { k: 'baba', g: -1, off: 0.32, step: 2.7, t: 1, in: [-60, -9, -20, 86] }] },
  { name: 'Atatürk Caddesi', in: [-92, -56, 6, 6], road: 'sik', walk: 'bant', rows: [{ k: 'baba', g: -1, off: 0.32, step: 2.8, t: 1.5, in: [-26, -40, -1, 6] }, { k: 'baba', g: 1, off: 0.32, step: 2.8, t: 2, in: [-90, -56, -41, -20] }, { k: 'baba', g: -1, off: 0.32, step: 2.8, t: 1, in: [-90, -60, -46, -20] }] },
  { name: 'Kesenkes Sokak', road: 'acikkup', walk: 'plaka', rows: [] }, // closed to traffic by its own sign; tables and motorcycles stand in it
  { name: 'Park Sokak', road: 'sik', walk: 'plaka', rows: [{ k: 'yay', g: 1, off: 0.35, step: 19, t: 9 }, { k: 'baba', g: 1, off: 0.25, step: 2.6, t: 12 }, { k: 'baba', g: -1, off: 0.25, step: 2.6, t: 40, in: [0, 100, 31.5, 120] }] },
];
export const lookOf = (name: string | undefined, x: number, z: number): Look | undefined => (!name || !inside(x, z) ? undefined : LOOKS.find((q) => q.name === name && (!q.in || (x > q.in[0]! && x < q.in[2]! && z > q.in[1]! && z < q.in[3]!))));

/** Rows along a line that is no road: the pierced concrete fence above the car park. */
export const FENCES: { p: number[]; k?: 'moloz' | 'halatcit' }[] = [...ADA_FENCES, ...[strip(MUA, 1, 9, 9, [60.2, 147.6], [51.2, 234.6]), strip(MUA, 1, 4.3, 4.3, [51.2, 234.6], [49.9, 276]), strip(MUA, 1, 4.3, 4.3, [65.6, 128], [60.4, 147.6]), strip(MUK, 1, 3.6, 3.6, [65.9, 125], [65.8, 101.5]), strip(MUK, 1, 8.7, 8.7, [65.8, 101.5], [66.1, 72])].map((p): { p: number[]; k?: 'moloz' } => ({ p: p.slice(0, p.length / 2) })).concat({ k: 'moloz', p: [84.3, 1, 84.1, 37, 82.4, 38.9] })]; // the last: rubble wall behind the minibus stop
/** Loose pieces: kind, x, z, yaw, tint. */
export const PIECES: readonly (readonly [Kind, number, number, number, number?])[] = [
  ...ADA_PIECES, ...FACILITY_PIECES,
  ...[0, 1, 2, 3].map((i) => ['raf', 36 + i * 1.95, 116.2 + i * 0.38, -0.19, 0xe9eaea] as const),
  ...[0xb23a30, 0x17191b, 0xcdbf9c, 0x17191b, 0x3c8a4a, 0xb23a30].map((tint, i) => ['camdurak', 80.85 - i * 0.215, 4.6 + i * 4.3, -1.62, tint] as const), ['duraklevha', 78.9, 32.3, Math.PI] as const, ['direk', 76.7, 42.6, 1.4] as const, ['direk', 79.9, 0.6, 1.62] as const,
  ...[[65.9, 10.2], [65.2, 20], [64.4, 31]].map(([x, z]) => ['trafikkoni', x!, z!, 0] as const), ['kova', 58.4, 21.6, 1.57] as const, ['kova', 59.2, 26.4, 1.57] as const, ['bank', 82.9, 32.8, 1.57] as const, ['bank', 82.9, 35.4, 1.57] as const,
   ...[[72.2, 131], [71.6, 141], [66.6, 176], [63.6, 192], [59.4, 224], [71.4, 78], [71.2, 94]].map(([x, z]) => ['tabla', x!, z!, 0] as const),
  ['saksi', ...spot(PAR, -1, 0.7, -2.2, 112.6), -0.2], ['saksi', ...spot(PAR, -1, 0.7, 0.4, 113.2), -0.2],
  ['solayok', 22, -34, Math.atan2(-0.305, 0.952)], ['ilerisag', 18.85, -76.1, Math.atan2(0.38, 0.925)], ['kova', 17.4, -75.9, 1.9], ['saksi', 9.2, -27.2, 0.3], ['saksi', 17.2, -20.7, 0.3], ['havuz', -37.9, 119.7, 0.4], ['bank', -36.2, 117.4, -1.35], ['oymabank', -39.7, 123.4, 0.4], ['misir', -36.3, 123.6, 0.4], ...[[-43.4, 121.5], [-43.9, 123.4], [-44.4, 125.3], [-44.9, 127.2]].map(([x, z]) => ['koni', ...spot(BAY, -1, 0.35, x!, z!), 0] as const),
  ['yuk', ...spot(CAN, -1, 1.75, -30, 142), 1.57], ['yuk', ...spot(CAN, 1, 1.75, -28.7, 214), -1.57], ['yuk', ...spot(IST, 1, 0.5, -2.8, 22), 1.95], ['yuk', ...spot(BAY, 1, 0.5, -59, 165), 1.95], ['yuk', ...spot(BAY, 1, 2.35, -73.6, 201), 1.95], ['yuk', 44, 276.4, 0.42],
  ...[[-26.7, 118.6, 1.57], [-33.8, 131.6, -1.57], [-33.6, 164, -1.57], [-26, 205, 1.57], [-32.6, 213, -1.57], [-24.4, 243, 1.57], [-62.4, 160.6, -1.2], [9.4, 262.2, 2.7], [45, 276.7, 0]].map(([x, z, a]) => ['dolap', x!, z!, a!] as const),
  ...[[62.6, 150], [61.6, 157], [60, 167], [56.4, 192], [54.7, 203], [52.4, 222]].map(([x, z]) => ['reklam', x! + 8.4, z!, 1.5] as const),
  ['bank', 62.2, 197.4, -1.45], ['bank', 60, 217, -1.45], ['kova', 58.9, 200.5, 1.6],
  ...TEKEL_PIECES,
  ['girilmez', 51.6, 347.4, 0.71] as const, ['girilmez', 101, 395.2, -2.3] as const, ...[[57.6, 353], [72, 374.6], [84.6, 387.4], [96, 396.8]].map(([x, z]) => ['ovalsaksi', x!, z!, 0.8] as const), ...[[60.4, 356.6], [71.4, 369.4], [83, 381.4], [93.4, 390.2]].map(([x, z]) => ['kivrik', x!, z!, 0.7] as const), // the street of Lato
  ['pota', 201.6, 168.4, Math.PI / 2 - 0.1] as const, ['pota', 229, 165.4, -Math.PI / 2 - 0.1] as const, ['oyun', 251, 105.4, 0.3] as const, ...[[277.6, 104, 1.57], [277.4, 112, 1.57], [270, 121.4, 2.8], [250, 119.4, 3.2], [229, 121, 3], [266, 134, -1.57], [266.4, 146, -1.57]].map(([x, z, a]) => ['bank', x!, z!, a!] as const), ...[[283.8, 108], [259.4, 126.6], [233, 126.4], [260, 144]].map(([x, z]) => ['lamba', x!, z!, 0] as const), // 100. Yıl Parkı
  ...Array.from({ length: 11 }, (_, i) => ['beyazcit', 54.9, 285.5 + i * 2, Math.PI / 2] as const), ...[[54, 345.2], [52.4, 338], [52.2, 331]].map(([x, z]) => ['saksi', x!, z!, 0.2] as const), ['camdurak', 53.6, 324, -Math.PI / 2] as const, // tea garden and Bayram Market
  // motorcycles where they always stand: x, z of the first, how many, metres between them
  ...([[BAY, -1, 0.9, -51.2, 147, 6, 1.15], [MUA, -1, 1.1, 60.6, 160, 5, 1.05], [MUA, -1, 1.1, 57.9, 180, 6, 1.05], [MUA, -1, 1.1, 55.1, 200, 6, 1.05], [HAS, 1, 0.9, 20, 269.6, 3, 1.1], [IST, 1, 1, -17.6, 58, 3, 1.1]] as const).flatMap(([q, g, o, x, z, n, d], k) => Array.from({ length: n }, (_, i) => { const t = along(q.p, x, z) + i * d, [px, pz, dx, dz] = lineAt(q.p, t), w = g * (q.h + o); return ['moto', px - dz * w, pz + dx * w, Math.atan2(dz * g, -dx * g) + ((i * 7 + k) % 5) * 0.06, [0xb01e22, 0x202225, 0xe8e8e8, 0x1d3a8e, 0x9e1b1b, 0x5b6066][(i + k) % 6]!] as const; })),
  // Kurtuluş, Atatürk, Kesenkes: planters before the bank, signs, buckets, cabinets, lamps
  ['ovalsaksi', -33.1, -13.7, 0.35], ['ovalsaksi', -31.2, -14.5, 1.05], ['yuk', -25.1, -10.1, 2.6], ['yuk', -20.4, -7.1, 2.6], ['dolap', -20.7, -6, -0.53], ['dolap', -39.3, 16.4, -1.57], ['dolap', -38.2, 77.6, -1.57],
  ['solayok', -33.6, -25.4, 1.9], ['solayok', -2.3, -3.5, 1.05], ['sagayok', -39.9, -34.6, 0], ['sagayok', -37.5, 39.6, 0], ['levhacik', 11.6, -30.85, -1.9],
  ...[[KUR, -1, -36.2, -27.8], [KUR, 1, -35.7, -5.5], [KUR, -1, -35.6, -1.2], [KUR, 1, -35.3, 14.9], [KUR, -1, -35.1, 29.4], [KUR, -1, -34.7, 55.4], [KUR, 1, -34.6, 58], [ATA, 1, -28, -15.6], [ATA, 1, -19.6, -10.8], [ATA, -1, -52, -30.2]].map(([q, g, x, z]) => ['kova', ...spot(q as Line, g as 1, 0.7, x as number, z as number), g === 1 ? 1.57 : -1.57] as const),
  ['yay', ...spot(ATA, 1, 0.6, -45, -26), -0.53], ['yay', ...spot(ATA, 1, 0.6, -56, -32.7), -0.53], ['yay', ...spot(ATA, -1, 0.6, -28.2, -15.8), 2.61], ['yay', ...spot(ATA, 1, 0.7, -21.4, -11.8), -0.53], ['yay', ...spot(ATA, -1, 0.6, -14.9, -8), 2.61], ['yay', ...spot(ATA, 1, 0.8, -4.6, -1.9), -0.53], ['yay', ...spot(ATA, -1, 0.6, -0.4, 0.6), 2.61],
  ['direk', ...spot(KUR, 1, 1.4, -35.9, -18.4), -1.57], ['direk', ...spot(KUR, 1, 0.7, -35.3, 15.6), -1.57], ['direk', ...spot(KUR, 1, 0.8, -34.9, 45.4), -1.57], ['direk', ...spot(KUR, -1, 0.7, -38.6, -61), 1.57], ['direk', ...spot(KES, 1, 0.3, -24.6, -41.3), -0.33],
  // cars left in the car park, motorcycles along Kurtuluş and Kesenkes
  ['kamyonet', -284, 1150.2, 0.03, 0x8f9498], ['kamyonet', -287.2, 1150.4, 0, 0x8f9498], ['kamyonet', -290.4, 1150.3, 3.16, 0xe9e9e6], // the forestry office's pickups
  ['kamyonet', -14.2, 3, 2.64, 0xf0efec], ['kamyonet', -18, 9.6, 2.58, 0xf0efec], ['hatch', -20.9, 1.2, 2.6, 0xf2f2f0], ['sedan', -23.4, 8.9, 2.9, 0x8d9196],
  ...([[-33.3, -26.6, 0.3, 0x2b2d30], [-32.8, 10.7, 0.25, 0x202225], [-32.7, 21.8, 0.3, 0xb01e22], [-32.7, 23.1, 0.3, 0x9aa0a4], [-39.4, -36.2, 2.9, 0xb01e22], [4.3, -33.4, 1.25, 0xd9822b], [2.2, -34.25, 1.25, 0x3a2c2a], [-1.9, -35.7, 1.25, 0xe8e8e8], [2.8, -29.85, 1.25, 0x202225], [0.9, -30.5, 1.25, 0x9e1b1b], [-11.6, -34.9, 1.25, 0x2b2d30], [-14.6, -39.95, 1.25, 0xe8e8e8]] as const).map(([x, z, a, c]) => ['moto', x, z, a, c] as const),
  ['sarma', -86.9, 216.4, 1.33], ['cift', -85.4, 219, 1.2],
  ...[[43.7, -15.1], [53.4, -12.5], [58, -11.1], [64.4, -8.1]].map(([x, z], i) => ['yay', ...spot(KAS, -1, 5.7, x!, z!), Math.PI + (i > 1 ? 0.4 : 0.25)] as const), ['yay', ...spot(KAS, 1, 0.4, 27, -20.8), 0.3],
  ...([['duba', 0.6, 43.5, -15.2], ['duba', 2.6, 43.5, -15.2], ['duba', 4.6, 43.5, -15.2], ['duba', 0.6, 58, -11.1], ['duba', 2.6, 58, -11.1], ['duba', 4.6, 58, -11.1], ['top', 1.6, 49.4, -13.7], ['katmer', 3.6, 49.4, -13.7], ['katmer', 2.4, 53.5, -12.5], ['katmer', 2, 63.6, -8.6], ['top', 3.8, 64.4, -8.1]] as const).map(([k, o, x, z]) => [k, ...spot(KAS, -1, o, x, z), 0, k === 'duba' ? 0xe8b01e : 0xffffff] as const),
];
/** Clipped hedges round the beds in front of the covered market. */
export const BEDS: number[][] = [...TEKEL_BEDS, strip(KAS, -1, 0.5, 4.8, [48.2, -14], [50.6, -13.3]), strip(KAS, -1, 0.5, 4.8, [52.9, -12.6], [54, -12.3]), strip(KAS, -1, 0.5, 4.8, [62.6, -9.1], [65.6, -7.5])];
/** Trees seen there: kind, x, z, height, crown radius; the trunks are whitewashed. Small ones stand in a round cast grate. */
export const TREES: readonly (readonly [Species, number, number, number, number, (1 | 2)?])[] = [
  ...TEKEL_TREES, ['ihlamur', 5.1, 11, 8.4, 2.8], ['akcaagac', 3.4, 16.6, 8.6, 3], ['akcaagac', -2.6, 32.5, 8.4, 3], ['akcaagac', -5, 39, 9, 3.4], ['ihlamur', -7.2, 19.5, 8.8, 2.3], ['cinar', -3.5, 10.6, 9, 3.2], ['akcaagac', -15.4, 67, 3, 0.9],
  // Kurtuluş and Atatürk; 2 = neither whitewashed nor in a grate
  ['zeytin', -24.9, 7.2, 1.7, 0.9, 2], ['zeytin', -24.8, 9.4, 1.4, 1, 2], ['zeytin', -24.4, 12.2, 1.8, 1, 2], ['zeytin', -21.6, 14, 1.3, 0.9, 2], // weeds at the back of the car park
  ['cinar', -33.7, -23, 9.6, 3.6], ['cam', -28.9, -19.6, 6.4, 1.7], ['ihlamur', -39.9, -38.6, 8.8, 3, 2], ['sedir', -42.6, -29.4, 11.5, 3], ['ihlamur', -31.9, 18.4, 8.4, 2.6], ['cinar', -31.7, 49.9, 9.6, 1.8], ['ihlamur', -31.5, 56.4, 10.4, 2.3], ['akasya', -38.8, -12.3, 3.2, 1, 2], ['akasya', -38.7, -4, 3.1, 1, 2], ['meyve', -38.2, 31.4, 3, 1.1, 2], ['akasya', -36.3, 79.8, 3.2, 1, 2], ['akcaagac', -20.8, -42.1, 5.6, 2, 2], ['akcaagac', -41.3, -61.5, 6.4, 1.9, 2], ['ihlamur', -35.4, -57, 7, 2.2, 2],
  ...[[-33.1, 156], [-33, 176], [-32.2, 197], [-26.6, 141], [-26.4, 149.5], [-26.5, 162], [-26, 182], [-25.4, 227], [-31.4, 226]].map(([x, z]) => ['akasya', x!, z!, 3.4, 1.15, 1] as const),
  ...[[-54.4, 163.2], [-50.4, 151], [-66.6, 194.6]].map(([x, z]) => ['akcaagac', x!, z!, 3.8, 1.2, 1] as const), ['cinar', -62.4, 183.2, 13, 4.6], ['cinar', -35, 128.6, 11, 3.8], ['cinar', -44.6, 114.6, 8.6, 3], ['zeytin', -42, 108.8, 3.4, 1.2],
  ...[[-83.4, 214.6], [-84.3, 216.6], [-85.6, 219.6], [-86.6, 221.6], [-88.2, 214.2]].map(([x, z]) => ['ihlamur', x!, z!, 5.2, 1.8] as const),
  ['sedir', 70.4, 153, 18, 5.3], ['fistikcami', 68.4, 162, 13, 5], ['sedir', 66.8, 171, 19, 5.4], ['sedir', 65.4, 179.4, 17, 4.8], ['fistikcami', 64.2, 187.6, 13, 5], ['sedir', 62.9, 193, 18, 4.8], ['sedir', 62.2, 202, 19, 5.4], ['sedir', 60.6, 210, 18, 5.1], ['fistikcami', 59.6, 221.6, 12, 4.8], ['sedir', 58.6, 229.6, 17, 4.8],
  ['fistikcami', 82.6, 30.4, 12, 4.8], ['fistikcami', 82.9, 20.4, 13, 5.2], ['cam', 82.8, 10.6, 14, 4.6], ['fistikcami', 82.6, 1.8, 12, 4.8],
  ['sedir', 75.2, 75, 14, 4.2], ['sedir', 74.8, 81.6, 16, 4.6], ['sedir', 74.6, 88.6, 17, 5.0], ['sedir', 74.4, 95, 16, 4.6], ['sedir', 73.8, 100.4, 15, 4.3],
];
/** Side streets here have the same dark blocks, without arrows: judged by the middle of the road, so that none changes its colour half way. */
export const inCarsi = (x: number, z: number) => x > CARSI[0] && x < CARSI[2] && z > -45 && z < CARSI[3];
export const inPocket = (x: number, z: number) => inside(x, z) && POCKETS.some((q) => inPoly(x, z, q.p));

