import type { Road } from '@shared/world';
import { bbox, clamp, Grid, hash2, inPoly, lineAt, lineLen, polyDist, rng, segDist } from './geo';
import { wholeRoads } from './yollar';
import { BEDS, FENCES, FLOW, inPocket, lookOf, OPEN_SPACE, PIECES, TREES as STANDING } from './carsi';
import { AMFI, amfiAt } from './amfi';
import { inMemorial, MEMORIAL } from './sehitlik';
import { flightGround, FLIGHTS } from './merdiven';
import { MEZARLIKLAR, mezarlar } from './mezarlik';
import { FACILITY_TREES, HAZIRE, HAZIRE_TREES, inFacility, inHazire, ULU_TERRACE, ULU_TREES } from './sehitlikmah';
import { BENCHES_ALONG, HEDGES, LAMPS_ALONG, OPEN, ROWS, TOPIARY } from './dogankent';
import { HAMDIBEY_BEDS, HAMDIBEY_PIECES, HAMDIBEY_TREES, PARKS_CARS, PARKS_PIECES, PARKS_TREES } from './hamdibey';
import { RAMP_FREE, RAMP_PIECES, TOKI_ROW, TOKI_TREES } from './rampa';
import { KAVAKLIK_CARS, KAVAKLIK_PIECES, KAVAKLIK_TREES, SK_BEDS, SK_PIECES, SK_TREES } from './sakarya';
import { junctionAt, JUNCTIONS, measure, PLANTED } from './kavsak';
import { beforeStop, CORNER, CORNER_CEDARS, FLEX, inHead, KERBSIDE, KIOSK, MOSQUE_CEDAR, MOSQUE_PALMS, onStop, QUAY_CARS, QUAY_WALL, onCrossing, WALLED_FROM } from './kibris';
import { KERB } from './kerbs';
import { bare, flood, FLOOD_BOX, inGrounds, MASTS, MAST_H, PLANTING } from './stadyum';
import { ADA_TREES, inAdapark } from './adapark';
import { TEKEL_OPEN } from './tekel';
import { kerbRow, PLACE, ROW_FREE } from './parksira';
import { DURAKSIZ } from './istek';
import { BUS_LOT, BUS_STOPS, DRESSED_MEDIANS, DUR_SIGNS, EXTRA_LIGHTS, FENCED, FORECOURTS, GRAVEL_LOTS, KEEP_CLEAR, KEEP_OUT, GROVES, LANDMARKS, PLACED, PLACED_TREES, PATCHES, railOf, ROUNDABOUTS, SQUARE_LAWNS, STATION_ISLAND, TAXIS, TREE_ROWS, WIDE_STREETS } from './places';
import { Mesh } from './chunk';
import { L, type MeshData } from './layers';
import { LOT_COACHES, LOT_FREE } from '../game/birlik';
import { type Surface } from './surface';

/** Decides where trees and street furniture stand. Runs in a worker; the same data always gives the same town. */
export const KINDS = [ 'mezar', 'mezartas', 'lamba', 'kivrik', 'direk', 'cift', 'bank', 'cop', 'baba', 'durak', 'bayrak', 'cit', 'saksi', 'servili', 'lale', 'parmaklik', 'anitcesme', 'cesme', 'ulucinar', 'taksi', 'kemer', 'isik', 'oyun', 'parkcit', 'sarmal', 'top', 'saz', 'bariyer', 'ikiz', 'dortlu', 'katmer', 'duba', 'yay', 'raf', 'kafes', 'reklam', 'dolap', 'yuk', 'kova', 'teker', 'havuz', 'oymabank', 'misir', 'koni', 'sarma', 'ayrac', 'tabla', 'izgara', 'camdurak', 'moloz', 'trafikkoni', 'solayok', 'ilerisag', 'heykel', 'sebil', 'firinci', 'kitabe', 'duvarresmi', 'kabirlevha', 'yesilset', 'basamak', 'caykirmizi', 'caymavi', 'golgelik', 'beyazcit', 'demircit', 'tasset', 'tirtiltas', 'rampabasamak', 'uzunbasamak', 'ramparay', 'tuglaset', 'lastik', 'yesiltotem', 'tascesme', 'pota', 'sporalet', 'dortkol', 'kemerdurak', 'vezne', 'flama', 'fici', 'girilmez', 'tekyon', 'duraklevha', 'dur', 'koprutabela', 'midibus', 'minibus', 'pano', 'levha', 'moto', 'sedan', 'hatch', 'suv', 'kamyonet', 'ovalsaksi', 'sagayok', 'levhacik', 'halatcit'] as const;
export type Kind = (typeof KINDS)[number];
/** Trees by species; height and crown radius in metres, `kirec` = trunk whitewashed. The order is the number stored in `Layout.trees`. */
export const SPECIES = ['cinar', 'fistikcami', 'cam', 'sedir', 'ladin', 'servi', 'palmiye', 'akcaagac', 'ihlamur', 'kavak', 'sogut', 'akasya', 'zeytin', 'meyve', 'fidan'] as const;
export type Species = (typeof SPECIES)[number];
export const TREE_STRIDE = 8; // species, x, y, z, height, crown radius, whitewashed, seed
const GROWN: Record<Species, [number, number, number, number]> = { // height from-to, crown radius from-to
  cinar: [10, 17, 3.6, 6.2], fistikcami: [8, 12, 3.2, 5.4], cam: [9, 15, 2.2, 3.4], sedir: [10, 16, 3, 4.8], ladin: [9, 15, 1.8, 2.7], servi: [8, 14, 0.7, 1.15], palmiye: [4.5, 8, 1.6, 2.2], akcaagac: [6, 10, 2, 3.2], ihlamur: [6.5, 11, 2.1, 3.3], kavak: [13, 21, 1.4, 2.4], sogut: [6, 10, 2.8, 4.4], akasya: [6, 10, 2.2, 3.4], zeytin: [3.2, 5, 1.5, 2.4], meyve: [3, 5, 1.4, 2.2], fidan: [2.8, 4.4, 0.7, 1.2],
};
/** Kinds in `Layout.items` that are trees: none any more, trees have their own list (`Layout.trees`). */
export const TREES: Kind[] = [];
export const CARS: Kind[] = ['sedan', 'hatch', 'suv', 'kamyonet'];
export const STRIDE = 6; // x, y, z, yaw, scale, tint
export interface Layout {
  items: Partial<Record<Kind, Float32Array>>;
  trees: Float32Array;                  // TREE_STRIDE numbers per tree
  lights: Float32Array;                 // x, y, z of lamp heads
  bays: MeshData;                       // painted parking lines, world coordinates
  stains: { pos: Float32Array; uv: Float32Array }; // oil and drips: corners on the ground; uv = -1..1 plus a whole number per stain
  slots: Float32Array;                  // x, z, yaw of places kept free for buses that can be driven
  gaps: Float32Array;                   // x, z, yaw, half width, half length of bays that stayed empty
  lampMap: { data: Uint8Array; w: number; h: number; minX: number; minZ: number; cell: number };
}

const CAR_PAINT = [0xf2f2f0, 0xf2f2f0, 0xf2f2f0, 0xe9e9e6, 0xc9ccd0, 0xb4b8bd, 0x8b9096, 0x4d5257, 0x2b2d30, 0x1d1e20, 0x8e1f1f, 0xa93226, 0x274a78, 0x1f3557, 0x6b5a45, 0x5f7d8a];

/** Direction of the longest edge. */
function longest(p: number[]): [number, number] { let b = 0, o: [number, number] = [1, 0]; for (let i = 0, n = p.length; i < n; i += 2) { const dx = p[(i + 2) % n]! - p[i]!, dz = p[(i + 3) % n]! - p[i + 1]!, l = Math.hypot(dx, dz); if (l > b) { b = l; o = [dx / l, dz / l]; } } return o; }

export function buildLayout(s: Surface): Layout {
  /** Whole streets: a cut or another name must not shift what chance has put along them. */
  const streets = wholeRoads(s.data.roads).list;
  const d = s.data, out: Partial<Record<Kind, number[]>> = {}, lights: number[] = [], bays: number[] = [], slots: number[] = [], gaps: number[] = [], R = rng(20251);
  /** Fences and guard rails stop where the traced junction begins. */
  const closed = (k: Kind, x: number, z: number) => { if (k !== 'parmaklik' && k !== 'bariyer') return false; const j = junctionAt(x, z); return !!j && Math.hypot(x - j.x, z - j.z) < 78; };
  const add = (k: Kind, x: number, z: number, yaw = 0, scale = 1, tint = 0xffffff, y = s.groundAt(x, z, s.h(x, z) + 0.5)) => { if (closed(k, x, z)) return; (out[k] ??= []).push(x, y, z, yaw, scale, tint); };

  const trees: number[] = [];
  /** Adds a tree of an ordinary size for its species; `big` 0..1 sets the size, otherwise it is drawn. */
  const plant = (sp: Species, x: number, z: number, o: { big?: number; kirec?: boolean; h?: number; r?: number; own?: boolean; /** Floor above the ground on which it stands. */ up?: number } = {}) => { const j = o.own ? null : junctionAt(x, z); if (j && measure(j, x, z).out < 4) return; if (!o.own && PATCHES.some((q) => inPoly(x, z, q.p))) return; const g = GROWN[sp], t = o.big ?? hash2(z + 3.1, x), u = clamp(t + (hash2(x, z + 9) - 0.5) * 0.35, 0, 1); trees.push(SPECIES.indexOf(sp), x, s.groundAt(x, z, s.h(x, z) + 0.5) + (o.up ?? 0), z, o.h ?? g[0] + (g[1] - g[0]) * t, o.r ?? g[2] + (g[3] - g[2]) * u, o.kirec ? 1 : 0, Math.floor(hash2(x, z) * 65536)); };

  const bg = new Grid(16); d.buildings.forEach((b, i) => { const q = bbox(b.p); bg.add(q[0], q[1], q[2], q[3], i); });
  const wall = (x: number, z: number, max: number) => { let m = max; for (const i of bg.near(x - max, z - max, x + max, z + max)) { const v = polyDist(x, z, d.buildings[i]!.p); if (v < m) m = v; } return m; };
  const underDeck = (x: number, z: number, m: number) => s.decks.some((k) => s.onDeck(k, x, z, m) !== null);
  // Placed things keep their distance
  const pg = new Grid(8), pp: number[] = [];
  let byHand = false; const kept = bbox(KEEP_CLEAR);
  const crowded = (x: number, z: number, r: number) => { if (onStop(x, z, 0.5)) return true; if (!byHand && x > kept[0] && x < kept[2] && z > kept[1] && z < kept[3] && inPoly(x, z, KEEP_CLEAR)) return true; if (!byHand && (inGrounds(x, z) || bare(x, z))) return true; for (const i of pg.near(x - r - 3, z - r - 3, x + r + 3, z + r + 3)) if (Math.hypot(pp[i * 3]! - x, pp[i * 3 + 1]! - z) < r + pp[i * 3 + 2]!) return true; return false; };
  const put = (x: number, z: number, r: number) => { pg.add(x - r, z - r, x + r, z + r, pp.push(x, z, r) / 3 - 1); };
  const inBay = (x: number, z: number) => s.bays.some((b) => inPoly(x, z, b));
  const free = (x: number, z: number, r: number, road = 0.3, clearWall = r) => {
    if (inBay(x, z)) return false;
    if (s.near(x, z).c < r + road - 0.2 || s.inChannel(x, z) || crowded(x, z, r) || (!byHand && s.passage(x, z, r))) return false;
    return wall(x, z, clearWall + 0.05) >= clearWall && !underDeck(x, z, 1.2);
  };

  // Outside the play area (meta.play) the world is scenery: trees only
  const play = (d.meta as { play?: number[] }).play, inPlay = (x: number, z: number) => !play || inPoly(x, z, play);
  const areas = d.areas.map((a) => ({ ...a, bb: bbox(a.p) })), areaAt = (x: number, z: number, re: RegExp) => areas.find((a) => re.test(a.kind) && x > a.bb[0] && x < a.bb[2] && z > a.bb[1] && z < a.bb[3] && inPoly(x, z, a.p));

  for (const q of KEEP_OUT) put(q.x, q.z, q.r);
  for (let x = -503; x < -445; x += 2.5) for (let z = -266; z < -210; z += 2.5) if (inMemorial(x, z, 1)) put(x, z, 2); for (let x = -351; x < -309; x += 2.5) for (let z = -46; z < -1; z += 2.5) if (inHazire(x, z, 1)) put(x, z, 2); // no flagpole of the school next door, no bench, no bin
  for (const [sp, x, z, h, r] of PLANTED) { plant(sp, x, z, { h, r, own: true }); put(x, z, 0.5); } for (const j of JUNCTIONS) put(j.x, j.z, j.r + 1); // the traced junction has its own plants, and signals.ts fills its island
  for (const q of PLACED_TREES) { plant(q.kind, q.x, q.z, { h: q.h, r: q.r, kirec: q.kirec ?? false, own: q.own ?? false }); put(q.x, q.z, 0.8); }
  for (const q of PLANTING) { plant(q.kind, q.x, q.z, { h: q.h, r: q.r, own: true }); put(q.x, q.z, 0.6); } // round the stadium
  { const m = mezarlar(hash2); for (const q of m.taslar) { add(q.k, q.x, q.z, q.yaw, 1, q.tint); put(q.x, q.z, 1.1); } for (const q of m.agaclar) { plant(q.k, q.x, q.z, { h: q.h, r: q.r, own: true, kirec: hash2(q.x, q.z) < 0.4 }); put(q.x, q.z, 0.6); } } // Karaçayır, the cemetery behind the terminal
  for (const q of PLACED) { const y = s.groundAt(q.x, q.z, s.h(q.x, q.z) + 0.5) + s.lift(q.x, q.z); add(q.kind, q.x, q.z, q.yaw ?? 0, 1, q.tint ?? 0xffffff, y + (q.dy ?? 0)); put(q.x, q.z, 0.4); if (q.kind === 'cift') lights.push(q.x - Math.sin(q.yaw ?? 0) * 0.9, y + 6.4, q.z - Math.cos(q.yaw ?? 0) * 0.9); }
  const durs: { x: number; z: number }[] = []; for (const q of DUR_SIGNS) { // on the right of the street that ends there, facing whoever arrives
    let best = 14, at: { x: number; z: number; yaw: number } | null = null;
    for (const r of streets) if (r.car && !r.bridge && (!q.road || r.name === q.road)) for (const e of [0, 1]) {
      if (r.oneway && (r.oneway === 1) !== (e === 1)) continue; const L = lineLen(r.p), end = lineAt(r.p, e ? L : 0), D = Math.hypot(end[0] - q.x, end[1] - q.z); if (D >= best || L < 12) continue;
      const g = e ? 1 : -1; for (let b = 5; b < Math.min(16, L - 2); b += 0.5) { const [ax, az, tx, tz] = lineAt(r.p, e ? L - b : b), dx = tx * g, dz = tz * g, o = r.w / 2 + 0.35, x = ax - dz * o, z = az + dx * o; if (s.near(x, z).c < 0.2 || s.wallAt(x, z, 1) < 0.45) continue; best = D; at = { x, z, yaw: Math.atan2(dx, dz) }; break; }
    }
    if (at) { add('dur', at.x, at.z, at.yaw); put(at.x, at.z, 0.4); durs.push(at); }
  }
  for (const [x, z] of MASTS) lights.push(x, s.groundAt(x, z) + MAST_H + 1.6, z);
  for (const q of EXTRA_LIGHTS) lights.push(q.x, s.groundAt(q.x, q.z) + q.h, q.z);
  // --- hand-made places before anything generated
  for (let i = 0; i < CORNER.length; i += 2) put(CORNER[i]!, CORNER[i + 1]!, 1.2); put(KIOSK.x, KIOSK.z, 2.6);
  for (const [x, z, h, r] of CORNER_CEDARS) { plant('fistikcami', x, z, { h, r, kirec: true, own: true }); put(x, z, 1.4); }
  for (const [x, z, h, r] of MOSQUE_PALMS) { plant('palmiye', x, z, { h, r, own: true }); put(x, z, 2.6); } plant('sedir', MOSQUE_CEDAR[0]!, MOSQUE_CEDAR[1]!, { h: 13, r: 4.6, own: true }); put(MOSQUE_CEDAR[0]!, MOSQUE_CEDAR[1]!, 3.5);
  for (const z of QUAY_CARS) { let x = 80; for (let i = 0; i < QUAY_WALL.length - 2; i += 2) if (z >= QUAY_WALL[i + 1]! && z <= QUAY_WALL[i + 3]!) x = QUAY_WALL[i]! + ((QUAY_WALL[i + 2]! - QUAY_WALL[i]!) * (z - QUAY_WALL[i + 1]!)) / (QUAY_WALL[i + 3]! - QUAY_WALL[i + 1]!); x += 2.75; const u = R(); add(u < 0.45 ? 'sedan' : u < 0.8 ? 'hatch' : 'suv', x, z, -1.15 + (R() < 0.5 ? Math.PI : 0) + (R() - 0.5) * 0.06, 1, CAR_PAINT[Math.floor(R() * CAR_PAINT.length)]!, s.quayLevel(z)); put(x, z, 2); }
  for (const m of LANDMARKS) {
    if (!inPlay(m.x, m.z)) continue; let hit = false;
    for (let i = 0; i < 90 && !hit; i++) { const a = i * 2.4, q = 0.42 * Math.sqrt(i) * 1.4, x = m.x + Math.cos(a) * q, z = m.z + Math.sin(a) * q; if (free(x, z, m.r, 0.25)) { if (m.kind === 'palmiye') plant('palmiye', x, z, { big: 0.7 }); else { add(m.kind, x, z, m.yaw ?? 0, m.scale ?? 1); if (m.kind === 'ulucinar') plant('cinar', x, z, { h: 18, r: 7.6, kirec: true }); } put(x, z, m.r); hit = true; } }
  }
  for (const [x, z, yaw] of TAXIS) if (inPocket(x, z) || free(x, z, 1, 0.1)) { add('sedan', x, z, yaw, 1, inPocket(x, z) ? 0xecc648 : 0xf2b200); put(x, z, 2); }
  for (const m of s.medians) if (m.road && DRESSED_MEDIANS.includes(m.road.name ?? '')) { // low black fence, lamps with arms, palms and clipped cypresses in turn
    let lamp1 = 26, n = 0; for (let i = 0; i < m.w.length - 1; i++) {
      const x = m.p[i * 2]!, z = m.p[i * 2 + 1]!, dx = m.p[i * 2 + 2]! - x, dz = m.p[i * 2 + 3]! - z, l = Math.hypot(dx, dz) || 1, zn = s.zoneAt(x, z); lamp1 += 4; if (!inPlay(x, z) || !zn || m.w[i]! < 0.9 || s.near(x, z).c < 0.4 || underDeck(x, z, 1.5)) continue;
      const head = inHead(x, z); if (head && m.p[m.p.length - 2]! < m.p[0]!) continue; /* both carriageways know this strip: planted once */ if (m.w[i]! > 1.3 && x < 1150 && !head) for (const g of [-1, 1]) for (const t of [0.2, 0.57, 0.94]) { const o = g * (m.w[i]! / 2 - 0.24), px = x + dx * t - (dz / l) * o, pz = z + dz * t + (dx / l) * o; if (s.near(px, pz).c > 0.12) add('parmaklik', px, pz, Math.atan2(-dz, dx)); }
      if (crowded(x, z, 0.5)) continue; if (lamp1 >= 36) { add('dortlu', x, z, Math.atan2(-dx, -dz)); put(x, z, 0.5); lamp1 = 0; const yaw = Math.atan2(-dx, -dz), y = s.groundAt(x, z); for (const g of [-2.2, 2.2]) lights.push(x + Math.cos(yaw) * g, y + 10, z - Math.sin(yaw) * g); continue; }
      if (head) { // no fence: clipped trees and short palms in turn, east of the roundabout only a palm here and there
        if (i % (x > WALLED_FROM ? 6 : 2)) continue; const w = n++ % 4; if (x > WALLED_FROM || w === 1) plant('palmiye', x, z, { h: 3 + R() * 0.8, r: 1.3 + R() * 0.3, own: true }); else add(w === 3 ? 'sarmal' : 'katmer', x, z, R() * 6, 1 + R() * 0.2); put(x, z, 0.7); continue;
      }
      if (i % 2) continue; const w = n++ % 4; if (w === 0) plant('palmiye', x, z, { h: 3.4 + R() * 2, r: 1.5 }); else add(w === 2 ? 'katmer' : R() < 0.5 ? 'sarmal' : 'top', x, z, R() * 6, 0.95 + R() * 0.25); put(x, z, 0.7);
    }
  }
  for (const m of s.medians) { let t = 5; for (let i = 0; i < m.w.length; i++) { t += 4; const x = m.p[i * 2]!, z = m.p[i * 2 + 1]!; if (inHead(x, z, m.road?.name) || t < (m.cut ? 5 : 9) || m.w[i]! < 1.1 || s.near(x, z).c < 0.45 || crowded(x, z, 0.5) || underDeck(x, z, 1) || !inPlay(x, z)) continue; const zn = s.zoneAt(x, z); if (!zn) continue; if (m.cut) add(R() < 0.55 ? 'sarmal' : 'top', x, z, R() * 6, 0.9 + R() * 0.25); else if (s.quarter(x, z)) plant(z < -1200 && z > -1292 ? 'fistikcami' : hash2(z, x) < 0.6 ? 'akasya' : 'akcaagac', x, z, z < -1200 && z > -1292 ? { h: 8 + R() * 3, r: 2.6 + R() * 0.8, kirec: true } : { h: 4 + R() * 2.5, r: 1.6 + R() * 0.7, kirec: true }); else if (zn === 2 || m.road?.cls === 'primary') plant('palmiye', x, z, { h: 2.4 + R() * 1.4, r: 1.1 + R() * 0.4 }); else plant('fidan', x, z); put(x, z, 0.5); t = 0; } }

  for (const m of s.medians) if (m.cut) for (const g of [-1, 1]) for (let i = 0; i < m.w.length - 1; i++) { const ax = m.p[i * 2]!, az = m.p[i * 2 + 1]!, dx = m.p[i * 2 + 2]! - ax, dz = m.p[i * 2 + 3]! - az, l = Math.hypot(dx, dz) || 1, o = g * (m.w[i]! / 2 - 0.22); for (const t of [0.25, 0.75]) { const x = ax + dx * t - (dz / l) * o, z = az + dz * t + (dx / l) * o; if (s.near(x, z).c > 0.05) add('parmaklik', x, z, Math.atan2(-dz, dx)); } }
  // --- fenced parks: low wall, red and white posts; open where paths and streets go in
  const paths = streets.filter((r) => !r.car && !r.bridge), pathAt = (x: number, z: number, m: number) => paths.some((r) => { for (let k = 2; k < r.p.length; k += 2) if (Math.abs(r.p[k]! - x) < 60 && segDist(x, z, r.p[k - 2]!, r.p[k - 1]!, r.p[k]!, r.p[k + 1]!) < m) return true; return false; });
  for (const a of d.areas) if (a.name && FENCED.includes(a.name)) { const ring = [...a.p, a.p[0]!, a.p[1]!]; for (let t = 1, L = lineLen(ring); t < L - 1; t += 2) { const [x, z, dx, dz] = lineAt(ring, t); if (s.near(x, z).s < 0.3 || s.near(x, z).c < 1.2 || pathAt(x, z, 2.6) || wall(x, z, 1) < 0.6 || LANDMARKS.some((q) => q.kind === 'kemer' && Math.hypot(q.x - x, q.z - z) < 6)) continue; add(a.name === 'Biga Şehir Parkı' ? 'parkcit' : 'demircit', x, z, Math.atan2(-dz, dx)); put(x, z, 0.5); } }

  // --- parked cars first: they need the most room
  const stalls: number[] = [], sg = new Grid(10); // x, z, yaw, half width, half length of placed stalls
  let HW = 1.2, HL = 2.45;
  const hits = (x: number, z: number, yaw: number) => {
    for (const i of sg.near(x - 9, z - 9, x + 9, z + 9)) {
      const dx = stalls[i * 5]! - x, dz = stalls[i * 5 + 1]! - z, b = stalls[i * 5 + 2]!, W2 = stalls[i * 5 + 3]!, L2 = stalls[i * 5 + 4]!; if (dx * dx + dz * dz > 80) continue; let apart = false;
      for (const [q, o, hw, hl, vw, vl] of [[yaw, b, HW, HL, W2, L2], [b, yaw, W2, L2, HW, HL]] as const) { const fx = -Math.sin(q), fz = -Math.cos(q), c = Math.abs(Math.cos(q - o)), e = Math.abs(Math.sin(q - o)); if (Math.abs(dx * fx + dz * fz) > hl + vl * c + vw * e - 0.05 || Math.abs(dx * -fz + dz * fx) > hw + vw * c + vl * e - 0.05) apart = true; }
      if (!apart) return true;
    } return false;
  };
  const stall = (x: number, z: number, yaw: number, poly: number[], fill: number, bus = false) => {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), c: [number, number][] = [[HL, HW], [HL, -HW], [-HL, HW], [-HL, -HW]].map(([a, b]) => [x + fx * a! - fz * b!, z + fz * a! + fx * b!]);
    c.push([x, z], [x + fx * HL * 0.5, z + fz * HL * 0.5], [x - fx * HL * 0.5, z - fz * HL * 0.5]);
    if (!c.every(([a, b]) => { const n = s.near(a, b); return inPoly(a, b, poly) && n.c > 0.05 && (n.s > 0.05 || inBay(a, b)) && !s.medianH(a, b, 0.6) && !s.inChannel(a, b); }) || hits(x, z, yaw) || KEEP_OUT.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + HL)) return;
    if (Math.abs(s.h(x + fx * HL, z + fz * HL) - s.h(x - fx * HL, z - fz * HL)) > (bus ? 0.8 : 0.95) || Math.abs(s.h(...c[0]!) - s.h(...c[1]!)) > 0.3 || wall(x, z, 3) < 2.4) return;
    for (const k of s.decks) if (s.onDeck(k, x, z, 2) && (s.onDeck(k, x, z, 2)!.y - k.thick - s.h(x, z) < 2.3)) return;
    const i = stalls.push(x, z, yaw, HW, HL) / 5 - 1; sg.add(x, z, x, z, i);
    for (const b of [HW, -HW]) bays.push(x + fx * HL - fz * b, z + fz * HL + fx * b, x - fx * HL - fz * b, z - fz * HL + fx * b);
    if (bus && [...LOT_COACHES, ...LOT_FREE].some((q) => Math.hypot(q.x - x, q.z - z) < 1)) { if (R() < fill && R() + R() > 0.75) R(); gaps.push(x, z, yaw, HW, HL); return; } // the bays of the Biga Birlik coaches and those they turn across are never taken
    if (bus) { if (R() < fill) { const big = HL > 3.3; put(x, z, HL - 0.6); add(big ? 'midibus' : 'minibus', x, z, yaw + (R() < 0.3 ? Math.PI : 0), 1, R() < 0.75 ? 0xf4f4f2 : R() < 0.5 ? 0xdfe6ee : 0xe8e8e4); } else gaps.push(x, z, yaw, HW, HL); return; }
    if (RAMP_FREE.some(([a, b]) => Math.hypot(a - x, b - z) < 1)) { if (R() < fill) for (let k = 0; k < 6; k++) R(); return; }
    if (LOT_FREE.some((q) => Math.hypot(q.x - x, q.z - z) < 1)) { if (R() < fill) for (let k = 0; k < 6; k++) R(); gaps.push(x, z, yaw, HW, HL); return; } // so many draws as a car takes: all others stay as they are
    if (R() < fill) { put(x, z, 1.7); const t = R(); add(t < 0.42 ? 'sedan' : t < 0.74 ? 'hatch' : t < 0.88 ? 'suv' : 'kamyonet', x + fx * (R() - 0.5) * 0.5, z + fz * (R() - 0.5) * 0.5, yaw + (R() < 0.35 ? Math.PI : 0) + (R() - 0.5) * 0.05, 1, CAR_PAINT[Math.floor(R() * CAR_PAINT.length)]!); } else gaps.push(x, z, yaw, HW, HL);
  };
  /** Row for the drivable village buses: backs to the edge nearest the street, noses to the aisle, nothing in front. */
  const driveSlots = (poly: number[]) => {
    const n = poly.length, street = streets.filter((r) => r.car && !r.bridge && WIDE_STREETS.some((w) => r.name === w.name || Math.min(...r.p.map((v, i) => (i % 2 ? 1e9 : Math.hypot(v - w.x, r.p[i + 1]! - w.z)))) < 80 && r.w >= w.w)), far = (x: number, z: number) => { let m = 1e9; for (const r of street) for (let k = 2; k < r.p.length; k += 2) if (Math.abs(r.p[k]! - x) < 150) m = Math.min(m, segDist(x, z, r.p[k - 2]!, r.p[k - 1]!, r.p[k]!, r.p[k + 1]!)); return m; };
    const edges = Array.from({ length: n / 2 }, (_, i) => { const ax = poly[i * 2]!, az = poly[i * 2 + 1]!, bx = poly[(i * 2 + 2) % n]!, bz = poly[(i * 2 + 3) % n]!, l = Math.hypot(bx - ax, bz - az); return { ax, az, dx: (bx - ax) / l, dz: (bz - az) / l, l, far: far((ax + bx) / 2, (az + bz) / 2) }; }).filter((e) => e.l > 26).sort((a, b) => a.far - b.far);
    const clear = (x: number, z: number) => inPoly(x, z, poly) && !s.inChannel(x, z) && wall(x, z, 1.5) >= 1.4 && !crowded(x, z, 0.2) && !s.decks.some((k) => s.onDeck(k, x, z, 1));
    for (const need of [8, 7, 6]) for (const e of edges) for (const inset of [4.6, 6, 8]) {
      const g = inPoly(e.ax + (e.dx * e.l) / 2 - e.dz, e.az + (e.dz * e.l) / 2 + e.dx, poly) ? 1 : -1, ix = -e.dz * g, iz = e.dx * g, yaw = Math.atan2(-ix, -iz); let run: number[] = [];
      for (let t = 2; t < e.l - 2; t += run.length ? 3.6 : 0.6) {
        const x = e.ax + e.dx * t + ix * inset, z = e.az + e.dz * t + iz * inset; let ok = z > BUS_LOT.north;
        for (const f of [-3.9, 0, 3.9, 7, 10]) for (const w of [-1.5, 1.5]) { const px = x + ix * f + e.dx * w, pz = z + iz * f + e.dz * w; if (!clear(px, pz) || (f < 4 && s.near(px, pz).c < 0.2) || Math.abs(s.h(px, pz) - s.h(x, z)) > 0.25 + Math.abs(f) * 0.17) ok = false; }
        if (!ok) { run = []; continue; } run.push(x, z); if (run.length < need * 2) continue;
        for (let i = 0; i < run.length; i += 2) { const px = run[i]!, pz = run[i + 1]!; slots.push(px, pz, yaw); put(px, pz, 3.4); for (const [f, hl] of [[0, 4], [9, 5]] as const) { const q = stalls.push(px + ix * f, pz + iz * f, yaw, 1.8, hl) / 5 - 1; sg.add(px + ix * f, pz + iz * f, px + ix * f, pz + iz * f, q); } for (const w of [1.8, -1.8]) bays.push(px + e.dx * w - ix * 4, pz + e.dz * w - iz * 4, px + e.dx * w + ix * 4, pz + e.dz * w + iz * 4); }
        return;
      }
    }
  };
  for (const b of s.bays) for (let i = 0, n = b.length; i < n / 2 - 2; i += 2) { // bays at right angles along a street: from its edge outwards
    const ax = b[i]!, az = b[i + 1]!, bx = b[i + 2]!, bz = b[i + 3]!, l = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / l, dz = (bz - az) / l, g = inPoly(ax + dx * l * 0.5 - dz, az + dz * l * 0.5 + dx, b) ? 1 : -1; for (let t = 0; t < l; t += 0.5) { const x = ax + dx * t - dz * 2.75 * g, z = az + dz * t + dx * 2.75 * g, yaw = Math.atan2(-dx, -dz) + (Math.PI / 2) * g; if (!hits(x, z, yaw)) stall(x, z, yaw, b, 0.62); }
  }
  for (const r of streets) if (r.oneway && !r.bridge && !r.round && r.w >= KERBSIDE && inHead(...(lineAt(r.p, lineLen(r.p) / 2).slice(0, 2) as [number, number]), r.name)) for (let t = 7, L = lineLen(r.p); t < L - 7; t += 5.9) { // nose to tail along the kerb of the avenue, right of the traffic
    const [x0, z0, dx, dz] = lineAt(r.p, t), o = r.w / 2 - 1.12, x = x0 - dz * o, z = z0 + dx * o, yaw = Math.atan2(-dx, -dz), ends = [-3, 0, 3].map((f) => [x + dx * f, z + dz * f] as const);
    if (R() > 0.72 || x < 192 || onStop(x, z, 3) || !inPlay(x, z) || ends.some(([a, b]) => s.crossings.junctionNear(a, b, 4) || onCrossing(a, b) || onCrossing(a + dx * 2.5, b + dz * 2.5) || s.near(a, b).c > -0.6 || s.passage(a - dz * 1.6, b + dx * 1.6, 0.4))) continue;
    const u = R(), turn = yaw + (R() - 0.5) * 0.04, tint = CAR_PAINT[Math.floor(R() * CAR_PAINT.length)]!; put(x, z, 1.7); if (beforeStop(x, z)) continue; // kurası çekilir, yeri de tutulur: sonra konan her şey eski yerinde kalır
    add(u < 0.42 ? 'sedan' : u < 0.76 ? 'hatch' : u < 0.9 ? 'suv' : 'kamyonet', x, z, turn, 1, tint);
  }
  // The rows of parksira.ts. Chosen by place, not by lot: the draws of everything after them stay as they are
  for (const r of streets) { const q = kerbRow(r); if (!q) continue; const way = r.oneway === -1 ? -1 : 1;
    for (const g of [1, -1]) if (!q.side || g === q.side * way) for (let t = 6, L = lineLen(r.p); t < L - 6; t += PLACE) {
      const [x0, z0, dx, dz] = lineAt(r.p, t), o = g * (r.w / 2 - 1.1), x = x0 - dz * o, z = z0 + dx * o, u = hash2(x, z), v = hash2(z, x), ends = [-2.6, 0, 2.6].map((f) => [x + dx * f, z + dz * f] as const);
      if (u > q.fill || ROW_FREE.some((p) => Math.hypot(p.x - x, p.z - z) < p.r) || z < q.z[0] || z > q.z[1] || !inPlay(x, z) || ends.some(([a, b]) => s.crossings.junctionNear(a, b, 5) || onCrossing(a, b) || s.near(a, b).c > -0.6 || s.near(a, b).c < -1.9 || s.passage(a - dz * 1.6 * g, b + dx * 1.6 * g, 0.2))) continue;
      const yaw = Math.atan2(-dx, -dz) + (way < 0 ? Math.PI : 0); put(x, z, 1.7);
      if (v > 0.93) { for (const f of [-1.6, -0.5, 0.6, 1.7]) if (hash2(x + f, z) < 0.8) add('moto', x + dx * f + dz * 0.25 * g, z + dz * f - dx * 0.25 * g, yaw + g * (1.15 + 0.3 * hash2(z + f, x)), 1, CAR_PAINT[Math.floor(hash2(x, z + f) * CAR_PAINT.length)]!); continue; } // motorcycles share a place, noses to the street
      add(v < 0.36 ? 'sedan' : v < 0.66 ? 'hatch' : v < 0.78 ? 'suv' : 'kamyonet', x, z, yaw + (hash2(x + 7, z) - 0.5) * 0.05, 1, CAR_PAINT[Math.floor(hash2(x, z + 7) * CAR_PAINT.length)]!);
    }
  }
  for (const q of GRAVEL_LOTS) { // left anyhow on a gravel plot
    const b = bbox(q.ring); if (q.van) { put(q.van.x, q.van.z, 2.4); sg.add(q.van.x, q.van.z, q.van.x, q.van.z, stalls.push(q.van.x, q.van.z, q.van.yaw, 1.5, 3.4) / 5 - 1); }
    for (let i = 0, n = 0; i < 160 && n < q.cars; i++) { const x = b[0] + R() * (b[2] - b[0]), z = b[1] + R() * (b[3] - b[1]), yaw = (R() < 0.6 ? 0.1 : 1.6) + (R() - 0.5) * 0.7, m = stalls.length, l = bays.length; stall(x, z, yaw, q.ring, 1); if (stalls.length > m) n++; bays.length = l; }
  }
  for (const a of areas) {
    if (a.kind !== 'parking' || !inPlay(a.p[0]!, a.p[1]!)) continue; const z0 = s.zoneAt((a.bb[0] + a.bb[2]) / 2, (a.bb[1] + a.bb[3]) / 2), fill = s.quarter((a.bb[0] + a.bb[2]) / 2, (a.bb[1] + a.bb[3]) / 2) ? 0.62 : z0 === 2 ? 0.58 : z0 === 1 ? 0.38 : 0.22, n = a.p.length; // busy in the centre, but never full
    if (inPoly(BUS_LOT.x, BUS_LOT.z, a.p)) { // village buses in long rows, with lanterns and trees between them
      driveSlots(a.p);
      const e = longest(a.p), dx = e[0], dz = e[1], yaw = Math.atan2(-dx, -dz) + Math.PI / 2, cx = BUS_LOT.x, cz = BUS_LOT.z;
      let lastRow = -99, n = 0; for (let row = -46; row < 46; row += 1) {
        const big = n % 3 !== 2; HL = big ? 3.85 : 3.05; HW = big ? 1.5 : 1.35; if (row - lastRow < (n % 2 ? HL * 2 + 0.3 : HL * 2 + 6.5)) continue; let got = 0;
        for (let t = -110; t < 110; t += 0.7) { if (Math.abs(((t % 42) + 42) % 42 - 21) < 3) continue; const x = cx + dx * t - dz * row, z = cz + dz * t + dx * row; if (z > BUS_LOT.north && !hits(x, z, yaw)) { const m = stalls.length; stall(x, z, yaw, a.p, 0.6, true); if (stalls.length > m) got++; } } if (got > 3) { lastRow = row; n++; }
      }
      HW = 1.2; HL = 2.45;
      for (let t = -100; t < 100; t += 14) for (const row of [-18, -5, 15, 28]) { const x = cx + dx * t - dz * row, z = cz + dz * t + dx * row; if (!inPoly(x, z, a.p) || !free(x, z, 0.8, 0.6) || hits(x, z, yaw)) continue; if (Math.round(t / 14) % 3 === 0) { add('lamba', x, z, yaw); put(x, z, 0.4); lights.push(x, s.h(x, z) + 4.2, z); } else { plant(R() < 0.6 ? 'akcaagac' : 'ihlamur', x, z, { big: 0.3 + R() * 0.5 }); put(x, z, 0.8); } }
    }
    for (const r of streets) { // both sides of the aisles
      if (!r.car || r.bridge || !/^(service|unclassified|living_street)$/.test(r.cls)) continue; const b = bbox(r.p); if (b[0] > a.bb[2] || b[2] < a.bb[0] || b[1] > a.bb[3] || b[3] < a.bb[1]) continue;
      for (let t = 2, L = lineLen(r.p); t < L; t += 0.5) { const [x, z, dx, dz] = lineAt(r.p, t); for (const g of [1, -1]) { const o = g * (r.w / 2 + HL + 0.15), px = x - dz * o, pz = z + dx * o; if (px < a.bb[0] || px > a.bb[2] || pz < a.bb[1] || pz > a.bb[3]) continue; if (!hits(px, pz, Math.atan2(-dx, -dz) + Math.PI / 2)) stall(px, pz, Math.atan2(-dx, -dz) + Math.PI / 2, a.p, fill); } }
    }
    for (const inset of [2.7, 13.7, 18.7, 29.7]) for (let i = 0; i < n; i += 2) { // rows along the long sides
      const ax = a.p[i]!, az = a.p[i + 1]!, bx = a.p[(i + 2) % n]!, bz = a.p[(i + 3) % n]!, l = Math.hypot(bx - ax, bz - az); if (l < 9) continue; const dx = (bx - ax) / l, dz = (bz - az) / l;
      const sg2 = inPoly((ax + bx) / 2 - dz * 0.5, (az + bz) / 2 + dx * 0.5, a.p) ? 1 : -1;
      for (let t = 1.4; t < l; t += 0.5) { const x = ax + dx * t - dz * inset * sg2, z = az + dz * t + dx * inset * sg2, yaw = Math.atan2(-dx, -dz) + Math.PI / 2; if (!hits(x, z, yaw)) stall(x, z, yaw, a.p, fill); }
    }
  }

  // --- ring road and dual carriageways: lamps and oleanders in the median, guard rails where the ground falls away or a bridge is near
  const tips = s.decks.filter((k) => k.car && k.len > 40).flatMap((k) => [[k.p[0]!, k.p[1]!], [k.p[k.p.length - 2]!, k.p[k.p.length - 1]!]]);
  for (const m of s.medians) {
    if (m.cut || !m.road) continue; const trunk = m.road.cls === 'trunk', kib = m.road.cls === 'primary' && !DRESSED_MEDIANS.includes(m.road.name ?? ''); if (!trunk && !kib) continue; let t = 30;
    for (let i = 0; i < m.w.length; i++) {
      const x = m.p[i * 2]!, z = m.p[i * 2 + 1]!; t += 4; if (!inPlay(x, z) || s.near(x, z).c < 0.35 || underDeck(x, z, 1.5) || (kib && s.zoneAt(x, z) === 2)) continue; const j = Math.min(i + 1, m.w.length - 1), dx = m.p[j * 2]! - m.p[(j - 1) * 2]!, dz = m.p[j * 2 + 1]! - m.p[(j - 1) * 2 + 1]!, yaw = Math.atan2(-dx, -dz);
      if (t >= 38 && !crowded(x, z, 0.4)) { add(trunk ? 'ikiz' : 'dortlu', x, z, yaw); put(x, z, 0.4); t = 0; const y = s.groundAt(x, z); for (const g of trunk ? [-2.6, 2.6] : [-2.2, 2.2]) lights.push(x + Math.cos(yaw) * g, y + 10, z - Math.sin(yaw) * g); }
      else if (trunk && i % 3 === 1 && m.w[i]! > 2 && !crowded(x, z, 0.5)) { add('top', x + (R() - 0.5), z + (R() - 0.5), R() * 6, 1 + R() * 0.6); put(x, z, 0.5); }
      if (trunk && m.w[i]! < 4.5 && m.w[i]! > 0.9) for (const g of [-1, 1]) { const o = g * (m.w[i]! / 2 - 0.3), l = Math.hypot(dx, dz) || 1, px = x - (dz / l) * o, pz = z + (dx / l) * o; if (s.near(px, pz).c > 0.1) add('bariyer', px, pz, Math.atan2(-dz, dx) + (g > 0 ? Math.PI : 0)); }
    }
  }
  for (const r of streets) if (r.cls === 'trunk' && !r.bridge) for (let t = 2, L = lineLen(r.p); t < L - 2; t += 4) {
    const [x, z, dx, dz] = lineAt(r.p, t), g = r.oneway === -1 ? -1 : 1, o = g * (r.w / 2 + 2.2), px = x - dz * o, pz = z + dx * o, qx = x - dz * (o + g * 7), qz = z + dx * (o + g * 7); if (!inPlay(px, pz) || s.density(px, pz) > 0.14) continue;
    const drop = s.h(x, z) - s.h(qx, qz) > 0.9, bridge = tips.some(([a, b]) => Math.hypot(a! - x, b! - z) < 90); if (!drop && !bridge && hash2(Math.floor(x / 220), Math.floor(z / 220)) > 0.3) continue;
    if (s.near(px, pz).c < 1.5 || s.near(qx, qz).c < 1.2 || s.inChannel(px, pz) || underDeck(px, pz, 0.6) || [...FORECOURTS, STATION_ISLAND].some((p) => inPoly(px, pz, p))) continue; add('bariyer', px, pz, Math.atan2(-dz, dx) + (g > 0 ? 0 : Math.PI)); put(px, pz, 0.6);
  }

  // --- street lamps, both sides on wide streets, alternating on narrow ones
  const lamp = (k: Kind, x: number, z: number, yaw: number) => { add(k, x, z, yaw); put(x, z, 0.3); const y = s.groundAt(x, z, s.h(x, z) + 0.5), fx = -Math.sin(yaw), fz = -Math.cos(yaw); if (k === 'dortkol') lights.push(x, y + 9.8, z); else if (k === 'direk') lights.push(x + fx * 1.7, y + 7.7, z + fz * 1.7); else if (k === 'kivrik') lights.push(x + fx * 0.95, y + 3.9, z + fz * 0.95); else if (k === 'cift') lights.push(x + fx * 0.9, y + 6.4, z + fz * 0.9); else if (k === 'yay') lights.push(x + fx * 2.3, y + 6.3, z + fz * 2.3); else lights.push(x, y + 4.2, z); };
  for (const r of streets) {
    if (r.bridge || !r.car || /^(track|service|trunk)$/.test(r.cls)) continue; const L = lineLen(r.p); if (L < 12) continue;
    const [mx, mz] = lineAt(r.p, L / 2), zone = s.zoneAt(mx, mz); if (!inPlay(mx, mz) || !zone && s.density(mx, mz) < 0.06 && !/^(trunk|primary|secondary)/.test(r.cls)) continue;
    if (r.cls === 'primary' && r.oneway && s.medians.some((m) => m.road?.name === r.name)) continue; // lit from the median
    if (lookOf(r.name, mx, mz)) continue; // its lamps are written down
    const main = /^(trunk|primary|secondary|tertiary)/.test(r.cls), kind: Kind = s.coreAt(mx, mz) && (!main || r.surface === 'paving') ? 'kivrik' : 'direk', step = kind === 'kivrik' ? 21 : main ? 30 : 34, both = r.w > 9.5;
    let g = R() < 0.5 ? 1 : -1;
    for (let t = Math.min(8, L / 3); t < L - 5; t += step) {
      const [x, z, dx, dz] = lineAt(r.p, t); g = -g;
      for (const side of both ? [1, -1] : [g, -g]) { const o = side * (r.w / 2 + 0.4), px = x - dz * o, pz = z + dx * o; if (!free(px, pz, 0.15, 0.2, 0.25)) continue; lamp(kind, px, pz, Math.atan2(dz * -side, -dx * -side)); if (!both) break; }
    }
  }
  // Avenues and dual carriageways are lit from the median; where it is too narrow or a junction interrupts it, poles stand at the edge instead
  for (const r of streets) if (r.car && !r.bridge && /^(primary|trunk|trunk_link|secondary)$/.test(r.cls)) for (let t = 5, L = lineLen(r.p); t < L; t += 9) {
    const [x, z, dx, dz] = lineAt(r.p, t); if (!inPlay(x, z) || lookOf(r.name, x, z)) continue; let near = 1e9; for (let i = 0; i < lights.length; i += 3) near = Math.min(near, Math.hypot(lights[i]! - x, lights[i + 2]! - z)); if (near < (r.cls === 'secondary' ? 21 : 19)) continue;
    const g = r.oneway === -1 ? -1 : 1, trunk = r.cls.startsWith('trunk'); for (const side of [g, -g]) { const o = side * (r.w / 2 + (trunk ? 2.8 : 0.4)), px = x - dz * o, pz = z + dx * o; if (!free(px, pz, 0.15, 0.2, 0.25) || underDeck(px, pz, 1)) continue; lamp('direk', px, pz, Math.atan2(dz * -side, -dx * -side)); break; }
  }
  const ornate = s.decks.filter((k) => railOf(k) === 'lattice');
  const deckAt = (k: (typeof s.decks)[number], t: number, l: number) => { const i = Math.min(k.s.length - 1, Math.round((t / k.len) * (k.s.length - 1))); return { x: k.p[i * 2]! + k.n[i * 2]! * l, z: k.p[i * 2 + 1]! + k.n[i * 2 + 1]! * l, y: k.y[i]! + KERB + 0.02, nx: k.n[i * 2]!, nz: k.n[i * 2 + 1]! }; };
  for (const k of ornate) {
    if (k.low && k.lanes.length > 1) { // on the stone strip between the lanes: lamps, and round white planters between them
      const l = (k.lanes[0]!.b + k.lanes[1]!.a) / 2; for (let t = 5, i = 0; t < k.len - 8; t += 7, i++) { const q = deckAt(k, t, l); if (i % 4 === 1) { add('dortlu', q.x, q.z, Math.atan2(-q.nz, q.nx), 1, 0xffffff, q.y); for (const g of [-2.2, 2.2]) lights.push(q.x + q.nx * g, q.y + 10, q.z + q.nz * g); } else add('servili', q.x, q.z, 0, 1, 0xffffff, q.y); } continue;
    }
    for (let t = 6; t < k.len - 3; t += 16) for (const l of [k.l0 + 0.5, k.l1 - 0.5]) { if (s.joins(k, t, l < 0 ? -1 : 1) || s.joins(k, t + 2, l < 0 ? -1 : 1)) continue; const q = deckAt(k, t, l); add('lale', q.x, q.z, Math.atan2(-q.nz, q.nx) + Math.PI / 2, 1, 0xffffff, q.y); lights.push(q.x, q.y + 5, q.z); }
    for (let i = 1; i < k.lanes.length; i++) { const l = (k.lanes[i - 1]!.b + k.lanes[i]!.a) / 2; if (k.lanes[i]!.a - k.lanes[i - 1]!.b > 0.75) for (let t = 5; t < k.len - 4; t += 7) { const q = deckAt(k, t, l); add('servili', q.x, q.z, Math.atan2(-q.nz, q.nx), 1, 0xffffff, q.y); } }
  }
  for (const k of s.decks) if (k.car && !ornate.includes(k)) for (let t = 6; t < k.len - 4; t += 22) for (const [l, g] of [[k.l0 + 0.35, 1], [k.l1 - 0.35, -1]] as const) { if (s.joins(k, t, -g)) continue;
    const i = Math.min(k.s.length - 2, Math.floor((t / k.len) * (k.s.length - 1))), x = k.p[i * 2]! + k.n[i * 2]! * l, z = k.p[i * 2 + 1]! + k.n[i * 2 + 1]! * l, y = k.y[i]! + KERB + 0.02, nx = k.n[i * 2]! * g, nz = k.n[i * 2 + 1]! * g; (out.direk ??= []).push(x, y, z, Math.atan2(-nx, -nz), 1, 0xffffff); lights.push(x + nx * 1.7, y + 7.7, z + nz * 1.7);
  }

  // --- municipality square: twin lamps, benches and a hedge, as in the owner's photos
  if (SQUARE_LAWNS.length && s.zoneAt(330, 110) === 2) {
    for (const [x, z] of [[300, 104], [300, 122], [318, 108], [336, 104], [336, 122], [352, 112], [368, 104], [366, 124]] as const) if (free(x, z, 0.3)) lamp('cift', x, z, x < 335 ? 0.3 : -0.3);
    for (const [x, z, w] of [[306, 97.5, 0], [314, 97, 0], [322, 96, 0], [364, 94.5, 0], [374, 104, 1.57], [375, 112, 1.57], [362, 128, 0.27], [374, 124.6, 0.27]] as const) if (free(x, z, 0.8)) { add('bank', x, z, w + Math.PI); put(x, z, 1); }
    const hedge = (p: number[]) => { for (let t = 0.75, L = lineLen(p); t < L; t += 1.45) { const [x, z, dx, dz] = lineAt(p, t); if (free(x, z, 0.3, 0.2)) { add('cit', x, z, Math.atan2(-dz, dx), 1, 0xffffff); put(x, z, 0.4); } } };
    const rail = (p: number[]) => { for (let t = 0.75, L = lineLen(p); t < L; t += 1.5) { const [x, z, dx, dz] = lineAt(p, t); if (s.near(x, z).c > 0.3 && wall(x, z, 1) > 0.4) add('parmaklik', x, z, Math.atan2(-dz, dx)); } }; rail([296, 87.5, 322, 85, 346, 81, 358, 87.5, 372, 91.5]);
    for (const [x, z] of [[303, 90], [311, 88], [320, 87.6], [329, 86.5], [338, 85.4], [346, 86]] as const) if (free(x, z, 0.6)) { plant('fistikcami', x, z, { h: 9 + R() * 1.6, r: 4.7 + hash2(x, z) * 0.7, kirec: true }); put(x, z, 1); }
    hedge([298, 84, 321, 81.1]); // only behind the bus shelter: further east the way from the stop to the town hall stays open
    for (const [x, z] of [[342.5, 133.6], [344.5, 133.6], [346.5, 133.6]] as const) if (free(x, z, 0.2)) add('bayrak', x, z, 0.6);
  }

  // --- the shopping streets: only what stands there (carsi.ts)
  byHand = true;
  for (const [k, x, z, yaw, tint] of [...PIECES, ...HAMDIBEY_PIECES, ...SK_PIECES, ...KAVAKLIK_PIECES, ...PARKS_PIECES, ...RAMP_PIECES]) { if (k === 'yay' || k === 'direk' || k === 'tabla' || k === 'dortkol') { lamp(k, x, z, yaw); continue; } add(k, x, z, yaw, 1, tint ?? 0xffffff); put(x, z, 0.4); }
  for (const [sp, x, z, h, r] of HAMDIBEY_TREES) { plant(sp, x, z, { h, r, own: true }); put(x, z, 0.8); }
  for (const [sp, x, z, h, r, kirec] of [...TOKI_TREES, ...SK_TREES, ...KAVAKLIK_TREES, ...PARKS_TREES]) { plant(sp, x, z, { h, r, own: true, kirec: kirec ?? false }); put(x, z, 0.8); }
  for (const [sp, x, z, h, r, grate] of STANDING) { plant(sp, x, z, { h, r, kirec: !grate, own: true }); if (grate === 1) add('izgara', x, z); put(x, z, 0.5); }
  for (const [sp, x, z, h, r] of ULU_TREES) { plant(sp, x, z, { h, r, own: true, up: s.lift(x, z) }); put(x, z, 0.5); } // on the terrace, not on the ground under it
  for (const [sp, x, z, h, r] of [...ADA_TREES, ...HAZIRE_TREES, ...FACILITY_TREES]) { plant(sp, x, z, { h, r, own: true }); put(x, z, 0.5); }
  for (const p of [...BEDS, ...HAMDIBEY_BEDS, ...SK_BEDS]) for (let i = 0, n = p.length; i < n; i += 2) { const ax = p[i]!, az = p[i + 1]!, dx = p[(i + 2) % n]! - ax, dz = p[(i + 3) % n]! - az, l = Math.hypot(dx, dz); for (let t = 0.45; t < l - 0.2; t += 0.72) add('cit', ax + (dx / l) * t, az + (dz / l) * t, Math.atan2(-dz, dx), 0.5); }
  for (const { p, k = 'kafes' } of FENCES) for (let t = 1, L = lineLen(p); t < L; t += 2) { const [x, z, dx, dz] = lineAt(p, t); if (s.near(x, z).c > 0.3) add(k, x, z, Math.atan2(-dz, dx)); }
  const away = (dx: number, dz: number, g: number) => Math.atan2(dz * g, -dx * g);
  for (const r of streets) {
    if (!r.car || r.bridge) continue; const len = lineLen(r.p), [mx, mz] = lineAt(r.p, len / 2), look = lookOf(r.name, mx, mz); if (!look) continue;
    for (const q of look.rows) for (let t = q.t ?? q.step / 2, i = 0; t < len; t += q.step, i++) {
      const [x0, z0, dx, dz] = lineAt(r.p, t), o = q.g * (r.w / 2 + q.off), x = x0 - dz * o, z = z0 + dx * o, turn = away(dx, dz, q.g), b = q.in; if (b && (x < b[0]! || x > b[2]! || z < b[1]! || z > b[3]!)) continue;
      const n = s.near(x, z), road = q.off < 0; if (road ? n.c > 0.1 || s.crossings.junctionNear(x, z, 3) : n.c < 0.1 || crowded(x, z, 0.1)) continue; if (s.passage(x, z, 0.2) || wall(x, z, 1) < 0.15) continue;
      if (q.k === 'baba' && OPEN_SPACE.some((o) => Math.hypot(o.at[0] - x, o.at[1] - z) < 11)) continue; // the tip between two streets stays clear for whoever turns
      if (q.k === 'yay' || q.k === 'direk') { lamp(q.k, x, z, turn + Math.PI + (q.yaw ?? 0)); continue; } add(q.k, x, z, turn + (q.yaw ?? 0), 1, q.tint ? q.tint[i % q.tint.length]! : 0xffffff); put(x, z, 0.15);
    }
    for (const q of look.cars ?? []) for (let t = 3; t < len - 3; t += q.step) { // nose to tail in the lay-by
      const [x0, z0, dx, dz] = lineAt(r.p, t), o = q.g * (r.w / 2 + q.off), x = x0 - dz * o, z = z0 + dx * o, b = q.in; if (x < b[0]! || x > b[2]! || z < b[1]! || z > b[3]!) continue;
      const u = hash2(x, z), v = hash2(z, x); if (u > q.fill || crowded(x, z, q.nose ? 1 : 1.3)) continue; const yaw = q.nose ? away(dx, dz, q.g) + (v < 0.2 ? Math.PI : 0) + (u - 0.4) * 0.12 : Math.atan2(-dx, -dz) + (r.oneway === -1 ? Math.PI : 0) + (v - 0.5) * 0.05; put(x, z, q.nose ? 1.6 : 1.7);
      add(v < 0.36 ? 'sedan' : v < 0.7 ? 'hatch' : v < 0.88 ? 'suv' : 'kamyonet', x, z, yaw, 1, CAR_PAINT[Math.floor(hash2(x + 3, z) * CAR_PAINT.length)]!);
    }
  }
  for (const [row, side] of [[KAVAKLIK_CARS, -1], [PARKS_CARS, 1]] as const) for (let t = 1.6, L = lineLen(row.p); t < L; t += row.step) { const [x, z, dx, dz] = lineAt(row.p, t), u = hash2(x, z), v = hash2(z, x); if (u > 0.82 || crowded(x, z, 1)) continue; put(x, z, 1.6); add(v < 0.36 ? 'sedan' : v < 0.7 ? 'hatch' : v < 0.88 ? 'suv' : 'kamyonet', x, z, away(dx, dz, side) + (v < 0.2 ? Math.PI : 0) + (u - 0.4) * 0.1, 1, CAR_PAINT[Math.floor(hash2(x + 3, z) * CAR_PAINT.length)]!); }
  // Signs of the one-way streets: a blue one where one drives in, no entry at the other end wherever somebody may arrive there
  for (const q of FLOW) if (q.sign) for (const out of [false, true]) {
    const [ex, ez] = out ? q.to : q.from, meets = (x: number, z: number) => Math.hypot(x - ex, z - ez) < 1.5, r = d.roads.find((o) => o.car && !o.bridge && o.oneway && o.name === q.name && meets(...(o.oneway === (out ? 1 : -1) ? [o.p.at(-2)!, o.p.at(-1)!] : [o.p[0]!, o.p[1]!]) as [number, number])); if (!r) continue;
    const L = lineLen(r.p), atEnd = r.oneway === (out ? 1 : -1), into = atEnd ? -1 : 1; // `into`: from the junction into the street
    if (out && !d.graph.edges.some((e) => { const n = d.graph.nodes, a = meets(n[e.a * 2]!, n[e.a * 2 + 1]!), b = meets(n[e.b * 2]!, n[e.b * 2 + 1]!); return d.roads[e.road] !== r && ((b && e.oneway >= 0) || (a && e.oneway <= 0)); })) continue;
    let done = false; for (const side of [1, -1]) for (let b = (out && q.deep) || 2; b < Math.min(16, L / 2) && !done; b += 0.5) for (const off of [0.45, 0.8, 1.3]) {
      const [ax, az, tx, tz] = lineAt(r.p, atEnd ? L - b : b), dx = tx * into, dz = tz * into, o = side * (r.w / 2 + off), x = ax - dz * o, z = az + dx * o; if (done || s.near(x, z).c < 0.25 || wall(x, z, 1) < 0.4 || crowded(x, z, 0.3) || s.passage(x, z, 0.3) || onCrossing(x, z) || BEDS.some((p) => polyDist(x, z, p) < 1.8) /* between a hedge and a post nobody would get through */ || (OPEN_SPACE.some((c) => Math.hypot(c.at[0] - x, c.at[1] - z) < 9) && s.near(x, z).c < 1)) continue;
      add(out ? 'girilmez' : 'tekyon', x, z, Math.atan2(dx, dz)); put(x, z, 0.4); done = true;
    }
  }
  byHand = false;
  for (const [x, z, c] of FLEX) add('duba', x, z, 0, 1, [0xe8b01e, 0xf2f1ec, 0xe4561f][c]!);
  // --- the small roundabout by the mall: one thick palm, flat junipers and yellow-green balls round it
  for (const q of ROUNDABOUTS) { plant('palmiye', q.x, q.z, { h: 4.6, r: 2.1, own: true }); put(q.x, q.z, 1); for (let i = 0; i < 12; i++) { const a = i * 0.5236 + 0.2, d = i % 2 ? q.r * 0.72 : q.r * 0.5; add('top', q.x + Math.cos(a) * d, q.z + Math.sin(a) * d, a, i % 2 ? 0.62 : 0.8); } }
  // --- Doğankent and the walk along the road to Çan: rows of trees, the clipped hedge, lamps and benches (dogankent.ts)
  for (const q of HEDGES) for (let t = 0.75, L = lineLen(q); t < L; t += 1.45) { const [x, z, dx, dz] = lineAt(q, t); if (s.near(x, z).c > 1 && !crowded(x, z, 0.1)) add('cit', x, z, Math.atan2(-dz, dx)); }
  for (const q of ROWS) for (let t = q.step / 2, L = lineLen(q.p), i = 0; t < L; t += q.step, i++) {
    const [x0, z0, dx, dz] = lineAt(q.p, t), j = (hash2(i, q.step) - 0.5) * q.step * 0.35, x = x0 + dx * j, z = z0 + dz * j; if (s.near(x, z).c < 0.45 || crowded(x, z, 0.6) || s.passage(x, z, 0.4) || wall(x, z, 2) < 1.2 || pathAt(x, z, 1.9)) continue;
    let u = hash2(x, z), sp = q.mix[0]![1]; for (const [w, k] of q.mix) { if (u < w) { sp = k; break; } u -= w; } const big = hash2(z, x); plant(sp, x, z, { h: q.h[0] + (q.h[1] - q.h[0]) * big, r: q.r * (0.8 + 0.4 * big), kirec: !!q.lime }); put(x, z, 0.9);
  }
  for (const [k, x, z, size] of TOPIARY) if (s.near(x, z).c > 0.5 && !crowded(x, z, 0.3)) { if (k === 'top') add(k, x, z, hash2(x, z) * 6, size); put(x, z, 0.7); }
  for (const [what, list] of [['direk', LAMPS_ALONG], ['bank', BENCHES_ALONG]] as const) for (const q of list) for (let t = q.step / 2, L = lineLen(q.p); t < L; t += q.step) { const [x0, z0, dx, dz] = lineAt(q.p, t), x = x0 - dz * q.off, z = z0 + dx * q.off, yaw = Math.atan2(dz * q.off, -dx * q.off); if (s.near(x, z).c < 0.6 || crowded(x, z, 0.3)) continue; if (what === 'direk') lamp('kivrik', x, z, yaw); else { add('bank', x, z, yaw); put(x, z, 0.9); } }

  // --- trees: the surveyed ones, moved off anything they would stand in
  const speciesAt = (x: number, z: number): Species => {
    const n = hash2(Math.floor(x / 45), Math.floor(z / 45)), h = hash2(x, z), zn = s.zoneAt(x, z), a = areaAt(x, z, /^(park|cemetery|forest|grass|farmland)$/), of = (...q: [number, Species][]) => { let t = h; for (const [w, k] of q) { if (t < w) return k; t -= w; } return q[0]![1]; };
    for (const g of GROVES) if (Math.hypot(x - g.x, z - g.z) < g.r) return of(...g.mix); // what was seen there
    let water = 99; for (const e of [6, 14]) for (let q = 0; q < 6; q++) if (s.inChannel(x + Math.cos(q * 1.05) * e, z + Math.sin(q * 1.05) * e)) water = Math.min(water, e);
    if (a?.kind === 'cemetery') return of([0.8, 'servi'], [0.2, 'cam']); if (a?.kind === 'forest') return of([0.65, 'cam'], [0.2, 'fistikcami'], [0.15, 'sedir']);
    if (a?.kind === 'park') return of([0.34, 'cinar'], [0.16, 'fistikcami'], [0.1, 'sedir'], [0.14, 'ihlamur'], [0.12, 'akcaagac'], [0.06, 'ladin'], [0.08, 'palmiye']);
    if (water < 20 && zn < 2) return of([0.45, 'sogut'], [0.35, 'kavak'], [0.2, 'cinar']);
    if (zn === 2) return s.near(x, z).s < 3 ? of([0.4, 'cinar'], [0.3, 'ihlamur'], [0.2, 'akcaagac'], [0.1, 'akasya']) : of([0.3, 'cinar'], [0.18, 'fistikcami'], [0.2, 'ihlamur'], [0.14, 'meyve'], [0.1, 'servi'], [0.08, 'palmiye']);
    if (zn === 1) return n < 0.12 ? of([0.6, 'fistikcami'], [0.4, 'cam']) : of([0.26, 'meyve'], [0.2, 'ihlamur'], [0.17, 'akasya'], [0.15, 'cinar'], [0.1, 'zeytin'], [0.07, 'kavak'], [0.05, 'servi']);
    return n < 0.16 ? 'kavak' : n > 0.8 ? of([0.7, 'zeytin'], [0.3, 'meyve']) : of([0.3, 'meyve'], [0.22, 'akasya'], [0.2, 'cinar'], [0.16, 'cam'], [0.12, 'sogut']);
  };
  const tree = (x: number, z: number, gap: number) => {
    const sp = speciesAt(x, z);
    for (let i = 0; i < 13; i++) { const r = i ? (i < 7 ? 1.3 : 2.6) : 0, a = i * 1.047, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (!free(px, pz, gap, 0.45, 0.9)) continue; const n = s.near(px, pz), room = wall(px, pz, 7) + 0.6, g = GROWN[sp], big = hash2(pz, px), r0 = g[2] + (g[3] - g[2]) * big, k = clamp(room / r0, 0.45, 1); plant(sp, px, pz, { h: (g[0] + (g[1] - g[0]) * big) * (0.45 + 0.55 * k), r: r0 * k, kirec: s.zoneAt(px, pz) === 2 && n.s < 6 && sp !== 'palmiye' }); put(px, pz, gap); return; } // crowns stay clear of walls
  };
  const open = [...OPEN, ...MEZARLIKLAR, ...FLIGHTS.map((q) => flightGround(q)), MEMORIAL, HAZIRE, ULU_TERRACE, Array.from({ length: 24 }, (_, i) => amfiAt(AMFI.out + 1.5, i * 15)).flat()].map((p) => ({ p, b: bbox(p) })), kept0 = (x: number, z: number) => TEKEL_OPEN(x, z) || inAdapark(x, z) || inFacility(x, z) || open.some(({ p, b }) => x > b[0] && x < b[2] && z > b[1] && z < b[3] && inPoly(x, z, p));
  // these parks have their trees one by one
  const groves = areas.filter((a) => a.kind === 'park' && [...KAVAKLIK_TREES, ...PARKS_TREES].some(([, x, z]) => inPoly(x, z, a.p))), own = (x: number, z: number) => (x > TOKI_ROW[0] && x < TOKI_ROW[2] && z > TOKI_ROW[1] && z < TOKI_ROW[3]) || groves.some((a) => inPoly(x, z, a.p));
  for (let i = 0; i < d.trees.length; i += 2) if (!own(d.trees[i]!, d.trees[i + 1]!) && !kept0(d.trees[i]!, d.trees[i + 1]!) && !(s.lookAt(d.trees[i]!, d.trees[i + 1]!) && (s.near(d.trees[i]!, d.trees[i + 1]!).s < 0.5 || s.medianH(d.trees[i]!, d.trees[i + 1]!, 1) > 0))) tree(d.trees[i]!, d.trees[i + 1]!, 0.7);
  for (const a of areas) { // fill green areas that were surveyed only as outlines
    const per = a.kind === 'forest' ? 60 : a.kind === 'cemetery' ? 110 : a.kind === 'park' ? 230 : 0; if (!per || groves.includes(a)) continue;
    const n = Math.min(900, Math.round(((a.bb[2] - a.bb[0]) * (a.bb[3] - a.bb[1])) / per)); for (let i = 0; i < n; i++) { const x = a.bb[0] + R() * (a.bb[2] - a.bb[0]), z = a.bb[1] + R() * (a.bb[3] - a.bb[1]); if (inPoly(x, z, a.p) && !areaAt(x, z, /^(pitch|parking|plaza)$/) && !kept0(x, z)) tree(x, z, 2); }
  }

  // --- reeds and scrub along soft water edges
  for (const c of s.channels) for (let i = 1; i < c.prof.length - 1; i++) {
    const k = c.prof[i]!; if (k === 'canal' || k === 'walled') continue; const n = !c.river ? 1 : k === 'reed' ? 7 : k === 'earth' ? 4 : 5;
    for (let q = 0; q < n; q++) { const g = R() < 0.5 ? -1 : 1, b = c.banks[g < 0 ? 0 : 1], w = c.wet[i]! + c.off[i]! * g, foot = b.edge[i]! - b.run[i]!, v = g * (w + 0.1 + R() ** 2 * Math.max(0.6, foot - w + (k === 'reed' ? -0.6 : 2))), t = (R() - 0.5) * c.step, x = c.p[i * 2]! + c.nx[i * 2]! * v - c.nx[i * 2 + 1]! * t, z = c.p[i * 2 + 1]! + c.nx[i * 2 + 1]! * v + c.nx[i * 2]! * t; if (s.near(x, z).c < 0.5) continue; add('saz', x, z, R() * 6, 0.6 + R() * 0.8, R() < 0.3 ? 0xc9b57a : 0x8fa35c, s.groundAt(x, z, -99)); }
  }

  // --- rows of planes and maples along the road to Çan
  for (const r of streets) if (r.cls === 'trunk' && !r.bridge && TREE_ROWS.includes(r.name ?? '')) for (let t = 4, L = lineLen(r.p); t < L; t += 9) { const [x, z, dx, dz] = lineAt(r.p, t), g = r.oneway === -1 ? -1 : 1, o = g * (r.w / 2 + 3.4), px = x - dz * o, pz = z + dx * o; if (inPlay(px, pz) && !kept0(px, pz) && free(px, pz, 0.7, 1.2, 1.5)) { plant(R() < 0.72 ? 'cinar' : 'akcaagac', px, pz, { big: 0.25 + R() * 0.6 }); put(px, pz, 1.2); } }

  // --- furniture on sidewalks
  const walkSide = (r: Road, t: number, g: number, off: number) => { const [x, z, dx, dz] = lineAt(r.p, t), o = g * (r.w / 2 + off); return { x: x - dz * o, z: z + dx * o, yaw: Math.atan2(dz * g, -dx * g) }; }; // yaw: looks away from the street
  const stops: number[] = [];
  byHand = true; for (const q of BUS_STOPS) { // real stops first
    const x0 = (q.lon - 27.2428) * 85111, z0 = -(q.lat - 40.227) * 111039; let best = 60, at: { r: Road; t: number } | null = null; if (!inPlay(x0, z0)) continue;
    for (const r of streets) if (r.car && !r.bridge && !/^(service|track|trunk_link)$/.test(r.cls)) { const L = lineLen(r.p); for (let t = 6; t < L - 6; t += 3) { const [x, z] = lineAt(r.p, t), e = Math.hypot(x - x0, z - z0) + (/^(residential|unclassified)$/.test(r.cls) ? 12 : 0); if (e < best) { best = e; at = { r, t }; } } }
    if (at) for (const g of at.r.oneway ? [at.r.oneway === -1 ? -1 : 1] : [1, -1]) for (let k = 0; k < 24; k++) { const t = at.t + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 2, p = walkSide(at.r, t, g, 0.45); if (t < 2 || !free(p.x, p.z, 0.15, 0.1, 0.4)) continue; add('duraklevha', p.x, p.z, p.yaw + Math.PI); put(p.x, p.z, 0.3); stops.push(p.x, p.z);
      if (q.cam) for (let j = 1; j < 9; j++) { const e = walkSide(at.r, t - 2.4 - j * 0.8, g, Math.max(1.35, at.r.sidewalk - 0.9)); if (s.near(e.x, e.z).c > 1 && !crowded(e.x, e.z, 1.7) && wall(e.x, e.z, 1) > 0.95) { add('durak', e.x, e.z, e.yaw + Math.PI); put(e.x, e.z, 2); break; } } break; }
  }
  byHand = false;
  for (const r of streets) {
    if (!r.car || r.bridge) continue; const L = lineLen(r.p), [mx, mz] = lineAt(r.p, L / 2), zone = s.zoneAt(mx, mz), main = /^(primary|secondary|tertiary)/.test(r.cls); if (L < 10 || !inPlay(mx, mz)) continue;
    if (lookOf(r.name, mx, mz)) continue;
    if (main && r.sidewalk >= 1.1) for (let t = 15; t < L - 15; t += 20) for (const g of [1, -1]) {
      const p = walkSide(r, t, g, 0.95); let far = true; for (let i = 0; i < stops.length; i += 2) if (Math.hypot(stops[i]! - p.x, stops[i + 1]! - p.z) < 330) far = false; if (!far) continue;
      const q = walkSide(r, t, g, 0.95); if (Math.hypot(q.x - DURAKSIZ.x, q.z - DURAKSIZ.z) > DURAKSIZ.r && free(q.x, q.z, 1.6, -1.1, 1.05)) { add('durak', q.x, q.z, q.yaw + Math.PI); put(q.x, q.z, 2); stops.push(q.x, q.z); }
    }
    if (!s.coreAt(mx, mz) || r.sidewalk < 0.9) { if (zone >= 1 && r.sidewalk > 1.2) for (let t = 20 + R() * 40; t < L - 8; t += 90) { const p = walkSide(r, t, R() < 0.5 ? 1 : -1, 0.45); if (free(p.x, p.z, 0.3, 0.1)) { add('cop', p.x, p.z, p.yaw); put(p.x, p.z, 0.4); } } continue; }
    const wide = r.sidewalk > 1.5, row = hash2(mx, mz);
    for (const g of [1, -1]) {
      if (row < 0.8) for (let t = 6; t < L - 6; t += 2.4) { const p = walkSide(r, t, g, 0.28); if (s.near(p.x, p.z).c > 0.15 && free(p.x, p.z, 0.1, 0.1, 0.55)) { add('baba', p.x, p.z); put(p.x, p.z, 0.15); } }
      for (let t = 10 + R() * 20; t < L - 6; t += 34 + R() * 20) { const p = walkSide(r, t, g, 0.55), w = R(); if (!free(p.x, p.z, 0.4, 0.1, 0.7)) continue; const k: Kind = w < 0.4 ? 'cop' : w < 0.72 ? 'saksi' : wide ? 'bank' : 'cop'; add(k, p.x, p.z, p.yaw + Math.PI); put(p.x, p.z, k === 'bank' ? 0.9 : 0.5); }
      if (r.sidewalk >= 1.7) for (let t = 9 + 4 * R(); t < L - 7; t += 11) { const p = walkSide(r, t, g, 0.75); if (free(p.x, p.z, 0.3, 0.1, 1)) { plant('fidan', p.x, p.z, { kirec: true }); put(p.x, p.z, 0.35); } }
      for (let t = 5 + R() * 30; t < L - 6; t += 48 + R() * 60) { const p = walkSide(r, t, g, r.sidewalk - 0.42); if (r.sidewalk > 1.9 && free(p.x, p.z, 0.35, 0.1, 0.4)) { add('pano', p.x, p.z, p.yaw + Math.PI / 2 + (R() - 0.5) * 0.4, 1, [0xffffff, 0xf4d35e, 0xd6493a, 0x3f7fbf, 0xeeeeee][Math.floor(R() * 5)]!); put(p.x, p.z, 0.4); } }
      for (let t = 14 + R() * 60; t < L - 6; t += 150) { const p = walkSide(r, t, g, 0.2); if (free(p.x, p.z, 0.1, 0.1, 0.4) && !durs.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 15)) { add('levha', p.x, p.z, p.yaw + Math.PI / 2); put(p.x, p.z, 0.2); } }
      if (hash2(mz, mx + g) < 0.55) for (let t = 8 + R() * 25; t < L - 6; t += 26 + R() * 40) for (let q = 0, n = 1 + Math.floor(R() * 3); q < n; q++) { const p = walkSide(r, t + q * 0.95, g, Math.max(0.95, Math.min(1.45, r.sidewalk - 0.95))); if (r.sidewalk > 1.9 && free(p.x, p.z, 0.4, 0.1, 0.95)) { add('moto', p.x, p.z, p.yaw + 0.25, 1, [0x9e1b1b, 0x202225, 0xe8e8e8, 0x1d3a66, 0xb0b4b8][Math.floor(R() * 5)]!); put(p.x, p.z, 0.42); } }
    }
  }
  // --- benches and bins along park paths, flags at public buildings
  for (const r of streets) if (!r.car && !r.bridge && r.surface !== 'asphalt' && /^(footway|pedestrian|path)$/.test(r.cls) && inPlay(r.p[0]!, r.p[1]!)) for (let t = 8, L = lineLen(r.p); t < L - 4; t += 19) {
    const g = R() < 0.5 ? 1 : -1, p = walkSide(r, t, g, 0.75); if (inAdapark(p.x, p.z) || !areaAt(p.x, p.z, /^(park|plaza|grass)$/) || !free(p.x, p.z, 0.8, 0.4)) continue; const k: Kind = R() < 0.72 ? 'bank' : 'cop'; add(k, p.x, p.z, p.yaw + Math.PI); put(p.x, p.z, 0.9);
    const q = walkSide(r, t + 6, -g, 0.6); if (t % 38 < 19 && free(q.x, q.z, 0.3, 0.4)) lamp('lamba', q.x, q.z, 0);
  }
  for (const b of d.buildings) if (/^(school|public)$/.test(b.kind) && b.front.length && inPlay(b.p[0]!, b.p[1]!) && !TEKEL_OPEN(b.p[0]!, b.p[1]!) && !inFacility(b.p[0]!, b.p[1]!)) {
    const e = b.front[0]! * 2, n = b.p.length, ax = b.p[e]!, az = b.p[e + 1]!, bx = b.p[(e + 2) % n]!, bz = b.p[(e + 3) % n]!, l = Math.hypot(bx - ax, bz - az) || 1, x = (ax + bx) / 2, z = (az + bz) / 2, nx = (bz - az) / l, nz = -(bx - ax) / l;
    for (const g of [1, -1]) { const px = x + nx * 3.2 * g, pz = z + nz * 3.2 * g; if (wall(px, pz, 1) >= 1 && free(px, pz, 0.3)) { add('bayrak', px, pz, 0.6); put(px, pz, 0.5); break; } }
  }

  // --- oil under parked cars, drips at stops and in the middle of lanes
  const sp: number[] = [], su: number[] = [], blot = (x: number, z: number, r: number, l = 1, yaw = 0) => { const id = Math.floor(R() * 900) * 4, c = Math.cos(yaw), q = Math.sin(yaw), v = (a: number, b: number) => { const px = x + (a * c + b * l * q) * r, pz = z + (-a * q + b * l * c) * r; sp.push(px, s.groundAt(px, pz, s.h(px, pz) + 0.4) + 0.016, pz); su.push(a + id, b); }; v(-1, -1); v(-1, 1); v(1, 1); v(-1, -1); v(1, 1); v(1, -1); };
  for (let i = 0; i < stalls.length; i += 5) if (R() < 0.55) { const yaw = stalls[i + 2]!, e = (R() < 0.75 ? 1 : -1) * stalls[i + 4]! * (0.35 + R() * 0.25); blot(stalls[i]! - Math.sin(yaw) * e + (R() - 0.5) * 0.4, stalls[i + 1]! - Math.cos(yaw) * e + (R() - 0.5) * 0.4, 0.22 + R() * 0.5, 0.8 + R() * 0.6, R() * 6); }
  for (const r of streets) if (r.car && !r.bridge && r.surface !== 'dirt' && s.zoneAt(r.p[0]!, r.p[1]!) > 0) for (let t = R() * 30, L = lineLen(r.p); t < L; t += 14 + R() * 40) { const [x, z, dx, dz] = lineAt(r.p, t), o = (r.oneway || r.w < 5 ? 0 : (R() < 0.5 ? 1 : -1) * r.w * 0.25) + (R() - 0.5) * 0.5; blot(x - dz * o, z + dx * o, 0.12 + R() * 0.3, 1 + R() * 1.6, Math.atan2(-dx, -dz)); }

  // --- lamp light on the ground, seen from above
  const g = s.grid, cell = 2, w = Math.floor(((g.cols - 1) * 5) / cell), h = Math.floor(((g.rows - 1) * 5) / cell), acc = new Float32Array(w * h); // the higher the lamp, the wider and softer its pool: the curled lamps of the çarşı reach 15 m, street lamps 26 m, the tall ones of the avenues 30 m
  for (let i = 0; i < lights.length; i += 3) {
    const tall = lights[i + 1]! - s.groundAt(lights[i]!, lights[i + 2]!, lights[i + 1]!), rad = tall > 9 ? 30 : tall > 7 ? 26 : 15, core = tall > 9 ? 13 : tall > 7 ? 10 : 7, gain = tall > 9 ? 0.6 : tall > 7 ? 0.85 : 1; const cx = (lights[i]! - g.minX) / cell - 0.5, cz = (lights[i + 2]! - g.minZ) / cell - 0.5, k = rad / cell;
    for (let q = Math.max(0, Math.ceil(cz - k)); q <= Math.min(h - 1, cz + k); q++) for (let p = Math.max(0, Math.ceil(cx - k)); p <= Math.min(w - 1, cx + k); p++) { const e = (Math.hypot(p - cx, q - cz) * cell) / rad; if (e < 1) acc[q * w + p]! += (gain * (1 - e * e) ** 2) / (1 + ((e * rad) / core) ** 2) ** 1.5; }
  }
  { const [x0, z0, x1, z1] = FLOOD_BOX; for (let q = Math.max(0, Math.ceil((z0 - g.minZ) / cell)); q < Math.min(h, (z1 - g.minZ) / cell); q++) for (let p = Math.max(0, Math.ceil((x0 - g.minX) / cell)); p < Math.min(w, (x1 - g.minX) / cell); p++) acc[q * w + p]! += flood(g.minX + (p + 0.5) * cell, g.minZ + (q + 0.5) * cell); } // floodlights on the pitch
  const data = new Uint8Array(w * h); for (let i = 0; i < data.length; i++) data[i] = Math.min(255, acc[i]! * 255);
  const lines = new Mesh(); // each stall line in three pieces so that it follows the ground
  for (let i = 0; i < bays.length; i += 4) {
    const ax = bays[i]!, az = bays[i + 1]!, dx = bays[i + 2]! - ax, dz = bays[i + 3]! - az, l = Math.hypot(dx, dz), nx = (-dz / l) * 0.055, nz = (dx / l) * 0.055; let q: [number, number] | null = null;
    for (let k = 0; k <= 3; k++) { const x = ax + (dx * k) / 3, z = az + (dz * k) / 3, v = (g: number) => lines.v(x + nx * g, s.groundAt(x + nx * g, z + nz * g, s.h(x, z) + 0.5) + 0.012, z + nz * g, 0, 1, 0, L.paint), a = v(-1), b = v(1); if (q) { lines.up(q[0], q[1], a); lines.up(q[1], b, a); } q = [a, b]; }
  }
  const items: Layout['items'] = {}; for (const k of KINDS) if (out[k]) items[k] = new Float32Array(out[k]);
  return { items, trees: new Float32Array(trees), lights: new Float32Array(lights), bays: lines.done(), stains: { pos: new Float32Array(sp), uv: new Float32Array(su) }, slots: new Float32Array(slots), gaps: new Float32Array(gaps), lampMap: { data, w, h, minX: g.minX, minZ: g.minZ, cell } };
}
