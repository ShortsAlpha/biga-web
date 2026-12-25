// Dış mahalle türleri: sanayi dükkânları, dış merdivenli eski ev, villa girişi, site blok harfi.
import type { Place } from '@shared/world';
import { Frame, lathe, type Out, type Surf } from './geo';
import { MODE } from './layers';
import type { Look } from './look';
import type { Prep } from './prep';
import { mixc, Rng, scale, type RGB } from './rng';
import { decal } from './shops';
import { brandRow } from './brands';
import { signFor } from './signs';
import { ringArea } from './skeleton';
import { FONT, putText, upperTr } from './text';

const paint = (col: RGB, ao = 1): Surf => ({ layer: 'WHITE', col, ao });
const flat = (col: RGB, lit = 0): Surf => ({ layer: 'WHITE', mode: MODE.SIGN, col, lit });
/** Yalnız meslek adı; işyeri adı uydurulmaz. Paylar docs/gezi/sanayi.md. */
const TRADES: [string, number][] = [['OTO TAMİR', 16], ['OTO ELEKTRİK', 12], ['BOBİNAJ', 9], ['MOTOR YENİLEME', 5], ['KAPORTA - BOYA', 12], ['TRAKTÖR TAMİRİ', 7], ['TARIM MAKİNELERİ', 5], ['DEMİR DOĞRAMA', 5], ['KAYNAK - SAC', 4], ['PALET', 3], ['MARANGOZ', 3], ['MOTOSİKLET', 4], ['LASTİK - AKÜ', 4], ['BÜFE', 3], ['ÇAY OCAĞI', 4], ['YEDEK PARÇA', 4]];
const trade = (r: Rng): string => { let k = r.next() * TRADES.reduce((a, t) => a + t[1], 0); for (const [t, w] of TRADES) { k -= w; if (k <= 0) return t; } return TRADES[0]![0]; };
const BOARDS: [RGB, RGB][] = [[[240, 239, 234], [186, 28, 32]], [[242, 241, 236], [24, 62, 128]], [[238, 236, 230], [30, 30, 32]], [[240, 238, 232], [186, 28, 32]], [[26, 28, 34], [244, 206, 60]], [[24, 38, 74], [246, 246, 244]], [[28, 29, 32], [240, 240, 238]], [[196, 30, 36], [252, 252, 250]], [[204, 36, 38], [255, 224, 80]], [[34, 104, 62], [250, 250, 248]]];

/** Sanayi kenarı (docs/gezi/sanayi.md): 8-9 m birimler; çoğunun önü sac sundurma, arkada camlı demir katlanır kapı; birim boyu tabela. */
export function workshop(o: Out, P: Prep, L: Look, e: number, fr: Frame, ga: number, gb: number, lod: number, places: Place[], wallAt: (u0: number, u1: number, y0: number | null, y1: number, s: Surf) => void): void {
  const W = fr.len, g = o.solid, yT = P.y0 + L.h, wall: Surf = { layer: L.wallLayer, col: L.wall }, r = new Rng(L.seed + e * 911), gy = (u: number) => ga + ((gb - ga) * u) / W;
  // birimler uzun kenardadır; kısa kenar ara sokağa bakan kör duvar
  let long = 0; for (let k = 0; k < P.n; k++) { const j = (k + 1) % P.n; long = Math.max(long, Math.hypot(P.p[j * 2]! - P.p[k * 2]!, P.p[j * 2 + 1]! - P.p[k * 2 + 1]!)); }
  const front = W > 3.4 && P.clear[e]! > 3.5 && (P.street[e]! || P.b.front.includes(e) || P.clear[e]! >= 8.5) && (long < 26 || W > long * 0.45);
  if (!front) {
    wallAt(0, W, null, yT, { ...wall, layer: 'PLASTER_OLD' }); if (lod < 2 && W > 6 && P.clear[e]! > 1.5) { const u = r.range(2, W - 2), y = yT - 1.6; if (y > gy(u) + 1.4) { fr.box(g, u - 0.55, u + 0.55, y - 0.06, y + 0.76, 0, 0.05, paint([96, 100, 104]), 'u'); fr.pic(g, u - 0.5, u + 0.5, y, y + 0.7, 0.055, { layer: 'WIN_ANTH', mode: MODE.SUB, variant: 3 }); } }
    if (lod === 0) { stains(o, fr, W, ga, gb, yT, Math.max(0.7, L.age), r); for (let k = 0; k < W / 7; k++) { const u = r.range(0, W - 2), y = gy(u) + r.range(0.5, 2.2), w = r.range(1, 2.6), peel = r.chance(0.22); decal(o, fr, u, u + w, y, y + w * 0.8, 0.007, 'DECAL', peel ? 2 : 1, peel ? [255, 255, 255] : [252, 248, 240], peel ? 1 : 0.5); } } return;
  }
  const n = Math.max(1, Math.round(W / 8.5)), w = W / n, deep = Math.min(4.4, long * 0.28), depth = Math.abs(ringArea(P.p)) / long, typeB = depth < 34 && depth > 18, roomy = L.h < 6.2 && !typeB; // B: küçük ada, sundurma yerine dar saçak; C: yüksek sac hangar (duvarı look.ts seçer)
  for (let i = 0; i < n; i++) {
    const u0 = i * w, u1 = u0 + w, m = (u0 + u1) / 2, yb = Math.max(gy(u0), gy(u1)) + 0.02, rr = new Rng(L.seed + e * 911 + i * 37), H = yT - yb; if (H < 2.4) { wallAt(u0, u1, null, yT, wall); continue; }
    const slot = P.b.shops?.find((s) => s.edge === e && s.place >= 0 && s.t0 * W < m && s.t1 * W > m), pl = slot ? places[slot.place] : undefined, canopy = roomy && deep > 2.4 && rr.chance(0.62), D = canopy ? -deep : 0, top = Math.min(yT - (canopy ? 0.35 : 0.95), yb + 4.1), k = rr.next();
    const kind = k < 0.55 ? 'katlanir' : k < 0.75 ? 'sac' : k < 0.9 ? 'acik' : k < 0.97 ? 'cam' : 'kepenk', cover: Surf = { layer: 'METAL', col: rr.pick<RGB>([[172, 174, 172], [158, 160, 160], [206, 198, 170], [150, 96, 66]]) };
    if (lod === 2) { wallAt(u0, u1, null, yT, wall); fr.rect(g, u0 + 0.5, u1 - 0.5, yb, top, 0.01, canopy ? paint([58, 60, 60]) : { layer: 'METAL', col: [120, 130, 138] }); continue; }
    if (canopy) { // sundurma: döşeme, yan sac perdeler, tavan, ön direkler ve alın
      g.quad(fr.p(u0, yb, 0), fr.p(u1, yb, 0), fr.p(u1, yb, D), fr.p(u0, yb, D), { layer: 'FLAT', col: [150, 146, 138], ao: 0.75 }); fr.rect(g, u0, u1, yb - 0.9, yb, 0, { layer: 'FLAT', col: [140, 136, 128] }); g.quad(fr.p(u0, top, D), fr.p(u1, top, D), fr.p(u1, top, 0), fr.p(u0, top, 0), { layer: 'METAL', col: [126, 128, 126], ao: 0.45 });
      const uvS = (y0: number, y1: number) => [0, y0 / 2, -D / 2, y0 / 2, -D / 2, y1 / 2, 0, y1 / 2]; g.quad(fr.p(u0 + 0.03, yb, 0), fr.p(u0 + 0.03, yb, D), fr.p(u0 + 0.03, top, D), fr.p(u0 + 0.03, top, 0), { ...cover, ao: 0.7 }, uvS(yb, top)); g.quad(fr.p(u1 - 0.03, yb, D), fr.p(u1 - 0.03, yb, 0), fr.p(u1 - 0.03, top, 0), fr.p(u1 - 0.03, top, D), { ...cover, ao: 0.7 }, uvS(yb, top));
      for (const u of [u0 + 0.06, m, u1 - 0.06]) fr.box(g, u - 0.05, u + 0.05, yb, top, -0.12, -0.02, paint([96, 98, 100]), 'Btu'); fr.box(g, u0, u1, top, yT, -0.1, 0.02, { layer: 'METAL', col: [164, 166, 164] }, 'lr');
      for (let q = 0; q < 3; q++) { const u = u0 + ((q + 1) * w) / 4; fr.box(g, u - 0.03, u + 0.03, top - 0.16, top - 0.02, D, -0.1, paint([84, 86, 88]), 'f'); }
    }
    if (typeB && !canopy && lod < 2 && P.clear[e]! > 3 && P.room[e]! > 2.1 && rr.chance(0.7)) { const q = rr.range(1.5, 2), y1 = top + 0.12, sm: Surf = { layer: 'METAL', col: [160, 162, 160] }; g.quad(fr.p(u0 + 0.1, y1 - 0.35, q), fr.p(u1 - 0.1, y1 - 0.35, q), fr.p(u1 - 0.1, y1, 0), fr.p(u0 + 0.1, y1, 0), sm); g.quad(fr.p(u1 - 0.1, y1 - 0.38, q), fr.p(u0 + 0.1, y1 - 0.38, q), fr.p(u0 + 0.1, y1 - 0.03, 0), fr.p(u1 - 0.1, y1 - 0.03, 0), { ...sm, ao: 0.5 }); for (const u of [u0 + 0.3, u1 - 0.36]) g.quad(fr.p(u, y1 - 1, 0.02), fr.p(u + 0.05, y1 - 1, 0.02), fr.p(u + 0.05, y1 - 0.38, q - 0.1), fr.p(u, y1 - 0.38, q - 0.1), paint([90, 92, 94])); }
    const f0 = D - 0.001, back: Surf = { ...wall, ao: canopy ? 0.8 : 1 }, hw = kind === 'cam' ? w / 2 - 0.4 : Math.min(w / 2 - 0.6, rr.range(2, 3.2)), a = m - hw, b = m + hw, dt = Math.min(top - 0.15, yb + rr.range(2.9, 3.6));
    if (canopy) { fr.rect(g, u0, a, yb, top, D, back); fr.rect(g, b, u1, yb, top, D, back); fr.rect(g, a, b, dt, top, D, back); } else { wallAt(u0, a, null, yT, wall); wallAt(b, u1, null, yT, wall); fr.rect(g, a, b, dt, yT, 0, wall); fr.rect(g, a, b, yb - 0.6, yb, 0, back); }
    const work = (y1: number) => g.quad(fr.p(a, yb, f0 - 0.06), fr.p(b, yb, f0 - 0.06), fr.p(b, y1, f0 - 0.06), fr.p(a, y1, f0 - 0.06), { layer: 'S_WORK', mode: MODE.SHOP, variant: rr.int(256), col: [60, 60, 60], lit: 0.15 + rr.next() * 0.85, fac: [0, 0, (hw * 40) / 255, ((dt - yb) * 20) / 255] }, [0, 0, 1, 0, 1, (y1 - yb) / (dt - yb), 0, (y1 - yb) / (dt - yb)]);
    if (kind === 'katlanir') { const v = rr.pick([0, 0, 0, 1, 1, 2, 2, 3, 3]), wide = hw * 2, leaf = Math.max(1, Math.round(wide / 3)), open = rr.chance(0.3); if (open) { work(dt); for (const [x0, x1] of [[a, a + wide * 0.22], [b - wide * 0.22, b]] as const) fr.pic(g, x0, x1, yb, dt, D + 0.05, { layer: 'FOLD', mode: MODE.SUB, variant: v }); } else for (let q = 0; q < leaf; q++) fr.pic(g, a + (q * wide) / leaf, a + ((q + 1) * wide) / leaf, yb, dt, D + 0.02, { layer: 'FOLD', mode: MODE.SUB, variant: v, lit: 0.3 + rr.next() * 0.7 }); }
    else if (kind === 'sac') { fr.rect(g, a, b, yb, dt, D + 0.02, { layer: 'METAL', col: rr.pick<RGB>([[92, 122, 150], [150, 152, 150], [128, 70, 52]]) }); fr.box(g, m - 0.03, m + 0.03, yb, dt, D, D + 0.06, paint([70, 72, 74]), 'tu'); }
    else if (kind === 'acik') work(dt); else if (kind === 'kepenk') fr.rect(g, a, b, yb, dt, D + 0.02, { layer: 'SHUTTER', col: [168, 170, 170] });
    else { g.quad(fr.p(a, yb + 0.3, f0 - 0.03), fr.p(b, yb + 0.3, f0 - 0.03), fr.p(b, dt, f0 - 0.03), fr.p(a, dt, f0 - 0.03), { layer: 'S_HARD', mode: MODE.SHOP, variant: rr.int(256), col: [60, 62, 64], lit: 0.2 + rr.next() * 0.8, fac: [0, 0, Math.min(1, (hw * 40) / 255), ((dt - yb) * 20) / 255] }, [0, 0.1, 1, 0.1, 1, 1, 0, 1]); fr.rect(g, a, b, yb, yb + 0.3, D + 0.01, paint([70, 72, 74])); for (let q = 0; q <= 4; q++) fr.box(g, a + (q * hw * 2) / 4 - 0.03, a + (q * hw * 2) / 4 + 0.03, yb, dt, D - 0.02, D + 0.05, paint([188, 190, 190]), 'tu'); }
    if (lod === 0) { decal(o, fr, a - 0.4, b + 0.4, Math.max(yb, dt - 0.5), Math.min(top, dt + 0.35), D + 0.03, 'DECAL2', 1, [40, 36, 32], 0.28); if (canopy) decal(o, fr, u0, u1, yb, yb + 1.1, D + 0.012, 'DECAL2', 0, [180, 170, 154], 0.7, 3); }
    // tabela: birimlerin %60'ı, birim boyu, 1-1,3 m
    const s = pl ? 0 : rr.next(); if (s < 0.6 || pl) {
      const h = Math.min(rr.range(0.95, 1.25), Math.max(0.6, yT - top + 0.55)), y0 = Math.min(yT - h + 0.45, yT - 0.1 - h * 0.45), spec = pl ? signFor(pl, rr) : null, [bg, fg] = spec ? [spec.bg, spec.fg] : rr.pick(BOARDS), faded = !pl && rr.chance(0.2), x0 = u0 + 0.12, x1 = u1 - 0.12, hand = !pl && !faded && rr.chance(0.25), over = y0 + h > yT - 0.25, d0 = over ? 0.3 : 0.02, dd = d0 + 0.08; // saçak alnını geçen tabela onun önünde durur
      fr.box(g, x0, x1, y0, y0 + h, d0, dd, flat(faded ? mixc(bg, [206, 202, 190], 0.75) : scale(bg, 0.95), !faded && rr.chance(0.3) ? 0.3 : 0), y0 + h > yT ? 'B' : ''); if (lod === 0) for (const u of [x0 + 0.6, x1 - 0.6]) fr.box(g, u, u + 0.05, y0 - 0.1, y0 + h, 0, d0 + 0.02, paint([80, 82, 84]), 'f');
      if (spec?.brand) { if (lod < 2) brandRow(o, fr, spec.brand, m, y0 + h / 2, h, (x1 - x0) * 0.86, dd + 0.012, spec.fg, spec.bg, lod, spec.sub?.toLocaleUpperCase('tr-TR')); }
      else if (!faded) { const t = pl ? upperTr(pl.name) : trade(rr); putText(o.text, fr, t, m, y0 + h * 0.31, h * (hand ? 0.36 : 0.42), (x1 - x0) * 0.86, dd + 0.012, { font: hand ? FONT.dar : rr.pick([FONT.kalin, FONT.duz, FONT.dar]), col: fg, lit: 0 }); }
      if (lod === 0) decal(o, fr, x0, x1, y0, y0 + h, dd + 0.018, 'DECAL', 0, [104, 94, 80], 0.35 + L.age * 0.45);
    }
  }
  if (lod === 0) stains(o, fr, W, ga, gb, yT, L.age * 0.6, r);
}
/** Dipte nem, saçaktan akıntı. */
export function stains(o: Out, fr: Frame, W: number, ga: number, gb: number, yT: number, age: number, r: Rng): void {
  if (W < 0.8 || age < 0.12) return; const h = 0.4 + age * 1.1, reps = Math.max(1, Math.round(W / 3.2)); o.text.quad(fr.p(0, ga - 0.02, 0.026), fr.p(W, gb - 0.02, 0.026), fr.p(W, gb + h, 0.026), fr.p(0, ga + h, 0.026), { layer: 'DECAL2', mode: MODE.DECAL, variant: 0, col: [200, 190, 176], lit: 0.05 + age * 0.7 }, [0, 0, reps, 0, reps, 1, 0, 1]);
  const n = Math.round((W / 3.4) * age * 1.3); for (let i = 0; i < n; i++) { const u = r.range(0, W - 0.6), w = r.range(0.7, 2); decal(o, fr, u, Math.min(W, u + w), yT - r.range(0.5, 0.95), yT, 0.008, 'DECAL', 0, [120, 112, 98], 0.1 + age * 0.65); }
}

const STEP = 0.27, RISE = 0.185, SW = 0.95;
/** Dış merdivenin geleceği kenar; yoksa null. Çarpışma da buradan alınır. */
export function stairSpot(P: Prep, L: { gfh: number }): { e: number; fr: Frame; n: number; len: number } | null {
  if (P.type !== 'merdivenli') return null; const n = Math.max(8, Math.round(L.gfh / RISE)), len = n * STEP + 1.25; let best = -1, bs = 0;
  for (let e = 0; e < P.n; e++) { const j = (e + 1) % P.n, l = Math.hypot(P.p[j * 2]! - P.p[e * 2]!, P.p[j * 2 + 1]! - P.p[e * 2 + 1]!); if (l < len + 0.4 || P.blocked[e] || P.clear[e]! < 2.4 || P.room[e]! < SW + 0.15) continue; const s = P.clear[e]! + (P.street[e] ? -3 : 0) + (P.street[(e + 1) % P.n] || P.street[(e + P.n - 1) % P.n] ? 4 : 0) + 4; if (s > bs) { bs = s; best = e; } }
  if (best < 0) return null; const j = (best + 1) % P.n; return { e: best, fr: Frame.edge(P.p[best * 2]!, P.p[best * 2 + 1]!, P.p[j * 2]!, P.p[j * 2 + 1]!), n, len };
}
export function stairRing(P: Prep, L: { gfh: number }): number[] | null { const s = stairSpot(P, L); if (!s) return null; const a = s.fr.p(0.3, 0, 0), b = s.fr.p(0.3, 0, SW), c = s.fr.p(0.3 + s.len, 0, SW), d = s.fr.p(0.3 + s.len, 0, 0); return [a[0], a[2], b[0], b[2], c[0], c[2], d[0], d[2]]; }
export function outsideStairs(o: Out, P: Prep, L: Look, lod: number): void {
  const s = stairSpot(P, L); if (!s) return; const { fr, n } = s, g = o.solid, yG = P.y0 + L.gfh, low = Math.min(...P.ground) - 0.4, con: Surf = { layer: 'PLASTER_OLD', col: [186, 182, 172] }, u0 = 0.3, ut = u0 + n * STEP, base = yG - n * RISE, rail: RGB = L.railCol;
  if (lod === 0) for (let i = 0; i < n; i++) fr.box(g, u0 + i * STEP, u0 + (i + 1) * STEP, low, base + (i + 1) * RISE, 0, SW, con, i === 0 ? 'u' : 'ru');
  else { g.quad(fr.p(u0, low, SW), fr.p(ut, low, SW), fr.p(ut, yG, SW), fr.p(u0, base + RISE, SW), con); g.quad(fr.p(u0, base + RISE, SW), fr.p(ut, yG, SW), fr.p(ut, yG, 0), fr.p(u0, base + RISE, 0), con); }
  fr.box(g, ut, ut + 1.25, yG - 0.16, yG, 0, SW, con); if (lod < 2) { for (const u of [ut + 1.1]) fr.box(g, u, u + 0.14, low, yG - 0.16, SW - 0.16, SW - 0.02, con, 'Btu'); fr.pic(g, ut + 0.2, ut + 1.05, yG + 0.02, yG + 2.1, 0.03, { layer: 'DOOR', mode: MODE.SUB, variant: 3, lit: 0.4 }); }
  if (lod === 2) return; const R: Surf = { layer: 'RAIL', mode: MODE.SUBREP, variant: 0, col: rail }, k = Math.max(1, Math.round(n * STEP)); o.cut.quad(fr.p(u0, base + RISE, SW - 0.04), fr.p(ut, yG, SW - 0.04), fr.p(ut, yG + 0.92, SW - 0.04), fr.p(u0, base + RISE + 0.92, SW - 0.04), R, [0, 0, k, 0, k, 1, 0, 1]); fr.pic(o.cut, ut, ut + 1.25, yG, yG + 0.92, SW - 0.04, R, 1);
  if (lod === 0) { decal(o, fr, u0, ut + 1.2, low, yG, SW + 0.008, 'DECAL', 0, [70, 62, 52], 0.5); }
}
/** Villa girişi: iki sütunlu saçak ve basamak. */
export function porch(o: Out, fr: Frame, m: number, y: number, yG: number, L: Look, lod: number, D = 1.7): void {
  const g = o.solid, w = 1.7, top = Math.min(yG - 0.1, y + 2.95), s: Surf = { layer: 'PLASTER', col: mixc(L.wall, [250, 248, 242], 0.5) }; fr.box(g, m - w, m + w, top - 0.2, top, 0, D, s); fr.box(g, m - w - 0.06, m + w + 0.06, top, top + 0.06, 0, D + 0.06, paint(L.roofCol ?? L.trim)); fr.box(g, m - w, m + w, y - 0.5, y + 0.1, 0, D + 0.05, { layer: 'MARBLE', col: [204, 198, 186] });
  for (const u of [m - w + 0.18, m + w - 0.18]) { const p = fr.p(u, 0, D - 0.2); lathe(g, p[0], p[2], [[0.17, y + 0.1], [0.17, y + 0.24], [0.12, y + 0.3], [0.11, top - 0.35], [0.17, top - 0.24], [0.17, top - 0.18]], lod ? 6 : 12, s); }
}
export function garage(o: Out, fr: Frame, m: number, y: number, yG: number, lod: number, L: Look): void {
  const g = o.solid, w = 1.25, t = Math.min(y + 2.25, yG - 0.4), c: RGB = L.roofCol && L.roofCol[0] < 100 ? [92, 94, 98] : [226, 224, 218]; fr.rect(g, m - w, m + w, y + 0.02, t, 0.035, { layer: 'SIDING', col: c }); if (lod) return; for (const [a, b, y0, y1] of [[m - w - 0.12, m - w, y, t + 0.12], [m + w, m + w + 0.12, y, t + 0.12], [m - w, m + w, t, t + 0.12]] as const) fr.box(g, a, b, y0, y1, 0, 0.09, paint([206, 202, 194]), 'u'); fr.box(g, m - 0.1, m + 0.1, y + 0.9, y + 0.94, 0.035, 0.07, paint([60, 62, 64]));
}
export function blockLetter(o: Out, P: Prep, fr: Frame, yT: number): void {
  const t = `${String.fromCharCode(65 + (P.block % 26))} BLOK`; putText(o.text, fr, t, fr.len / 2, yT - 1.35, 0.7, Math.min(4, fr.len * 0.6), 0.02, { font: FONT.kalin, col: [70, 64, 58] });
}
