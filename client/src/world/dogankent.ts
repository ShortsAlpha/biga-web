import { inPoly, lineAt, lineLen } from './geo';
import type { Species } from './layout';

/**
 * Doğankent, Barış Manço Caddesi and the green belt along the road to Çan, traced from the satellite picture and Street View
 * (docs/gezi/dogankent.md, data/ref/dogankent). The streets and paths themselves are in tools/overrides.json. Pure data, used by the ground builder and the placement.
 */
/** Kilit taş streets with a thin red band and sidewalks of small pinkish blocks. */
export const QUARTER = [1258, -1540, 1400, -1540, 1470, -1478, 1560, -1330, 1700, -1150, 1712, -1098, 1594, -1000, 1500, -918, 1412, -838, 1340, -815, 1318, -930, 1258, -1300, 1240, -1440];
export const inQuarter = (x: number, z: number) => x > 1238 && x < 1712 && z > -1540 && z < -815 && inPoly(x, z, QUARTER);

/** Broken granite laid in fans; two red bands instead of one. */
export const COBBLED = ['457. Sokak', '459. Sokak'], TWO_BANDS = ['465. Sokak'];

/** A band of even width along a line. */
function band(line: number[], w: number): number[] {
  const a: number[] = [], b: number[] = []; for (let i = 0; i < line.length; i += 2) { const p = Math.max(0, i - 2), q = Math.min(line.length - 2, i + 2), dx = line[q]! - line[p]!, dz = line[q + 1]! - line[p + 1]!, l = Math.hypot(dx, dz) || 1; a.push(line[i]! - (dz / l) * w / 2, line[i + 1]! + (dx / l) * w / 2); b.unshift(line[i]! + (dz / l) * w / 2, line[i + 1]! - (dx / l) * w / 2); }
  return [...a, ...b];
}
/** Raised strips of grass with trees that no pair of one-way streets explains: between the two roads of Kaymakam Mahmut Kaya Caddesi, and before the shops on Kıbrıs Şehitleri. */
export const GREENS: { p: number[]; h: number }[] = [
  { p: [1609.7, -1016.2, 1625.7, -1031.1, 1636.7, -1041.4, 1636.3, -1041.8, 1625.0, -1031.9, 1608.5, -1017.6], h: 0.16 }, { p: [1656.9, -1059.5, 1675.9, -1075.7, 1698.9, -1095.4, 1697.3, -1097.3, 1674.3, -1077.6, 1655.3, -1061.4], h: 0.16 },
  { p: band([1435, -1101, 1441, -1131, 1445, -1152, 1454, -1195], 4), h: 0.16 }, { p: band([1457.5, -1219, 1462, -1245, 1466, -1271], 4), h: 0.16 }, { p: band([1469.5, -1294, 1474, -1315, 1478, -1334], 3.6), h: 0.16 },
  { p: band([1396.5, -874, 1399.5, -871.8, 1402.5, -872.4, 1405, -877, 1412.6, -899, 1419, -917, 1425.6, -936, 1430.6, -952.5, 1428.5, -957, 1421, -963], 0.32), h: 0.16 }, // edge of the car park's island towards Barış Manço Caddesi
];
/** Those of them that are nothing but a kerb. */
export const KERB_LINES: number[][] = GREENS.filter((g) => g.p.length > 30).map((g) => g.p);
/** Raised strips that are bare earth, not lawn: the middle of Barış Manço Caddesi and the bed before the shops. */
export const EARTH: number[][] = [band([1470, -1074, 1509, -1187, 1543, -1292, 1580, -1396], 10), [1609.7, -1016.2, 1625.7, -1031.1, 1636.7, -1041.4, 1636.3, -1041.8, 1625.0, -1031.9, 1608.5, -1017.6], [1656.9, -1059.5, 1675.9, -1075.7, 1698.9, -1095.4, 1697.3, -1097.3, 1674.3, -1077.6, 1655.3, -1061.4]];
/** Floors of their own, tones as in groundShader.ts: 20 dark asphalt, 21 grey blocks, 22 red and grey bands of the little square, 23 pinkish blocks, 24 trodden earth, 25 dark blocks, 26 dry grass with weeds. */
export const FLOORS: { c: number; p: number[] }[] = [
  { c: 3, p: ring(1469, -1149, 9.4) },
  { c: 23, p: [1274.6, -1414.5, 1279, -1414.5, 1281.5, -1389, 1277.5, -1388.5] }, // brick strip at the end of the walk
  { c: 22, p: [1280.5, -1389, 1293.7, -1389, 1292.8, -1443, 1287, -1441, 1276.5, -1434.5, 1278, -1412] },
  { c: 21, p: [1396, -874, 1397.5, -870.5, 1401, -870, 1404.5, -875, 1408, -887, 1414, -903, 1420, -919, 1426, -937, 1430.5, -954, 1422, -963.5, 1411, -971, 1407, -952, 1403, -930, 1398.6, -909, 1395.6, -890] },
  { c: 21, p: [1600.9, -1011.7, 1623.9, -1033.1, 1645.9, -1053.6, 1674.2, -1077.8, 1698.2, -1098.3, 1690.7, -1107.0, 1666.7, -1086.4, 1638.1, -1062.0, 1616.1, -1041.5, 1593.1, -1020.1] }, { c: 25, p: [1559.7, -1039.3, 1663.4, -1131.9, 1667.1, -1127.8, 1563.5, -1035.1] }, // before and behind ebebek, Migros and DeFacto
  { c: 21, p: [1306, -1394, 1390.8, -1414.7, 1413.8, -1421.2, 1378.6, -1460.6, 1366, -1474, 1306, -1474, 1302.4, -1441] }, // grounds of the pool café, drawn by buildings/dogankent.ts
  { c: 0, p: [1420.5, -1007, 1443, -1000, 1440.5, -989.5, 1418.5, -997] }, { c: 20, p: ring(1435, -1012.5, 6) }, { c: 2, p: [1442, -1066, 1435, -1042, 1448, -1039, 1455, -1062] }, // the park between Barış Manço and Mahmut Kaya
  { c: 23, p: [1383, -1481, 1392, -1471.5, 1401, -1461, 1405, -1465, 1396, -1475, 1387, -1485] }, // before the villas opposite
  { c: 26, p: [1419, -1421, 1474, -1366, 1529, -1305, 1521, -1327, 1509, -1352, 1496, -1375, 1484, -1398, 1472, -1419, 1457, -1441, 1437, -1461, 1422, -1470, 1405, -1452] }, { c: 26, p: [1306, -1360, 1306, -1340, 1345, -1350, 1390, -1362, 1450, -1378, 1420, -1410, 1410, -1389, 1390, -1380, 1350, -1370] }, // empty plots by the canal and north of 463
  { c: 26, p: [1320, -1186, 1320, -1145, 1352, -1150, 1357, -1192] }, { c: 26, p: [1312, -1278, 1312, -1258, 1330, -1262, 1332, -1281] }, { c: 26, p: [1482, -1064, 1482, -1040, 1492, -1040, 1500, -1050, 1503, -1062] }, // plots of 459, 461 and the corner of 455
  { c: 24, p: [1306, -1331, 1306, -1323, 1340, -1330, 1390, -1346, 1440, -1361, 1462, -1367, 1458, -1373, 1420, -1367, 1380, -1356, 1340, -1342] }, // canal works beside 463
];
function ring(x: number, z: number, r: number) { return Array.from({ length: 64 }, (_, i) => (i % 2 ? z + Math.sin(((i - 1) / 64) * 6.28319) * r : x + Math.cos((i / 64) * 6.28319) * r)); }

/** Middle of the walk along the road to Çan, from the loop in the north to the corner park. */
export const WALK = [1267.5, -1405, 1270.5, -1380, 1274, -1350, 1277.5, -1320, 1281.5, -1295, 1286.5, -1270, 1291, -1240, 1295.5, -1210, 1300, -1180, 1307, -1130, 1313.5, -1080, 1319, -1040, 1321.5, -1015, 1325.5, -985, 1330.8, -945, 1334.5, -920, 1339, -899, 1342.5, -875, 1347, -848, 1351, -835];
const side = (line: number[], off: number): number[] => { const o: number[] = []; for (let t = 0, L = lineLen(line); t <= L; t += 6) { const [x, z, dx, dz] = lineAt(line, t); o.push(x - dz * off, z + dx * off); } return o; };
/** Kerb of red and white blocks along the side of the walk that looks to the road; the lawn comes up level on the other. */
export const EDGES: number[][] = [band(side(WALK.slice(0, 34), 1.58), 0.16)];
/** Clipped hedge between the walk and the road, a hand's breadth beside the asphalt. The line runs south, so its right side looks to the road. */
export const HEDGES: number[][] = [side(WALK, 2.5), [1558, -1272, 1600, -1229, 1646, -1181, 1668, -1158]]; // the second on the wall along the stream side of 401

/** Rows of trees: line, distance, kinds with their shares, height from and to. */
export const ROWS: { p: number[]; step: number; mix: [number, Species][]; h: [number, number]; r: number; lime?: boolean }[] = [
  { p: side(WALK, 4.1), step: 9.5, mix: [[0.7, 'cinar'], [0.3, 'akcaagac']], h: [8, 12.5], r: 3.6 }, // big ones towards the road
  { p: side(WALK, -5), step: 9, mix: [[0.4, 'akcaagac'], [0.25, 'meyve'], [0.2, 'ihlamur'], [0.15, 'cinar']], h: [3.4, 6], r: 1.6 }, { p: side(WALK, -9.5).slice(0, 146), step: 9, mix: [[0.4, 'meyve'], [0.3, 'akcaagac'], [0.3, 'ihlamur']], h: [3, 5.5], r: 1.5 },
  { p: [1396, -888, 1399, -909, 1403.4, -930, 1407.4, -952, 1410.6, -968], step: 7, mix: [[1, 'akcaagac']], h: [3, 4.6], r: 1.3, lime: true }, { p: [1405, -879, 1413.4, -902, 1419.4, -918, 1425.4, -936, 1429.5, -952], step: 7, mix: [[1, 'akcaagac']], h: [3, 4.6], r: 1.3, lime: true }, // both sides of the car park
  { p: [1347.5, -1510.5, 1384, -1470.5, 1424, -1424.5, 1476, -1366, 1530, -1300], step: 6.6, mix: [[1, 'akcaagac']], h: [5.5, 8], r: 2.6 }, // maples opposite the pool café
  { p: [1435, -1101, 1441, -1131, 1445, -1152, 1454, -1195], step: 4.4, mix: [[0.35, 'cam'], [0.3, 'sedir'], [0.2, 'fistikcami'], [0.15, 'zeytin']], h: [5.5, 9.5], r: 2.6 }, { p: [1449, -1101, 1455, -1131, 1459, -1152, 1467, -1190], step: 5, mix: [[0.4, 'cam'], [0.3, 'ihlamur'], [0.3, 'sedir']], h: [6, 10], r: 2.6 }, { p: [1457.5, -1219, 1462, -1245, 1466, -1271], step: 6.5, mix: [[0.7, 'akasya'], [0.3, 'ihlamur']], h: [4.5, 7], r: 1.9 }, { p: [1611.9, -1019.9, 1639.9, -1046.0, 1657.1, -1061.2, 1697.1, -1095.5], step: 11, mix: [[0.6, 'ihlamur'], [0.4, 'zeytin']], h: [3.6, 5.2], r: 1.9 }, { p: [1469.5, -1294, 1478, -1334], step: 8, mix: [[1, 'akasya']], h: [3.5, 5], r: 1.5 },
];
/** Where nothing is planted by chance: seen as open lawn, pavement or bare ground. */
export const OPEN = [
  [1264, -1440, 1296, -1440, 1300, -1309, 1306, -1249, 1328, -1070, 1336, -1035, 1350, -905, 1400, -842, 1370, -815, 1345, -825, 1330, -920, 1312, -1050, 1290, -1200, 1262, -1380],
  FLOORS[3]!.p,
];
export const LAMPS_ALONG: { p: number[]; step: number; off: number }[] = [{ p: [1339, -899, 1356, -888, 1376, -867, 1394, -847.5, 1396.5, -841, 1384, -831, 1367, -821, 1354, -828], step: 20, off: 2.3 }];
export const BENCHES_ALONG: { p: number[]; step: number; off: number }[] = [{ p: WALK, step: 52, off: -2.3 }, { p: [1339, -899, 1356, -888, 1376, -867, 1394, -847.5], step: 21, off: 2.6 }];
/** Clipped shrubs of the corner park: golden spirals, three-storeyed cypresses and balls. */
export const TOPIARY: readonly (readonly ['sarmal' | 'katmer' | 'top', number, number, number])[] = [
  ['sarmal', 1398.6, -835.6, 1.15], ['katmer', 1391, -829.6, 1.1], ['sarmal', 1383.6, -824.4, 1.15], ['katmer', 1376, -819.2, 1], ['sarmal', 1367.5, -816.6, 1.1], ['sarmal', 1402.4, -841.6, 1.1],
  ['top', 1388, -842, 1], ['top', 1381, -848, 0.9], ['katmer', 1373, -834, 1.1], ['top', 1364, -844, 1], ['sarmal', 1358, -852, 1.1], ['top', 1353, -866, 0.9], ['katmer', 1356, -876, 1], ['top', 1366, -862, 1],
];
