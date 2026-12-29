import type { Place } from '@shared/world';
import { Frame, flatPoly, type Out, type Surf } from './geo';
import { OPEN, type OpenBuilding } from '../interiors/open';
import { LAYER, MODE, SIZE, type LayerName } from './layers';
import { makeLook, type BuildingX, type Look } from './look';
import type { Prep } from './prep';
import { cellHash, mixc, Rng, scale, type RGB } from './rng';
import { blockLetter, garage, outsideStairs, porch, stains, stairSpot, workshop } from './outer';
import { roof, tris } from './roof';
import { planShop, type ShopSlot } from './shopPlan';
import { decal, shop } from './shops';
import { offsetRing, ringArea } from './skeleton';
import { FONT, putText, upperTr } from './text';

const paint = (col: RGB, ao = 1): Surf => ({ layer: 'WHITE', col, ao });
type Col = 'W' | 'B' | 'S' | 'N';
const HOME = -2; // Building.shops[].place: burada dükkân değil ev var (tools/steps/evler.mjs)

/** photo: fotoğrafla kaplanan kenarlar; orada üretilen cephe çizilmez. */
export function building(o: Out, P: Prep, lod: number, places: Place[], photo?: Set<number>, omit?: Set<number>): void {
  const { b, p, n } = P, L = makeLook(b, Math.abs(ringArea(p)), P.busy, P.type, P.site), rent = { used: false }, open = lod < 2 ? OPEN[b.id] : undefined;
  if (open && L.f > 1) { L.gfh = open.top; L.fh = (L.h - open.top) / (L.f - 1); L.timber = false; } // zemin katı interiors/ çizer
  let g0 = p; // ahşap evde zemin kat geri çekilir, üst kat eli böğründe ile taşar
  if (L.timber && lod < 2) { const q = offsetRing(p, P.blocked.map((x) => (x ? 0 : -0.5))); if (q) g0 = q; }
  const jut = g0 !== p, yG = P.y0 + L.gfh;
  for (let e = 0; e < n; e++) {
    const j = (e + 1) % n, fr = Frame.edge(p[e * 2]!, p[e * 2 + 1]!, p[j * 2]!, p[j * 2 + 1]!);
    if (fr.len < 0.05 || omit?.has(e)) continue;
    const ga = P.ground[e]!, gb = P.ground[j]!;
    if (photo?.has(e)) { skirt(o, fr, 0, fr.len, ga, gb, P.y0 + L.h, { layer: 'PLASTER', col: L.wall }, lod); continue; }
    edge(o, P, L, e, fr, jut ? Frame.edge(g0[e * 2]!, g0[e * 2 + 1]!, g0[j * 2]!, g0[j * 2 + 1]!) : fr, ga, gb, lod, places, rent, open);
  }
  if (P.type === 'merdivenli') outsideStairs(o, P, L, lod);
  if (jut) { const t = tris(p); flatPoly(o.solid, t.pts, t.t, yG, { layer: 'WOOD', col: [92, 66, 48], ao: 0.5 }, false); }
  roof(o, P, L, lod);
}

/** Ayrıntılı bölgede sokağa bakan ama verisi olmayan kenar: adsız dükkân yerleri. */
function ownSlots(P: Prep, L: Look, e: number, W: number): { edge: number; t0: number; t1: number; place: number }[] {
  const b = P.b; if (b.zone !== 'carsi' || b.homes?.includes(e) || !P.street[e] || P.blocked[e] || W < 1.35 || L.timber || !(b.kind === 'apt' || b.kind === 'shop' || (b.kind === 'house' && b.shops?.length))) return [];
  if (W < 3.2) { // pahlı köşe: tabela köşeyi döner, yandaki dükkân sürer
    const near = b.shops?.filter((s) => s.place >= 0 && (s.edge === (e + 1) % P.n || s.edge === (e + P.n - 1) % P.n)); if (!near?.length) return [];
    const s = near.find((q) => q.edge === (e + 1) % P.n) ?? near[near.length - 1]!; return [{ edge: e, t0: 0, t1: 1, place: s.place }];
  }
  if (!b.shops?.length && cellHash(e, 91, L.seed & 0xffff) > 0.45) return [];
  const n = Math.max(1, Math.round(W / 5)), m = Math.min(0.8, W * 0.1) / W, w = (1 - 2 * m) / n; return Array.from({ length: n }, (_, i) => ({ edge: e, t0: m + i * w, t1: m + (i + 1) * w, place: -1 }));
}
/** Araziye uyan duvar parçası; dipte kir ve gölge. */
export function skirt(o: Out, fr: Frame, u0: number, u1: number, ga: number, gb: number, top: number, s: Surf, lod: number, plinth?: RGB): void {
  const G = (u: number) => ga + ((gb - ga) * u) / (fr.len || 1), g = o.solid, k = 1 / (SIZE[s.layer] ?? 1), P = fr.p.bind(fr), y0 = G(u0), y1 = G(u1);
  if (Math.min(y0, y1) - 0.5 > top) return;
  const q = (a0: number, a1: number, b0: number, b1: number, ss: Surf, d: number, ao0: number, ao1: number) => { if (b0 - a0 < 1e-3 && b1 - a1 < 1e-3) return; g.quad(P(u0, a0, d), P(u1, a1, d), P(u1, Math.max(a1, b1), d), P(u0, Math.max(a0, b0), d), ss, [u0 * k, a0 * k, u1 * k, a1 * k, u1 * k, b1 * k, u0 * k, b0 * k], [ao0, ao0, ao1, ao1]); };
  if (lod === 2) { q(Math.min(y0, y1) - 0.5, Math.min(y0, y1) - 0.5, top, top, s, 0, 0.9, 1); return; }
  const h = plinth ? 0.55 : 0.9;
  q(y0 - 0.5, y1 - 0.5, Math.min(top, y0 + h), Math.min(top, y1 + h), plinth ? { ...s, col: plinth } : s, plinth ? 0.02 : 0, 0.5, plinth ? 0.85 : 0.97);
  q(Math.min(top, y0 + h), Math.min(top, y1 + h), top, top, s, 0, plinth ? 0.9 : 0.97, 1);
}

function columns(P: Prep, L: Look, e: number, nb: number, r: Rng): Col[] {
  const front = P.b.front.includes(e) || P.street[e]!, clear = P.clear[e]!, c: Col[] = [];
  if (clear < 2.2) { // dar aralık: yalnız caddeye açılan uçta pencere
    for (let i = 0; i < nb; i++) c.push(r.chance(0.45) ? 'S' : 'N');
    if (nb && clear >= 1 && P.street[(e + P.n - 1) % P.n]) c[0] = 'W'; if (nb && clear >= 1 && P.street[(e + 1) % P.n]) c[nb - 1] = 'W';
    return c;
  }
  if (P.b.kind === 'industrial' || P.b.kind === 'shed') { for (let i = 0; i < nb; i++) c.push(r.chance(0.5) ? 'S' : 'N'); return c; }
  for (let i = 0; i < nb; i++) c.push(front || L.ribbon ? 'W' : r.chance(0.62) ? 'W' : r.chance(0.4) ? 'S' : 'N');
  if (clear >= 3.4 && L.bay >= 2.4 && r.next() < (front ? L.balconyP : L.balconyP * 0.4)) {
    if (nb === 1) { if (r.chance(0.6)) c[0] = 'B'; }
    else if (nb === 2) c[r.int(2)] = 'B';
    else { const k = r.int(4); if (k === 0) c[0] = c[nb - 1] = 'B'; else if (k === 1) c[nb >> 1] = 'B'; else if (k === 2) for (let i = 1; i < nb; i += 2) c[i] = 'B'; else c[r.int(nb)] = 'B'; }
  }
  return c;
}

/** Sıvasız yan duvar: delikli tuğla dolgunun arasında betonarme kolon ve kirişler. */
function frame(o: Out, fr: Frame, W: number, ga: number, gb: number, yT: number, L: Look, y0: number): void {
  const s: Surf = { layer: 'RAW', col: [176, 172, 164] }, g = o.solid, n = Math.max(1, Math.round(W / 4)), low = Math.min(ga, gb) - 0.4; for (let i = 0; i <= n; i++) { const u = Math.max(0, Math.min(W - 0.36, (i * W) / n - 0.18)); fr.rect(g, u, u + 0.36, low, yT, 0.012, s); }
  for (let f = 0; f <= L.f; f++) { const y = f === 0 ? y0 - 0.1 : y0 + L.gfh + (f - 1) * L.fh; if (y < yT + 0.1) fr.rect(g, 0, W, Math.min(y, yT) - 0.38, Math.min(y, yT), 0.016, s); }
}
function edge(o: Out, P: Prep, L: Look, e: number, fr: Frame, gf: Frame, ga: number, gb: number, lod: number, places: Place[], rent: { used: boolean }, open?: OpenBuilding): void {
  const { b } = P, g = o.solid, W = fr.len, rw = new Rng(L.seed ^ (e * 5471 + 99)), // rw: yıpranma; cephe sırasını bozmaz
    y0 = P.y0, yG = y0 + L.gfh, yT = y0 + L.h, r = new Rng(L.seed + e * 7717), seed = (L.seed + e * 37) & 255;
  const up: Surf = L.timber ? { layer: 'WOOD', col: [112, 82, 62] } : { layer: L.wallLayer, col: L.wall };
  const low: Surf = L.timber ? { layer: 'PLASTER_OLD', col: mixc(L.wall, [226, 176, 104], 0.6) } : up;
  if (P.blocked[e]) { skirt(o, fr, 0, W, ga, gb, yT, { ...L.party, ao: 0.95 }, lod === 1 ? 2 : lod); if (L.party.layer === 'BLOCK' && lod < 2 && W > 2) frame(o, fr, W, ga, gb, yT, L, P.y0); if (lod === 0) { stains(o, fr, W, ga, gb, yT, Math.max(0.5, L.age), rw); if (L.party.layer === 'BLOCK') { for (let k = 0; k < W / 3; k++) { const u = rw.range(0, W - 0.8), y = Math.max(ga, gb) + rw.range(0.5, Math.max(1, L.h - 2)); decal(o, fr, u, u + rw.range(0.5, 1.6), y, y + rw.range(0.4, 1.1), 0.008, 'DECAL', 1, [255, 252, 244], 0.5); } if (rw.chance(0.05) && W > 6) { fr.box(g, W * 0.3, W * 0.3 + 2.6, P.y0 + 4, P.y0 + 5.5, 0.03, 0.05, paint([240, 239, 234]), 'lrtu'); putText(o.text, fr, 'SATILIK', W * 0.3 + 1.3, P.y0 + 4.5, 0.42, 2.3, 0.06, { font: FONT.kalin, col: [196, 24, 30] }); } } else patches(o, fr, W, Math.max(ga, gb) + 0.6, yT - 0.4, Math.max(0.6, L.age), L, rw); } return; }
  const own = open?.ground.includes(e) ?? false; if (open?.bare.includes(e)) { if (!own) skirt(o, fr, 0, W, ga, gb, yG, up, lod); fr.rect(g, 0, W, yG, yT, 0, up); return; }
  if (L.type === 'atolye') { workshop(o, P, L, e, fr, ga, gb, lod, places, (u0, u1, y0, y1, s) => { if (y0 === null) skirt(o, fr, u0, u1, ga, gb, y1, s, lod, scale(L.wall, 0.6)); else fr.rect(g, u0, u1, y0, y1, 0, s); }); return; }
  const nb = W < (P.street[e] ? 1.35 : 1.7) ? 0 : Math.max(1, Math.round(W / L.bay)), bay = nb ? W / nb : W, cols = columns(P, L, e, nb, r);
  const st = P.type === 'merdivenli' && nb > 0 ? stairSpot(P, L) : null; if (st?.e === e) for (let c = 0; c < nb; c++) if ((c + 1) * bay > 0.3 + st.n * 0.27 - 0.4 && c * bay < 0.3 + st.len + 0.3) cols[c] = 'N'; // sahanlık kapısının yeri boş kalır
  const isFront = b.front.includes(e) || P.street[e]!, bays = (b.shops?.some((s) => s.edge === e) ? b.shops.filter((s) => s.edge === e) : ownSlots(P, L, e, W)).map((s) => ({ ...s, u0: Math.max(0, s.t0) * W, u1: Math.min(1, s.t1) * W })).filter((s) => s.u1 - s.u0 > 0.9).sort((x, y) => x.u0 - y.u0),
    flats = bays.filter((s) => s.place === HOME), slots = flats.length ? bays.filter((s) => s.place !== HOME) : bays, home = flats.length > 0 || !!b.homes?.includes(e); // evin zemin katı: pencere ve kapı, dükkân yok
  const rows = L.f - 1, hw = Math.min(W < 2.4 ? 0.6 : 0.86, L.winW / bay);

  // --- Zemin kat ---
  if (own) { /* cephe, cam, tabela interiors/ içinde */ } else if (slots.length) {
    let u = 0; const inn = L.f >= 2 && lod < 2 && !open?.flush.includes(e) ? -0.42 : 0;
    const gap = (a: number, c: number) => {
      if (c - a < 0.02) return; if (c - a > 1.25 && flats.some((s) => Math.min(s.u1, c) - Math.max(s.u0, a) > 0.9)) { flatWall(o, P, L, e, fr, a, c, ga, gb, up, lod, r, seed); return; } skirt(o, fr, a, c, ga, gb, yG, up, lod, c - a > 1 ? scale(L.accent, 0.8) : undefined);
      if (c - a > 1.25 && lod < 2) { const m = (a + c) / 2, yb = groundAt(m); door(o, fr, m, yb, r, lod, P.room[e]!); }
    };
    const groundAt = (x: number) => ga + ((gb - ga) * x) / W;
    for (const s of slots) {
      if (s.u0 < u - 0.01) continue; const m = 0.09; gap(u, s.u0 + m);
      const a = s.u0 + m, c = s.u1 - m, yb = Math.max(groundAt(a), groundAt(c)) + 0.03, pl = s.place >= 0 ? places[s.place] : undefined, plan = planShop(b.id, s, W, pl, P.clear[e]!, P.room[e]!), main = mainSlot(P, s); if (main) plan.spec = planShop(b.id, main, edgeLen(P, main.edge), pl, 9).spec; // köşeyi dönen parça asıl tabelanın rengini alır
      if (yG - yb < 2.35) skirt(o, fr, a, c, ga, gb, yG, up, lod);
      else if (lod === 2) { const sp = plan.spec; skirt(o, fr, a, c, ga, gb, yb + 0.1, up, 2); fr.rect(g, a, c, yb + 0.1, yb + 2.7, 0, { layer: 'WHITE', col: sp ? [70, 72, 74] : [150, 150, 148] }); fr.rect(g, a, c, yb + 2.7, yb + 3.5, 0, { layer: 'WHITE', col: sp ? sp.bg : [180, 176, 168], mode: MODE.SIGN, lit: sp ? 0.3 : 0 }); if (yG > yb + 3.5) fr.rect(g, a, c, yb + 3.5, yG, 0, up); }
      else shop(o, { fr, plan, yb, yt: yG, d: inn, lod, rent, room: cols.some((t, k) => t === 'B' && (k + 1) * bay > a && k * bay < c) ? 0 : yT - yG /* balkon varsa çıkma tabela yok */, wall: up, clear: P.clear[e]!, road: P.room[e]!, mute: pl?.name === 'MAĞAZA' /* veride adı yok */ || repeated(P, s) });
      u = c;
    }
    gap(u, W);
  } else {
    const gw = gf.len, gbay = nb ? gw / nb : gw; let doorCol = -1;
    if (isFront && b.front[0] === e && nb > 0 && b.kind !== 'shed') doorCol = nb === 1 ? 0 : r.int(nb);
    const lift = home ? Math.max(0, Math.min(0.35, L.gfh - 3.3)) : 0, sill = 0.95 + lift, head = Math.min(L.gfh - 0.45, 2.35 + lift), wideDoor = b.kind === 'industrial' && isFront, car = L.type === 'villa' && doorCol >= 0 && nb >= 3 && gbay > 2.7 ? (doorCol + (doorCol > 0 ? nb - 1 : 1)) % nb : -1;
    if (nb === 0 || lod === 2 || head - sill < 0.5) skirt(o, gf, 0, gw, ga, gb, yG, low, lod, lod < 2 && !L.timber ? scale(L.accent, 0.85) : undefined);
    if (lod === 2 && nb > 0 && head - sill >= 0.5 && P.clear[e]! > 2.2 && y0 + sill > Math.max(ga, gb)) facadeQuad(o, gf, 0, gw, 0, nb, y0, yG, 1, low, hw, sill / L.gfh, head / L.gfh, L.win, seed + 50, 0.02);
    for (let c = 0; lod < 2 && c < nb && head - sill >= 0.5; c++) {
      const u0 = c * gbay, u1 = u0 + gbay, m = (u0 + u1) / 2, gm = ga + ((gb - ga) * m) / gw, t = cols[c]!, hi = Math.max(ga + ((gb - ga) * u0) / gw, ga + ((gb - ga) * u1) / gw);
      const isDoor = c === doorCol, wide = wideDoor && c % 2 === 0, win = c !== car && !isDoor && !wide && t !== 'N' && y0 + sill > hi + 0.25;
      const w = t === 'S' ? 0.3 : Math.min(L.winW, gbay * 0.8) / 2, ws = t === 'S' ? 1.55 : sill;
      if (!win) { skirt(o, gf, u0, u1, ga, gb, yG, low, lod, scale(L.accent, 0.85)); if (c === car) garage(o, gf, m, gm, yG, lod, L); else if (isDoor && L.type === 'villa' && P.clear[e]! > 3 && P.room[e]! > 1.3) { porch(o, gf, m, gm, yG, L, lod, Math.min(1.7, P.room[e]! - 0.2)); door(o, gf, m, gm, r, lod, P.room[e]!); } else if (isDoor && nb > 1) door(o, gf, nb === 1 ? u0 + 0.8 : m, gm, r, lod, P.room[e]!); else if (isDoor) door(o, gf, u0 + Math.min(0.9, gbay / 2), gm, r, lod, P.room[e]!); else if (wide) gf.rect(g, u0 + 0.35, u1 - 0.35, gm + 0.02, Math.min(yG - 0.4, gm + 3.6), 0.03, { layer: 'SHUTTER', col: [120, 142, 160] }); continue; }
      skirt(o, gf, u0, u1, ga, gb, y0 + ws, low, lod, scale(L.accent, 0.85)); gf.rect(g, u0, m - w, y0 + ws, y0 + head, 0, low); gf.rect(g, m + w, u1, y0 + ws, y0 + head, 0, low); gf.rect(g, u0, u1, y0 + head, yG, 0, low);
      windowAt(o, gf, m - w, m + w, y0 + ws, y0 + head, L.win, c, 50, seed, lod, L);
      if (L.grille && lod === 0) gf.pic(o.cut, m - w, m + w, y0 + ws, y0 + head, 0.05, { layer: 'GRILLE', mode: MODE.SUBREP, variant: 3, col: [56, 54, 52] });
    }
  }
  if (rows <= 0 && own) return;
  if (rows <= 0) { if (lod === 0) pipe(o, fr, L, W, ga, yT, r); return; }

  // --- Üst katlar ---
  const signs = lod < 2 ? upperSigns(o, P, L, e, fr, W, lod) : [];
  const free = (u0: number, u1: number, f: number) => !signs.some((s) => s.floor === f + 1 && u1 > s.u0 && u0 < s.u1);
  const fh = L.fh;
  if (nb === 0) { fr.rect(g, 0, W, yG, yT, 0, up); return; }
  if (lod === 2) { // tek dörtgen
    const live = cols.filter((c) => c !== 'N').length;
    if (live < nb * 0.4) fr.rect(g, 0, W, yG, yT, 0, up); else facadeQuad(o, fr, 0, W, 0, nb, yG, yT, rows, up, hw, L.sill, L.head, L.win, seed);
    return;
  }
  for (let c = 0; c < nb; c++) {
    const u0 = c * bay, u1 = u0 + bay, m = (u0 + u1) / 2, t = cols[c]!, wall = (L.strip && t === 'B') || (L.strip && !cols.includes('B') && c === 0 && nb > 2) ? { layer: L.accentLayer, col: L.accent } as Surf : up;
    if (t === 'N') { fr.rect(g, u0, u1, yG, yT, 0, wall); continue; }
    const layer: LayerName = t === 'B' ? 'WIN_TALL' : L.win, w = t === 'S' ? 0.28 : t === 'B' ? Math.min(1.7, bay * 0.6) / 2 : (hw * bay) / 2, sill = t === 'S' ? L.head - 0.6 / fh : t === 'B' ? 0.02 : L.sill, head = t === 'B' ? 0.02 + 2.2 / fh : L.head;
    if (lod === 1) facadeQuad(o, fr, u0, u1, c, c + 1, yG, yT, rows, wall, (w * 2) / bay, sill, head, layer, seed);
    else {
      fr.rect(g, u0, m - w, yG, yT, 0, wall); fr.rect(g, m + w, u1, yG, yT, 0, wall);
      for (let f = 0; f <= rows; f++) { const a = f === 0 ? yG : yG + (f - 1 + head) * fh, z = f === rows ? yT : yG + (f + sill) * fh; fr.rect(g, m - w, m + w, a, z, 0, wall); }
      for (let f = 0; f < rows; f++) windowAt(o, fr, m - w, m + w, yG + (f + sill) * fh, yG + (f + head) * fh, layer, c, f, seed, 0, L, t === 'B');
      const ac = b.kind === 'apt' || b.kind === 'shop' || L.f >= 3 ? (b.zone === 'carsi' ? 0.3 : 0.18) : 0.08;
      if (t !== 'B' && L.age > 0.15) for (let f = 0; f < rows; f++) if (rw.chance(L.age)) decal(o, fr, m - w - 0.08, m + w + 0.08, yG + (f + sill) * fh - (f || !slots.length ? fh * (1 - head + sill) * 0.85 : 0.4), yG + (f + sill) * fh - 0.06, 0.008, 'DECAL', 0, [96, 88, 76], 0.25 + L.age * 0.5);
      if (L.age > 0.45 && c > 0) patches(o, fr, bay - w * 2 - 0.25, yG + 0.2, yT - 0.3, L.age * 0.7, L, rw, u0 - (bay - w * 2 - 0.25) / 2);
      if (t === 'W') for (let f = 0; f < rows; f++) if (r.chance(f === 0 && slots.length ? 0.72 : ac)) { const y = yG + (f + sill) * fh - 0.7, x = r.chance(0.5) ? m - 0.42 : Math.min(u1 - 0.9, m + w + 0.08); if (free(x, x + 0.84, f)) { aircon(o, fr, x, y); if (y - 1 > Math.max(ga, gb)) decal(o, fr, x + 0.12, x + 0.62, y - (f || !slots.length ? 0.75 : 0.3), y, 0.012, 'DECAL', rw.chance(0.3) ? 3 : 0, [86, 80, 70], 0.75); } }
    }
    if (t === 'B') for (let f = 0; f < rows; f++) if (free(u0, u1, f)) balcony(o, fr, u0 + 0.12, u1 - 0.12, yG + f * fh, fh, Math.min(1.15, P.clear[e]! * 0.27), L, wall, lod, r, seed + f + c * 5, f === rows - 1);
  }
  if (L.kilim === 1 && isFront) for (const c of nb > 2 ? [1, nb - 1] : [0, nb]) { const u = Math.max(0.3, Math.min(W - 0.3, c * bay)); fr.box(g, u - 0.275, u + 0.275, yG + 0.1, yT - 0.05, 0, 0.03, { layer: 'KILIM', col: [255, 255, 255] }, 'tu'); }
  if (L.kilim === 2) for (let f = 1; f < rows; f++) fr.box(g, 0, W, yG + f * fh - 0.24, yG + f * fh + 0.16, 0, 0.03, { layer: 'KILIM', col: [255, 255, 255] }, 'lrtu');
  if (lod === 0 && !own) {
    stains(o, fr, W, ga, gb, yT, L.age, rw);
    if (L.cornice && isFront) { fr.box(g, 0, W, yT - 0.34, yT - 0.24, 0, 0.09, { layer: 'PLASTER', col: L.trim }, 'lr'); fr.box(g, 0, W, yT - 0.24, yT - 0.12, 0, 0.17, { layer: 'PLASTER', col: L.trim }, 'lr'); }
    if (L.joint && isFront) for (const [u, k] of [[0, e ? e - 1 : P.n - 1], [W - 0.03, (e + 1) % P.n]] as const) if (P.blocked[k]) fr.rect(g, u, u + 0.03, yG, yT, 0.004, paint([48, 46, 44])); // bitişik nizam derzi
    if (isFront && b.front[0] === e && L.f >= 3 && b.kind === 'apt' && !slots.length && nb > 1) meters(o, fr, W * 0.5 + 0.9, Math.max(ga, gb), yT, W, rw);
    if (L.type === 'site' && !isFront && W > 6 && cols.filter((c) => c === 'N').length * 2 >= nb) blockLetter(o, P, fr, yT);
    if (L.band && !L.kilim) for (let f = 0; f < rows; f++) fr.box(g, 0, W, yG + f * fh - 0.09, yG + f * fh + 0.09, 0, 0.05, { layer: 'PLASTER', col: L.trim }, 'lr');
    else fr.box(g, 0, W, yG - 0.08, yG + 0.06, 0, 0.03, { layer: 'PLASTER', col: scale(L.wall, 0.86) }, 'lr');
    pipe(o, fr, L, W, ga, yT, r); if (isFront && W > 4 && b.zone !== 'dis' && r.chance(b.zone === 'carsi' ? 0.75 : 0.35)) cables(o, fr, W, yG, fh, rows, r);
    if (L.timber && isFront) for (let u = 0.3; u < W; u += 2.1) { const q = (d: number, y: number) => fr.p(u, y, d), q2 = (d: number, y: number) => fr.p(u + 0.14, y, d), s: Surf = { layer: 'WOOD', col: [74, 52, 38] }; g.quad(q(-0.5, yG - 0.55), q2(-0.5, yG - 0.55), q2(0, yG), q(0, yG), s); g.quad(q(-0.5, yG - 0.55), q(0, yG), q(-0.5, yG), q(-0.5, yG), s); g.quad(q2(0, yG), q2(-0.5, yG - 0.55), q2(-0.5, yG), q2(-0.5, yG), s); }
  }
}
/** Aynı yüzde dükkânın yanında kalan ev parçası: ortada kapı, iki yanında pencereler. */
function flatWall(o: Out, P: Prep, L: Look, e: number, fr: Frame, a: number, c: number, ga: number, gb: number, wall: Surf, lod: number, r: Rng, seed: number): void {
  const yG = P.y0 + L.gfh, g = o.solid, G = (u: number) => ga + ((gb - ga) * u) / fr.len, band = scale(L.accent, 0.85), n = Math.max(1, Math.round((c - a) / 3.1)), w = (c - a) / n, sill = P.y0 + 1.25, head = Math.min(yG - 0.45, P.y0 + 2.65), at = n >> 1, hw = Math.min(L.winW, w * 0.8) / 2;
  if (lod === 2) { skirt(o, fr, a, c, ga, gb, yG, wall, lod); if (head - sill >= 0.5 && P.clear[e]! > 2.2 && sill > Math.max(ga, gb)) facadeQuad(o, fr, a, c, 0, n, P.y0, yG, 1, wall, hw / w, 1.25 / L.gfh, (head - P.y0) / L.gfh, L.win, seed + 50, 0.02); return; }
  for (let k = 0; k < n; k++) {
    const u0 = a + k * w, u1 = u0 + w, m = (u0 + u1) / 2;
    if (k === at || P.clear[e]! < 2.2 || head - sill < 0.5 || sill < Math.max(G(u0), G(u1)) + 0.25) { skirt(o, fr, u0, u1, ga, gb, yG, wall, lod, band); if (k === at) door(o, fr, m, G(m), r, lod, P.room[e]!); continue; }
    skirt(o, fr, u0, u1, ga, gb, sill, wall, lod, band); fr.rect(g, u0, m - hw, sill, head, 0, wall); fr.rect(g, m + hw, u1, sill, head, 0, wall); fr.rect(g, u0, u1, head, yG, 0, wall); windowAt(o, fr, m - hw, m + hw, sill, head, L.win, k, 50, seed, lod, L);
    if (L.grille && lod === 0) fr.pic(o.cut, m - hw, m + hw, sill, head, 0.05, { layer: 'GRILLE', mode: MODE.SUBREP, variant: 3, col: [56, 54, 52] });
  }
}
const UPPER = ['KUAFÖR SALONU', 'DİŞ HEKİMİ', 'AVUKATLIK BÜROSU', 'SİGORTA', 'EMLAK', 'GÜZELLİK SALONU', 'MALİ MÜŞAVİR'];
/** Birinci kat ve üstü tabelalar: veride ad varsa o, yoksa çarşıda seyrek olarak yalnız meslek adı. */
function upperSigns(o: Out, P: Prep, L: Look, e: number, fr: Frame, W: number, lod: number): { floor: number; u0: number; u1: number }[] {
  const b = P.b as BuildingX, r = new Rng(L.seed ^ (e * 977 + 5)), out: { floor: number; u0: number; u1: number }[] = []; if (W < 3) return out;
  let list = (b.upper ?? []).filter((s) => s.edge === e && s.floor >= 1 && s.floor < L.f).map((s) => ({ floor: s.floor, a: s.t0 * W, c: s.t1 * W, name: s.name }));
  if (!b.upper && b.zone === 'carsi' && b.shops?.some((s) => s.edge === e && s.place !== HOME) && L.f >= 3 && r.chance(0.26)) { const w = Math.min(4, W * 0.7), a = r.range(0.2, W - w - 0.2); list = [{ floor: 1, a, c: a + w, name: r.pick(UPPER) }]; }
  for (const s of list) {
    const y = P.y0 + L.gfh + (s.floor - 1) * L.fh + 0.06, h = 0.62, c = Math.max(1.8, Math.min(4.6, s.c - s.a - 0.2)), m = (s.a + s.c) / 2, u0 = Math.max(0.05, m - c / 2), u1 = Math.min(W - 0.05, m + c / 2);
    const [bg, fg] = r.pick<[RGB, RGB]>([[[250, 250, 248], [30, 60, 130]], [[190, 24, 30], [255, 255, 255]], [[34, 36, 40], [240, 240, 236]], [[250, 214, 40], [30, 30, 32]], [[36, 84, 150], [255, 255, 255]], [[240, 232, 240], [130, 40, 90]]]);
    fr.box(o.solid, u0, u1, y, y + h, 0, 0.12, { layer: 'WHITE', mode: MODE.SIGN, col: bg, lit: 0.1 + r.next() * 0.8 }, lod ? 'u' : ''); putText(o.text, fr, upperTr(s.name), (u0 + u1) / 2, y + 0.2, 0.26, (u1 - u0) * 0.9, 0.135, { font: r.pick([FONT.duz, FONT.kalin, FONT.dar]), col: fg, lit: 0.1 + r.next() * 0.8 });
    out.push({ floor: s.floor, u0, u1 });
  }
  return out;
}
/** Sıva yaması ve dökülme; pencere boşluğuna gelmemesi için yalnız dolu duvar parçasına çağrılır. */
function patches(o: Out, fr: Frame, W: number, y0: number, y1: number, age: number, L: Look, r: Rng, u0 = 0): void {
  if (W < 0.7 || y1 - y0 < 0.8) return; const n = Math.round(age * (0.4 + (W * (y1 - y0)) / 26)); for (let i = 0; i < n; i++) { const peel = r.chance(0.55 * age), w = Math.min(W * 0.95, r.range(0.6, 2.1)), h = Math.min(y1 - y0, w * r.range(0.6, 1.2)), u = u0 + r.range(0, Math.max(0.01, W - w)), y = r.range(y0, Math.max(y0 + 0.01, y1 - h)); decal(o, fr, u, u + w, y, y + h, 0.006, 'DECAL', peel ? 2 : 1, peel ? [255, 255, 255] : scale(mixc(L.wall, [186, 182, 174], 0.55), 1.5), peel ? 1 : 0.55); if (r.chance(0.3)) decal(o, fr, u, u + w, y, y + h * 1.3, 0.007, 'DECAL2', 2, [90, 84, 76], 0.7); }
}
const edgeLen = (P: Prep, e: number): number => { const j = (e + 1) % P.n; return Math.hypot(P.p[j * 2]! - P.p[e * 2]!, P.p[j * 2 + 1]! - P.p[e * 2 + 1]!); };
/** Aynı dükkânın en geniş parçası; bu parça zaten oysa null. */
function mainSlot(P: Prep, s: ShopSlot): ShopSlot | null {
  if (s.place < 0) return null; let best: ShopSlot = s, bw = (s.t1 - s.t0) * edgeLen(P, s.edge) + 0.02; for (const q of P.b.shops ?? []) if (q.place === s.place) { const w = (q.t1 - q.t0) * edgeLen(P, q.edge); if (w > bw) { bw = w; best = q; } } return best === s ? null : best;
}
/** Aynı dükkân aynı yüzde iki göze yayılıyorsa ad yalnız en geniş gözde yazar; sokak köşesinde iki yüz de tabelalıdır. */
function repeated(P: Prep, s: ShopSlot): boolean {
  if (s.place < 0) return false; const dir = (e: number) => { const j = (e + 1) % P.n, x = P.p[j * 2]! - P.p[e * 2]!, z = P.p[j * 2 + 1]! - P.p[e * 2 + 1]!; return [x, z, Math.hypot(x, z) || 1] as const; }, a = dir(s.edge), w = (s.t1 - s.t0) * a[2], key = (q: ShopSlot) => q.edge + q.t0;
  return !!P.b.shops?.some((q) => { if (q.place !== s.place || (q.edge === s.edge && q.t0 === s.t0)) return false; const c = dir(q.edge), v = (q.t1 - q.t0) * c[2]; return (a[0] * c[0] + a[1] * c[1]) / (a[2] * c[2]) > 0.6 && (v > w + 0.01 || (Math.abs(v - w) <= 0.01 && key(q) < key(s))); });
}
/** Sayaç dolabı, doğalgaz kutusu ve sarı boru. */
function meters(o: Out, fr: Frame, u: number, y: number, yT: number, W: number, r: Rng): void {
  const g = o.solid; if (u + 0.6 < W) { fr.box(g, u, u + 0.46, y + 0.9, y + 1.5, 0, 0.16, paint([190, 188, 180])); fr.pic(g, u, u + 0.46, y + 0.9, y + 1.5, 0.162, { layer: 'PROPS', mode: MODE.SUB, variant: 3 }); }
  if (!r.chance(0.6)) return; const v = Math.min(W - 0.5, u + 0.7), yel: RGB = [226, 184, 40]; fr.box(g, v, v + 0.34, y + 0.45, y + 0.9, 0, 0.2, paint([222, 214, 190])); fr.box(g, v + 0.15, v + 0.18, y + 0.9, yT - 0.6, 0.03, 0.06, paint(yel), 'tu'); fr.box(g, v + 0.15, v + 0.18, y, y + 0.45, 0.03, 0.06, paint(yel), 'tu'); for (let k = y + 3; k < yT - 1; k += 3) fr.box(g, v + 0.12, v + 0.21, k, k + 0.05, 0, 0.07, paint([120, 118, 112]));
}
function facadeQuad(o: Out, fr: Frame, u0: number, u1: number, c0: number, c1: number, y0: number, y1: number, rows: number, wall: Surf, hw: number, sill: number, head: number, layer: LayerName, seed: number, d = 0): void {
  o.solid.quad(fr.p(u0, y0, d), fr.p(u1, y0, d), fr.p(u1, y1, d), fr.p(u0, y1, d), { ...wall, mode: MODE.FACADE, variant: seed & 255, fac: [hw, sill, head, LAYER[layer] / 255] }, [c0, 0, c1, 0, c1, rows, c0, rows]);
}
function windowAt(o: Out, fr: Frame, u0: number, u1: number, y0: number, y1: number, layer: LayerName, c: number, f: number, seed: number, lod: number, L: Look, tall = false): void {
  const g = o.solid, s: Surf = { layer, mode: MODE.SUB, variant: Math.floor(cellHash(c, f, seed) * 3.999), lit: Math.max(0.004, cellHash(c + 17, f + 5, seed)) };
  if (lod > 0) { fr.pic(g, u0, u1, y0, y1, 0, s); return; }
  const d = -0.13, P = fr.p.bind(fr), rv: Surf = { layer: 'PLASTER', col: scale(L.wall, 0.95), ao: 0.72 };
  fr.pic(g, u0, u1, y0, y1, d, s);
  g.quad(P(u0, y0, 0), P(u0, y0, d), P(u0, y1, d), P(u0, y1, 0), rv); g.quad(P(u1, y0, d), P(u1, y0, 0), P(u1, y1, 0), P(u1, y1, d), rv);
  g.quad(P(u0, y1, d), P(u1, y1, d), P(u1, y1, 0), P(u0, y1, 0), { ...rv, ao: 0.5 });
  if (!tall) fr.box(g, u0 - 0.07, u1 + 0.07, y0 - 0.06, y0, d, 0.07, { layer: 'MARBLE', col: [214, 210, 202] }, 'u'); else g.quad(P(u0, y0, 0), P(u1, y0, 0), P(u1, y0, d), P(u0, y0, d), rv);
}
function door(o: Out, fr: Frame, m: number, y: number, r: Rng, lod: number, room = 9): void {
  const g = o.solid, w = 0.62; fr.pic(g, m - w, m + w, y + 0.12, y + 2.3, 0.03, { layer: 'DOOR', mode: MODE.SUB, variant: r.int(4), lit: 0.004 + r.next() * 0.9 });
  if (lod > 0) return;
  fr.box(g, m - w - 0.2, m + w + 0.2, y - 0.3, y + 0.12, 0, Math.max(0.06, Math.min(0.42, room - 0.05)), { layer: 'MARBLE', col: [176, 172, 164] });
  fr.box(g, m - w - 0.08, m - w, y + 0.12, y + 2.38, 0, 0.07, paint([120, 112, 104]), 'u'); fr.box(g, m + w, m + w + 0.08, y + 0.12, y + 2.38, 0, 0.07, paint([120, 112, 104]), 'u'); fr.box(g, m - w - 0.08, m + w + 0.08, y + 2.3, y + 2.38, 0, 0.07, paint([120, 112, 104]));
  fr.box(g, m - w - 0.25, m + w + 0.25, y + 2.46, y + 2.54, 0, 0.7, paint([196, 192, 184]));
}
function pipe(o: Out, fr: Frame, L: Look, W: number, ga: number, yT: number, r: Rng): void {
  if (W < 4 || !r.chance(0.8)) return; const u = r.chance(0.5) ? 0.12 : W - 0.22; fr.box(o.solid, u, u + 0.1, ga - 0.2, yT - 0.1, 0.02, 0.12, paint(L.pipe), 'tu');
}
/** Cepheden sarkan kablolar: kat hizasında gevşek asılı iki üç tel ve bir düşey iniş. */
function cables(o: Out, fr: Frame, W: number, yG: number, fh: number, rows: number, r: Rng): void {
  const s: Surf = { layer: 'WHITE', col: [38, 38, 40] }, n = 1 + r.int(3), g = o.solid;
  for (let k = 0; k < n; k++) {
    const f = r.int(Math.max(1, Math.min(2, rows))), y = yG + f * fh + r.range(-0.12, 0.3), sag = r.range(0.08, 0.32), seg = Math.max(3, Math.round(W / 1.4)), d = 0.1 + k * 0.03;
    const at = (u: number) => y - sag * Math.abs(Math.sin((u / W) * Math.PI * Math.max(1, Math.round(W / 4))));
    for (let i = 0; i < seg; i++) { const a = (i / seg) * W, b = ((i + 1) / seg) * W; g.quad(fr.p(a, at(a) - 0.012, d), fr.p(b, at(b) - 0.012, d), fr.p(b, at(b) + 0.012, d), fr.p(a, at(a) + 0.012, d), s); }
  }
  const u = r.chance(0.5) ? r.range(0.12, 0.3) : W - r.range(0.14, 0.34); fr.box(g, u, u + 0.018, yG - 0.2, yG + fh * Math.max(1, rows) - 0.1, 0.01, 0.028, { ...s, col: [70, 68, 66] }, 'tu'); // iniş kablosu duvar köşesinden
}
/** Yuvarlak uçlu beton balkon (çarşının 1980'ler apartmanları). */
function roundBalcony(o: Out, fr: Frame, u0: number, u1: number, y: number, H: number, D: number, s: Surf, lod: number): void {
  const R = Math.min(D * 0.85, (u1 - u0) / 2 - 0.1), n = lod ? 3 : 6, g = o.solid, q: [number, number][] = [[u0, 0], [u0, D - R]];
  for (let i = 1; i <= n; i++) { const a = (i / n) * Math.PI * 0.5; q.push([u0 + R * (1 - Math.cos(a)), D - R + R * Math.sin(a)]); }
  for (let i = 0; i <= n; i++) { const a = (1 - i / n) * Math.PI * 0.5; q.push([u1 - R * (1 - Math.cos(a)), D - R + R * Math.sin(a)]); }
  q.push([u1, 0]); let t = 0;
  for (let i = 0; i + 1 < q.length; i++) {
    const [a, d] = q[i]!, [b, e] = q[i + 1]!, l = Math.hypot(b - a, e - d); if (l < 1e-4) continue; const k = 1 / 3.2, uv = [t * k, y * k, (t + l) * k, y * k, (t + l) * k, (y + H) * k, t * k, (y + H) * k]; t += l;
    g.quad(fr.p(a, y - 0.16, d), fr.p(b, y - 0.16, e), fr.p(b, y + H, e), fr.p(a, y + H, d), s, uv); if (lod) continue;
    const m = (u0 + u1) / 2, in_ = (u: number, w: number): [number, number] => [u + (m - u) * 0.06, w * 0.92], [a2, d2] = in_(a, d), [b2, e2] = in_(b, e); g.quad(fr.p(b2, y, e2), fr.p(a2, y, d2), fr.p(a2, y + H, d2), fr.p(b2, y + H, e2), { ...s, ao: 0.8 }); g.quad(fr.p(a, y + H, d), fr.p(b, y + H, e), fr.p(b2, y + H, e2), fr.p(a2, y + H, d2), { layer: 'MARBLE', col: [214, 210, 202] });
  }
}
function aircon(o: Out, fr: Frame, u: number, y: number): void {
  const s = paint([222, 220, 212]); fr.box(o.solid, u, u + 0.84, y, y + 0.58, 0.08, 0.38, s, 'f'); fr.pic(o.solid, u, u + 0.84, y, y + 0.58, 0.38, { layer: 'PROPS', mode: MODE.SUB, variant: 0 });
  for (const x of [u + 0.1, u + 0.68]) fr.box(o.solid, x, x + 0.04, y - 0.05, y, 0, 0.36, paint([90, 90, 90]), 'lr');
}
function balcony(o: Out, fr: Frame, u0: number, u1: number, y: number, fh: number, D: number, L: Look, wall: Surf, lod: number, r: Rng, seed: number, top: boolean): void {
  if (D < 0.5) return; const g = o.solid, P = fr.p.bind(fr);
  if (lod === 0) { fr.box(g, u0 + 0.02, u1 - 0.02, y - 0.195, y - 0.16, D - 0.08, D - 0.03, { layer: 'PLASTER', col: scale(L.wall, 0.8) }); o.text.quad(P(u0, y - 0.164, 0.02), P(u1, y - 0.164, 0.02), P(u1, y - 0.164, D - 0.1), P(u0, y - 0.164, D - 0.1), { layer: 'DECAL', mode: MODE.DECAL, variant: 0, col: [104, 92, 76], lit: 0.35 + L.age * 0.6 }); if (L.age > 0.3) decal(o, fr, u0, u1, y - 0.16, y + 0.02, D + 0.006, 'DECAL', L.balcony === 'demir' ? 3 : 0, [96, 72, 52], L.age); } // damlalık, lekeli alt yüz
  const rd = L.balcony === 'dolu' && L.round && D > 0.8 ? 0.62 * D : D; fr.box(g, u0, u1, y - 0.16, y, 0, rd, { layer: 'PLASTER', col: mixc(L.wall, [232, 230, 224], 0.4) });
  if (rd < D) { const R = D * 0.85; fr.box(g, u0 + R * 0.4, u1 - R * 0.4, y - 0.155, y - 0.005, rd, D - 0.03, { layer: 'PLASTER', col: mixc(L.wall, [232, 230, 224], 0.4) }, 'f'); }
  let kind = L.balcony; if (kind === 'demir' && cellHash(seed, 3, 9) < 0.16) kind = 'kapali'; // tek tek kapatılmış balkonlar
  const H = 0.95;
  if (kind === 'dolu' || kind === 'kapali') {
    if (kind === 'dolu' && L.round && D > 0.8) { roundBalcony(o, fr, u0, u1, y, H, D, wall, lod); return; }
    fr.box(g, u0, u1, y, y + H, D - 0.1, D, wall, lod ? 'u' : 'uB');
    for (const [a, b2] of [[u0, u0 + 0.1], [u1 - 0.1, u1]] as const) fr.box(g, a, b2, y, y + H, 0, D - 0.1, wall, 'fu');
    if (kind === 'dolu') { if (lod === 0) for (const [a, b2, c, d] of [[u0, u1, D - 0.07, D - 0.03]] as const) { fr.box(g, a, b2, y + H + 0.1, y + H + 0.14, c, d, paint(L.railCol), 'B'); for (let u = u0 + 0.05; u < u1; u += 0.8) fr.box(g, u, u + 0.03, y + H, y + H + 0.1, c, d, paint(L.railCol), 'tu'); } }
    else {
      const y1 = y + fh - 0.16, k = Math.max(1, Math.round((u1 - u0) / 1.4)), w = (u1 - u0) / k, s = (i: number): Surf => ({ layer: L.win === 'WIN_BROWN' ? 'WIN_BROWN' : 'WIN_PVC', mode: MODE.SUB, variant: Math.floor(cellHash(seed, i, 7) * 3.999), lit: 0.35 + cellHash(seed, i, 11) * 0.6 });
      for (let i = 0; i < k; i++) fr.pic(g, u0 + i * w, u0 + (i + 1) * w, y + H, y1, D, s(i));
      g.quad(P(u0, y + H, 0), P(u0, y + H, D), P(u0, y1, D), P(u0, y1, 0), s(8)); g.quad(P(u1, y + H, D), P(u1, y + H, 0), P(u1, y1, 0), P(u1, y1, D), s(9));
      if (top) fr.box(g, u0 - 0.05, u1 + 0.05, y1, y1 + 0.14, 0, D + 0.06, { layer: 'PLASTER', col: L.trim });
    }
  } else if (kind === 'cam') {
    const c: Surf = { layer: 'WHITE', mode: MODE.SIGN, variant: 1, col: [104, 122, 124] };
    fr.rect(g, u0, u1, y + 0.05, y + H, D - 0.03, c); g.quad(P(u1, y + 0.05, D - 0.05), P(u0, y + 0.05, D - 0.05), P(u0, y + H, D - 0.05), P(u1, y + H, D - 0.05), c);
    g.quad(P(u0, y, 0), P(u0, y, D), P(u0, y + H, D), P(u0, y + H, 0), c); g.quad(P(u1, y, D), P(u1, y, 0), P(u1, y + H, 0), P(u1, y + H, D), c);
    if (lod === 0) fr.box(g, u0, u1, y + H, y + H + 0.05, D - 0.07, D, paint([198, 200, 202]), 'B');
  } else {
    const s: Surf = { layer: 'RAIL', mode: MODE.SUBREP, variant: L.rail, col: L.railCol }, q = o.cut, d = D - 0.04;
    fr.pic(q, u0 + 0.03, u1 - 0.03, y, y + H, d, s, u1 - u0); q.quad(P(u0 + 0.03, y, 0), P(u0 + 0.03, y, d), P(u0 + 0.03, y + H, d), P(u0 + 0.03, y + H, 0), s, [0, 0, D, 0, D, 1, 0, 1]); q.quad(P(u1 - 0.03, y, d), P(u1 - 0.03, y, 0), P(u1 - 0.03, y + H, 0), P(u1 - 0.03, y + H, d), s, [0, 0, D, 0, D, 1, 0, 1]);
    if (lod === 0) { fr.box(g, u0, u1, y + H - 0.02, y + H + 0.03, d - 0.03, d + 0.02, paint(L.railCol), 'B'); fr.box(g, u0, u0 + 0.05, y + H - 0.02, y + H + 0.03, 0, d, paint(L.railCol), 'f'); fr.box(g, u1 - 0.05, u1, y + H - 0.02, y + H + 0.03, 0, d, paint(L.railCol), 'f'); }
    if (lod === 0 && r.chance(0.13)) for (let u = u0 + 0.25; u < u1 - 0.5; u += r.range(0.3, 0.55)) { const w = r.range(0.24, 0.42), h = r.range(0.35, 0.7), c = r.pick<RGB>([[232, 232, 230], [92, 120, 168], [190, 70, 70], [210, 190, 150], [60, 64, 72]]); fr.box(g, u, u + w, y + H + 0.02 - h, y + H + 0.03, d + 0.03, d + 0.045, paint(c), 'uB'); } // çamaşır
  }
}
