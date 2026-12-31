import { inPoly, polyDist, segDist } from './geo';

/**
 * Karaçayır, the town's cemetery behind the bus terminal (Street View August 2024, satellite pictures): old rows under dense pines and cypresses, younger ones in
 * the open south, a rubble wall round them and the white and green gate towards the terminal. The stones carry no names, here or anywhere.
 */
type P2 = readonly [number, number];
/** The gate looks out along (0.42, -0.91); `t` runs from its left post to the right one, for one who stands before it. */
export const KAPI = { x: -1513.5, z: -1697.6, t: [-0.907, -0.421] as P2, half: 5.6 } as const;
const G = (u: number): P2 => [KAPI.x + KAPI.t[0] * u, KAPI.z + KAPI.t[1] * u];
/** The wall from the right end of the gate all the way round to its left end. */
export const DUVAR: readonly P2[] = [G(5.6), [-1526, -1705], [-1546, -1735], [-1566, -1759], [-1642, -1743], [-1722, -1702], [-1690, -1643], [-1675, -1618], [-1663, -1575], [-1659, -1485], [-1592, -1444], [-1547, -1490], [-1530, -1501], [-1464, -1557], [-1454, -1600], [-1454, -1654], [-1496, -1686.5], G(-5.6)];
export const MEZARLIK: number[] = DUVAR.flat();
const BB = [-1723, -1760, -1453, -1443] as const;
/** Lanes: middle line and half width. */
export const YOLLAR: readonly { p: readonly P2[]; w: number }[] = [
  { w: 2.8, p: [[-1512, -1701], [-1518, -1688], [-1522, -1655], [-1545, -1628], [-1572, -1598], [-1597, -1562]] },
  { w: 2.2, p: [[-1597, -1562], [-1584, -1541], [-1537, -1500]] }, { w: 2.2, p: [[-1597, -1562], [-1620, -1571], [-1648, -1573], [-1654, -1556], [-1634, -1522], [-1602, -1486], [-1578, -1466]] },
  { w: 1.8, p: [[-1518, -1688], [-1560, -1694], [-1610, -1690], [-1676, -1650]] }, { w: 1.6, p: [[-1522, -1655], [-1500, -1628], [-1486, -1572]] }, { w: 1.6, p: [[-1610, -1690], [-1604, -1640], [-1597, -1562]] },
];
export const inMezarlik = (x: number, z: number, margin = 0): boolean => x > BB[0] - margin && x < BB[2] + margin && z > BB[1] - margin && z < BB[3] + margin && (inPoly(x, z, MEZARLIK) || (margin > 0 && polyDist(x, z, MEZARLIK) < margin));
/** How far from the edge of the nearest lane; negative on it. */
const lane = (x: number, z: number): number => { let m = 99; for (const { p, w } of YOLLAR) for (let i = 1; i < p.length; i++) m = Math.min(m, segDist(x, z, p[i - 1]![0], p[i - 1]![1], p[i]![0], p[i]![1]) - w); return m; };
export const onLane = (x: number, z: number): boolean => inMezarlik(x, z, 6) && lane(x, z) < 0;
/** Floors for the ground: pale concrete on the lanes. */
export const MEZAR_ZEMIN: { c: number; p: number[] }[] = YOLLAR.map(({ p, w }) => {
  const side = (g: 1 | -1): number[][] => p.map((q, i) => { const a = p[Math.max(0, i - 1)]!, b = p[Math.min(p.length - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [q[0] - ((b[1] - a[1]) / l) * w * g, q[1] + ((b[0] - a[0]) / l) * w * g]; });
  return { c: 30, p: [...side(1), ...side(-1).reverse()].flat() };
});
/** Rows run along `ALONG`, the graves lie across. */
const ALONG: P2 = [0.66, 0.751], ACROSS: P2 = [0.751, -0.66], STEP = 2.35, ROW = 3.5;
export interface Mezar { k: 'mezar' | 'mezartas'; x: number; z: number; yaw: number; tint: number }
export interface MezarAgac { k: 'cam' | 'servi' | 'fistikcami'; x: number; z: number; h: number; r: number }
/** The younger part: hardly a tree. */
const ACIK = [-1600, -1565, -1572, -1600, -1553, -1588, -1520, -1508, -1545, -1486, -1592, -1440, -1665, -1480, -1668, -1580, -1620, -1572];
const TAS = [0xffffff, 0xf4f1ea, 0xe4e2dc, 0xd2d0cb, 0xc6bfb2, 0xb9b8b6, 0x9a9a9c, 0xe9dfd0];
/** Every grave and every tree, always the same ones. The open south has young pines only here and there. */
export function mezarlar(rnd: (a: number, b: number) => number): { taslar: Mezar[]; agaclar: MezarAgac[] } {
  const taslar: Mezar[] = [], agaclar: MezarAgac[] = [], cx = -1588, cz = -1602, yaw = Math.atan2(ACROSS[0], ACROSS[1]);
  for (let r = -62; r <= 62; r++) for (let i = -84; i <= 84; i++) {
    const x = cx + ACROSS[0] * r * ROW + ALONG[0] * i * STEP, z = cz + ACROSS[1] * r * ROW + ALONG[1] * i * STEP; if (!inMezarlik(x, z)) continue;
    const edge = polyDist(x, z, MEZARLIK), l = lane(x, z); if (Math.abs(edge) < 2.2 || l < 1.5) continue;
    const a = rnd(x, z), b = rnd(z, x), open = inPoly(x, z, ACIK), wood = open ? 0.025 : 0.17;
    if (a < wood) { if (l < 2.6) continue; const u = rnd(x + 5, z), k = u < 0.5 ? 'cam' : u < 0.88 ? 'servi' : 'fistikcami'; agaclar.push({ k, x: x + (b - 0.5) * 0.7, z: z + (u - 0.5) * 0.7, h: (open ? 5 : k === 'servi' ? 10 : 9) + b * 5, r: k === 'servi' ? 1.1 + b * 0.5 : 2.6 + b * 1.5 }); continue; }
    if (a < wood + 0.09 || ((i % 9) + 9) % 9 === 0) continue; // unused places, and a footpath through the rows
    taslar.push({ k: b < (open ? 0.12 : 0.36) ? 'mezartas' : 'mezar', x: x + (a - 0.5) * 0.12, z: z + (b - 0.5) * 0.12, yaw: yaw + (a - 0.5) * 0.06, tint: TAS[Math.floor(rnd(x + 9, z + 3) * TAS.length)]! });
  }
  return { taslar, agaclar };
}
