import { bbox, polyDist } from './geo';

/**
 * The big signal junction by the hospital (docs/gezi/hastane-kavsagi.md), traced from the satellite picture: outline of the asphalt,
 * raised islands, markings, places of signals, signs and plants. Pure data and measures, used by the ground builder and by signals.ts.
 * The circle and its arms as roads are in tools/overrides.json (roadEdit).
 */
export type KerbTone = 'mavi' | 'sari' | 'gri';
export interface Isle { p: number[]; kerb: KerbTone }
export interface Arm { id: string; name: string; phase: 0 | 1; inner: boolean; x: number; z: number; dx: number; dz: number; w: number }
export interface Junction { id: string; x: number; z: number; r: number; reach: number; walk: number; area: number[]; isles: Isle[]; arms: Arm[] }

/** Rounds the corners of a closed outline. */
function soft(p: number[], n = 2): number[] { for (; n > 0; n--) { const o: number[] = []; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length, ax = p[i]!, az = p[i + 1]!, bx = p[j]!, bz = p[j + 1]!; o.push(ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25, ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75); } p = o; } return p; }
const circle = (x: number, z: number, r: number, n = 56) => Array.from({ length: n * 2 }, (_, i) => (i % 2 ? z + Math.sin((i - 1) / n * Math.PI) * r : x + Math.cos(i / n * Math.PI) * r));
const X = 1336, Z = -752.5, unit = (x: number, z: number) => { const l = Math.hypot(x, z); return { dx: x / l, dz: z / l }; };
const inner = (id: string, name: string, phase: 0 | 1, deg: number): Arm => { const a = (deg * Math.PI) / 180; return { id: `hastane/ic-${id}`, name: `göbek, ${name} önü`, phase, inner: true, x: X + Math.cos(a) * 15.4, z: Z + Math.sin(a) * 15.4, dx: Math.sin(a), dz: -Math.cos(a), w: 10.8 }; };

export const HASTANE: Junction = {
  id: 'hastane', x: X, z: Z, r: 9.6, reach: 100, walk: 2.2,
  area: soft([1309, -842, 1310.3, -800, 1311.4, -780, 1313.3, -770, 1312.4, -761, 1308, -753, 1300.5, -743.5, 1290.5, -733, 1281, -724.5, 1271, -714, 1256, -696, 1256, -667, 1290, -695.7, 1296, -699.3, 1303, -701, 1316, -700.5, 1323, -697, 1328, -690, 1331, -679,
    1362.3, -679, 1360.6, -697, 1360, -715, 1359, -735, 1360, -741, 1362, -747, 1366, -755, 1370.5, -762.5, 1376, -766, 1383, -772, 1390, -783, 1397, -794.3, 1412.7, -809, 1409.3, -830.6, 1396, -818.3, 1388, -813.4, 1379, -812.4, 1371, -813.8, 1361, -817, 1350.5, -824, 1345, -832, 1341.5, -842], 1),
  isles: [
    { p: circle(X, Z, 9.6), kerb: 'mavi' },
    { p: soft([1318, -848, 1319.8, -815, 1322.6, -795, 1324.6, -772, 1328, -771.3, 1340.6, -778.8, 1339.6, -790, 1336.8, -806, 1330, -848], 2), kerb: 'sari' }, // north, wide lawn
    { p: soft([1341, -673, 1336, -697, 1330.2, -726.6, 1333.5, -727.8, 1346.2, -732.8, 1348, -728, 1349.6, -715, 1351.2, -697, 1354.3, -673], 2), kerb: 'sari' }, // south, wide lawn
    { p: soft([1250, -679, 1256, -684, 1280, -706.4, 1290, -716, 1300, -724, 1308, -731.5, 1318.5, -741, 1320.4, -738.5, 1320, -733.6, 1316, -730.6, 1306, -724.6, 1300, -719.6, 1290, -710, 1280, -700.2, 1256, -677.6, 1252, -674], 1), kerb: 'gri' }, // south-west median
    { p: soft([1351.6, -764.6, 1354.2, -763.8, 1358, -767.6, 1371, -781.2, 1385, -793.6, 1398, -806, 1408.5, -815.6, 1414, -820.6, 1412, -823, 1396.5, -808.6, 1383, -796.2, 1370, -785, 1360, -774.6, 1353, -770.6, 1351, -767.4], 1), kerb: 'gri' }, // north-east median
    { p: soft([1350.2, -785, 1353.6, -784.8, 1374.8, -803.2, 1372, -804.3, 1362, -805.2, 1352.4, -809.3, 1347.8, -812.8, 1348.6, -800], 2), kerb: 'sari' }, // north-east triangle
    { p: soft([1307.6, -711.4, 1320.2, -721, 1322, -715, 1324.8, -705.8, 1318.4, -708.2, 1311, -709.6], 2), kerb: 'sari' }, // south-west triangle
  ],
  arms: [
    { id: 'hastane/kuzey', name: 'Çan-Biga Yolu, kuzeyden', phase: 0, inner: false, x: 1317.3, z: -782, ...unit(0.05, 1), w: 11 },
    { id: 'hastane/guney', name: 'Çan-Biga Yolu, güneyden', phase: 0, inner: false, x: 1354.9, z: -721.5, ...unit(-0.06, -1), w: 10 },
    { id: 'hastane/kuzeydogu', name: 'Kıbrıs Şehitleri, kuzeydoğudan', phase: 1, inner: false, x: 1366.7, z: -789.1, ...unit(-0.77, 0.64), w: 10.2 },
    { id: 'hastane/guneybati', name: 'Kıbrıs Şehitleri, güneybatıdan', phase: 1, inner: false, x: 1307.4, z: -717.4, ...unit(0.72, -0.69), w: 9.6 },
    // whoever goes round waits in front of the next arm while that arm drives
    inner('kuzey', 'kuzey', 1, -124), inner('guney', 'güney', 1, 62), inner('kuzeydogu', 'kuzeydoğu', 0, -28), inner('guneybati', 'güneybatı', 0, 152),
  ],
};
export const JUNCTIONS: readonly Junction[] = [HASTANE];

const BOX = JUNCTIONS.map((j) => { const b = bbox(j.area); return [b[0] - 10, b[1] - 10, b[2] + 10, b[3] + 10] as const; });
/** Junction whose surroundings hold this place, or null. Cheap: called for every step of every wheel. */
export function junctionAt(x: number, z: number): Junction | null { for (let i = 0; i < BOX.length; i++) { const b = BOX[i]!; if (x > b[0] && x < b[2] && z > b[1] && z < b[3]) return JUNCTIONS[i]!; } return null; }
const BB = new Map<number[], [number, number, number, number]>();
/** Metres to the asphalt's outline and to the nearest island (both negative inside), and which island that is. */
export function measure(j: Junction, x: number, z: number) { let isle = 1e3, k = -1; for (let i = 0; i < j.isles.length; i++) { const p = j.isles[i]!.p; let b = BB.get(p); if (!b) BB.set(p, (b = bbox(p))); if (Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3])) >= isle) continue; const d = i ? polyDist(x, z, p) : Math.hypot(x - j.x, z - j.z) - j.r; if (d < isle) { isle = d; k = i; } } return { out: polyDist(x, z, j.area), isle, k }; }
/** Metres along the nearest edge, so that painted kerbs change colour evenly round every island; and the paint. */
export function kerbAt(j: Junction, x: number, z: number): { run: number; tone: number } | null {
  const m = measure(j, x, z), own = m.isle < Math.abs(m.out), p = own ? j.isles[m.k]!.p : j.area; if (Math.min(m.isle, Math.abs(m.out)) > 1.2) return null; let best = 1e9, run = 0, s = 0;
  for (let i = 0; i < p.length; i += 2) { const q = (i + 2) % p.length, ax = p[i]!, az = p[i + 1]!, dx = p[q]! - ax, dz = p[q + 1]! - az, l = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < best) { best = d; run = s + t * l; } s += l; }
  return { run: run + 1, tone: own ? { mavi: 90, sari: 255, gri: 0 }[j.isles[m.k]!.kerb] : 255 };
}

/** White paint: straight strokes from a to b. */
export interface Mark { ax: number; az: number; bx: number; bz: number; w: number }
export function marks(j: Junction): Mark[] {
  const o: Mark[] = [], put = (ax: number, az: number, bx: number, bz: number, w: number) => { o.push({ ax, az, bx, bz, w }); };
  // edge lines a hand's breadth inside every kerb
  const edge = (p: number[], off: number) => { for (let i = 0; i < p.length; i += 2) { const q = (i + 2) % p.length, ax = p[i]!, az = p[i + 1]!, l = Math.hypot(p[q]! - ax, p[q + 1]! - az); if (l < 0.05) continue; const nx = ((p[q + 1]! - az) / l) * off, nz = (-(p[q]! - ax) / l) * off; for (const s of [1, -1]) { const mx = (ax + p[q]!) / 2 + nx * s, mz = (az + p[q + 1]!) / 2 + nz * s, m = measure(j, mx, mz); if (m.out < -0.2 && m.isle > 0.2) { put(ax + nx * s, az + nz * s, p[q]! + nx * s, p[q + 1]! + nz * s, 0.13); break; } } } };
  edge(j.area, 0.45); for (const [i, q] of j.isles.entries()) if (i) edge(q.p, 0.4);
  for (const a of j.arms) {
    const rx = -a.dz, rz = a.dx, at = (f: number, s: number) => [a.x + a.dx * f + rx * s, a.z + a.dz * f + rz * s] as const, h = a.w / 2 - 0.5;
    { const p = at(0, -h), q = at(0, h); put(...p, ...q, 0.42); } // stop line
    if (a.inner) continue;
    for (let s = -h + 0.2; s < h; s += 1.05) put(...at(1.6, s), ...at(4.6, s), 0.5); // crossing
    const lanes = 3; for (let i = 1; i < lanes; i++) { const s = -a.w / 2 + (a.w * i) / lanes; for (let f = -2; f > -40; f -= 6) { if (a.phase === 0 && f < -17 && f > -26) continue; const p = at(f, s), q = at(f - 3, s), m = measure(j, q[0], q[1]); if (m.out < -0.6 && m.isle > 0.6) put(...p, ...q, 0.14); } }
    if (a.phase === 0) for (const s of [-a.w / 4 - 0.1, a.w / 4 - 0.55]) letters('EDS', (u, v) => at(-24 + v * 3.6, s + (u - 1.65) * 0.82), put);
  }
  // lanes round the island, open where the arms come in
  for (const R of [13.3, 17]) for (let d = 0; d < 360; d += 14) { const e = (d * Math.PI) / 180, f = ((d + 7) * Math.PI) / 180, m = measure(j, j.x + Math.cos(e) * R, j.z + Math.sin(e) * R); if (m.isle > 0.8) put(j.x + Math.cos(e) * R, j.z + Math.sin(e) * R, j.x + Math.cos(f) * R, j.z + Math.sin(f) * R, 0.13); }
  // crossings over the lanes that lead out
  for (const [x, z, dx, dz, w] of [[1345.1, -783, 0.09, -1, 8.4], [1326.6, -719.5, 0.1, 1, 7], [1304.6, -738.4, -0.69, 0.72, 11.5], [1363.2, -762.4, 0.64, -0.77, 8.5]] as const) { const l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l; for (let s = -w / 2 + 0.5; s < w / 2; s += 1.05) put(x - uz * s, z + ux * s, x - uz * s + ux * 3, z + ux * s + uz * 3, 0.5); }
  return o;
}
/** Tall letters for drivers: u runs to the right (one letter per unit), v ahead 0..1. */
function letters(t: string, at: (u: number, v: number) => readonly [number, number], put: (ax: number, az: number, bx: number, bz: number, w: number) => void) {
  const FORM: Record<string, number[][]> = { E: [[0.75, 0, 0.1, 0, 0.1, 1, 0.75, 1], [0.1, 0.5, 0.65, 0.5]], D: [[0.1, 0, 0.1, 1, 0.5, 1, 0.76, 0.8, 0.76, 0.2, 0.5, 0, 0.1, 0]], S: [[0.1, 0.16, 0.24, 0.02, 0.6, 0.02, 0.76, 0.16, 0.76, 0.36, 0.62, 0.47, 0.24, 0.53, 0.1, 0.64, 0.1, 0.84, 0.24, 0.98, 0.6, 0.98, 0.76, 0.84]] };
  [...t].forEach((c, i) => { for (const l of FORM[c] ?? []) for (let k = 2; k < l.length; k += 2) put(...at(i * 1.1 + l[k - 2]!, l[k - 1]!), ...at(i * 1.1 + l[k]!, l[k + 1]!), 0.19); });
}

/** Trees and shrubs that belong to the junction; nothing else is planted on its islands. */
export const PLANTED: readonly (readonly ['cinar' | 'meyve' | 'akcaagac', number, number, number, number])[] = [ // species, x, z, height, crown radius
  ['meyve', 1363.9, -728.5, 3.8, 1.7], ['meyve', 1364, -712, 4, 1.8], ['meyve', 1364.4, -701, 3.6, 1.6], ['akcaagac', 1367.6, -752.5, 6.5, 2.4], ['meyve', 1364.8, -743, 3.7, 1.6],
  ['cinar', 1303.5, -786, 11, 4.4], ['cinar', 1303, -800, 12, 4.8], ['cinar', 1302, -815, 11.5, 4.6], ['cinar', 1301, -830, 12, 4.8],
];
export const SHRUBS: readonly { kind: 'cali' | 'top'; x: number; z: number; r: number; h: number }[] = [
  ...row(1362.9, -738.5, 1375, -762.5, 1.25, 0.8, 1.1), ...row(1363.7, -690, 1363.2, -731, 1.6, 0.65, 0.7), ...row(1307.6, -777, 1306, -838, 1.3, 0.75, 1.15), ...row(1355.5, -788.4, 1371.5, -801.6, 1.5, 0.6, 0.6),
  { kind: 'top', x: 1344.6, z: -702, r: 0.9, h: 1.6 }, { kind: 'top', x: 1346, z: -700.6, r: 0.7, h: 1.2 }, { kind: 'top', x: 1330, z: -806, r: 0.6, h: 1 }, { kind: 'top', x: 1332, z: -818, r: 0.6, h: 1 },
];
function row(ax: number, az: number, bx: number, bz: number, step: number, r: number, h: number) { const L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / step); return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, w = Math.sin(i * 12.9898) * 0.5; return { kind: 'cali' as const, x: ax + (bx - ax) * t + w * 0.4, z: az + (bz - az) * t + w * 0.3, r: r * (1 + w * 0.3), h: h * (1 + w * 0.35) }; }); }
