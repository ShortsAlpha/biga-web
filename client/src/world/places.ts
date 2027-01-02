/** Hand-made places of the ground: the only file here with fixed coordinates (docs/sozlesme.md, "Genişleme"). */
import { PARK_ZEMIN } from './parklar';
import { FLOORS } from './stadyum';
import { KARAKOL, SAHA_ZEMIN } from './istek';
import { ADA_CARPARK } from './adapark';
import { TEKEL_LOT, TEKEL_TAXIS } from './tekel';
import { AMFI } from './amfi';
import { MEZAR_ZEMIN } from './mezarlik';
import { GATE, MEMORIAL, TREES } from './sehitlik';

/* The car parks along the river lie on the old flood plain, some metres under the streets; steps lead down to them and every
   bridge spans them (OSM bridge lengths, satellite). The height data blurs that step away, so it is put back here. */
const FLOOR_W = [-28, -372, -12, -345, 14, -298, 42, -262, 74, -222, 91, -180, 99, -140, 102, -95, 100, -35, 95, 0, 90, 40, 89, 72, 86, 90, 86, 130, 76, 190, 72, 240, 73, 285, 84, 326, 100, 353, 129, 383, 166, 414, 205, 437, 228, 465, 250, 490];
const FLOOR_E = [290, 462, 278, 432, 245, 405, 212, 380, 180, 345, 157, 300, 142, 250, 133, 200, 128, 140, 140, 100, 158, 72, 170, 50, 174, 20, 163, -5, 165, -40, 180, -100, 188, -130, 196, -165, 183, -196, 150, -252, 120, -300, 100, -322, 62, -312, 50, -325, 18, -350, -8, -380];
const RIM_W = [-42, -372, -22, -345, 2, -300, 30, -262, 62, -222, 80, -180, 88, -140, 91, -95, 91, -35, 88, 0, 85, 40, 84.5, 60, 81, 78, 78, 90, 78, 130, 68, 190, 64, 240, 64, 285, 75, 330, 92, 362, 122, 392, 160, 424, 198, 446, 215, 480, 240, 508];
const RIM_E = [300, 490, 305, 450, 282, 415, 245, 385, 215, 352, 235, 320, 222, 290, 205, 250, 190, 205, 178, 150, 174, 110, 180, 84, 182, 52, 192, 18, 200, -20, 214, -90, 224, -140, 222, -165, 205, -195, 164, -258, 136, -308, 112, -348, 92, -350, 60, -340, 28, -368, -20, -405];
export const FLOOR = [...FLOOR_W, ...FLOOR_E], RIM = [...RIM_W, ...RIM_E];
/** The town side of the car parks from Kasaplar Sokak to Hasan Özden Sokak is as high as the head of the main bridge right up to the edge; the coarse height file sags there towards the river. From x eastwards to the rim, over z0..z1. */
export const SHELF = { x: 58, z0: -70, z1: 320, y: 26.9 };
/** Ramps for cars down to the car parks, even all along: line, height at each of its points, half width with the stairs beside it (docs/gezi/not-resimleri.md). */
export const RAMPS: { p: number[]; y: number[]; half: number }[] = [{ p: [79.5, -4.7, 84, -5.4, 95, -6.9, 99, -7.2], y: [27.05, 27.05, 24.15, 24.1], half: 4.9 },
  // the road between the river and İnönü: level across although the bank begins at its edge (heights as in tools/arazi-hedef.json, `raf`)
  { p: [-3, -313.5, -8, -320, -19, -335, -32, -350.5, -46, -367.5, -55, -381, -63, -395, -72, -404], y: [26, 26.6, 28.1, 28.9, 29.4, 29.6, 29.8, 29.8], half: 2.6 }];
export const floorLevel = (z: number) => 24.1 + z * 0.0005;

/** Where the shopping streets' own furniture and paving belong: bollards, banded slabs with the yellow strip, curled lamps, shop boards. Elsewhere sidewalks are plain. */
export const CORE = { minX: -330, maxX: 470, minZ: -262, maxZ: 500 };
/** Streets that keep that look beyond the core. */
export const CORE_STREETS = ['İstiklal Caddesi', 'İnönü Caddesi', 'Kıbrıs Şehitleri Caddesi', 'Kevser Özengil Caddesi'];
/** Stretches of them that are laid with blocks all the same: name, from z, to z (docs/gezi/sakarya.md). */
export const BLOCK_STRETCHES: readonly (readonly [string, number, number])[] = [['Çan Caddesi', 250, 900]];
/** Side streets inside the town are block paving (docs/gezi/*.md); these are the exceptions. */
export const ASPHALT_STREETS = ['Çan Caddesi', 'Açıkgöz Caddesi', '501. Sokak', 'Gölmeşe Sokak'];
/** Kerbs painted yellow and white. */
export const YELLOW_KERBS = ['İstiklal Caddesi', 'Kıbrıs Şehitleri Caddesi', 'Köprü Sokak', 'İnönü Caddesi', 'Kevser Özengil Caddesi', 'Aşir Atlı Paşa Caddesi', 'Barış Manço Caddesi', '451. Sokak', 'Çan - Biga Yolu'];
/** Streets seen in Street View to have grey block paving: 2 = in the çarşı only, 1 = in the whole centre. */
export const PAVED_STREETS: Record<string, 1 | 2> = { 'İstiklal Caddesi': 1, 'Kıbrıs Şehitleri Caddesi': 2, 'Köprü Sokak': 2, 'İnönü Caddesi': 1, 'Uğur Mumcu Caddesi': 1, 'Kevser Özengil Caddesi': 1, 'Aşir Atlı Paşa Caddesi': 1, 'Cengiz Topel Caddesi': 1, 'Bayram Sokak': 1, 'Okul Sokak': 1, 'Yıldız Sokak': 1 };
/** Quarters whose side streets are grey blocks with a brick-red strip down the middle (docs/gezi/sirintepe-mahalle.md). */
export const RED_STRIP = [{ x: 2443, z: -1721, r: 700 }, { x: 1760, z: -1180, r: 330 }, { x: 1800, z: -520, r: 520 }];
/** East of this x the street is asphalt again. */
export const PAVED_UNTIL_X: Record<string, number> = { 'Kıbrıs Şehitleri Caddesi': 380 };
/** River bridges and their railings: found by the nearest deck. Others get plain steel (cars) or black iron (walkers). */
export type Rail = 'lattice' | 'sun' | 'hedge' | 'stone' | 'barrier' | 'steel' | 'iron';
export const BRIDGES: { x: number; z: number; rail: Rail }[] = [{ x: 137, z: 64, rail: 'lattice' }, { x: 53, z: -325, rail: 'hedge' }, { x: 238, z: 404, rail: 'sun' }, { x: 373, z: 890, rail: 'stone' }, { x: -214, z: -1158, rail: 'barrier' }];
export const railOf = (d: { p: number[]; car: boolean; len: number }): Rail => { for (const b of BRIDGES) for (let i = 0; i < d.p.length; i += 2) if (d.len > 30 && d.car && Math.hypot(d.p[i]! - b.x, d.p[i + 1]! - b.z) < 14) return b.rail; return d.car ? 'steel' : 'iron'; };
/** Cross-section of the river where the data does not say (WorldData.water[].profile wins). */
export const riverProfile = (x: number, z: number): 'natural' | 'earth' | 'canal' | 'walled' | 'reed' => (Math.abs(x) > 900 ? 'natural' : z < -1155 ? 'natural' : z < -318 ? 'earth' : z < 2 ? 'canal' : z < 411 ? 'walled' : z < 1500 ? 'reed' : 'natural');
/** Two-way streets that are wider than their map width, with a planted strip in the middle. */
export const WIDE_STREETS = [{ name: 'Kevser Özengil Caddesi', x: 190, z: -247, w: 14, median: 2 }];
/** Areas whose edge is a low wall with red and white posts and an iron fence. */
export const FENCED = ['Biga Şehir Parkı', 'Kavaklık Parkı', 'Tırtıl Parkı'];
/** Part of a car park where the village buses wait: everything south of `z` in the parking area around the point. */
export const BUS_LOT = { x: 165, z: -190, north: -262 };
/** Bus terminal, traced from the satellite picture: one concrete floor round the building. Buses and cars come in from the side road at the west corner, cars also by the lane next to the junction. The fence that the map's plots would draw here is left out (yards/index.ts, tools/yards/elle.json). */
export const TERMINAL_APRON: number[] = [-1437, -1830.3, -1428, -1837.2, -1419.6, -1821.6, -1416.3, -1819.3, -1414, -1812.6, -1408.4, -1814.9, -1325.2, -1732.1, -1316.8, -1717, -1346.4, -1685.2, -1381, -1651, -1402.3, -1655.6, -1415.1, -1656.7, -1424, -1665, -1444.8, -1684.6, -1450.4, -1680.9, -1469, -1693, -1480.3, -1703.3, -1493.3, -1715.4, -1502.7, -1723.8, -1499.9, -1727, -1484, -1743.4, -1498.9, -1758.3, -1514, -1767.5, -1496, -1785.1, -1487.3, -1772.8, -1484, -1765.8, -1480.3, -1758.3, -1474.7, -1754.6, -1471.9, -1756, -1465.3, -1763, -1469.4, -1767.5, -1432.5, -1804.2, -1426.9, -1799.2, -1419, -1807.6, -1427.4, -1818.2];
/** Its lawn strips, the sidewalks along both fronts, and the path across the grass to the road. */
const TERMINAL_FLOORS = [
  { c: 9, p: [-1442.5, -1751.1, -1413.5, -1781.9, -1409, -1778.5, -1439.2, -1748.9] }, { c: 9, p: [-1383, -1685, -1379, -1682, -1346, -1715, -1349, -1718] },
  { c: 2, p: [-1347.9, -1726.3, -1392.1, -1770.4, -1389.2, -1773.3, -1345.0, -1729.2] }, { c: 2, p: [-1424.0, -1739.9, -1380.3, -1696.5, -1382.8, -1694.0, -1426.4, -1737.4] },
];
const TERMINAL_PATH = [-1357.6, -1764, -1355.4, -1761.8, -1340.6, -1776.6, -1342.8, -1778.8];
/** Petrol stations: one floor of concrete from the road to the shop, traced from the satellite picture; nothing grows there. D200, Shell, Opet, Petrol Ofisi. */
export const FORECOURTS: number[][] = [
  TERMINAL_APRON, TERMINAL_PATH,
  [244, -1256, 272, -1264, 292, -1269, 303, -1271, 306, -1262, 298, -1254, 291, -1242, 283, -1227, 271, -1223, 263, -1229, 244, -1235],
  [958, -492, 972, -489, 992, -465, 984, -458, 972, -457, 962, -447, 950, -433, 938, -434, 934, -445, 946, -455, 937, -467, 944, -478],
  [2520, -1778, 2533, -1784, 2552, -1795, 2560, -1799, 2574, -1801, 2579, -1788, 2585, -1783, 2576, -1773, 2571, -1768, 2560, -1757, 2546, -1754, 2538, -1752, 2532, -1761, 2520, -1765],
  [-1303, -1732.4, -1285.7, -1714.2, -1287.5, -1705, -1273, -1689.8, -1267, -1694.7, -1254.6, -1681.7, -1263.4, -1682, -1271.5, -1674.2, -1278.6, -1668, -1274.7, -1664.3, -1293.4, -1645.5, -1303.5, -1648.3, -1306.8, -1646.1, -1336.5, -1678.9, -1302, -1719.5], // Petrol Ofisi near the bus terminal: the notch is the green island between its two mouths
  [-1888, -2318, -1872, -2338, -1856, -2332, -1850, -2318, -1845, -2300, -1866, -2296, -1880, -2306],
];
/** Grass between the two mouths of the Petrol Ofisi near the bus terminal: no crash barrier, no tree, only the price sign (buildings/landmarks2.ts draws its kerb). */
export const STATION_ISLAND = [-1285.6, -1714, -1267, -1694.6, -1273, -1689.8, -1287.4, -1705];
/** Paths of 100. Yıl Parkı: no grass on them. */
export const PARK_YOLLARI: number[][] = [[279.4, 97, 282.6, 97, 282, 119, 263, 125.6, 240.6, 122.6, 217, 126, 216.6, 123, 240.6, 119.6, 262.4, 122.6, 279.4, 116.6], [261.4, 124, 264, 124, 264.6, 157, 236, 159.4, 235.6, 157, 262, 154.6]];
/** Coloured rubber and sports floors: 0 = blue with yellow islands, 1 = brick red, 2 = pale stone, 3 = rose stone, 4 = yellow court. */
/** Concrete yard of Biga Atatürk Anadolu Lisesi (buildings/baal.ts). */
export const BAAL_BAHCE = [1778.6, -1120.4, 1814.2, -1154, 1862, -1104.2, 1826.6, -1070.6];
export const PATCHES: { c: number; p: number[] }[] = [
  ...TERMINAL_FLOORS, ...FORECOURTS.map((p) => ({ c: 7, p })), { c: 9, p: STATION_ISLAND }, { c: 35, p: MEMORIAL }, ...MEZAR_ZEMIN,
  { c: 21, p: [-22.6, 414.5, -18, 424.5, -10, 432.5, -2, 440, 3.4, 445.6, 1.6, 453, -0.1, 453.3, -6.3, 440.2, -15.1, 444.4, -16.4, 449, -19, 449.3, -23.4, 448.6, -23.6, 430] }, { c: 21, p: [4, 447, 9, 449.8, 17, 457.4, 13.4, 462, 9, 454.7, 5.2, 452.4] }, // before Alişdede Camii and the bakery opposite
  { c: 24, p: [54.8, 284, 63, 284, 63, 308, 54.8, 308] }, { c: 1, p: [199.2, 161.2, 229.6, 158, 231.2, 172.8, 200.8, 176] }, ...PARK_YOLLARI.map((p) => ({ c: 30, p })), ...PARK_ZEMIN, { c: 2, p: BAAL_BAHCE }, // 100. Yıl Parkı: court and paths
  { c: 24, p: [-163.4, 434.6, -176.2, 428.6, -186, 424.6, -190, 432.6, -177, 443.4, -173.9, 439.9, -167, 443.3, -165.4, 445.6] }, // the bare slope beside the broken steps
  { c: 21, p: [54.8, 308, 59.6, 308, 59.6, 317, 57, 322.6, 58, 340, 55, 343, 50, 341, 50.4, 318] }, // the tea garden and the forecourt of Bayram Market { c: 27, p: circle(AMFI.x, AMFI.z, AMFI.in + 0.5) },
  { c: 21, p: [-63, -173.6, -57.6, -176.4, -51.6, -171.4, -46.6, -164, -48.4, -159.6, -53.7, -160, -54.2, -160.8] }, // in front of Kurşunlu Camii
  ...FLOORS, // stadium: 5..11, see stadyum.ts
  ...SAHA_ZEMIN, { c: 8, p: KARAKOL },
  ...starPark(),
  { c: 0, p: [178, -318, 181, -334, 195, -342, 204, -330, 203, -304, 184, -302] }, { c: 0, p: circle(232, -306, 14) }, { c: 1, p: [268, -254, 274, -282, 288, -277, 282, -249] }, { c: 1, p: [284, -249, 289, -276, 302, -271, 295, -243] }, { c: 0, p: circle(141, 151, 7) }, { c: 0, p: circle(185, 272, 10) },
];
function circle(x: number, z: number, r: number) { const o: number[] = []; for (let i = 0; i < 24; i++) o.push(x + Math.cos((i / 24) * 6.2832) * r, z + Math.sin((i / 24) * 6.2832) * r); return o; }
/** Small squares missing from the map: around the great plane tree on İstiklal, and the mosque's forecourt with the şadırvan. */
export const PLAZAS = [[-176, -130, -205, -99, -196, -93, -168, -84, -158, -74, -150, -62, -139, -64, -134, -72, -122, -82, -104, -84, -104, -90, -122, -93, -137, -97, -139, -122, -146, -135, -165, -131]];
/** Small roundabouts the map does not have: island radius r, outer edge R. */
export const ROUNDABOUTS = [{ x: 373.3, z: 64.8, r: 5.2, R: 13.4 }];
/** Direction signs seen on the ring road (docs/gezi/cevre-yolu.md). `yon`: the way the traffic that reads them drives. */
export interface RoadSign { lat: number; lon: number; yon: 'dogu' | 'bati' | 'kuzey' | 'guney'; lines: { text: string; ok?: 'duz' | 'sag' | 'sol' | 'asagi' | 'capraz'; renk?: 'mavi' | 'yesil' | 'beyaz' | 'kahve' }[]; renk?: 'mavi' | 'yesil' | 'beyaz' | 'kahve'; over?: boolean; w?: number; /** Overhead truss across the carriageway; `kay` shifts the plate to the right. */ tak?: boolean; kay?: number }
export const ROAD_SIGNS: RoadSign[] = [
  { lat: 40.2436, lon: 27.2263, yon: 'dogu', over: true, lines: [{ text: 'Bandırma  Bursa', ok: 'duz' }, { text: 'İstanbul', ok: 'duz' }, { text: 'Otogar', ok: 'sag', renk: 'beyaz' }] },
  { lat: 40.2373, lon: 27.2356, yon: 'dogu', tak: true, kay: -1.9, w: 3.4, lines: [{ text: 'Ortalama Hız Tespiti' }, { text: '2494 m  Bandırma', ok: 'duz' }, { text: '1497 m  Şehir Merkezi', ok: 'sag' }] }, { lat: 40.2373, lon: 27.2356, yon: 'dogu', tak: true, kay: 1.9, w: 3, lines: [{ text: '70 otomobil', renk: 'beyaz' }, { text: '50 minibüs  otobüs', renk: 'beyaz' }, { text: '50 kamyon', renk: 'beyaz' }] },
  { lat: 40.2373, lon: 27.239, yon: 'bati', tak: true, kay: -2, w: 3, lines: [{ text: 'Şehir Merkezi', ok: 'sol', renk: 'beyaz' }] }, { lat: 40.2373, lon: 27.239, yon: 'bati', tak: true, kay: 1.8, w: 3.6, lines: [{ text: 'Otogar', renk: 'beyaz' }, { text: 'Lapseki  Çanakkale', ok: 'asagi' }, { text: 'D200   E90', ok: 'asagi', renk: 'yesil' }] },
  { lat: 40.2392, lon: 27.2496, yon: 'dogu', w: 1.6, lines: [{ text: '70 otomobil', renk: 'beyaz' }, { text: '50 minibüs', renk: 'beyaz' }, { text: '50 kamyon', renk: 'beyaz' }] },
  { lat: 40.2396, lon: 27.2512, yon: 'dogu', tak: true, kay: -1.9, w: 3.5, lines: [{ text: 'Gönen  Bandırma', ok: 'asagi' }, { text: 'Bursa', ok: 'asagi' }, { text: 'D200   E90', renk: 'yesil' }] }, { lat: 40.2396, lon: 27.2512, yon: 'dogu', tak: true, kay: 2, w: 3.2, lines: [{ text: 'Şehir Merkezi', renk: 'beyaz' }, { text: 'Çan  Yenice', ok: 'capraz' }, { text: 'D555', ok: 'capraz' }] },
  { lat: 40.2401, lon: 27.2536, yon: 'dogu', over: true, lines: [{ text: 'Gönen  Bandırma  Bursa', ok: 'asagi' }, { text: 'Şehir Merkezi', renk: 'beyaz' }, { text: 'Çan  Yenice', ok: 'capraz' }] },
  { lat: 40.2406, lon: 27.2555, yon: 'dogu', w: 2.8, lines: [{ text: 'Şehir Merkezi', renk: 'beyaz' }, { text: 'Çan  Yenice', ok: 'capraz' }, { text: 'D.555', ok: 'capraz' }] },
  { lat: 40.2419, lon: 27.263, yon: 'dogu', w: 2.6, lines: [{ text: 'Ortalama Hız Tespiti 591 m' }, { text: 'EDS' }, { text: '70   50   50', renk: 'beyaz' }] },
  { lat: 40.238, lon: 27.2434, yon: 'dogu', w: 1.1, lines: [{ text: 'EDS' }] },
];
/** Main roads lined with planes and maples. */
export const TREE_ROWS = ['Çan - Biga Yolu'];
/** Bays at right angles to a street: a point on the street, the range of z, and a point on the side of the bays. */
export const SIDE_PARKING = [{ x: 190, z: -247, z0: -345, z1: -190, sx: 240, sz: -290 }];
/** Single hand-made props: kind, place (moved to the nearest free spot of that radius), heading. */
export const LANDMARKS: { kind: 'anitcesme' | 'cesme' | 'ulucinar' | 'taksi' | 'bayrak' | 'palmiye' | 'bank' | 'kemer' | 'oyun' | 'isik' | 'koprutabela'; x: number; z: number; r: number; yaw?: number; scale?: number }[] = [
  { kind: 'ulucinar', x: -26.5, z: 64, r: 0.6 }, { kind: 'anitcesme', x: -28.2, z: 70.8, r: 0.6 }, { kind: 'cesme', x: -21.5, z: 253, r: 1.1, yaw: 1.57 }, { kind: 'taksi', x: 405, z: 73, r: 1.7, yaw: 0.6, scale: 0.01 }, { kind: 'taksi', x: 57.4, z: 18, r: 1.7, yaw: -1.57, scale: 0.01 },
  { kind: 'koprutabela', x: -2, z: -290, r: 0.4, yaw: 0.95 }, { kind: 'kemer', x: 187, z: -281, r: 0.5, yaw: -1.06 }, { kind: 'oyun', x: 191, z: -322, r: 3.5, yaw: 0.4 }, { kind: 'oyun', x: 1400.5, z: -555.5, r: 3, yaw: 0.7 }, { kind: 'bank', x: 1400.5, z: -588.5, r: 0.9, yaw: 2.3 }, { kind: 'bank', x: 1429.5, z: -588.5, r: 0.9, yaw: 3.9 }, { kind: 'bank', x: 1414.5, z: -564, r: 0.9, yaw: 0 }, { kind: 'bank', x: 1409.5, z: -551, r: 0.9, yaw: 1.2 }, { kind: 'oyun', x: 185, z: 272, r: 3.5, yaw: 1.4 }, { kind: 'oyun', x: 141, z: 151, r: 3.2 },
  ...[[418, 74], [414, 61], [441, 63], [444, 75]].map(([x, z]) => ({ kind: 'palmiye' as const, x: x!, z: z!, r: 0.5, scale: 0.9 })),
  ...[0, 1, 2, 3, 4].map((i) => ({ kind: 'bayrak' as const, x: -186 + i * 3.2, z: -99.5 + i * 1.1, r: 0.2, yaw: 0.6 })),
  ...[[-183, -120], [-176, -122.5], [-160, -113], [-155, -98]].map(([x, z]) => ({ kind: 'palmiye' as const, x: x!, z: z!, r: 0.5, scale: 0.85 })), ...[[-176, -104, 0.9], [-172, -99, 0.9], [-163, -104, -2.2]].map(([x, z, yaw]) => ({ kind: 'bank' as const, x: x!, z: z!, r: 0.8, yaw: yaw! })),
];
/** Empty plots used as car parks: gravel, no lines, cars left anyhow. `van` = place of the drivable İkikapılı van. */
export const GRAVEL_LOTS: { ring: number[]; cars: number; van?: { x: number; z: number; yaw: number } }[] = [{ ring: [-292.4, 1146.8, -282, 1146.8, -282, 1153.6, -292.4, 1153.6], cars: 0 }, { ring: [-119, 28, -97, 28, -97, 50, -119, 50], cars: 8, van: { x: -101, z: 45, yaw: 0.5 } }, { ring: KARAKOL, cars: 13 }, { ring: [-19.4, -5, -26.9, 4.8, -25.9, 5, -25.8, 14.4, -24.6, 15, -19.4, 15, -13.7, 5.9, -10.6, 0], cars: 0 }, { ring: TEKEL_LOT, cars: 0 }, { ring: ADA_CARPARK, cars: 0 }]; // the second: beside VakıfBank, its cars are in carsi.ts
/**
 * Arched steel footbridge over the D555 (Street View August 2024, docs/gezi/sokak-kontrol.md): the span from `a` to `b` with a landing of `land` metres
 * behind each end, a long ramp to the south from either landing, and stairs to the north from the western one. All of it can be walked on
 * (surface.ts makes decks of it, structures.ts their floor and railings); arches, posts and treads are drawn by buildings/gecit.ts.
 */
export const ARCH_BRIDGE = { a: [817.4, 308.5], b: [848.2, 317.3], half: 1.4, land: 2.8, /** Level of its floor, 6,3 m over the road. */ top: 35, west: [[806.3, 347.5], [797.5, 376.5]], east: [[839.2, 351.9], [831, 378.5]], stairs: { u: -1.3, half: 0.95, rise: 0.7 } } as const;
/** Its parts from above: line, half width, and which ends lie on the ground. Along the span u runs from `a`, d is metres to the south. */
export function archParts(): { at: (u: number, d: number) => [number, number]; len: number; span: number[]; ramps: number[][]; stairs: number[] } {
  const q = ARCH_BRIDGE, dx = q.b[0] - q.a[0], dz = q.b[1] - q.a[1], len = Math.hypot(dx, dz), tx = dx / len, tz = dz / len, at = (u: number, d: number): [number, number] => [q.a[0] + tx * u - tz * d, q.a[1] + tz * u + tx * d], e = q.half - 0.1, run = 6.45 / q.stairs.rise;
  return { at, len, span: [...at(-q.land, 0), ...at(len + q.land, 0)], ramps: [[...at(-q.land / 2, e), ...q.west.flat()], [...at(len + q.land / 2, e), ...q.east.flat()]], stairs: [...at(q.stairs.u, -e), ...at(q.stairs.u, -e - run)] };
}
/** Ground taken by buildings that are modelled by hand elsewhere (Büfe 17 and its waiting room). */
export const KEEP_OUT = [{ x: 399.6, z: 116.9, r: 4.2 }, { x: AMFI.x, z: AMFI.z, r: AMFI.out + 1 }, { x: GATE.x - 1.5, z: GATE.z + 3.2, r: 4 }, { x: 212.5, z: -149.6, r: 5 }, { x: 219.5, z: -149.6, r: 5 }, { x: 210.5, z: -161.5, r: 3.2 }, { x: 214.5, z: -161.5, r: 3.2 }, { x: 40, z: -11, r: 7 }, { x: 55, z: -11, r: 7 }, { x: 40, z: 8, r: 7 }, { x: 55, z: 8, r: 7 }, { x: 48, z: -1, r: 7 }, { x: -22.2, z: 54.2, r: 1.1 }, { x: -23.6, z: 58.5, r: 1.1 }, { x: -30.6, z: 58.3, r: 1.1 }, { x: 39, z: 14, r: 4 }, { x: 47, z: 14, r: 4 }, { x: 55, z: 15, r: 4 }, ...[[817, 309, 7], [822, 299, 5], [813.5, 320, 5], [849.5, 318, 7], [846, 329, 6], [1158.9, -576.9, 2.8], [1164, -581.6, 2.8], [1169.2, -586.4, 2.8], [1174.3, -591.1, 2.8], [1179.5, -595.8, 2.8], [1184.6, -600.6, 2.8], [153.7, -195.5, 1.2], [150.7, -193.7, 1.2], [166.1, -237.6, 1.2], [163.1, -235.8, 1.2], [120.1, -252.9, 1.2], [117.1, -251.1, 1.2], ...archParts().ramps.flatMap((p) => { const o: number[][] = []; for (let i = 2; i < p.length; i += 2) { const l = Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!), n = Math.ceil(l / 4); for (let k = 0; k < n; k++) o.push([p[i - 2]! + ((p[i]! - p[i - 2]!) * k) / n, p[i - 1]! + ((p[i + 1]! - p[i - 1]!) * k) / n, 3]); } return o; })].map(([x, z, r]) => ({ x: x!, z: z!, r: r! }))]; // no tree grows through the footbridge over the D555, nor between Köşdere Otel's cypresses; and nothing is left in front of the three Biga Birlik coaches among the village buses (game/birlik.ts LOT_COACHES)
/** The square of Kapalı Çarşı, Tevfik Güremen Sokak and the pavements around them (docs/gezi/meydan.md). Building, planters, steps and stalls are drawn by buildings/meydan.ts.
 *  Floors, first match wins. k: 1 pale plates, 2 striped sidewalk, 3 grey and white squares, 4 red and white squares, 5 street with light zigzags, 6 polished travertine, 7 grey slabs, 10 pink and grey slabs,
 *  8 plain blocks, 9 lane with zigzags. up: height above the ground as a + b x + c z. rest: not on sidewalks; road: on the carriageway only. */
export interface Paving { k: number; p: number[]; up?: readonly [number, number, number]; rest?: boolean; road?: boolean }
export const PAVINGS: Paving[] = [
  { k: 6, p: [22.16, 57.85, 12.01, 56.08, 9.93, 57.54, 9.69, 58.92, 12.54, 59.42, 12.84, 57.74, 21.9, 59.33], up: [0.42, 0, 0] },
  { k: 6, p: [9.69, 58.92, 7.59, 70.94, 10.45, 71.44, 12.54, 59.42], up: [1.8293, 0.00430, -0.024625] },
  { k: 1, p: [22.15, 57.85, 31, 58.76, 31, 76, 21, 76, 21.9, 59], up: [0.42, 0, 0] },
  { k: 1, p: [31, 58.76, 43, 60, 43, 97, 33.2, 97, 35.6, 85.1, 37, 83.3, 37.7, 77.6, 31, 76], up: [1.505, -0.035, 0] },
  { k: 1, p: [43, 60, 47, 60.6, 57.5, 61.8, 58.5, 63, 56.5, 66.5, 54.6, 74.6, 53.4, 89, 51.5, 94, 51, 100.5, 43, 100.5] },
  { k: 2, p: [57.5, 61.8, 60, 60, 68, 60, 69, 127, 59.6, 125, 59.4, 113, 59.7, 102.8, 51, 102.6, 51, 100.5, 51.5, 94, 53.4, 89, 54.6, 74.6, 56.5, 66.5, 58.5, 63] },
  { k: 3, p: [7.85, 54.34, 13.56, 55.33, 12.01, 56.08, 9.93, 57.54, 1.35, 106.69, -1.22, 106.25], up: [0.1, 0, 0] },
  { k: 3, p: [4.8, 55.53, -3.97, 105.76, -7.91, 105.08, 0.15, 58.88], up: [0.1, 0, 0] },
  { k: 9, p: [5.02, 54.25, 7.78, 54.73, -1.65, 108.71, -4.4, 108.23] },
  { k: 4, p: [0.3, 109.6, 30.8, 115, 31.3, 117.4, 20, 115.3, 10, 113.4, 0, 111.3] },
  { k: 8, p: [33.2, 97, 43, 97, 43, 100.5, 51, 100.5, 51, 102.6, 44.2, 102.5, 44, 112.6, 43.6, 121, 31, 118.5, 30.7, 115] },
  { k: 7, p: [-9, 50, 66, 56.5, 60, 60, 57.5, 61.8, 43, 60, 31, 58.76, 22.15, 57.85, 11, 56, 6, 56, -9, 54] },
  { k: 10, p: [-9, 40, 25, 43.6, 55, 45.9, 56, 33, 67.5, 33, 67.5, 50, -9, 44] },
  { k: 5, p: [-8, 40, 60, 46, 60, 60, -8, 54], road: true },
];
export const PAVED_BOX = [-10, 40, 70, 128] as const;
/** Kerbs inside this box are plain grey. */
export const GREY_KERBS = [-14, 40, 69, 62] as const;
/** Nothing is scattered here; what stands here is written down below. */
export const KEEP_CLEAR = [-9, 43.7, 25.5, 45, 25.5, 40.5, 54, 41.5, 54, 24, 66.6, 24, 66.6, 60, 68, 60, 68.6, 126, 44, 121, 30.8, 118.5, 6, 114, -9, 109.5, -9, 58, -12.5, 52.5];
/** Tables on Tevfik Güremen Sokak: x, z, turn; four chairs 0,68 m from the middle. Drawn by buildings/meydan.ts, people sit there (game/npc/place.ts). */
export const TEA_TABLES = [[5.78, 76.92, 0.0], [5.31, 79.07, 0.12], [5.01, 81.35, 0.24], [4.51, 77.81, 0.0], [4.16, 80.08, 0.12], [4.56, 83.61, 0.24], [3.82, 82.36, 0.0]] as const;
/** Tables of the nameless coffee house in the yard off Kasaplar Sokak (buildings/kahve.ts): x, z, turn. The first ones stand in the yard, the others under the roof. */
export const KAHVE_MASA = [[35.2, 10.9, 0.1], [35.4, 13.3, 0], [30.6, 12.9, 0.15], [35.9, 15.1, 0], [33.8, 15.2, 0.06], [31.8, 15.1, 0], [29.8, 15.2, 0.1], [35.7, 17.6, 0.05], [33.6, 17.6, 0], [31.5, 17.6, 0.08], [29.4, 17.6, 0]] as const;
export const PIDE_TABLES = [[-1.24, 81.37, 0], [-1.65, 83.74, 0], [-2.48, 88.47, 0]] as const;
export const PLACED_TREES: { kind: 'sedir' | 'servi' | 'cam' | 'fistikcami' | 'ladin' | 'cinar' | 'akcaagac' | 'zeytin' | 'palmiye' | 'ihlamur' | 'akasya'; x: number; z: number; h: number; r: number; kirec?: boolean; /** Stands on a laid floor of its own. */ own?: boolean; /** Lean: metres sideways (x, z) per metre of height. */ egim?: readonly [number, number] }[] = [
  { kind: 'sedir', x: 59.4, z: 86, h: 20, r: 7.4, kirec: true }, { kind: 'cam', x: 59.9, z: 94.4, h: 12, r: 4.4, kirec: true }, { kind: 'fistikcami', x: 61, z: 68.2, h: 12.5, r: 5.8, kirec: true }, { kind: 'fistikcami', x: 57.2, z: 64.6, h: 12, r: 5.4 }, { kind: 'zeytin', x: 61.2, z: 101.4, h: 5.6, r: 2.6 },
  { kind: 'ladin', x: 54.6, z: 63.2, h: 4.6, r: 1.6 }, { kind: 'akcaagac', x: 51.6, z: 63.4, h: 5, r: 1.3 }, { kind: 'ihlamur', x: 40.6, z: 93.4, h: 8.5, r: 3 }, { kind: 'akcaagac', x: 47.2, z: 97.2, h: 8, r: 3 }, { kind: 'zeytin', x: 53, z: 100.4, h: 5.4, r: 2.6 }, { kind: 'zeytin', x: 37.4, z: 101.6, h: 5, r: 2 },
  { kind: 'fistikcami', x: 57, z: 41, h: 12.5, r: 6.6 }, { kind: 'fistikcami', x: 59.6, z: 36.4, h: 12, r: 6 }, { kind: 'palmiye', x: 28.2, z: 43.2, h: 4.4, r: 1.5 }, { kind: 'cam', x: 33.4, z: 43.9, h: 5.8, r: 1.6 }, { kind: 'ihlamur', x: 11, z: 38.6, h: 5.5, r: 2.4 },
  { kind: 'sedir', x: -1314.5, z: -1716, h: 9.5, r: 4.6 }, // behind the tall sign of the Petrol Ofisi
  { kind: 'akcaagac', x: -169.3, z: 288.8, h: 10.5, r: 4.6 }, { kind: 'akcaagac', x: -161.8, z: 284.8, h: 8, r: 3.3 }, { kind: 'akcaagac', x: -163.9, z: 292, h: 6.5, r: 2.2 }, // yard behind Sezai Suda Caddesi (satellite)
  { kind: 'palmiye', x: -55.9, z: -169.7, h: 5.6, r: 2.2, own: true }, // Kurşunlu Camii
  ...TREES.map(([kind, x, z, h, r, egim]) => ({ kind, x, z, h, r, own: true, ...(egim && { egim }) })), // Biga Şehitliği
  ...Array.from({ length: 27 }, (_, i) => ({ kind: 'servi' as const, x: 1161.4 + i * 1.03, z: -576 - i * 0.948, h: 6.3 + ((i * 7) % 5) * 0.22, r: 1.25 })), // the screen in front of Köşdere Otel (docs/gezi/sirintepe-guney.md)
  { kind: 'cinar', x: -0.73, z: 84.0, h: 9.5, r: 4.2 }, { kind: 'cinar', x: 32.1, z: 11.6, h: 9.2, r: 5, kirec: true, egim: [0.42, 0.1] },
];
export const PLACED: { kind: 'top' | 'sarmal' | 'bank' | 'cop' | 'moto' | 'cift' | 'bayrak'; x: number; z: number; yaw?: number; tint?: number; dy?: number }[] = [
  { kind: 'bank', x: -59.3, z: -170.4, yaw: -0.974 }, { kind: 'bank', x: -55.6, z: -165, yaw: -0.974 }, // Kurşunlu Camii
  { kind: 'top', x: 49.6, z: 62.7, dy: 0.42 }, { kind: 'top', x: 50.9, z: 62.9, dy: 0.42 }, { kind: 'top', x: 47.4, z: 62.4, dy: 0.42 }, { kind: 'top', x: 56.3, z: 63.4, dy: 0.42 }, { kind: 'top', x: 53.2, z: 62.9, dy: 0.42 }, { kind: 'top', x: 54, z: 76.4, dy: 0.42 }, { kind: 'top', x: 53.8, z: 79.6, dy: 0.42 }, { kind: 'top', x: 53.3, z: 87.2, dy: 0.42 }, { kind: 'top', x: 56.8, z: 68.6, dy: 0.42 }, { kind: 'top', x: 55.2, z: 71.4, dy: 0.42 }, { kind: 'top', x: 51, z: 95.5, dy: 0.42 }, { kind: 'sarmal', x: 46.2, z: 62.3, dy: 0.42 }, { kind: 'top', x: 50.8, z: 97.4, dy: 0.42 }, { kind: 'top', x: 51.2, z: 65.6, dy: 0.42 }, { kind: 'top', x: 53.6, z: 66.4, dy: 0.42 },
  { kind: 'bank', x: 55.1, z: 87.2, yaw: -1.57 }, { kind: 'bank', x: 52.9, z: 97, yaw: -1.57 }, { kind: 'bank', x: 54.3, z: 78.3, yaw: -1.57 }, { kind: 'bank', x: 49.5, z: 64.3, yaw: 3.05 }, { kind: 'bank', x: 46.4, z: 63.9, yaw: 3.05 }, { kind: 'bank', x: 53.1, z: 68.8, yaw: 1.9 }, { kind: 'cop', x: 45.4, z: 60.6 }, { kind: 'cop', x: 24.2, z: 56.4 },
  { kind: 'moto', x: 10.6, z: 52.62, yaw: 3.79, tint: 0xb01e22 }, { kind: 'moto', x: 33.6, z: 8.9, yaw: 2.5, tint: 0x1d3a8e }, { kind: 'moto', x: 34.7, z: 8.5, yaw: 2.6, tint: 0x8e1b1b }, { kind: 'moto', x: 38.4, z: 8.2, yaw: 0.2, tint: 0x202225 }, { kind: 'moto', x: 12.02, z: 52.75, yaw: 3.91, tint: 0xe8e8e8 }, { kind: 'moto', x: 13.44, z: 52.88, yaw: 4.04, tint: 0x9e1b1b }, { kind: 'moto', x: 14.86, z: 53.01, yaw: 3.79, tint: 0x202225 }, { kind: 'moto', x: 16.28, z: 53.14, yaw: 3.91, tint: 0x1d3fae }, { kind: 'moto', x: 17.7, z: 53.27, yaw: 4.04, tint: 0xededea }, { kind: 'moto', x: 19.12, z: 53.4, yaw: 3.79, tint: 0x2b2d30 }, { kind: 'moto', x: 20.54, z: 53.53, yaw: 3.91, tint: 0xe8e8e8 }, { kind: 'moto', x: 21.96, z: 53.66, yaw: 4.04, tint: 0xededea },
  { kind: 'moto', x: 3.35, z: 58.02, yaw: 1.2, tint: 0x1d3a8e }, { kind: 'moto', x: 3.04, z: 59.18, yaw: 1.5, tint: 0x202225 }, { kind: 'moto', x: 2.74, z: 60.35, yaw: 1.35, tint: 0xe8e8e8 },
  { kind: 'cift', x: 6.43, z: 63.93, yaw: -1.74 }, { kind: 'cift', x: 1.89, z: 70.75, yaw: 1.4 }, { kind: 'cift', x: 3.76, z: 79.2, yaw: -1.74 }, { kind: 'cift', x: -0.69, z: 85.53, yaw: 1.4 }, { kind: 'cift', x: 1.18, z: 93.98, yaw: -1.74 }, { kind: 'cift', x: -3.27, z: 100.3, yaw: 1.4 }, { kind: 'bayrak', x: 16.6, z: 45 },
  // bus terminal: sidewalks before the entrance and at the platforms, lamps along the lawn
  { kind: 'bank', x: -1357.9, z: -1738.2, yaw: -0.784 }, { kind: 'bank', x: -1362.5, z: -1742.8, yaw: -0.784 }, { kind: 'bank', x: -1375.6, z: -1755.9, yaw: -0.784 }, { kind: 'bank', x: -1380.2, z: -1760.5, yaw: -0.784 }, { kind: 'cop', x: -1360.2, z: -1740.4 }, { kind: 'cop', x: -1377.9, z: -1758.1 }, { kind: 'bank', x: -1417.1, z: -1731.1, yaw: 2.36 }, { kind: 'bank', x: -1412.9, z: -1726.9, yaw: 2.36 }, { kind: 'cop', x: -1414.9, z: -1729.1 }, { kind: 'cift', x: -1338.7, z: -1744.7, yaw: 0.784 }, { kind: 'cift', x: -1350.8, z: -1756.7, yaw: 0.784 }, { kind: 'cift', x: -1362.8, z: -1768.7, yaw: 0.784 }, { kind: 'cift', x: -1374.1, z: -1780.0, yaw: 0.784 },
];
/** Stop signs: end of the street that gives way. The corner by the triangular building, and the slip lanes of the D200 junction (sirintepe-guney.md). */
export const DUR_SIGNS: { x: number; z: number; road?: string }[] = [{ x: -86.4, z: 234.8, road: 'Cengiz Topel Caddesi' }, { x: 1332, z: -694.3 }];
/** Warm lights that belong to hand-made places (metres above the ground): the fish restaurants' alley. */
export const EXTRA_LIGHTS = [{ x: 34.6, z: 16.4, h: 2.5 }, { x: 30.6, z: 15.8, h: 2.5 }, { x: 42, z: 13.2, h: 3 }, { x: 48, z: 13.9, h: 3 }, { x: 54, z: 14.5, h: 3 }, { x: 6, z: 45.8, h: 7.2 }, { x: 20, z: 47.1, h: 7.2 }, { x: 34, z: 48.4, h: 7.2 }, { x: 48, z: 49.7, h: 7.2 }, { x: 46, z: 74, h: 6 }, { x: 48, z: 88, h: 6 }, { x: 30, z: 60.6, h: 3 }, { x: 40, z: 90, h: 3 }]; // and the corner by Halkbank
/** Trees seen around known places: share and species inside a circle. Pines around public buildings, planes on the squares, cypress and round shrubs elsewhere. */
export const GROVES: { x: number; z: number; r: number; mix: [number, 'cinar' | 'fistikcami' | 'cam' | 'sedir' | 'ladin' | 'servi' | 'palmiye' | 'akcaagac' | 'ihlamur'][] }[] = [
  { x: 978, z: -392, r: 50, mix: [[1, 'fistikcami']] }, { x: 1140, z: -556, r: 16, mix: [[1, 'cinar']] },
  { x: 330, z: 85, r: 45, mix: [[0.8, 'fistikcami'], [0.2, 'sedir']] }, { x: 290, z: 20, r: 95, mix: [[0.55, 'fistikcami'], [0.25, 'palmiye'], [0.2, 'sedir']] }, { x: 250, z: -85, r: 45, mix: [[0.5, 'ladin'], [0.5, 'fistikcami']] }, { x: 430, z: -90, r: 110, mix: [[0.6, 'fistikcami'], [0.4, 'sedir']] },
  { x: 1890, z: -1330, r: 170, mix: [[0.7, 'fistikcami'], [0.3, 'sedir']] }, { x: -170, z: -105, r: 42, mix: [[0.55, 'palmiye'], [0.3, 'akcaagac'], [0.15, 'cam']] }, { x: -30, z: 66, r: 30, mix: [[1, 'cinar']] }, { x: 88, z: -120, r: 45, mix: [[0.4, 'cinar'], [0.35, 'sedir'], [0.25, 'fistikcami']] },
  { x: 88, z: -20, r: 60, mix: [[0.45, 'fistikcami'], [0.35, 'cinar'], [0.2, 'sedir']] }, { x: 150, z: 190, r: 120, mix: [[0.75, 'cinar'], [0.15, 'ihlamur'], [0.1, 'fistikcami']] }, { x: -35, z: 385, r: 35, mix: [[1, 'cinar']] },
];
/** Stops of the town minibuses (docs/sozlesme.md, "Belediye minibüsleri"): both sides of the nearest street get a sign, `cam` adds a glass shelter. */
export const BUS_STOPS: { name: string; lat: number; lon: number; cam?: boolean }[] = [
  { name: 'TOKİ', lat: 40.2301, lon: 27.228, cam: true }, { name: 'Gün Caddesi', lat: 40.2378, lon: 27.2315 }, { name: 'Hükümet Meydanı', lat: 40.228, lon: 27.241 }, { name: 'Köprübaşı', lat: 40.22652, lon: 27.24335 }, { name: 'Huzurevi', lat: 40.2216, lon: 27.2325 },
  { name: 'Belediye', lat: 40.22625, lon: 27.24621, cam: true }, { name: 'Belediye', lat: 40.22626, lon: 27.24654, cam: true }, { name: 'Belediye', lat: 40.22676, lon: 27.24753, cam: true }, { name: 'Devlet Hastanesi', lat: 40.239, lon: 27.265, cam: true }, { name: 'Şirintepe', lat: 40.2425, lon: 27.2715, cam: true }, { name: 'Yeniceköy', lat: 40.2229, lon: 27.2549 }, { name: 'Çiçeklidede Son Durak', lat: 40.2104, lon: 27.2379, cam: true },
];
/** Streets whose median is planted and fenced as in the photo of the town minibus. */
export const DRESSED_MEDIANS = ['Kıbrıs Şehitleri Caddesi'];
/** Yellow taxis waiting by the kiosk at the roundabout. */
export const TAXIS = [[-154.2, -122.6, 2.434], [-156.6, -124.7, 2.434], [-159, -126.8, 2.434], [400.1, 76.4, 1.45], [406.1, 76.9, 1.45], [412.1, 76.9, 1.45], [63.9, 7.6, -0.5], [63.1, 17.4, -0.24], [63.3, 24.8, -0.42], [63.2, 30.1, -0.3], [63.1, 35.4, -0.22], ...TEKEL_TAXIS, [-1369.9, -1761.6, 0.787], [-1374.5, -1766.2, 0.787], [-1379.1, -1770.8, 0.787], [-157, 685, -0.22], [-155.6, 678.6, -0.22], [-154.1, 672.2, -0.22]] as const; // then the rank before the bus terminal and the one at Çiçeklidede

/** Painted map of the municipality square, metres. */
export const SQUARE = { x: 282, z: 86, w: 112, h: 84 };
/** Municipality square from the satellite image and the drone photo; a plaza Area with the same name replaces the outline. */
/** Footbridges that buildings/landmarks2.ts draws whole, stairs included; the map's own line across the road is left out. */
export const DRAWN_FOOTBRIDGES = ['w1588831854', 'w1577635266'];
/** Where kerbs hardly stand out of the street (docs/gezi/sanayi.md). */
export const FLUSH_AREAS = ['Sanayi Bölgesi'];
export const SQUARE_NAME = 'Belediye Meydanı';
export const SQUARE_RING = [286, 97, 326, 93, 366, 91.5, 375, 95, 378, 118.5, 388, 117, 389, 121.5, 353, 131.5, 355, 135.5, 390, 136, 391, 141, 378, 142, 378, 167, 296, 168, 288, 160, 288, 138, 286, 128];
export const SQUARE_LAWNS = [
  [297, 82.5, 322, 80, 345, 76.5, 357, 84.5, 374, 90, 366, 91.4, 326, 92.9, 297, 95.8],
  [378.3, 94.8, 380, 93.6, 384.9, 105.7, 385.7, 116.4, 378.6, 117.6],
  [355, 131.4, 387.5, 122.3, 388.5, 135.1, 355.6, 134.9],
];

/** Park at the mouth of Açıkgöz Caddesi, traced from the satellite picture: round square with an eight-pointed star, playground, small court, brick paths. The first floor in the list lies on top. */
function starPark() {
  const x = 1415, z = -580, star: number[] = []; for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8 + 0.2, r = i % 2 ? 9.6 : 16.2; star.push(x + Math.cos(a) * r, z + Math.sin(a) * r); }
  const band = (ax: number, az: number, bx: number, bz: number, w: number) => { const l = Math.hypot(bx - ax, bz - az), nx = (-(bz - az) / l) * w * 0.5, nz = ((bx - ax) / l) * w * 0.5; return [ax + nx, az + nz, bx + nx, bz + nz, bx - nx, bz - nz, ax - nx, az - nz]; };
  return [{ c: 1 as const, p: circle(x + 1, z - 1, 7) }, { c: 2 as const, p: star }, { c: 3 as const, p: circle(x, z, 17) }, { c: 0 as const, p: circle(1401, -555, 8.6) }, { c: 2 as const, p: circle(1401, -555, 10.2) }, { c: 4 as const, p: [1393.6, -539, 1402, -539, 1402, -522.4, 1393.6, -522.4] }, { c: 2 as const, p: [1392, -541, 1404, -541, 1404, -520.6, 1392, -520.6] },
    ...[band(1389.8, -608, 1389.8, -494, 2.2), band(1389, -607.4, 1448, -598.2, 2.2), band(1447.6, -599, 1428.5, -566.5, 2.2), band(1419, -554.5, 1407, -536.5, 2.2)].map((p) => ({ c: 1 as const, p })), { c: 2 as const, p: band(1417.6, -611.5, 1416, -596, 2.6) }, { c: 2 as const, p: band(1412, -566, 1431, -555, 7) }, { c: 2 as const, p: band(1405, -565, 1402, -546, 2.4) }];
}
