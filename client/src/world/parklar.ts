import { inPoly } from './geo';

/**
 * Six small parks that visitors missed most (notes of 31 December 2026; "no park here" came 157 times): where they lie and what their floors are made of.
 * Traced from the satellite picture, seen in Street View of August 2024 and November 2013 (Avcılar). Models: buildings/parklar.ts.
 */
const daire = (x: number, z: number, r: number, n = 20): number[] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.2832) * r, z + Math.sin((i / n) * 6.2832) * r]).flat();
/** Strip of width `w` along a line. */
const serit = (w: number, ...p: [number, number][]): number[] => { const a: number[] = [], b: number[] = []; p.forEach(([x, z], i) => { const [x0, z0] = p[Math.max(0, i - 1)]!, [x1, z1] = p[Math.min(p.length - 1, i + 1)]!, l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = (-(z1 - z0) / l) * (w / 2), nz = ((x1 - x0) / l) * (w / 2); a.push(x + nx, z + nz); b.unshift(z - nz); b.unshift(x - nx); }); return [...a, ...b]; };
/** Circle with its pavilion in 85. Yıl Parkı. */
export const KOSK = { x: -458, z: -868.6, ic: 7.4, dis: 11 } as const;
/** Floors for places.ts PATCHES, later ones on top: 0 rubber, 1 red court, 30 slabs, 35 trodden earth under trees. */
export const PARK_ZEMIN: { c: number; p: number[] }[] = [
  { c: 30, p: [-203.4, 506.4, -194.6, 506.4, -194.6, 508.6, -201, 508.1] }, // before Bademlik Camii: no tree in front of its name
  // Gökkuşağı
  { c: 35, p: [-339, -645.6, -317.8, -666.8, -327, -676.4, -349.2, -654.4] }, { c: 0, p: daire(-337.2, -655.4, 4.6) }, { c: 30, p: serit(2.2, [-329, -655.4], [-334.4, -660.6], [-339.6, -665.4]) },
  // 85. Yıl: ring, way in from Tarım Sokak, tea garden
  { c: 35, p: [-469, -857, -447, -856, -445.4, -840.6, -466, -833] }, { c: 30, p: daire(KOSK.x, KOSK.z, KOSK.dis, 28) }, { c: 30, p: serit(3.4, [-457.4, -826.6], [-457, -842], [-457.6, -859]) }, { c: 0, p: daire(-479, -873, 4.2) },
  // Avcılar
  { c: 35, p: [-744, -1176, -700, -1157, -704, -1147, -722.4, -1138.6, -752, -1169.6] }, { c: 30, p: serit(2.4, [-732.6, -1147.6], [-726.6, -1153.4], [-721, -1163]) },
  // Üç Taş
  { c: 30, p: [181.4, 761.6, 188.3, 758.4, 206, 779.6, 181.4, 779.6] }, { c: 0, p: [184, 765, 189, 763.4, 198.4, 776.6, 184, 776.6] },
  // Soner Dedeoğlu (Kutlu Doğum)
  { c: 35, p: [29, 946.5, 58.6, 946.5, 58.6, 970.4, 52.6, 970.4, 52.6, 985.4, 40, 985.6, 39.6, 975, 24.6, 975] }, { c: 30, p: serit(2.4, [27.6, 950.6], [38, 958], [46, 970], [46, 986]) }, { c: 0, p: daire(50.4, 955.6, 5) },
  // Yakartop ve Öznur Kahraman
  { c: 35, p: [-48, 664, -35, 664, -35, 686, -48, 686] }, { c: 0, p: daire(-41.1, 669.7, 4) }, { c: 35, p: [-315.6, 938.6, -305.8, 938, -305.4, 957.6, -315.6, 957.6] }, { c: 0, p: daire(-310.5, 943, 3.8) },
  // Çitlembik: court, path, playground
  { c: 35, p: [-170, 1097, -147.6, 1097, -147.6, 1117.6, -170.6, 1113.4] }, { c: 30, p: serit(2.6, [-149.4, 1119.4], [-149.4, 1108], [-151, 1097]) }, { c: 1, p: [-146.6, 1099, -130, 1099.8, -130.4, 1116.6, -146.6, 1113.6] }, { c: 0, p: daire(-162.4, 1104.4, 4.8) },
];
const KUTU = PARK_ZEMIN.map(({ p }) => { const x = p.filter((_, i) => i % 2 === 0), z = p.filter((_, i) => i % 2 === 1); return [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)] as const; });
/** No grass on the floors of the parks. */
export const parkZemini = (x: number, z: number): boolean => KUTU.some((b, i) => x > b[0] && x < b[2] && z > b[1] && z < b[3] && inPoly(x, z, PARK_ZEMIN[i]!.p));
