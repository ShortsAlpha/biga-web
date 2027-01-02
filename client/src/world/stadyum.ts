import { inPoly } from './geo';
import { onSaha } from './istek';

/** İlyas Bayram Stadyumu (docs/gezi/stadyum.md): everything about the grounds that more than one part of the world needs. Measured on the satellite pictures of 2026,
 *  street side from Street View 2024. Models: buildings/stadyum.ts. `u` runs across the pitch from the main stand to the far side, `v` along it from north to south, metres. */
const C = [1112.8, -449.8] as const, U = [0.8652, 0.5015] as const, V = [-0.5015, 0.8652] as const;
export const at = (u: number, v: number): [number, number] => [C[0] + u * U[0] + v * V[0], C[1] + u * U[1] + v * V[1]];
export const uvOf = (x: number, z: number): [number, number] => { const a = x - C[0], b = z - C[1]; return [a * U[0] + b * U[1], a * V[0] + b * V[1]]; };
export const AXIS = { u: U, v: V };
const ring = (...q: (readonly [number, number])[]): number[] => q.flatMap(([u, v]) => at(u, v)), box = (u0: number, v0: number, u1: number, v1: number) => ring([u0, v0], [u1, v0], [u1, v1], [u0, v1]);

/** Middle and half sizes of the field of play; ends of the straights and half widths of the running track. */
export const FIELD = { u: 0.6, v: 0.8, a: 52, b: 32.5 }, TRACK = { u: 1.2, v0: -55, v1: 56, in: 36, out: 43.4, endIn: 22, endOut: 29.4, lanes: 6 };
/** Oval at t = 0 (inner kerb) .. 1 (outer edge), clockwise from the north-west end of the straight. */
export function oval(t: number, n = 28): [number, number][] {
  const a = TRACK.in + (TRACK.out - TRACK.in) * t, e = TRACK.endIn + (TRACK.endOut - TRACK.endIn) * t, o: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const w = Math.PI - (i / n) * Math.PI; o.push([TRACK.u + Math.cos(w) * a, TRACK.v0 - Math.sin(w) * e]); }
  for (let i = 0; i <= n; i++) { const w = (i / n) * Math.PI; o.push([TRACK.u + Math.cos(w) * a, TRACK.v1 + Math.sin(w) * e]); } return o;
}
/** The wall towards the street and the plot behind it; `HALL` = garden of the İÇDAŞ sports hall. */
export const GROUNDS = [1005.3, -432.8, 1051.8, -341.9, 1174.6, -399.1, 1167.8, -416.8, 1214.7, -439.2, 1152.5, -562.1];
const STREET = { x: 1005.3, z: -432.8, dx: 0.7508, dz: -0.6604 }; // foot of the street wall, going north-east; the street is on the side (-0.6604, -0.7508)
/** Point `s` metres along the street wall from its south-west corner, `d` metres towards the street. */
export const along = (s: number, d = 0): [number, number] => [STREET.x + STREET.dx * s - 0.6604 * d, STREET.z + STREET.dz * s - 0.7508 * d];
export const COURTS = [963.5, -386, 978.5, -357, 964.5, -349.5, 949.5, -378.5], RIO = [1234, -450.5, 1277, -458, 1280.5, -438.5, 1240, -432];

const outer = oval(1), inner = oval(0), half = (o: [number, number][], south: boolean) => o.filter(([, v]) => (south ? v >= TRACK.v1 - 0.01 : v <= TRACK.v0 + 0.01));
/** Floors for places.ts PATCHES, first match wins. 5 running track, 6 artificial turf, 7 pale concrete, 8 trodden earth, 9 lawn, 10 sand, 11 blue-green court. */
export const FLOORS: { c: number; p: number[] }[] = [
  { c: 5, p: box(-19.5, -61.6, 20.4, -60.2) }, { c: 10, p: box(20.4, -62.5, 29, -59.3) }, // long jump
  { c: 6, p: box(-34.75, -55.5, 37.15, 57) },
  { c: 9, p: ring(...half(inner, false)) }, { c: 9, p: ring(...half(inner, true)) },
  { c: 5, p: ring(...outer) }, { c: 5, p: box(-42.2, 50, -35, 66.5) },
  { c: 7, p: [...along(0), ...at(-47, 93), ...at(-33, 79), ...at(-42, 64), ...at(-42, -50), ...at(-45, -52), ...along(97)] },
  { c: 8, p: [...at(-47, 93), ...at(-2, 121), ...at(50, 48), ...at(44, 40), ...at(43, 60), ...at(-33, 79)] },
  { c: 8, p: ring([44.6, -24], [57, -24], [58, 24], [44.6, 40]) },
  { c: 3, p: [...along(-2, 0.3), ...along(-2, 5.4), ...along(150, 5.6), ...along(150, 0.3)] },
  { c: 11, p: COURTS }, { c: 6, p: RIO },
];
/** White lines on the ground: ax, az, bx, bz, width. */
export const LINES: [number, number, number, number, number][] = (() => {
  const o: [number, number, number, number, number][] = [], { u, v, a, b } = FIELD, seg = (u0: number, v0: number, u1: number, v1: number, w = 0.12) => { const p = at(u0, v0), q = at(u1, v1); o.push([p[0], p[1], q[0], q[1], w]); };
  const bow = (cu: number, cv: number, r: number, t0: number, t1: number, n: number) => { for (let i = 0; i < n; i++) { const p = t0 + ((t1 - t0) * i) / n, q = t0 + ((t1 - t0) * (i + 1)) / n; seg(cu + Math.cos(p) * r, cv + Math.sin(p) * r, cu + Math.cos(q) * r, cv + Math.sin(q) * r); } };
  for (const s of [-1, 1]) { seg(u + s * b, v - a, u + s * b, v + a); seg(u - b, v + s * a, u + b, v + s * a); for (const [w, d] of [[20.16, 16.5], [9.16, 5.5]] as const) { seg(u - w, v + s * (a - d), u + w, v + s * (a - d)); for (const k of [-1, 1]) seg(u + k * w, v + s * a, u + k * w, v + s * (a - d)); } const m = s > 0 ? -Math.PI / 2 : Math.PI / 2; bow(u, v + s * (a - 11), 9.15, m - 0.926, m + 0.926, 12); seg(u - 0.12, v + s * (a - 11), u + 0.12, v + s * (a - 11), 0.24); for (const k of [-1, 1]) bow(u + k * b, v + s * a, 1, k > 0 ? (s > 0 ? Math.PI : Math.PI / 2) : s > 0 ? -Math.PI / 2 : 0, (k > 0 ? (s > 0 ? Math.PI : Math.PI / 2) : s > 0 ? -Math.PI / 2 : 0) + Math.PI / 2, 4); }
  seg(u - b, v, u + b, v); bow(u, v, 9.15, 0, Math.PI * 2, 40); seg(u - 0.12, v, u + 0.12, v, 0.24);
  for (let k = 0; k <= TRACK.lanes; k++) { const q = oval(0.012 + (0.976 * k) / TRACK.lanes, 30); for (let i = 0; i < q.length; i++) { const p = q[i]!, n = q[(i + 1) % q.length]!; seg(p[0], p[1], n[0], n[1], k ? 0.06 : 0.14); } }
  for (let k = 1; k <= TRACK.lanes; k++) { const w = 7.4 / TRACK.lanes, e = TRACK.u - TRACK.in; seg(e - w * (k - 1) - 0.1, 56, e - w * k + 0.1, 56, 0.08); } seg(TRACK.u - TRACK.in, -44, TRACK.u - TRACK.out, -44, 0.14);
  for (const [p, l, w] of [[COURTS, 23.77, 10.97]] as const) { const m = [(p[0]! + p[2]! + p[4]! + p[6]!) / 4, (p[1]! + p[3]! + p[5]! + p[7]!) / 4], d = [p[2]! - p[0]!, p[3]! - p[1]!], q = Math.hypot(d[0]!, d[1]!), ex = d[0]! / q, ez = d[1]! / q, L = (a0: number, b0: number, a1: number, b1: number) => o.push([m[0]! + ex * a0 - ez * b0, m[1]! + ez * a0 + ex * b0, m[0]! + ex * a1 - ez * b1, m[1]! + ez * a1 + ex * b1, 0.07]); for (const s of [-1, 1]) { L(-l / 2, (s * w) / 2, l / 2, (s * w) / 2); L(-l / 2, s * 4.11, l / 2, s * 4.11); L((s * l) / 2, -w / 2, (s * l) / 2, w / 2); L(s * 6.4, -4.11, s * 6.4, 4.11); } L(-6.4, 0, 6.4, 0); }
  { const p = RIO, m = (i: number, j: number, t: number): [number, number] => [p[i * 2]! + (p[j * 2]! - p[i * 2]!) * t, p[i * 2 + 1]! + (p[j * 2 + 1]! - p[i * 2 + 1]!) * t]; const g = (q: [number, number], r: [number, number]) => o.push([q[0], q[1], r[0], r[1], 0.1]), I = (a0: number, b0: number): [number, number] => { const s = m(0, 1, a0), t = m(3, 2, a0); return [s[0] + (t[0] - s[0]) * b0, s[1] + (t[1] - s[1]) * b0]; }; g(I(0.03, 0.06), I(0.97, 0.06)); g(I(0.03, 0.94), I(0.97, 0.94)); g(I(0.03, 0.06), I(0.03, 0.94)); g(I(0.97, 0.06), I(0.97, 0.94)); g(I(0.5, 0.06), I(0.5, 0.94)); for (const s of [0.03, 0.97]) { const e = s < 0.5 ? 0.15 : 0.85; g(I(s, 0.22), I(e, 0.22)); g(I(s, 0.78), I(e, 0.78)); g(I(e, 0.22), I(e, 0.78)); } }
  return o;
})();

/** Main stand: nine rows behind a gangway on a two metre wall. u falls towards the street. `stairs`: where they reach the gangway and which way they come down.
 *  `blocks` from the south-west end: range of v, colour of the seats (1 blue, 0 white) and the letter in the other colour; steps between them. */
export const STAND = { v0: -17.4, v1: 46.2, front: -43.6, gang: -44.8, rows: 9, step: 0.8, rise: 0.34, floor: 2, back: -53.2, stairs: [{ v: 12.6, d: -1 }, { v: -7.2, d: 1 }, { v: 43, d: 1 }], stairW: 1.35, run: 3.4, land: 1.3,
  blocks: [[37, 45.9, 1, 'B'], [28.4, 35.8, 0, 'İ'], [17.6, 27.2, 1, 'G'], [9.6, 16.4, 0, 'A'], [6.2, 8.4, 1, ''], [0.4, 5, 1, ''], [-9.8, -0.8, 0, ''], [-17.1, -11, 1, '']] as [number, number, 0 | 1, string][],
  /** Frames of the roof and where its back and front edges are. */ frame0: -17.7, bay: 6.4, bays: 10, roof: [-56.6, -42.4] as const, col: -53.1 };
/** Far stand of blue steel under a red roof: six low rows. */
export const FAR = { v0: -20, v1: 15.2, front: 47.6, rows: 6, step: 0.8, rise: 0.36, back: 52.4 };
/** Offices behind the main stand and the stairs up to their door. */
export const ANNEX = { u0: -59.3, u1: -53.2, v0: -1.5, v1: 14.2, h: 8.8, door: 4.4, floor: 2.6, land: 1.3, run: 3.9, w: 2.5 };
const inBox = (x: number, z: number) => x > 1000 && x < 1220 && z > -565 && z < -340;
/** How high the steps of the stands are above the ground; everybody walks on it (surface.ts `lift`). */
export function standLift(x: number, z: number): number {
  if (!inBox(x, z)) return 0; const [u, v] = uvOf(x, z), S = STAND, F = FAR, A = ANNEX;
  if (u <= S.front && u >= S.back && v >= S.v0 && v <= S.v1) {
    if (u > S.gang) return S.floor; const d = S.gang - u; if (!S.blocks.some((q) => v >= q[0] && v <= q[1])) return S.floor + Math.min(S.rows * 2, Math.floor((d / S.step) * 2) + 1) * (S.rise / 2); return S.floor + Math.min(S.rows, Math.floor(d / S.step) + 1) * S.rise;
  }
  if (u > S.front && u < S.front + S.stairW) for (const q of S.stairs) { const t = (v - q.v) * q.d; if (t >= -S.land && t <= 0) return S.floor; if (t > 0 && t < S.run) return Math.ceil((1 - t / S.run) * 11) * (S.floor / 11); }
  if (u < A.u0 && Math.abs(v - A.door) < A.w / 2) { const t = A.u0 - A.land - u; if (t <= 0) return A.floor; if (t < A.run) return Math.ceil((1 - t / A.run) * 13) * (A.floor / 13); }
  if (u >= F.front && u <= F.back && v >= F.v0 && v <= F.v1) return Math.min(F.rows, Math.floor((u - F.front) / F.step) + 1) * F.rise; return 0;
}
/** Walls and fences nobody walks through: ends in metres, bottom and top over the ground. Drawn by buildings/stadyum.ts. `kind` is what they look like. */
export interface Barrier { a: [number, number]; b: [number, number]; y0: number; y1: number; kind: 'duvar' | 'moloz' | 'tel' | 'yesil' | 'levha' | 'pano' | 'yok' }
/** Along the street, from the south-west corner: blue gate, boards, low wall with mesh and two iron gates, boards again. Names as read in Street View, top / bottom; '' = only the crest. */
export const GATE = { s0: 3.6, s1: 10.2, door: [1.2, 2.6] as const }, BOARDS: { s: number; w: number; names: [string, string][] }[] = [
  { s: 12.6, w: 6.5, names: [['KISMET MOBİLYA', 'DOĞNAK TAŞIMACILIK'], ['RDM MÜHENDİSLİK', 'BİGA KAHRAMAN YEM'], ['ERİŞ GIDA', 'ÇAVUŞKÖYLÜ MOBİLYA'], ['GENERAL BOBİNAJ', 'NEGÜR MOBİLYA'], ['', 'DOSTLAR TARIM'], ['KORKMAZ ET', 'ÇAKIROĞULLARI'], ['PETEK AKARYAKIT', 'BİGA OTOMOTİV'], ['KURTOĞLU', 'BİGAM']] },
  { s: 95.6, w: 7.1, names: [['EMAS', 'BİGA GÜBRE'], ['KAPTANLAR UN', 'DEKORİSTER'], ['AYSA DEMİR', 'YTS'], ['MODATTE MOBİLYA', 'OMYA']] }], DOORS = [{ s: 74.2, w: 2.4 }, { s: 91.6, w: 2.6 }];
/** Metres along the street wall of the point where the line across the pitch at `v` meets it. */
export const streetAt = (v: number): number => { const p = at(0, v), ex = -U[0], ez = -U[1], d = STREET.dx * ez - STREET.dz * ex; return ((p[0] - STREET.x) * ez - (p[1] - STREET.z) * ex) / d; };
export const BARRIERS: Barrier[] = (() => {
  const o: Barrier[] = [], put = (kind: Barrier['kind'], a: [number, number], b: [number, number], y1: number, y0 = 0) => o.push({ a, b, y0, y1, kind }), S = STAND, F = FAR, A = ANNEX;
  const b0 = BOARDS[0]!, b1 = BOARDS[1]!, e0 = b0.s + b0.names.length * b0.w, e1 = b1.s + b1.names.length * b1.w, st = streetAt(A.door);
  put('yok', along(-0.3), along(GATE.door[0]), 3); put('yok', along(GATE.door[1]), along(GATE.s0), 3); put('yok', along(GATE.s1), along(b0.s), 3); // posts of the blue gate; its leaf is pushed aside
  for (const q of BOARDS) put('pano', along(q.s, 0.6), along(q.s + q.names.length * q.w, 0.6), 2.5);
  let s = e0; for (const [a, b] of [[DOORS[0]!.s, DOORS[0]!.w], [st - 1.6, 3.2], [DOORS[1]!.s, DOORS[1]!.w]].sort((p, q) => p[0]! - q[0]!) as [number, number][]) { put('tel', along(s), along(a), 2.4); s = a + b; } put('tel', along(s), along(b1.s), 2.4); put('tel', along(e1), along(196), 2.4);
  // round the plot: rubble wall towards Dericiler Caddesi, plain wall beside the sports hall, mesh inside the pines
  put('duvar', along(0), [1051.8, -341.9], 1.5); put('moloz', [1051.8, -341.9], [1174.6, -399.1], 3.4); put('tel', [1174.6, -399.1], [1167.8, -416.8], 2.2); put('tel', [1167.8, -416.8], [1214.7, -439.2], 2.2); put('tel', [1214.7, -439.2], [1152.5, -562.1], 2.2);
  // main stand: rail above the wall, open where the stairs arrive; ends and back
  const rail = S.floor + 0.95, up = S.stairs.map((q) => (q.d > 0 ? [q.v - S.land, q.v] : [q.v, q.v + S.land]) as [number, number]).sort((p, q) => p[0] - q[0]); let v = S.v0;
  for (const [a, b] of up) { put('yok', at(S.front, v), at(S.front, a), rail); v = b; } put('yok', at(S.front, v), at(S.front, S.v1), rail);
  for (const q of S.stairs) { const e = S.front + S.stairW, a = q.v - q.d * S.land, b = q.v + q.d * S.run; put('yok', at(e, a), at(e, b), rail); put('yok', at(e, a), at(S.front, a), rail); }
  put('yok', at(S.front, S.v0), at(S.back, S.v0), 9); put('yok', at(S.front, S.v1), at(S.back, S.v1), 9); put('yok', at(S.back + 0.6, S.v0), at(S.back + 0.6, S.v1), 9);
  // offices: walls and the rails of their stairs
  put('yok', at(A.u0, A.v0), at(A.u0, A.v1), A.h); put('yok', at(A.u0, A.v0), at(A.u1, A.v0), A.h); put('yok', at(A.u0, A.v1), at(A.u1, A.v1), A.h); for (const k of [-1, 1]) put('yok', at(A.u0, A.door + (k * A.w) / 2), at(A.u0 - A.land - A.run, A.door + (k * A.w) / 2), A.floor + 0.9);
  put('yok', at(F.back, F.v0), at(F.back, F.v1), 5);
  // green fence and white boards along the far side of the track, open at both ends of the stand
  put('yesil', at(45.6, -48), at(45.6, -23), 2.2); put('levha', at(45.6, -20), at(45.6, 14.8), 1); put('yesil', at(45.6, 17.6), at(45.6, 52), 2.2);
  return o;
})();
/** Floodlight poles and how high the lamps hang; scoreboard beside the south-west one. */
export const MASTS: [number, number][] = [[1049, -427], [1125, -382], [1179, -470], [1105, -509]], MAST_H = 25, BOARD = { x: 1044.6, z: -421.6 };
/** Fountain by the gate, archery field and flags beside the hall. */
export const FOUNTAIN = { x: 994.4, z: -422.6 };
/** Floodlight on the ground, 0..1: even over the pitch, fading across the track and into the stands. */
export const FLOOD_BOX = [1035, -545, 1190, -350] as const;
export function flood(x: number, z: number): number { const [u, v] = uvOf(x, z), d = Math.hypot(Math.max(0, Math.abs(u - FIELD.u) - 34), Math.max(0, Math.abs(v - FIELD.v) - 54)) / 20; return d >= 1 ? 0 : 1.5 * (1 - d * d) ** 2; }
/** Buildings drawn by hand whose footprints are not solid: people walk on the stands, and under the car dealer's canopy on Kıbrıs Şehitleri (buildings/kibris.ts). */
export const OPEN_STANDS = ['m1eeda47134', 'm03f2e67a27', 'mf61e024839', 'm6dbb592f89'];
/** No utility poles stand along the stadium's side of the street, nor on Terminal Caddesi between the square and the covered market. */
export const poleFree = (x: number, z: number): boolean => { if ((x > 376 && x < 412 && z > 88 && z < 204) || (x > 400 && x < 456 && z > 152 && z < 170) || (x > 400 && x < 456 && z > 86 && z < 97)) return true; const a = x - STREET.x, b = z - STREET.z, s = a * STREET.dx + b * STREET.dz, d = a * -0.6604 + b * -0.7508; return s > -64 && s < 200 && d > -2 && d < 13; };
export const inGrounds = (x: number, z: number): boolean => inBox(x, z) && inPoly(x, z, GROUNDS);
/** Nothing grows by itself on the hard floors. */
export const bare = (x: number, z: number): boolean => onSaha(x, z) || (inBox(x, z) || (x > 940 && x < 1290 && z > -470 && z < -340)) && FLOORS.some((q) => q.c !== 9 && inPoly(x, z, q.p));

/** Trees: the clipped round privets behind the boards, the dense screen of pines on the far side, the small grove in the north corner, two stone pines by the lodge. */
export const PLANTING: { kind: 'meyve' | 'fistikcami' | 'cinar'; x: number; z: number; h: number; r: number }[] = (() => {
  const o: { kind: 'meyve' | 'fistikcami' | 'cinar'; x: number; z: number; h: number; r: number }[] = [], rnd = (i: number) => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0, s = 16; s < 148; i++, s += 6.4 + rnd(i) * 1.6) { if (DOORS.some((q) => s > q.s - 1.5 && s < q.s + q.w + 1.5) || Math.abs(s - streetAt(ANNEX.door)) < 3.2) continue; const [x, z] = along(s, -1.6 - rnd(i + 50) * 0.7); o.push({ kind: 'meyve', x, z, h: 4.5 + rnd(i + 9) * 0.9, r: 2.2 + rnd(i + 20) * 0.5 }); }
  const belt = [1157, -553, 1170, -527, 1184, -499, 1197, -473, 1209, -447, 1201, -440, 1180, -430, 1160, -419, 1146, -404]; let k = 0;
  for (let i = 0; i + 3 < belt.length; i += 2) { const ax = belt[i]!, az = belt[i + 1]!, dx = belt[i + 2]! - ax, dz = belt[i + 3]! - az, L = Math.hypot(dx, dz), n = Math.round(L / 2.7); for (let j = 0; j < n; j++, k++) { const t = j / n, d = (k % 2 ? 1.5 : -1.5) + (rnd(k) - 0.5) * 0.9; o.push({ kind: 'fistikcami', x: ax + dx * t - (dz / L) * d, z: az + dz * t + (dx / L) * d, h: 8.4 + rnd(k + 300) * 2.4, r: 2.9 + rnd(k + 90) * 0.8 }); } }
  for (const [x, z, h] of [[1137, -541, 7], [1143, -546, 8], [1131, -537, 6.5], [1147, -538, 7.5], [1125, -533, 6]] as const) o.push({ kind: 'cinar', x, z, h, r: h * 0.36 });
  return o.filter((q) => { const [u, v] = uvOf(q.x, q.z), F = FAR; return q.kind !== 'fistikcami' || u > F.back + 5.4 || u < 40 || v < F.v0 - 2.5 || v > F.v1 + 2.5; }); // clear of the roof of the far stand
})();
