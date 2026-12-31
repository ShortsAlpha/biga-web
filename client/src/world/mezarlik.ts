import { inPoly, polyDist, segDist } from './geo';

/**
 * The town's two big cemeteries (Street View August 2024, satellite pictures). Karaçayır behind the bus terminal: old rows under dense pines and cypresses, younger
 * ones in the open south, a rubble wall round them and the white and green gate towards the terminal. Çiçeklidede on the slope above Mumcular Caddesi: all under
 * old cypresses, behind a low whitewashed wall. The stones carry no names, here or anywhere.
 */
type P2 = readonly [number, number];
export interface Kapi { x: number; z: number; /** From its left post to the right one, for one who stands before it. */ t: P2; half: number }
export const KAPI: Kapi = { x: -1513.5, z: -1697.6, t: [-0.907, -0.421], half: 5.6 };
/** The gate of Çiçeklidede looks down on Mumcular Caddesi. */
export const KAPI2: Kapi = { x: -447.2, z: 1390.6, t: [0.509, -0.861], half: 3.3 };
const at = (k: Kapi, u: number): P2 => [k.x + k.t[0] * u, k.z + k.t[1] * u];
interface Yer {
  /** The wall from the right end of the gate all the way round to its left end. */ duvar: readonly P2[];
  /** Lanes: middle line and half width. */ yollar: readonly { p: readonly P2[]; w: number }[];
  /** The younger part: hardly a tree. */ acik: number[]; /** How many of the places hold a tree elsewhere, and how many of those are cypresses. */ orman: number; servi: number;
  /** Rows run along it, the graves lie across. */ boy: P2; /** Middle, rows and places to each side. */ orta: P2; r: number; i: number;
  /** Houses inside: x, z, radius. */ ev?: readonly (readonly [number, number, number])[];
}
export const YERLER: readonly Yer[] = [
  { duvar: [at(KAPI, 5.6), [-1526, -1705], [-1546, -1735], [-1566, -1759], [-1642, -1743], [-1722, -1702], [-1690, -1643], [-1675, -1618], [-1663, -1575], [-1659, -1485], [-1592, -1444], [-1547, -1490], [-1530, -1501], [-1464, -1557], [-1454, -1600], [-1454, -1654], [-1496, -1686.5], at(KAPI, -5.6)],
    yollar: [{ w: 2.8, p: [[-1512, -1701], [-1518, -1688], [-1522, -1655], [-1545, -1628], [-1572, -1598], [-1597, -1562]] }, { w: 2.2, p: [[-1597, -1562], [-1584, -1541], [-1537, -1500]] }, { w: 2.2, p: [[-1597, -1562], [-1620, -1571], [-1648, -1573], [-1654, -1556], [-1634, -1522], [-1602, -1486], [-1578, -1466]] },
      { w: 1.8, p: [[-1518, -1688], [-1560, -1694], [-1610, -1690], [-1676, -1650]] }, { w: 1.6, p: [[-1522, -1655], [-1500, -1628], [-1486, -1572]] }, { w: 1.6, p: [[-1610, -1690], [-1604, -1640], [-1597, -1562]] }],
    acik: [-1600, -1565, -1572, -1600, -1553, -1588, -1520, -1508, -1545, -1486, -1592, -1440, -1665, -1480, -1668, -1580, -1620, -1572], orman: 0.17, servi: 0.38, boy: [0.66, 0.751], orta: [-1588, -1602], r: 62, i: 84 },
  { duvar: [at(KAPI2, 3.3), [-450.5, 1377], [-482, 1362], [-530, 1346], [-562, 1351], [-592, 1373], [-597, 1402], [-622, 1426], [-637, 1452], [-627, 1473], [-598, 1500], [-557, 1502], [-517, 1502.5], [-496.5, 1469.8], [-468.5, 1422], [-458, 1407], at(KAPI2, -3.3)],
    yollar: [{ w: 1.9, p: [[-444.6, 1392.2], [-470, 1400], [-512, 1407], [-560, 1414], [-617, 1436]] }, { w: 1.5, p: [[-512, 1407], [-532, 1450], [-545, 1494]] }, { w: 1.5, p: [[-470, 1400], [-494, 1440], [-514, 1482]] }, { w: 1.4, p: [[-560, 1414], [-556, 1380], [-534, 1356]] }],
    acik: [], orman: 0.2, servi: 0.62, boy: [0.64, 0.768], orta: [-540, 1424], r: 36, i: 54, ev: [[-517.5, 1396.5, 8], [-446, 1374, 5]] },
];
/** Wall of Karaçayır; its gate draws it. */
export const DUVAR = YERLER[0]!.duvar, DUVAR2 = YERLER[1]!.duvar;
export const MEZARLIKLAR: readonly number[][] = YERLER.map((q) => q.duvar.flat());
const BB = MEZARLIKLAR.map((p) => { const [x, z] = [0, 1].map((k) => p.filter((_, i) => i % 2 === k)) as [number[], number[]]; return [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)] as const; });
const inside = (k: number, x: number, z: number, margin = 0): boolean => { const b = BB[k]!, p = MEZARLIKLAR[k]!; return x > b[0] - margin && x < b[2] + margin && z > b[1] - margin && z < b[3] + margin && (inPoly(x, z, p) || (margin > 0 && polyDist(x, z, p) < margin)); };
export const inMezarlik = (x: number, z: number, margin = 0): boolean => YERLER.some((_, k) => inside(k, x, z, margin));
/** How far from the edge of the nearest lane; negative on it. */
const lane = (k: number, x: number, z: number): number => { let m = 99; for (const { p, w } of YERLER[k]!.yollar) for (let i = 1; i < p.length; i++) m = Math.min(m, segDist(x, z, p[i - 1]![0], p[i - 1]![1], p[i]![0], p[i]![1]) - w); return m; };
export const onLane = (x: number, z: number): boolean => YERLER.some((_, k) => inside(k, x, z, 6) && lane(k, x, z) < 0);
/** Floors for the ground: pale concrete on the lanes. */
export const MEZAR_ZEMIN: { c: number; p: number[] }[] = YERLER.flatMap((y) => y.yollar).map(({ p, w }) => {
  const side = (g: 1 | -1): number[][] => p.map((q, i) => { const a = p[Math.max(0, i - 1)]!, b = p[Math.min(p.length - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [q[0] - ((b[1] - a[1]) / l) * w * g, q[1] + ((b[0] - a[0]) / l) * w * g]; });
  return { c: 30, p: [...side(1), ...side(-1).reverse()].flat() };
});
const STEP = 2.35, ROW = 3.5;
export interface Mezar { k: 'mezar' | 'mezartas'; x: number; z: number; yaw: number; tint: number }
export interface MezarAgac { k: 'cam' | 'servi' | 'fistikcami'; x: number; z: number; h: number; r: number }
const TAS = [0xffffff, 0xf4f1ea, 0xe4e2dc, 0xd2d0cb, 0xc6bfb2, 0xb9b8b6, 0x9a9a9c, 0xe9dfd0];
/** Every grave and every tree, always the same ones. */
export function mezarlar(rnd: (a: number, b: number) => number): { taslar: Mezar[]; agaclar: MezarAgac[] } {
  const taslar: Mezar[] = [], agaclar: MezarAgac[] = [];
  for (const [n, y] of YERLER.entries()) {
    const [bx, bz] = y.boy, [cx, cz] = y.orta, yaw = Math.atan2(bz, -bx);
    for (let r = -y.r; r <= y.r; r++) for (let i = -y.i; i <= y.i; i++) {
      const x = cx + bz * r * ROW + bx * i * STEP, z = cz - bx * r * ROW + bz * i * STEP; if (!inside(n, x, z)) continue;
      const edge = polyDist(x, z, MEZARLIKLAR[n]!), l = lane(n, x, z); if (Math.abs(edge) < 2.2 || l < 1.5 || y.ev?.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2])) continue;
      const a = rnd(x, z), b = rnd(z, x), open = y.acik.length > 0 && inPoly(x, z, y.acik), wood = open ? 0.025 : y.orman;
      if (a < wood) { if (l < 2.6) continue; const u = rnd(x + 5, z), k = u < 0.88 - y.servi ? 'cam' : u < 0.88 ? 'servi' : 'fistikcami'; agaclar.push({ k, x: x + (b - 0.5) * 0.7, z: z + (u - 0.5) * 0.7, h: (open ? 5 : k === 'servi' ? 10 : 9) + b * 5, r: k === 'servi' ? 1.1 + b * 0.5 : 2.6 + b * 1.5 }); continue; }
      if (a < wood + 0.09 || ((i % 9) + 9) % 9 === 0) continue; // unused places, and a footpath through the rows
      taslar.push({ k: b < (open ? 0.12 : 0.36) ? 'mezartas' : 'mezar', x: x + (a - 0.5) * 0.12, z: z + (b - 0.5) * 0.12, yaw: yaw + (a - 0.5) * 0.06, tint: TAS[Math.floor(rnd(x + 9, z + 3) * TAS.length)]! });
    }
  }
  return { taslar, agaclar };
}
