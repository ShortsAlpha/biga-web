import { inPoly, lineAt, lineLen } from './geo';
import type { Kind, Species } from './layout';

/**
 * Adapark between Bahtiyar Çavuş Sokak and the river, as it is (docs/gezi/adapark.md; satellite picture and Street View of August 2024): round plaza, cage pitch
 * and obstacle course in the north; restaurant, playground, flower plaza and courts in the middle; football pitch and car park in the south.
 * Pure data; taken over by carsi.ts, layout.ts and index.ts. Buildings and playthings are in buildings/adapark.ts, the street and the two walks in tools/overrides.json ("ada").
 */
const BOX = [-314, -1136, -126, -556] as const;
/** Bahtiyar Çavuş along the park, north to south, as the Street View car drove it. */
export const ADA_STREET = [-277.5, -1123, -278.6, -1116, -293, -1030, -304.5, -966.2, -311, -895.5, -311.5, -843, -297.5, -787, -253.5, -711, -243, -694, -213.5, -647, -208.8, -639, -174.5, -597.9, -160, -579];
/** Middle of the broad concrete walk along the river, north to south. */
export const ADA_WALK = [-246, -1100.4, -243, -1094, -240.6, -1083, -242.5, -1070, -248.3, -1060, -258, -1044.6, -265, -1034.8, -279, -1018, -287.4, -1000, -293, -976, -296.4, -956.7, -299, -930, -299, -905, -295.6, -882, -289.8, -869.5, -283, -858.6, -271.6, -844.4, -260, -832.6, -252.6, -825.4, -236.9, -807.9, -219.6, -789.7, -201.3, -771.5, -186.5, -756.6, -175, -740.7, -168, -723.6, -159.8, -700, -152.5, -682, -148.6, -666, -144.5, -634, -140, -606.6, -135.4, -565.6];
const SW = 3.5;
/** The line moved `o` metres to its left (towards the river for both lines above), between two values of z. */
export function beside(p: readonly number[], o: number, z0 = -1e9, z1 = 1e9, step = 5): number[] {
  const q = p as number[], L = lineLen(q), n = Math.ceil(L / step), out: number[] = [];
  for (let i = 0; i <= n; i++) { const [x, z, dx, dz] = lineAt(q, Math.min(L - 0.001, (i * L) / n)); if (z >= z0 && z <= z1) out.push(+(x + dz * o).toFixed(2), +(z - dx * o).toFixed(2)); }
  return out;
}
const back = (p: number[]): number[] => Array.from({ length: p.length / 2 }, (_, i) => p.slice(p.length - 2 * i - 2, p.length - 2 * i)).flat();
const band = (p: readonly number[], h: number, step = 5): number[] => [...beside(p, -h, undefined, undefined, step), ...back(beside(p, h, undefined, undefined, step))];
const round = (x: number, z: number, r: number, n = 28, wave = 0, k = 0): number[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.28319, q = r * (1 - wave * (1 - Math.abs(Math.cos((a * k) / 2)))); return [+(x + Math.sin(a) * q).toFixed(2), +(z - Math.cos(a) * q).toFixed(2)]; }).flat();
/** Petals or rays round a point: `n` kites from r0 to r1, widest (half angle w) at rm. */
const kites = (x: number, z: number, n: number, r0: number, rm: number, r1: number, w: number, turn = 0): number[][] => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * 6.28319, at = (r: number, b: number) => [+(x + Math.sin(a + b) * r).toFixed(2), +(z - Math.cos(a + b) * r).toFixed(2)]; return [...at(r0, 0), ...at(rm, w), ...at(r1, 0), ...at(rm, -w)]; });
/** Rectangle by a corner, the directions of its sides (unit vector u, v to the right of it) and u0, v0, u1, v1. */
const rect = (o: readonly [number, number], u: readonly [number, number], a: number, b: number, c: number, d: number): number[] => { const at = (s: number, t: number) => [+(o[0] + u[0] * s - u[1] * t).toFixed(2), +(o[1] + u[1] * s + u[0] * t).toFixed(2)]; return [...at(a, b), ...at(c, b), ...at(c, d), ...at(a, d)]; };

/** Everything between the street and the river walk. */
export const ADA_PARK: number[] = [...beside(ADA_STREET, 5.4, -1120, -637), -168, -634.5, ...back(beside(ADA_WALK, SW, -1101, -634)), -262, -1122];
/** The round plaza in the north, the flower plaza in the middle: x, z, radius. */
export const ADA_ROUND = [-261.7, -1080, 16] as const, ADA_FLOWER = [-228, -748.2, 16] as const;
/** The cage pitch, the obstacle course and the three islands of the playground. */
export const ADA_CAGE = [-267.8, -1114, -249.5, -1111, -251, -1101, -269, -1104];
/** Obstacle course: from its northern end, 46 m to the south, 6.7 m wide; the half at the street is blue, the other one orange. */
export const ADA_COURSE = { at: [-272, -1067] as const, u: [-0.2433, 0.9699] as const, l: 46, w: 6.8 };
export const ADA_PLAY = { nest: [-261.6, -816.9, 8] as const, towers: [-277.5, -803.2, 8] as const, navy: [-252.5, -799.4] as const, small: [-191.5, -740, 5] as const };
/** Multi-purpose court: from its northwest corner along the northern side. */
export const ADA_COURT = { at: [-203.2, -722.8] as const, u: [0.9797, -0.2007] as const, l: 30.6, w: 29.4 };
/** Football pitch as on the map. */
export const ADA_PITCH = [-194.5, -684.8, -163.5, -691, -153.5, -641, -184.5, -634.8];
/** Car park south of the pitch. */
export const ADA_CARPARK = [-203, -633.5, -196, -637.5, -186, -632.6, -152, -639, -148.4, -634, -143.8, -606, -139.8, -575, -151, -574, -167, -594];
/** Open-air tables north of the restaurant, on paving with zigzag bands. */
export const ADA_TABLES = [-292.6, -861.4, -279, -848.4, -290.6, -833.8, -297.2, -829, -302.2, -847.6];

const C = ADA_COURSE, wavy = (t: number) => C.w / 2 + Math.sin(t * 0.42) * 0.9, course = (a: (t: number) => number, b: (t: number) => number): number[] => { const at = (s: number, t: number) => [+(C.at[0] + C.u[0] * s + C.u[1] * t).toFixed(2), +(C.at[1] + C.u[1] * s - C.u[0] * t).toFixed(2)], ts = Array.from({ length: 24 }, (_, i) => (i / 23) * C.l); return [...ts.flatMap((s) => at(s, a(s))), ...ts.reverse().flatMap((s) => at(s, b(s)))]; };
const Q = ADA_COURT, court = (a: number, b: number, c: number, d: number): number[] => rect(Q.at, Q.u, a, b, c, d), frame = (a: number, b: number, c: number, d: number, w = 0.07): number[][] => [court(a, b - w, c, b + w), court(a, d - w, c, d + w), court(a - w, b, a + w, d), court(c - w, b, c + w, d)];
const turf = (a: number, b: number, c: number, d: number): number[] => rect([-194.5, -684.8], [0.9806, -0.1961], a, b, c, d), line = (a: number, b: number, c: number, d: number): { c: number; p: number[] }[] => [turf(a, b, c, b + 0.12), turf(a, d - 0.12, c, d), turf(a, b, a + 0.12, d), turf(c - 0.12, b, c, d)].map((p) => ({ c: 47, p }));
const path = (h: number, ...p: number[]): number[] => band(p, h);
/** Zigzag bands across the tables' floor, clipped by the floor itself in chunk.ts: only what lies inside is kept. */
const zig = (k: number): number[] => { const n = 14, at = (i: number, o: number) => { const s = -4 + i * 2, t = k * 3.6 + (i % 2 ? 1.3 : 0) + o; return [+(-292.6 + s * 0.72 - t * 0.44 - 1).toFixed(2), +(-861.4 + s * 0.69 + t * 0.9).toFixed(2)]; }; return [...Array.from({ length: n }, (_, i) => at(i, 0)).flat(), ...Array.from({ length: n }, (_, i) => at(n - 1 - i, 1.35)).flat()]; };
const inside = (p: number[], q: number[]): number[] => { for (let i = 0; i < p.length; i += 2) if (!inPoly(p[i]!, p[i + 1]!, q)) return []; return p; };
/** Zigzag pieces of two metres that lie wholly on the floor. */
const ZIGS = Array.from({ length: 11 }, (_, k) => k - 1).flatMap((k) => { const z = zig(k), n = z.length / 4, out: number[][] = []; for (let i = 0; i + 1 < n; i++) { const a = z.slice(i * 2, i * 2 + 4), j = z.length - 2 * (i + 2), p = inside([...a, ...z.slice(j + 2, j + 4), ...z.slice(j, j + 2)], ADA_TABLES); if (p.length) out.push(p); } return out; });
const F = ADA_FLOWER, R = ADA_ROUND, P = ADA_PLAY;
/**
 * Coloured floors, the uppermost first; tones in groundShader.ts: 40 blue, 41 orange, 42 mint, 43 sand, 44 red, 45 navy, 46 pink, 47 cream, 48 grey-beige slabs, 49 dark and 50 light blocks,
 * 51 brown path, 52 purple, 53 yellow, 54 court blue, 55 court green, 56 mown lawn, 57 and 58 artificial turf; 30 pale concrete, 21 grey blocks.
 */
export const ADA_FLOORS: { c: number; p: number[] }[] = [
  // north: rays of the round plaza, ring of lawn, ring of slabs; obstacle course; cage
  ...kites(R[0], R[1], 10, 2.2, 5.2, 8.5, 0.13).map((p) => ({ c: 47, p })), { c: 47, p: round(R[0], R[1], 2, 16) }, { c: 48, p: round(R[0], R[1], 9) }, { c: 56, p: round(R[0], R[1], 12, 36) }, { c: 48, p: round(R[0], R[1], 15.8, 40) }, { c: 48, p: [-283, -1098, -262, -1098.6, -250, -1100.6, -246, -1094, -252, -1090, -270, -1092, -276, -1066, -286.5, -1064] },
  { c: 40, p: course(() => 0, wavy) }, { c: 41, p: course(wavy, () => C.w) }, { c: 30, p: ADA_CAGE },
  // middle: flower, playground, the small purple one, the court with its lines
  { c: 56, p: round(F[0], F[1], 5, 20) }, ...kites(F[0], F[1], 12, 5, 9.6, 15.4, 0.17).map((p) => ({ c: 47, p })), { c: 46, p: round(F[0], F[1], F[2], 72, 0.07, 12) },
  { c: 43, p: round(P.nest[0], P.nest[1], P.nest[2]) }, { c: 44, p: round(P.towers[0], P.towers[1], P.towers[2]) }, { c: 45, p: [-263.4, -800.4, -261.6, -806.2, -256.2, -809, -244, -810, -241.6, -796, -246, -794, -257, -793.2, -261.8, -794.6] },
  { c: 42, p: [-265.5, -829.6, -242.4, -809.4, -240.4, -793.6, -259.8, -790.4, -275.6, -793, -288.8, -801.6, -286.8, -809.2, -277.5, -819.6] }, { c: 52, p: round(P.small[0], P.small[1], P.small[2]) },
  ...frame(2.6, 5.7, 11.6, 23.7).map((p) => ({ c: 47, p })), { c: 47, p: court(2.6, 14.6, 11.6, 14.8) }, ...frame(15.2, 1.2, 29.6, 28.2).map((p) => ({ c: 47, p })), { c: 47, p: court(15.2, 14.63, 29.6, 14.77) },
  { c: 53, p: court(19.9, 1.2, 24.9, 7) }, { c: 53, p: court(19.9, 22.4, 24.9, 28.2) }, { c: 54, p: court(14.4, 0.4, 30.2, 29) }, { c: 55, p: court(0, 0, 14.4, Q.w) }, { c: 55, p: court(14.4, 0, Q.l, Q.w) },
  // the restaurant's floors
  ...ZIGS.map((p) => ({ c: 50, p })), { c: 49, p: ADA_TABLES }, { c: 48, p: [-298.6, -823, -290.1, -830.6, -276.8, -819.4, -286.4, -808.6] },
  // paths: river walk, the axis through the flower, brown paths from the street
  { c: 30, p: band(ADA_WALK, SW) }, { c: 30, p: path(1.5, -237.6, -806, -238.6, -794, -231, -764.6, -229.6, -758) }, { c: 30, p: path(1.5, -224.4, -734.8, -217.3, -703, -213.6, -690, -205, -654.5, -202, -645.6) },
  { c: 51, p: path(1.6, -292.6, -790.4, -275.4, -779.4, -258.3, -768, -240, -756) }, { c: 51, p: path(1.3, -251.4, -719.6, -238.6, -735) }, { c: 51, p: path(1.2, -219.6, -761.2, -209, -778.6) }, { c: 51, p: path(2.1, -287.2, -801.5, -290.5, -804.5, -299.6, -804) },
  { c: 51, p: path(0.9, -213.2, -743.6, -203.4, -742.4, -195.6, -750.9, -190.4, -753, -184.2, -746.4, -179.7, -733.8) }, { c: 51, p: path(0.9, -203.4, -742.4, -205, -727.8) }, { c: 51, p: path(1.1, -221.8, -723.6, -204, -726, -172, -731.6) }, { c: 51, p: path(1.1, -205.4, -724, -198.6, -689, -188.6, -634.4) },
  // football pitch: lines, then strips of artificial turf
  ...line(1, 1.6, 30.6, 49.4), { c: 47, p: turf(1, 25.44, 30.6, 25.56) }, { c: 57, p: round(-174, -662.9, 3.9, 24) }, { c: 47, p: round(-174, -662.9, 4.02, 24) }, ...line(8.8, 1.6, 22.8, 9), ...line(8.8, 42, 22.8, 49.4), ...Array.from({ length: 10 }, (_, i) => ({ c: 57 + (i % 2), p: turf(0, i * 5.1, 31.6, i * 5.1 + 5.1) })),
  { c: 21, p: ADA_CARPARK }, { c: 56, p: ADA_PARK },
];
export const inAdapark = (x: number, z: number): boolean => x > BOX[0] && x < BOX[2] && z > BOX[1] && z < BOX[3] && (inPoly(x, z, ADA_PARK) || inPoly(x, z, ADA_CARPARK) || inPoly(x, z, FAR));
const FAR = band(ADA_WALK, SW + 1);
/** Grass grows on the lawns only: true on the lawn, false on what is paved, undefined elsewhere. */
export function adaLawn(x: number, z: number): boolean | undefined {
  if (!(x > BOX[0] && x < BOX[2] && z > BOX[1] && z < BOX[3]) || !inAdapark(x, z)) return undefined;
  for (const q of ADA_FLOORS) if (inPoly(x, z, q.p)) return q.c === 56; return false;
}

/** Posts with a rail and a rope, along the street with its openings and along the river. */
export const ADA_FENCES: { p: number[]; k: 'halatcit' }[] = [
  ...([[-1062, -902], [-888, -832], [-827, -809], [-799, -795], [-785, -724], [-716, -650], [-644.5, -639]] as const).map(([a, b]) => beside(ADA_STREET, 6, a, b, 2)), beside(ADA_WALK, SW + 0.25, -1098, -567, 4),
].map((p) => ({ k: 'halatcit' as const, p }));
/** A place `o` metres from the street's middle line on the park's side, at z. */
const kerb = (z: number, o: number): [number, number] => { const q = beside(ADA_STREET, o, undefined, undefined, 1); let k = 0; for (let i = 0; i < q.length; i += 2) if (Math.abs(q[i + 1]! - z) < Math.abs(q[k + 1]! - z)) k = i; return [q[k]!, q[k + 1]!]; };
const ringOf = (n: number, r: number, a0: number, f: (x: number, z: number, a: number) => readonly [Kind, number, number, number, number?]): (readonly [Kind, number, number, number, number?])[] => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * 6.28319; return f(+(Math.sin(a) * r).toFixed(2), +(-Math.cos(a) * r).toFixed(2), a); });
/** Loose pieces: kind, x, z, yaw, tint. The lamps are thin poles with a flat hat. */
export const ADA_PIECES: readonly (readonly [Kind, number, number, number, number?])[] = [
  ...[-1098, -1066, -1040, -1012, -985, -905, -872, -846, -822, -785, -757, -731, -703, -676, -651].map((z) => ['tabla', ...kerb(z, 6.5), 0] as const),
  ...[[-268.5, -1062.5], [-246.5, -1100.5], [-247, -1064], [-261.5, -1033], [-288, -986.6], [-283.6, -865.4], [-262, -839], [-243.8, -793], [-238.5, -778], [-245, -745.6], [-215, -764], [-211, -738], [-221.6, -712], [-206.8, -668], [-183.5, -760.4], [-206, -731.8], [-279.4, -790.4], [-264, -776.8]].map(([x, z]) => ['tabla', x!, z!, 0] as const),
  ...ringOf(6, 10.6, 0.25, (x, z, a) => ['bank', R[0] + x, R[1] + z, -a]), ...ringOf(6, 14.6, 0.26, (x, z, a) => ['bank', F[0] + x, F[1] + z, -a]),
  ...[[-270.2, -771, 0.6], [-250.4, -738.6, 2.4], [-219, -716, 1.35], [-216, -705.4, 1.35], [-212.6, -697.8, 1.8], [-209.4, -676, 1.8], [-205.6, -661.6, 1.8], [-291.5, -1010.5, 1.1]].map(([x, z, a]) => ['bank', x!, z!, a!] as const),
  ...[[-272.2, -1075.5], [-236.4, -735.6], [-241.6, -755.4], [-285.4, -800.2], [-215.2, -718.8], [-210, -664], [-284.6, -1025]].map(([x, z]) => ['cop', x!, z!, 0] as const),
  // cars left on the car park, noses to the middle
  ...Array.from({ length: 26 }, (_, i) => { const a = i < 13 ? [-190.6 + i * 2.62, -626.4 + i * 3.35] : [-151.2 + (i - 13) * 0.66, -630 + (i - 13) * 4.05], h = (i * 7 + 3) % 11; return [(['sedan', 'hatch', 'suv', 'sedan', 'kamyonet', 'hatch'] as const)[h % 6]!, +a[0]!.toFixed(2), +a[1]!.toFixed(2), i < 13 ? -0.9 : 1.72, [0xe9e9e6, 0x2a2d31, 0x9aa0a4, 0x8e1b1b, 0xf2f2f0, 0x34507c][h % 6]!, h] as const; }).filter((q) => q[5] > 2 && !(q[1] > -157.4 && q[1] < -150 && q[2] > -590)).map((q) => [q[0], q[1], q[2], q[3], q[4]] as const),
];
/** Trees: kind, x, z, height, radius of the crown. Young ones all over the lawns, palms in groups, purple plums round the plaza and before the restaurant. */
export const ADA_TREES: readonly (readonly [Species, number, number, number, number])[] = [
  ...[[-272.4, -1083.8], [-267.6, -1069.8], [-256.6, -1069.6], [-251, -1077], [-252.4, -1086.6], [-263.6, -1090.8], [-268, -1088.8]].map(([x, z]) => ['meyve', x!, z!, 3.4, 1.05] as const),
  ...[[-291.6, -824.6], [-294, -817.6], [-288.4, -813.4], [-287.4, -827.4]].map(([x, z]) => ['meyve', x!, z!, 3.2, 0.85] as const),
  ...[[-281.4, -778.2], [-278.9, -776.4], [-257.8, -737], [-229.8, -719.4], [-228.2, -721], [-205.8, -672.2], [-262.6, -755.6]].map(([x, z], i) => ['palmiye', x!, z!, i % 2 ? 4.6 : 5.4, 1.9] as const),
  ...[[-283, -1049], [-284.6, -1041], [-286.2, -1033.4], [-287.4, -1026], [-279.6, -1061.6]].map(([x, z]) => ['akcaagac', x!, z!, 4.2, 1.3] as const), // along the obstacle course
  ...[[-292, -1016], [-294.4, -1003], [-303.4, -930], [-304, -915], [-303.4, -884], [-304.6, -860], [-303.8, -852], [-303.6, -841], [-301, -832.6], [-297, -815], [-295.4, -808.8], [-271, -791.6], [-268.6, -786.4], [-272, -770], [-262, -781.6], [-256, -777], [-250, -783], [-247.6, -771], [-253, -760], [-263.4, -747], [-256.4, -750.4], [-250.4, -731.6], [-244, -715.4], [-240.6, -724], [-234.6, -708], [-229, -700], [-224.6, -690], [-227.6, -711], [-219.8, -681], [-215.6, -672], [-213.8, -661.4], [-209.4, -653.6], [-209, -704], [-206.8, -713], [-233, -781], [-226.6, -776], [-223.4, -788], [-212, -769.4], [-206.4, -763], [-200, -757.4], [-206, -750.8], [-184, -737.6], [-197.6, -735.4], [-200.6, -683], [-198, -671], [-195.2, -658], [-192.8, -646.4], [-234.4, -794]].map(([x, z], i) => [(['akcaagac', 'meyve', 'ihlamur', 'fidan'] as const)[(i * 5) % 4]!, x!, z!, 3.4 + ((i * 7) % 5) * 0.35, 1 + ((i * 3) % 4) * 0.16] as const),
  ['akasya', -224.8, -751, 5, 2.2], ['cam', -230.4, -745.2, 3.6, 1.2], ['cam', -229.6, -750.6, 3, 1.1], ['akasya', -273.4, -811.6, 5.6, 2],
  ['akasya', -158.6, -598, 6, 2.4], ['akasya', -161.4, -601.6, 5.4, 2.1], // island of the car park
];
/** Height of what one can climb on: the boards and beams of the obstacle course and the stone rim round the flower's bed. */
export function adaLift(x: number, z: number): number {
  if (!(x > BOX[0] && x < BOX[2] && z > BOX[1] && z < BOX[3])) return 0;
  const r = Math.hypot(x - F[0], z - F[1]); if (r < 6) return r > 4.95 && r < 5.55 ? 0.5 : 0;
  const dx = x - C.at[0], dz = z - C.at[1], s = dx * C.u[0] + dz * C.u[1], t = dx * C.u[1] - dz * C.u[0]; if (s < 21 || s > 37 || t < 0.5 || t > 6.3) return 0;
  for (const t0 of [0.85, 4.1]) { const w = t - t0; if (w > 0 && w < 1.8 && s > 22 && s < 25.4) return 1.9 * (1 - Math.abs(s - 23.7) / 1.7); for (const [a, ta, b, tb] of [[31, 0.2, 33.2, 1.5], [33.6, 1.5, 35.8, 0.4]] as const) if (s > a && s < b && Math.abs(w - ta - ((tb - ta) * (s - a)) / (b - a)) < 0.2) return 0.3; }
  return 0;
}
