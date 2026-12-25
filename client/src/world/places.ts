/** Hand-made places of the ground: the only file here with fixed coordinates (docs/sozlesme.md, "Genişleme"). */

/* The car parks along the river lie on the old flood plain, some metres under the streets; steps lead down to them and every
   bridge spans them (OSM bridge lengths, satellite). The height data blurs that step away, so it is put back here. */
const FLOOR_W = [-28, -372, -12, -345, 14, -298, 42, -262, 74, -222, 91, -180, 99, -140, 102, -95, 100, -35, 95, 0, 90, 40, 89, 72, 86, 90, 86, 130, 76, 190, 72, 240, 73, 285, 84, 326, 100, 353, 129, 383, 166, 414, 205, 437, 228, 465, 250, 490];
const FLOOR_E = [290, 462, 278, 432, 245, 405, 212, 380, 180, 345, 157, 300, 142, 250, 133, 200, 128, 140, 140, 100, 158, 72, 170, 50, 174, 20, 163, -5, 165, -40, 180, -100, 188, -130, 196, -165, 183, -196, 150, -252, 120, -300, 100, -322, 62, -312, 50, -325, 18, -350, -8, -380];
const RIM_W = [-42, -372, -22, -345, 2, -300, 30, -262, 62, -222, 80, -180, 88, -140, 91, -95, 91, -35, 88, 0, 85, 40, 84.5, 60, 81, 78, 78, 90, 78, 130, 68, 190, 64, 240, 64, 285, 75, 330, 92, 362, 122, 392, 160, 424, 198, 446, 215, 480, 240, 508];
const RIM_E = [300, 490, 305, 450, 282, 415, 245, 385, 215, 352, 235, 320, 222, 290, 205, 250, 190, 205, 178, 150, 174, 110, 180, 84, 182, 52, 192, 18, 200, -20, 214, -90, 224, -140, 222, -165, 205, -195, 164, -258, 136, -308, 112, -348, 92, -350, 60, -340, 28, -368, -20, -405];
export const FLOOR = [...FLOOR_W, ...FLOOR_E], RIM = [...RIM_W, ...RIM_E];
export const floorLevel = (z: number) => 24.1 + z * 0.0005;

/** Where the shopping streets' own furniture and paving belong: bollards, banded slabs with the yellow strip, curled lamps, shop boards. Elsewhere sidewalks are plain. */
export const CORE = { minX: -330, maxX: 470, minZ: -262, maxZ: 500 };
/** Streets that keep that look beyond the core. */
export const CORE_STREETS = ['İstiklal Caddesi', 'İnönü Caddesi', 'Kıbrıs Şehitleri Caddesi', 'Kevser Özengil Caddesi'];
/** Side streets inside the town are block paving (docs/gezi/*.md); these are the exceptions. */
export const ASPHALT_STREETS = ['Çan Caddesi', 'Muammer Aksoy Caddesi', 'Açıkgöz Caddesi', '501. Sokak', 'Gölmeşe Sokak'];
/** Kerbs painted yellow and white. */
export const YELLOW_KERBS = ['İstiklal Caddesi', 'Kıbrıs Şehitleri Caddesi', 'Köprü Sokak', 'İnönü Caddesi', 'Kevser Özengil Caddesi', 'Aşir Atlı Paşa Caddesi', 'Barış Manço Caddesi', '451. Sokak'];
/** Streets seen in Street View to have grey block paving: 2 = in the çarşı only, 1 = in the whole centre. */
export const PAVED_STREETS: Record<string, 1 | 2> = { 'İstiklal Caddesi': 1, 'Kıbrıs Şehitleri Caddesi': 2, 'Köprü Sokak': 2, 'İnönü Caddesi': 1, 'Uğur Mumcu Caddesi': 1, 'Kevser Özengil Caddesi': 1, 'Aşir Atlı Paşa Caddesi': 1, 'Cengiz Topel Caddesi': 1, 'Bayram Sokak': 1, 'Okul Sokak': 1, 'Yıldız Sokak': 1 };
/** Quarters whose side streets are grey blocks with a brick-red strip down the middle (docs/gezi/sirintepe-mahalle.md). */
export const RED_STRIP = [{ x: 2443, z: -1721, r: 700 }, { x: 1760, z: -1180, r: 330 }, { x: 1800, z: -520, r: 520 }];
/** East of this x the street is asphalt again. */
export const PAVED_UNTIL_X: Record<string, number> = { 'Kıbrıs Şehitleri Caddesi': 740 };
/** River bridges and their railings: found by the nearest deck. Others get plain steel (cars) or black iron (walkers). */
export type Rail = 'lattice' | 'sun' | 'hedge' | 'stone' | 'barrier' | 'steel' | 'iron';
export const BRIDGES: { x: number; z: number; rail: Rail }[] = [{ x: 137, z: 64, rail: 'lattice' }, { x: 53, z: -325, rail: 'hedge' }, { x: 238, z: 404, rail: 'sun' }, { x: 373, z: 890, rail: 'stone' }, { x: -214, z: -1158, rail: 'barrier' }];
export const railOf = (d: { p: number[]; car: boolean; len: number }): Rail => { for (const b of BRIDGES) for (let i = 0; i < d.p.length; i += 2) if (d.len > 30 && d.car && Math.hypot(d.p[i]! - b.x, d.p[i + 1]! - b.z) < 14) return b.rail; return d.car ? 'steel' : 'iron'; };
/** Cross-section of the river where the data does not say (WorldData.water[].profile wins). */
export const riverProfile = (x: number, z: number): 'natural' | 'earth' | 'canal' | 'walled' | 'reed' => (Math.abs(x) > 900 ? 'natural' : z < -1155 ? 'natural' : z < -318 ? 'earth' : z < 62 ? 'canal' : z < 411 ? 'walled' : z < 1500 ? 'reed' : 'natural');
/** Two-way streets that are wider than their map width, with a planted strip in the middle. */
export const WIDE_STREETS = [{ name: 'Kevser Özengil Caddesi', x: 190, z: -247, w: 14, median: 2 }];
/** Areas whose edge is a low wall with red and white posts and an iron fence. */
export const FENCED = ['Biga Şehir Parkı'];
/** Part of a car park where the village buses wait: everything south of `z` in the parking area around the point. */
export const BUS_LOT = { x: 165, z: -190, north: -262 };
/** Coloured rubber and sports floors: 0 = blue with yellow islands, 1 = brick red. */
export const PATCHES: { c: 0 | 1; p: number[] }[] = [
  { c: 0, p: [178, -318, 181, -334, 195, -342, 204, -330, 203, -304, 184, -302] }, { c: 0, p: circle(232, -306, 14) }, { c: 1, p: [268, -254, 274, -282, 288, -277, 282, -249] }, { c: 1, p: [284, -249, 289, -276, 302, -271, 295, -243] }, { c: 0, p: circle(141, 151, 7) }, { c: 0, p: circle(185, 272, 10) },
];
function circle(x: number, z: number, r: number) { const o: number[] = []; for (let i = 0; i < 24; i++) o.push(x + Math.cos((i / 24) * 6.2832) * r, z + Math.sin((i / 24) * 6.2832) * r); return o; }
/** Small squares missing from the map: around the great plane tree on İstiklal, and the mosque's forecourt with the şadırvan. */
export const PLAZAS = [[-37, 50, -22, 52, -21, 62, -26, 76, -33, 84, -37, 82], [-176, -130, -205, -99, -196, -93, -168, -84, -158, -74, -150, -62, -139, -64, -134, -72, -122, -82, -104, -84, -104, -90, -122, -93, -137, -97, -139, -122, -146, -135, -165, -131]];
/** Small roundabouts the map does not have: island radius r, outer edge R. */
export const ROUNDABOUTS = [{ x: 384, z: 56.5, r: 2.1, R: 14.5 }];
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
  { kind: 'ulucinar', x: -27.5, z: 66, r: 1.9 }, { kind: 'anitcesme', x: -31.5, z: 74.5, r: 1.7 }, { kind: 'cesme', x: -21.5, z: 253, r: 1.1, yaw: 1.57 }, { kind: 'taksi', x: 405, z: 73, r: 1.7, yaw: 0.6 },
  { kind: 'koprutabela', x: -2, z: -290, r: 0.4, yaw: 0.95 }, { kind: 'kemer', x: 187, z: -281, r: 0.5, yaw: -1.06 }, { kind: 'oyun', x: 191, z: -322, r: 3.5, yaw: 0.4 }, { kind: 'oyun', x: 185, z: 272, r: 3.5, yaw: 1.4 }, { kind: 'oyun', x: 141, z: 151, r: 3.2 },
  ...[[418, 74], [414, 61], [441, 63], [444, 75]].map(([x, z]) => ({ kind: 'palmiye' as const, x: x!, z: z!, r: 0.5, scale: 0.9 })),
  ...[[-1451, -1910, 0.8], [-1432, -1892, -2.3], [-493, -1128, 0], [-512, -1112, 3.1], [1333, -738, -0.7], [1318, -752, 2.4], [-2, -106, 2.4], [391, 77, 0]].map(([x, z, yaw]) => ({ kind: 'isik' as const, x: x!, z: z!, r: 0.15, yaw: yaw! })),
  ...[0, 1, 2, 3, 4].map((i) => ({ kind: 'bayrak' as const, x: -186 + i * 3.2, z: -99.5 + i * 1.1, r: 0.2, yaw: 0.6 })),
  ...[[-183, -120], [-176, -122.5], [-160, -113], [-155, -98]].map(([x, z]) => ({ kind: 'palmiye' as const, x: x!, z: z!, r: 0.5, scale: 0.85 })), ...[[-176, -104, 0.9], [-172, -99, 0.9], [-163, -104, -2.2]].map(([x, z, yaw]) => ({ kind: 'bank' as const, x: x!, z: z!, r: 0.8, yaw: yaw! })),
];
/** Empty plots used as car parks: gravel, no lines, cars left anyhow. `van` = place of the drivable İkikapılı van. */
export const GRAVEL_LOTS: { ring: number[]; cars: number; van?: { x: number; z: number; yaw: number } }[] = [{ ring: [-119, 28, -97, 28, -97, 50, -119, 50], cars: 8, van: { x: -101, z: 45, yaw: 0.5 } }];
/** Ground taken by buildings that are modelled by hand elsewhere (Büfe 17 and its waiting room). */
export const KEEP_OUT = [{ x: 212.5, z: -149.6, r: 5 }, { x: 219.5, z: -149.6, r: 5 }, { x: 210.5, z: -161.5, r: 3.2 }, { x: 214.5, z: -161.5, r: 3.2 }, { x: 40, z: -11, r: 7 }, { x: 55, z: -11, r: 7 }, { x: 40, z: 8, r: 7 }, { x: 55, z: 8, r: 7 }, { x: 48, z: -1, r: 7 }, { x: -22.2, z: 54.2, r: 1.1 }, { x: -23.6, z: 58.5, r: 1.1 }, { x: -30.6, z: 58.3, r: 1.1 }, { x: 39, z: 14, r: 4 }, { x: 47, z: 14, r: 4 }, { x: 55, z: 15, r: 4 }];
/** Stop signs: end of the street that gives way. The corner by the triangular building, and the slip lanes of the D200 junction (sirintepe-guney.md). */
export const DUR_SIGNS: { x: number; z: number; road?: string }[] = [{ x: -86.4, z: 234.8, road: 'Cengiz Topel Caddesi' }, { x: 1332, z: -694.3 }];
/** Warm lights that belong to hand-made places (metres above the ground): the fish restaurants' alley. */
export const EXTRA_LIGHTS = [{ x: 42, z: 13.2, h: 3 }, { x: 48, z: 13.9, h: 3 }, { x: 54, z: 14.5, h: 3 }]; // and the corner by Halkbank
/** Trees seen around known places: share and species inside a circle. Pines around public buildings, planes on the squares, cypress and round shrubs elsewhere. */
export const GROVES: { x: number; z: number; r: number; mix: [number, 'cinar' | 'fistikcami' | 'cam' | 'sedir' | 'ladin' | 'servi' | 'palmiye' | 'akcaagac' | 'ihlamur'][] }[] = [
  { x: 330, z: 85, r: 45, mix: [[0.8, 'fistikcami'], [0.2, 'sedir']] }, { x: 290, z: 20, r: 95, mix: [[0.55, 'fistikcami'], [0.25, 'palmiye'], [0.2, 'sedir']] }, { x: 250, z: -85, r: 45, mix: [[0.5, 'ladin'], [0.5, 'fistikcami']] }, { x: 430, z: -90, r: 110, mix: [[0.6, 'fistikcami'], [0.4, 'sedir']] },
  { x: 1890, z: -1330, r: 170, mix: [[0.7, 'fistikcami'], [0.3, 'sedir']] }, { x: -170, z: -105, r: 42, mix: [[0.6, 'cinar'], [0.2, 'palmiye'], [0.2, 'cam']] }, { x: -30, z: 66, r: 30, mix: [[1, 'cinar']] }, { x: 88, z: -120, r: 45, mix: [[0.4, 'cinar'], [0.35, 'sedir'], [0.25, 'fistikcami']] },
  { x: 88, z: -20, r: 60, mix: [[0.45, 'fistikcami'], [0.35, 'cinar'], [0.2, 'sedir']] }, { x: 150, z: 190, r: 120, mix: [[0.75, 'cinar'], [0.15, 'ihlamur'], [0.1, 'fistikcami']] }, { x: -35, z: 385, r: 35, mix: [[1, 'cinar']] },
];
/** Stops of the town minibuses (docs/sozlesme.md, "Belediye minibüsleri"): both sides of the nearest street get a sign, `cam` adds a glass shelter. */
export const BUS_STOPS: { name: string; lat: number; lon: number; cam?: boolean }[] = [
  { name: 'TOKİ', lat: 40.2301, lon: 27.228, cam: true }, { name: 'Gün Caddesi', lat: 40.2378, lon: 27.2315 }, { name: 'Hükümet Meydanı', lat: 40.228, lon: 27.241 }, { name: 'Köprübaşı', lat: 40.2265, lon: 27.2437, cam: true }, { name: 'Huzurevi', lat: 40.2216, lon: 27.2325 },
  { name: 'Belediye', lat: 40.2264, lon: 27.2468, cam: true }, { name: 'Devlet Hastanesi', lat: 40.239, lon: 27.265, cam: true }, { name: 'Şirintepe', lat: 40.2425, lon: 27.2715, cam: true }, { name: 'Yeniceköy', lat: 40.2229, lon: 27.2549 }, { name: 'Çiçeklidede Son Durak', lat: 40.2104, lon: 27.2379, cam: true },
];
/** Streets whose median is planted and fenced as in the photo of the town minibus. */
export const DRESSED_MEDIANS = ['Kıbrıs Şehitleri Caddesi'];
/** Yellow taxis waiting by the kiosk at the roundabout. */
export const TAXIS = [[400, 77.5, 1.45], [406, 78, 1.45], [412, 78.5, 1.45], [68.6, -3, 0], [68.6, 3, 0], [68.6, 9, 0], [68.6, 15, 0], [68.6, 21, 0]] as const;

/** Painted map of the municipality square, metres. */
export const SQUARE = { x: 282, z: 86, w: 112, h: 84 };
/** Municipality square from the satellite image and the drone photo; a plaza Area with the same name replaces the outline. */
export const SQUARE_NAME = 'Belediye Meydanı';
export const SQUARE_RING = [286, 97, 326, 93, 366, 91.5, 375, 95, 378, 118.5, 388, 117, 389, 121.5, 353, 131.5, 355, 135.5, 390, 136, 391, 141, 378, 142, 378, 167, 296, 168, 288, 160, 288, 138, 286, 128];
export const SQUARE_LAWNS = [
  [297, 82.5, 322, 80, 345, 76.5, 357, 84.5, 374, 90, 366, 91.4, 326, 92.9, 297, 95.8],
  [377, 95, 379, 93, 386, 106, 387, 116.8, 378.4, 118],
  [354, 131.6, 389, 122, 389.5, 135.5, 355.4, 135.2],
];
