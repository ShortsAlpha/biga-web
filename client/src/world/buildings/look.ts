// Binanın görünüş kararı: kimlikten türetilir, bütün ayrıntı düzeylerinde aynıdır.
import type { Building } from '@shared/world';
import type { Surf } from './geo';
import type { OuterType } from './prep';
import type { LayerName } from './layers';
import { hex, mixc, Rng, scale, strHash, type RGB } from './rng';

export type Balcony = 'demir' | 'dolu' | 'cam' | 'kapali';
/** Veri ajanının isteğe bağlı alanları (gezi notlarından). */
export type BuildingX = Building & { look?: string; upper?: { edge: number; t0: number; t1: number; floor: number; name: string }[] };
export interface Look {
  kilim: 0 | 1 | 2;      // 0 yok, 1 düşey şerit, 2 kat arası kuşak
  party: Surf;           // sağır yan duvar
  seed: number; wall: RGB; accent: RGB; trim: RGB; wallLayer: LayerName; accentLayer: LayerName;
  win: LayerName; winW: number; sill: number; head: number; bay: number; grille: boolean;
  band: boolean; strip: boolean; balcony: Balcony; rail: number; railCol: RGB; balconyP: number;
  type: OuterType; roofCol: RGB | null; cornice: boolean; joint: boolean; age: number; // age 0 yeni .. 1 yıpranmış
  round: boolean; timber: boolean; gfh: number; fh: number; f: number; h: number; pipe: RGB; ribbon: boolean;
}
/** Duvar rengi. Gezide görülen sıcak karışım: hardal, somon, zeytin, bej, gri; veri elle belirlenmişse ona dokunulmaz. */
const WARM: readonly RGB[] = [[214, 170, 98], [224, 186, 120], [220, 160, 130], [206, 142, 112], [160, 154, 112], [222, 200, 160], [232, 216, 180], [206, 184, 148], [188, 158, 126], [178, 176, 170], [198, 196, 188], [212, 178, 162], [226, 192, 176], [196, 186, 200], [170, 184, 180], [236, 230, 214]];
/** Villa duvarları. Renkli ikizler veride tek tek işaretli; kalanlarda docs/gezi/acikgoz.md payları: beyaz, krem, bej %65, gri %18, hardal %6, pembe %6, açık mavi %3, yeşil %2. */
const VILLA: readonly (readonly RGB[])[] = [[[238, 234, 224], [236, 226, 200], [228, 214, 186], [240, 238, 232]], [[214, 210, 202], [168, 168, 166], [104, 106, 110]], [[216, 182, 92], [222, 186, 104], [226, 190, 180], [196, 128, 104], [168, 192, 208], [170, 190, 156]]];
const villaWall = (r: Rng): RGB => { const q = r.next(); return r.pick(VILLA[q < 0.65 ? 0 : q < 0.83 ? 1 : 2]!); };
function tone(b: BuildingX, r: Rng, keep: boolean): RGB {
  const w = hex(b.wc); if (keep || b.kind === 'mosque' || b.kind === 'industrial' || b.kind === 'shed') return w;
  if (r.next() < (b.zone === 'carsi' ? 0.72 : b.zone === 'merkez' ? 0.55 : 0.35)) return mixc(r.pick(WARM), w, r.range(0, 0.25));
  return scale(mixc(w, [226, 200, 156], 0.22), 0.96);
}
export function makeLook(b: BuildingX, area: number, busy = false, type: OuterType = 'normal', site = 0): Look {
  const seed = strHash(b.id), r = new Rng(type === 'site' ? site : seed); // sitede bütün bloklar aynı karardan çıkar
  const f = Math.max(1, Math.round(b.f)), h = Math.max(2.4, b.h);
  const shops = !!b.shops?.length;
  let gfh = f === 1 ? h : shops ? 3.7 : 3.0, fh = f > 1 ? (h - gfh) / (f - 1) : h;
  if (f > 1 && (fh < 2.5 || fh > 3.6)) { gfh = Math.min(h / f * (shops ? 1.15 : 1), 4.4); fh = (h - gfh) / (f - 1); }
  const said = b.look, base = tone(b, r, !!said), k = r.range(0.94, 1.04);
  let wall: RGB = [base[0] * k, base[1] * k, base[2] * (k + r.range(-0.03, 0.02))]; wall = scale(wall, 1);
  const lum = wall[0] * 0.4 + wall[1] * 0.45 + wall[2] * 0.15;
  // 02, 03, 07, 14 numaralı fotoğraflardaki ikinci renkler: kahve, kiremit, hardal, gri
  const accent = r.pick<RGB>([[150, 98, 76], [128, 96, 80], [178, 122, 70], [120, 122, 126], [206, 196, 180], [168, 82, 62], [88, 92, 98]]);
  // Yaklaşık %55 temiz boyalı, %30 hafif kirli, %15 eski ve lekeli
  const wear = r.next(), old = wear > 0.85, pub = b.kind === 'school' || b.kind === 'public', ind = b.kind === 'industrial' || b.kind === 'shed';
  const timber = !shops && !pub && !ind && b.kind !== 'mosque' && f >= 2 && f <= 3 && area < 170 && (b.look ? b.look === 'timber' : !busy && r.chance(b.zone === 'carsi' ? 0.16 : b.zone === 'merkez' ? 0.05 : 0.01));
  // Kaplama: veri söylüyorsa o, yoksa gezi notlarındaki sıklıkla
  const urban = b.zone !== 'dis' && !ind && !pub && f >= 2, q = r.next(), core = b.zone === 'carsi';
  const clad = said ?? (!urban || timber ? 'plaster' : q < (core ? 0.24 : 0.1) ? 'siding' : q < (core ? 0.35 : 0.16) ? 'mosaic' : q < (core ? 0.41 : 0.2) ? 'panel' : 'plaster');
  const cladLayer: LayerName | null = clad === 'siding' ? 'SIDING' : clad === 'mosaic' ? 'MOSAIC' : clad === 'panel' ? 'PANEL' : clad === 'timber' && !timber ? 'WOOD' : clad === 'glass' ? 'CURTAIN' : clad === 'stone' ? 'ASHLAR' : clad === 'brick' ? 'BRICK' : null;
  if (!said) { if (clad === 'siding') wall = r.pick<RGB>([[232, 218, 184], [150, 146, 104], [128, 92, 68], [222, 206, 168], [206, 196, 176]]); else if (clad === 'mosaic') wall = r.pick<RGB>([[118, 142, 110], [168, 166, 160], [140, 64, 62], [206, 196, 178], [126, 146, 158]]); else if (clad === 'panel') wall = r.pick<RGB>([[232, 232, 228], [196, 198, 200], [214, 208, 198]]); }
  if (clad === 'timber' && !timber && lum > 185 && b.f > 1) wall = [196, 190, 178];
  const pk = r.next(), party: Surf = pk < 0.36 ? { layer: 'BLOCK', col: r.pick<RGB>([[196, 112, 84], [186, 104, 78], [206, 126, 98]]) } : pk < 0.46 ? { layer: 'BRICK', col: r.pick<RGB>([[190, 106, 80], [176, 98, 74], [200, 124, 96]]) } : { layer: 'PLASTER_OLD', col: r.pick<RGB>([[186, 182, 174], [168, 164, 158], [204, 196, 182]]) };
  const win: LayerName = timber ? 'WIN_BROWN' : pub ? 'WIN_PVC2' : r.next() < 0.5 ? 'WIN_PVC' : r.next() < 0.45 ? 'WIN_PVC2' : r.next() < 0.6 ? 'WIN_BROWN' : 'WIN_ANTH';
  const wide = win === 'WIN_PVC2';
  const wh = Math.min(timber ? 1.4 : pub ? 1.75 : 1.5, fh * 0.55), sill = Math.min(0.32, 0.88 / fh);
  const out: Look = {
    seed, wall, accent, f, h, gfh, fh, timber,
    trim: lum > 170 ? mixc(wall, [120, 104, 88], r.range(0.25, 0.6)) : mixc(wall, [250, 246, 238], 0.65),
    kilim: clad === 'kilim' || (!said && urban && !timber && f >= 3 && clad !== 'panel' && r.chance(core ? 0.34 : 0.14)) ? (r.chance(0.5) ? 1 : 2) : 0, party,
    wallLayer: cladLayer ?? (ind || (old && r.chance(0.7)) ? 'PLASTER_OLD' : 'PLASTER'), // boyası eskimiş ev çok, sıvası dökülmüş olan az
    accentLayer: accent[0] > 140 && r.chance(0.55) ? 'BRICK' : 'PLASTER',
    win, winW: timber ? 0.95 : wide ? r.range(1.8, 2.2) : r.range(1.25, 1.65), sill, head: sill + wh / fh,
    bay: timber ? 2.1 : pub ? 3 : r.range(2.9, 3.7), grille: r.chance(0.5),
    type, roofCol: null, cornice: r.chance(0.4), joint: r.chance(0.7), age: old ? r.range(0.6, 1) : wear > 0.55 ? r.range(0.18, 0.4) : r.range(0, 0.1),
    round: r.chance(0.45), band: r.chance(0.5), strip: !old && f >= 3 && r.chance(0.42),
    balcony: r.next() < 0.42 ? 'demir' : r.next() < 0.4 ? 'dolu' : r.next() < 0.1 ? 'cam' : 'kapali',
    rail: r.int(4), railCol: r.pick<RGB>([[40, 40, 42], [225, 226, 226], [96, 98, 100], [70, 44, 30], [168, 172, 174]]),
    balconyP: pub || ind || timber ? 0 : b.kind === 'house' ? 0.35 : f >= 3 ? 0.88 : 0.55,
    pipe: r.pick<RGB>([[224, 224, 220], [120, 78, 54], [150, 152, 152]]), ribbon: pub,
  };
  // Dış mahalle türleri (docs/gezi): ortak görünüş
  if (type === 'villa') Object.assign(out, { wall: villaWall(r), wallLayer: 'PLASTER', accentLayer: r.chance(0.6) ? 'RUBBLE' : 'ASHLAR', accent: r.pick<RGB>([[196, 178, 150], [168, 150, 128], [206, 200, 190]]), strip: true, kilim: 0, balconyP: 1, balcony: r.pick<Balcony>(['demir', 'cam', 'dolu']), round: false, age: r.range(0, 0.35), roofCol: r.chance(0.3) ? [74, 74, 78] : [178, 84, 58], cornice: true, win: r.chance(0.5) ? 'WIN_ANTH' : 'WIN_PVC' });
  else if (type === 'site') Object.assign(out, { seed, wall: r.pick<RGB>([[232, 218, 192], [226, 200, 172], [222, 222, 214], [214, 196, 166], [234, 206, 186]]), wallLayer: 'PLASTER', accentLayer: 'PLASTER', accent: r.pick<RGB>([[178, 96, 78], [150, 118, 92], [196, 142, 84], [128, 136, 142], [120, 140, 112]]), strip: true, band: true, kilim: 0, balconyP: 1, round: false, age: r.range(0.1, 0.5), roofCol: r.pick<RGB>([[204, 116, 98], [196, 104, 86], [210, 128, 108]]), timber: false });
  else if (type === 'merdivenli') Object.assign(out, { wallLayer: 'PLASTER_OLD', kilim: 0, strip: false, age: r.range(0.5, 1), balcony: 'demir', timber: false });
  else if (type === 'atolye') Object.assign(out, { wall: r.pick<RGB>([[196, 188, 172], [178, 174, 166], [206, 194, 168], [168, 170, 168], [204, 178, 150], [150, 160, 166]]), wallLayer: b.h >= 6.2 && r.chance(0.75) ? 'METAL' : r.chance(0.12) ? 'BRICK' : 'PLASTER_OLD', kilim: 0, strip: false, timber: false, age: r.range(0.6, 1) });
  if (said && type === 'villa' && b.roof !== 'flat') out.roofCol = mixc(hex(b.rc), [176, 88, 62], 0.45); // sitelerde çatı rengi uydudan
  if (said) { out.wall = wall; if (cladLayer) out.wallLayer = cladLayer; } // binaya özel veri (tools/overrides.json) tür görünüşünü ezer
  return out;
}
