// Zemin kat dükkânı: çerçeve, vitrin, kapı, kepenk, tente, tabela, çıkma tabela.
import { Frame, type Out, type Surf } from './geo';
import { MODE, type LayerName } from './layers';
import { hex, mixc, Rng, scale, type RGB } from './rng';
import { DOOR_W, type ShopPlan } from './shopPlan';
import { brandRow, Pen } from './brands';
import type { SignSpec } from './signs';
import { FONT, measure, putText, upperTr } from './text';

const flat = (col: RGB, lit = 0): Surf => ({ layer: 'WHITE', col, mode: MODE.SIGN, lit });
/** Camın ardındaki oda; dörtgenin uv 0..1 aralığı odanın tamamıdır (w x h metre). */
const glass = (layer: LayerName, col: RGB, w: number, h: number, lit: number, seed: number): Surf => ({ layer, mode: MODE.SHOP, col, lit, variant: seed & 255, fac: [0, 0, Math.min(1, (w * 20) / 255), Math.min(1, (h * 20) / 255)] });

export interface ShopArgs { fr: Frame; plan: ShopPlan; yb: number; yt: number; d: number; lod: number; room: number; wall: Surf; clear: number; road?: number; mute?: boolean /* tabelada yazı yok */; goods?: boolean; rent?: { used: boolean } }

/** d: vitrin düzlemi (çıkma altında eksi), 0 = bina yüzü. */
export function shop(o: Out, a: ShopArgs): void {
  const { fr, plan, yb, yt, d, lod, clear } = a, { u0, u1, spec, n, pw } = plan, r = new Rng(plan.seed), g = o.solid, w = u1 - u0, P = fr.p.bind(fr);
  const H = Math.min(yt - yb, 4.2), signH = Math.min(1.12, Math.max(0.6, H * 0.27)), yS = yb + Math.min(H - signH - 0.03, 2.7);
  if (yt - (yS + signH) > 0.02) fr.rect(g, u0, u1, yS + signH, yt, 0, a.wall);
  if (d < 0) { // çıkma altı tavan, yan dönüşler, basamak
    g.quad(P(u0, yS, d), P(u1, yS, d), P(u1, yS, 0), P(u0, yS, 0), { layer: 'PLASTER', col: [205, 203, 198], ao: 0.5 });
    const s: Surf = { ...a.wall, ao: 0.72 }, q = -d / 3;
    g.quad(P(u0, yb - 0.4, 0), P(u0, yb - 0.4, d), P(u0, yS, d), P(u0, yS, 0), s, [0, 0, q, 0, q, 1, 0, 1]); g.quad(P(u1, yb - 0.4, d), P(u1, yb - 0.4, 0), P(u1, yS, 0), P(u1, yS, d), s, [0, 0, q, 0, q, 1, 0, 1]);
    g.quad(P(u0, yb + 0.02, 0), P(u1, yb + 0.02, 0), P(u1, yb + 0.02, d), P(u0, yb + 0.02, d), { layer: 'MARBLE', col: [190, 186, 178], ao: 0.66 }); fr.rect(g, u0, u1, yb - 0.4, yb + 0.02, 0, { layer: 'MARBLE', col: [150, 146, 140] });
  }
  const mul = (x0: number, x1: number, y0: number, y1: number, col: RGB, out = 0.05) => { if (lod === 0) fr.box(g, x0, x1, y0, y1, d - 0.05, d + out, flat(col), y1 - y0 < 0.12 ? 'lr' : 'tu'); else fr.rect(g, x0, x1, y0, y1, d + 0.012, flat(col)); };
  if (!spec) { vacant(o, a, r, yS, signH, mul); return; }

  const frame = spec.frame, kick = r.pick([0.12, 0.3, 0.45]), lit = LATE.has(spec.inside) ? 0.6 + r.next() * 0.37 : 0.02 + r.next() * 0.43 /* kapanış saati: game/npc/hours.ts ile uyumlu */, [dA, dB] = plan.door, dY = yb + 2.18, ft = 0.055;
  // camlar: hepsi aynı odaya bakar
  const G = glass(spec.inside, frame, w, yS - yb, lit, r.int(256)), pane = (x0: number, x1: number, y0: number, y1: number) => { if (x1 - x0 < 0.05 || y1 - y0 < 0.05) return; const U = (x: number) => (x - u0) / w, Y = (y: number) => (y - yb) / (yS - yb); g.quad(P(x0, y0, d - 0.045), P(x1, y0, d - 0.045), P(x1, y1, d - 0.045), P(x0, y1, d - 0.045), G, [U(x0), Y(y0), U(x1), Y(y0), U(x1), Y(y1), U(x0), Y(y1)]); };
  pane(u0, dA, yb + kick, yS); pane(dB, u1, yb + kick, yS); pane(dA, dB, yb + 0.04, yS);
  const kk: Surf = { layer: 'MARBLE', col: r.pick<RGB>([[92, 88, 86], [196, 188, 176], [60, 58, 60], [160, 120, 100]]) };
  for (const [x0, x1] of [[u0, dA], [dB, u1]] as const) if (x1 - x0 > 0.05) { fr.rect(g, x0, x1, yb - 0.4, yb + kick, d + 0.02, kk, [0.6, 0.6, 1, 1]); if (lod === 0) fr.box(g, x0, x1, yb + kick, yb + kick + 0.04, d - 0.05, d + 0.07, { ...kk, col: scale(kk.col!, 1.15) }, 'lru'); }
  fr.rect(g, dA, dB, yb - 0.4, yb + 0.04, d + 0.03, { layer: 'MARBLE', col: [150, 146, 140] });
  // doğrama: dış çerçeve, göz araları, üst kayıt, kapı kanadı
  mul(u0, u0 + ft, yb + kick, yS, frame); mul(u1 - ft, u1, yb + kick, yS, frame); mul(u0, u1, yS - ft, yS, frame); if (dA - u0 > 0.1) mul(u0, dA, yb + kick, yb + kick + ft, frame); if (u1 - dB > 0.1) mul(dB, u1, yb + kick, yb + kick + ft, frame);
  for (let i = 1; i < n; i++) { const x = u0 + i * pw; if (x < dA - 0.02 || x > dB + 0.02) mul(x - ft / 2, x + ft / 2, yb + kick, yS, frame); }
  for (const x of [dA, dB - 0.08]) mul(x, x + 0.08, yb + 0.03, yS, frame, 0.06); mul(dA, dB, dY - 0.09, dY, frame, 0.06); mul(dA, dB, yb + 0.03, yb + 0.16, frame, 0.06);
  if (lod === 0) { const hx = plan.doorRight ? dA + 0.13 : dB - 0.16; fr.box(g, hx, hx + 0.03, yb + 0.85, yb + 1.45, d + 0.09, d + 0.12, flat([200, 202, 204]), ''); for (const y of [yb + 0.9, yb + 1.38]) fr.box(g, hx, hx + 0.03, y, y + 0.03, d + 0.03, d + 0.1, flat([170, 172, 174]), 'f'); fr.box(g, dA + 0.1, dB - 0.1, yb + 0.02, yb + 0.05, d + 0.04, d + 0.5, { layer: 'PLASTER_OLD', col: [66, 62, 58] }, ''); } // kol ve paspas
  // camdaki yazı ve ilanlar
  if (lod === 0 && r.chance(0.5)) { const x = (dA - u0 > u1 - dB ? u0 : dB) + 0.22, h = r.range(0.45, 0.65); if (Math.max(dA - u0, u1 - dB) > 1.1) fr.pic(g, x, x + 0.5, yb + kick + 0.25, yb + kick + 0.25 + h, d - 0.03, { layer: 'PAPER', mode: MODE.SUB, variant: r.pick([0, 3]), col: [235, 235, 235] }); }
  if (lod === 0 && r.chance(0.35) && Math.max(dA - u0, u1 - dB) > 1.6) { const left = dA - u0 > u1 - dB, x0 = left ? u0 : dB, x1 = left ? dA : u1; putText(o.text, fr, r.pick(spec.posters ? ['HOŞ GELDİNİZ', 'İNDİRİM', 'YENİ SEZON', 'AÇIK', 'KREDİ KARTI GEÇERLİDİR'] : ['HOŞ GELDİNİZ', 'AÇIK', 'KREDİ KARTI GEÇERLİDİR']), (left ? x0 : Math.max(x0, x1 - plan.pw)) + Math.min(plan.pw, x1 - x0) / 2, yb + 1.9, 0.13, Math.min(plan.pw, x1 - x0) * 0.74, d - 0.03, { font: FONT.duz, col: r.pick<RGB>([[250, 250, 248], [206, 30, 36], [240, 200, 40]]) }); }

  // Tabela: gövde, kenar profili, kabartma harf, projektör
  const sd = spec.style === 'light' ? 0.22 : 0.14, bgLit = spec.brand ? 0.01 : spec.style === 'light' ? 0.004 + r.next() * 0.9 : 0, ink = { font: spec.font, col: spec.fg, lit: 0.004 + r.next() * 0.9 }, uA = u0 + 0.03, uB = u1 - 0.03, uc = (uA + uB) / 2, W = uB - uA;
  fr.box(g, uA, uB, yS, yS + signH, 0, sd, spec.style === 'letters' ? { layer: 'PANEL', col: spec.bg } : flat(spec.bg, bgLit));
  if (lod === 0) { const e = flat(mixc(spec.bg, spec.style === 'light' ? [190, 192, 194] : [30, 30, 30], 0.62)), q = 0.028; fr.box(g, uA - 0.02, uB + 0.02, yS + signH, yS + signH + q, 0, sd + 0.03, e); fr.box(g, uA - 0.02, uB + 0.02, yS - q, yS, 0, sd + 0.03, e); fr.box(g, uA - 0.02, uA, yS, yS + signH, 0, sd + 0.03, e, 'tu'); fr.box(g, uB, uB + 0.02, yS, yS + signH, 0, sd + 0.03, e, 'tu'); }
  if (spec.accent) fr.rect(g, uA, uB, yS + 0.03, yS + 0.03 + signH * 0.11, sd + 0.006, flat(spec.accent, bgLit));
  if (spec.brand) {
    const B = spec.brand; if (B.stripe) { const t = signH * B.stripe[1], y0 = B.stripe[2] === 'alt' ? yS + 0.02 : yS + signH - t - 0.02; fr.rect(g, uA, uB, y0, y0 + t, sd + 0.006, flat(hex(B.stripe[0]), 0.01)); }
    if (lod < 2 && !a.mute) brandRow(o, fr, B, uc, yS + signH * (B.stripe ? 0.57 : 0.5), signH, W * 0.9, sd + 0.014, spec.fg, spec.bg, lod, spec.sub?.toLocaleUpperCase('tr-TR'));
  } else if (lod < 2 && !a.mute) {
    const two = !!spec.sub && signH > 0.6, raised = spec.style === 'letters', top = sd + (raised ? 0.07 : 0.012), side = scale(mixc(spec.fg, spec.bg, 0.25), 0.55), words = spec.text.split(' ');
    const put = (t: string, y: number, cap: number, st = ink) => { if (raised && lod === 0) for (let k = 0; k < 4; k++) putText(o.text, fr, t, uc, y, cap, W * 0.92, sd + 0.008 + k * 0.015, { font: st.font, col: k ? side : scale(spec.bg, 0.4) }); putText(o.text, fr, t, uc, y, cap, W * 0.92, top, st); };
    let cap = signH * (two ? 0.36 : 0.44); const y = yS + signH * (two ? 0.46 : 0.29), mw = (t: string) => (measure(t, spec.font) * cap) / 0.7;
    if (!two && mw(spec.text) * 0.74 > W * 0.92 && words.length > 1) { // iki satır
      let best = 1, bd = 1e9; for (let k = 1; k < words.length; k++) { const q = Math.abs(mw(words.slice(0, k).join(' ')) - mw(words.slice(k).join(' '))); if (q < bd) { bd = q; best = k; } }
      cap = signH * 0.3; put(words.slice(0, best).join(' '), yS + signH * 0.55, cap); put(words.slice(best).join(' '), yS + signH * 0.13, cap);
    } else { put(spec.text, y, cap); if (two) putText(o.text, fr, spec.sub!, uc, yS + signH * 0.15, signH * 0.17, W * 0.88, sd + 0.012, { ...ink, col: spec.fg2 ?? ink.col, font: FONT.duz, track: 0.04 }); }
    if (lod === 0 && spec.style !== 'light' && r.chance(0.55)) { const k = Math.max(1, Math.round(W / 1.5)); for (let i = 0; i < k; i++) { const u = uA + ((i + 0.5) * W) / k, y1 = yS + signH + 0.1, dk = flat([44, 44, 46]); fr.box(g, u - 0.012, u + 0.012, y1, y1 + 0.024, 0, 0.5, dk); fr.box(g, u - 0.09, u + 0.09, y1 - 0.05, y1 + 0.05, 0.5, 0.6, dk, 'u'); g.quad(P(u - 0.08, y1 - 0.052, 0.5), P(u + 0.08, y1 - 0.052, 0.5), P(u + 0.08, y1 - 0.052, 0.6), P(u - 0.08, y1 - 0.052, 0.6), flat([255, 246, 214], 0.01)); } }
    if (lod === 0 && r.chance(0.5)) decal(o, fr, uA, uB, yS, yS + signH, sd + 0.004, 'DECAL', 0, [90, 84, 74], r.range(0.05, 0.4));
  }
  // Tente
  if (spec.awning && clear > 3 && (a.road ?? 9) > 0.65) {
    const out = Math.min(1.5, clear * 0.28, (a.road ?? 9) - 0.15), yA = yS - 0.02, yL = yA - 0.42, x0 = u0 + 0.08, x1 = u1 - 0.08, s: Surf = spec.stripes ? { layer: 'AWNING', col: spec.awning } : { layer: 'PLASTER', col: spec.awning }, k = 1 / 1.6, back = Math.min(0, d), seg = lod ? 1 : Math.max(2, Math.round((x1 - x0) / 1.1));
    for (let i = 0; i < seg; i++) { // hafif sarkan kumaş dilimleri
      const a0 = x0 + ((x1 - x0) * i) / seg, a1 = x0 + ((x1 - x0) * (i + 1)) / seg, m = (a0 + a1) / 2, sg = lod ? 0 : 0.035; const L: [number, number, number, number][] = lod ? [[a0, a1, 0, 0]] : [[a0, m, 0, sg], [m, a1, sg, 0]];
      for (const [p, q, h0, h1] of L) { g.quad(P(p, yL - h0, out), P(q, yL - h1, out), P(q, yA, back + 0.02), P(p, yA, back + 0.02), s, [p * k, 0, q * k, 0, q * k, 1, p * k, 1]); g.quad(P(q, yL - h1 - 0.02, out), P(p, yL - h0 - 0.02, out), P(p, yA - 0.02, back + 0.02), P(q, yA - 0.02, back + 0.02), { ...s, ao: 0.5 }, [q * k, 0, p * k, 0, p * k, 1, q * k, 1]); }
    }
    fr.rect(g, x0, x1, yL - 0.22, yL, out, s); g.quad(P(x1, yL - 0.22, out - 0.01), P(x0, yL - 0.22, out - 0.01), P(x0, yL, out - 0.01), P(x1, yL, out - 0.01), { ...s, ao: 0.6 });
    if (lod === 0) {
      fr.box(g, x0, x1, yL - 0.03, yL + 0.03, out - 0.05, out + 0.005, flat([200, 200, 200]), 'lr'); for (const x of [x0 + 0.04, x1 - 0.08]) { g.quad(P(x, yL - 0.02, out), P(x + 0.04, yL - 0.02, out), P(x + 0.04, yL - 0.02, 0.02), P(x, yL - 0.02, 0.02), flat([190, 190, 190])); }
      if (W > 2.2 && !a.mute) putText(o.text, fr, spec.text, uc, yL - 0.165, 0.11, W * 0.8, out + 0.012, { font: FONT.duz, col: mixc(spec.awning, [255, 255, 255], 0.85) }); decal(o, fr, x0, x1, yL - 0.22, yL, out + 0.006, 'DECAL', 0, [70, 64, 54], 0.4);
    }
  }
  if (lod < 2 && !a.mute && spec.pier && W > 2.4 && yS - yb > 2.2) pier(o, fr, r.chance(0.5) ? u0 + 0.16 : u1 - 0.16, yb, yS, spec);
  if (lod === 0 && plan.goods && a.goods !== false) goods(o, fr, plan, yb, spec.goods!, r);
  // Çıkma tabela
  if (spec.blade && !a.mute && clear > 2.2 && a.room > 0.9) {
    const e = spec.blade === 'eczane', bw = e ? 0.72 : Math.min(0.95, clear * 0.3), bh = e ? 0.72 : 0.55, yB = yS + signH + 0.12, uu = r.chance(0.5) ? u0 + 0.25 : u1 - 0.25;
    if (yB + bh < yb + 6.5) blade(o, fr, uu, yB, 0.42, bw, bh, spec, e, lod); // 0,42: klima dış ünitesinin önünde
  }
}
/** Leke, yama, akıntı: saydam ağa yazılır. op 0..1 örtücülük. */
export function decal(o: Out, f: Frame, u0: number, u1: number, y0: number, y1: number, d: number, layer: 'DECAL' | 'DECAL2', variant: number, col: RGB, op: number, reps = 1): void {
  if (u1 - u0 < 0.05 || y1 - y0 < 0.05) return; o.text.quad(f.p(u0, y0, d), f.p(u1, y0, d), f.p(u1, y1, d), f.p(u0, y1, d), { layer, mode: MODE.DECAL, variant, col, lit: op }, [0, 0, reps, 0, reps, 1, 0, 1]);
}
/** Boş dükkân: kepenk, adsız işleyen vitrin, gazete kaplı cam ya da ilanlı boş cam. */
/** Geç saate kadar açık yerler. */
const LATE = new Set<LayerName>(['S_TEA', 'S_CAFE', 'S_CAFE2', 'S_FOOD', 'S_FOOD2', 'S_FISH', 'S_MARKET']);
function vacant(o: Out, a: ShopArgs, r: Rng, yS: number, signH: number, mul: (x0: number, x1: number, y0: number, y1: number, col: RGB, out?: number) => void): void {
  const { fr, plan, yb, d, lod } = a, { u0, u1 } = plan, g = o.solid, w = u1 - u0, kind = r.next(), frame = r.pick<RGB>([[140, 142, 142], [90, 70, 54], [200, 200, 198], [58, 60, 64]]);
  fr.rect(g, u0, u1, yb - 0.4, yb + 0.06, d, { layer: 'MARBLE', col: [140, 136, 130] });
  const rent = () => { if (w < 1.8 || a.rent?.used || !r.chance(0.5)) return; if (a.rent) a.rent.used = true; const c = (u0 + u1) / 2, yy = yb + 1.45, yes = r.chance(0.8), W = Math.min(1.5, w * 0.6); fr.box(g, c - W / 2, c + W / 2, yy, yy + 0.5, d, d + 0.02, flat(yes ? [255, 214, 0] : [240, 240, 236]), 'lrtu'); if (lod < 2) putText(o.text, fr, yes ? 'KİRALIK' : 'SATILIK', c, yy + 0.13, 0.24, W * 0.88, d + 0.03, { font: FONT.kalin, col: [190, 18, 24] }); };
  if (kind < 0.46) {
    const col = r.pick<RGB>([[196, 198, 198], [150, 158, 164], [176, 168, 150], [108, 128, 146], [158, 70, 58]]); fr.rect(g, u0 + 0.06, u1 - 0.06, yb + 0.06, yS, d - 0.03, { layer: 'SHUTTER', col });
    mul(u0, u0 + 0.07, yb, yS, scale(col, 0.7), 0.06); mul(u1 - 0.07, u1, yb, yS, scale(col, 0.7), 0.06); mul(u0 + 0.06, u1 - 0.06, yb + 0.06, yb + 0.14, scale(col, 0.6), 0.04);
    if (lod === 0) { fr.box(g, u0, u1, yS - 0.22, yS, d, d + 0.2, flat(scale(col, 0.85)), 'lr'); decal(o, fr, u0 + 0.08, u1 - 0.08, yb + 0.1, yS - 0.2, d - 0.02, 'DECAL', r.chance(0.5) ? 0 : 3, [70, 56, 44], 0.8); if (r.chance(0.35)) decal(o, fr, u0 + 0.2, u0 + 1.2, yb + 0.5, yb + 1.6, d - 0.015, 'DECAL2', 3, [230, 230, 226], 0.95); } rent();
  } else {
    const live = kind < 0.7, papered = !live && r.chance(0.45), G = glass(live ? r.pick<LayerName>(['S_GENERIC', 'S_OFFICE', 'S_HARD', 'S_ESTATE', 'S_CLOTHES2']) : 'S_EMPTY', frame, w, yS - yb, live && r.chance(0.5) ? 0.3 : 0, r.int(256)), n = Math.max(1, Math.round(w / 2.1));
    fr.pic(g, u0, u1, yb + 0.06, yS, d - 0.045, G); for (let i = 0; i <= n; i++) { const x = Math.max(u0, Math.min(u1 - 0.06, u0 + (i * w) / n - 0.03)); mul(x, x + 0.06, yb + 0.06, yS, frame); } mul(u0, u1, yb + 0.06, yb + 0.14, frame); mul(u0, u1, yS - 0.06, yS, frame);
    if (papered) for (let i = 0; i < n; i++) fr.rect(g, u0 + (i * w) / n + 0.05, u0 + ((i + 1) * w) / n - 0.05, yb + 0.16, yS - 0.2 - r.next() * 0.35, d - 0.036, { layer: 'NEWS', col: r.pick<RGB>([[232, 226, 210], [196, 164, 120]]) }); if (!live) rent(); // içeriden gazete ya da ambalaj kâğıdı
  }
  const sc = mixc([206, 204, 198], [150, 146, 140], r.next()); fr.box(g, u0 + 0.03, u1 - 0.03, yS, yS + signH, 0, 0.07, { layer: 'PANEL', col: sc }, lod ? 'lr' : ''); if (lod === 0) decal(o, fr, u0 + 0.03, u1 - 0.03, yS, yS + signH, 0.075, 'DECAL', 0, [90, 84, 74], r.range(0.1, 0.5));
}

/** Dar sütunda yukarıdan aşağı ad. */
function pier(o: Out, fr: Frame, u: number, yb: number, yt: number, spec: SignSpec): void {
  // sığmayan ad ilk sözcüklerine kısaltılır, sözcük ortadan kesilmez
  let name = ''; for (const w of upperTr(spec.text).replace(/[^\p{L}\p{N} ]/gu, '').split(/ +/)) { if ((name + ' ' + w).trim().length > 15) break; name = (name + ' ' + w).trim(); }
  if (name.length < 3) return;
  const s = [...name], h = Math.min(0.2, (yt - yb - 0.35) / s.length); let y = yt - 0.12 - h * 0.8;
  fr.box(o.solid, u - 0.16, u + 0.16, yb, yt, 0, 0.05, { layer: 'WHITE', mode: MODE.SIGN, col: spec.bg }, 'u');
  for (const ch of s) { if (ch !== ' ') putText(o.text, fr, ch, u, y, h * 0.68, 0.26, 0.06, { font: spec.font === FONT.elyazi ? FONT.duz : spec.font, col: spec.fg }); y -= h; }
}
/** Kaldırıma dizilen mal; bina yüzünden en çok 0,9 m çıkar. */
function goods(o: Out, fr: Frame, plan: ShopPlan, y: number, kind: NonNullable<SignSpec['goods']>, r: Rng): void {
  const u0 = plan.u0 + 0.3, u1 = plan.u1 - 0.3, door = plan.n === 1 ? -1 : plan.u0 + plan.doorAt * plan.pw, dw = DOOR_W;
  const g = o.solid, c = (q: RGB): Surf => ({ layer: 'WHITE', col: q }), wood: Surf = { layer: 'WOOD', col: [186, 146, 98] }, bright = (): RGB => r.pick<RGB>([[206, 60, 40], [230, 150, 40], [90, 150, 60], [236, 200, 70], [150, 40, 70], [70, 120, 180], [220, 220, 214]]);
  const free = (a: number, b: number) => b < u1 && (door < 0 || b < door - 0.05 || a > door + dw + 1.2);
  if (kind === 'masa') {
    for (const u of plan.tables) {
      fr.box(g, u, u + 0.6, y + 0.7, y + 0.74, 0.45, 1.05, wood, 'B'); fr.box(g, u + 0.27, u + 0.33, y, y + 0.7, 0.72, 0.78, c([40, 40, 42]), 'Btu');
      for (const v of [u - 0.42, u + 0.66]) { const s = c(r.pick<RGB>([[120, 70, 40], [40, 42, 46], [160, 30, 30]])), b = v < u ? v : v + 0.33; fr.box(g, v, v + 0.36, y + 0.42, y + 0.46, 0.57, 0.93, s, 'B'); fr.box(g, b, b + 0.03, y + 0.46, y + 0.86, 0.57, 0.93, s, 'B'); for (const [p, q] of [[v, 0.57], [v + 0.33, 0.57], [v, 0.9], [v + 0.33, 0.9]] as const) fr.box(g, p, p + 0.03, y, y + 0.42, q, q + 0.03, s, 'Btu'); }
    }
    return;
  }
  for (let u = u0; u < u1 - 0.5; u += kind === 'kova' ? 0.45 : 0.62) {
    const w = kind === 'kova' ? 0.38 : 0.56; if (!free(u, u + w) || r.chance(0.12)) continue;
    if (kind === 'kasa') { fr.box(g, u, u + w, y, y + 0.42, 0.2, 0.75, wood, 'B'); const q = bright(); for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) fr.box(g, u + 0.04 + i * 0.17, u + 0.18 + i * 0.17, y + 0.42, y + 0.5 + r.next() * 0.05, 0.25 + k * 0.16, 0.38 + k * 0.16, c([q[0] * r.range(0.85, 1), q[1] * r.range(0.85, 1), q[2]]), 'uB'); }
    else if (kind === 'cuval') { fr.box(g, u, u + 0.42, y, y + 0.38, 0.22, 0.62, { layer: 'PLASTER_OLD', col: [206, 184, 142] }, 'B'); fr.box(g, u - 0.02, u + 0.44, y + 0.38, y + 0.43, 0.2, 0.64, { layer: 'PLASTER_OLD', col: [188, 164, 122] }, 'B'); fr.box(g, u + 0.05, u + 0.37, y + 0.43, y + 0.47, 0.27, 0.57, c(r.pick<RGB>([[176, 120, 60], [120, 72, 40], [222, 196, 130], [90, 60, 40]])), 'uB'); }
    else if (kind === 'ayakkabi') { for (let k = 0; k < 3; k++) { const d = 0.85 - k * 0.24, h = 0.22 + k * 0.24; fr.box(g, u, u + w, y + h - 0.03, y + h, d - 0.24, d, c([210, 210, 208]), 'B'); for (let i = 0; i < 2; i++) fr.box(g, u + 0.05 + i * 0.27, u + 0.24 + i * 0.27, y + h, y + h + 0.09, d - 0.2, d - 0.02, c(r.pick<RGB>([[30, 30, 32], [120, 74, 44], [230, 230, 228], [150, 34, 40], [60, 74, 110]])), 'uB'); } }
    else if (kind === 'aski') { if (u + 1.3 > u1) break; const p = c([150, 152, 154]); fr.box(g, u, u + 1.2, y + 1.5, y + 1.53, 0.5, 0.53, p, 'B'); for (const e of [u, u + 1.17]) fr.box(g, e, e + 0.03, y, y + 1.5, 0.5, 0.53, p, 'Btu'); for (let i = 0; i < 12; i++) fr.box(g, u + 0.08 + i * 0.09, u + 0.13 + i * 0.09, y + 0.62 + r.next() * 0.2, y + 1.5, 0.3, 0.72, c(bright()), 'B'); u += 0.9; }
    else if (r.chance(0.5)) { fr.box(g, u, u + 0.34, y, y + 0.34, 0.3, 0.64, c(bright()), 'B'); fr.box(g, u + 0.03, u + 0.31, y + 0.34, y + 0.58, 0.33, 0.61, c(bright()), 'uB'); }
    else for (let i = 0; i < 4; i++) fr.box(g, u + i * 0.09, u + 0.06 + i * 0.09, y, y + 0.95 + r.next() * 0.3, 0.25, 0.32, c(r.pick<RGB>([[176, 130, 80], [190, 40, 36], [60, 110, 70], [70, 74, 80]])), 'B');
  }
}
function blade(o: Out, fr: Frame, u: number, y: number, d0: number, w: number, h: number, spec: SignSpec, e: boolean, lod: number): void {
  const g = o.solid, th = 0.12, bg: RGB = e ? [250, 250, 250] : spec.bg, s = flat(bg, 0.01), rim = flat(e ? [205, 15, 25] : mixc(spec.bg, [20, 20, 20], 0.5));
  fr.box(g, u - 0.02, u + 0.02, y + h * 0.75, y + h * 0.75 + 0.04, 0, d0, flat([60, 60, 62]), 'f');
  fr.box(g, u - 0.02, u + 0.02, y + h * 0.2, y + h * 0.2 + 0.04, 0, d0, flat([60, 60, 62]), 'f');
  // iki yüz: duvara dik çerçeveler
  const nx = -fr.tz, nz = fr.tx, P0 = fr.p(u, 0, 0);
  const A = Frame.at(P0[0] - fr.tx * -th / 2, P0[2] - fr.tz * -th / 2, -nx, -nz); // sağ yüz (+t yönüne bakar)
  const B = Frame.at(P0[0] - fr.tx * th / 2, P0[2] - fr.tz * th / 2, nx, nz);
  for (const [f, x0] of [[A, -(d0 + w)], [B, d0]] as const) {
    const x1 = x0 + w, c = (x0 + x1) / 2;
    f.rect(g, x0, x1, y, y + h, 0, s);
    if (e) {
      for (const q of [[x0, x1, y, y + 0.05], [x0, x1, y + h - 0.05, y + h], [x0, x0 + 0.05, y, y + h], [x1 - 0.05, x1, y, y + h]] as const) f.rect(g, q[0], q[1], q[2], q[3], 0.004, flat([212, 17, 27], 0.01));
      putText(o.text, f, 'E', c, y + h * 0.2, h * 0.6, w, 0.012, { font: FONT.kalin, col: [212, 17, 27], lit: 0.01 });
    } else if (lod < 2 && spec.brand?.badge) spec.brand.badge(new Pen(g, f, c, y + h / 2, Math.min(w, h) * 0.4, 0.008, spec.fg, spec.bg, 14));
    else if (lod < 2) {
      const ws = spec.text.split(' '), m = Math.ceil(ws.length / 2), L = ws.length > 1 ? [ws.slice(0, m).join(' '), ws.slice(m).join(' ')] : [spec.text];
      L.forEach((q, i) => putText(o.text, f, q, c, y + (L.length === 1 ? h * 0.38 : i ? h * 0.18 : h * 0.57), h * 0.24, w * 0.88, 0.012, { font: spec.font, col: spec.fg, lit: 0.01 }));
    }
  }
  const P = fr.p.bind(fr), t = th / 2, x1 = d0 + w;
  g.quad(P(u - t, y, x1), P(u + t, y, x1), P(u + t, y + h, x1), P(u - t, y + h, x1), rim);
  g.quad(P(u - t, y + h, x1), P(u + t, y + h, x1), P(u + t, y + h, d0), P(u - t, y + h, d0), rim);
  g.quad(P(u - t, y, d0), P(u + t, y, d0), P(u + t, y, x1), P(u - t, y, x1), rim);
}
