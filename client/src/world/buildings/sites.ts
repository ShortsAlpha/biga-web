// Yerinde tanınan siteler (docs/gezi/baris-manco.md, "Villa tipleri"). Renk veriden (wc, rc) gelir; ev ev düzeltme tools/overrides.json ile.
import type { Ctx } from './landmarks';
import { edgesOf } from './landmarks';
import { Frame, type Surf } from './geo';
import { col } from './kit';
import { MODE } from './layers';
import { hex, mixc, Rng, scale, strHash, type RGB } from './rng';
import { chimney, dish, eaves, slopedRoof, solarHeater } from './roof';
import { decal } from './shops';
import { roofShape } from './skeleton';

/**
 * Doğankent ikizi: simetrik iki kat, her bina başka tek renk. Ortada iki beyaz seksiyonel garaj ve rampası, üstünde yan yana iki balkon
 * (biri camlı); iki uçta basamaklı, koyu ahşap sundurmalı giriş; kiremit kırma çatı, tuğla baca, güneş enerjisi.
 */
export function dogankent(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, b = P.b, r = new Rng(strHash(b.id)), y = P.y0 + 0.05, gf = 3, H = Math.max(5.8, b.h), bot = Math.min(...P.ground) - 0.6, E = edgesOf(P);
  const wc = hex(b.wc), wall: Surf = { layer: 'PLASTER', col: wc }, trim: RGB = mixc(wc, [250, 248, 242], 0.75), wood: Surf = { layer: 'WOOD', col: [92, 60, 40] }, F = b.front[0] ?? 0;
  const win = (f: Frame, u: number, w: number, y0: number, h: number, k: number) => {
    const v = (Math.round(u * 7) + k * 3) & 3; if (lod === 0) { f.box(g, u - w / 2 - 0.12, u + w / 2 + 0.12, y0 - 0.12, y0 + h + 0.12, 0, 0.03, col(trim), ''); f.box(g, u - w / 2 - 0.16, u + w / 2 + 0.16, y0 - 0.14, y0 - 0.06, 0, 0.13, { layer: 'MARBLE', col: [216, 212, 204] }); }
    f.pic(g, u - w / 2, u + w / 2, y0, y0 + h, lod === 0 ? 0.035 : 0.02, { layer: 'WIN_PVC', mode: MODE.SUB, variant: v, lit: 0.1 + r.next() * 0.85 });
  };
  E.forEach((f, e) => {
    const L = f.len; f.rect(g, 0, L, bot, y + 0.35, 0.02, { layer: 'RUBBLE', col: [176, 162, 144] }); f.rect(g, 0, L, y + 0.35, y + H, 0, wall); if (lod < 2) f.box(g, 0, L, y + gf - 0.09, y + gf + 0.09, 0, 0.04, col(trim), 'lr');
    if (L < 4) return; const m = L / 2;
    if (e !== F) { // yan ve arka yüz
      const n = Math.max(1, Math.round(L / 4.2)); for (let k = 0; k < n; k++) for (const q of [0, 1]) win(f, ((k + 0.5) * L) / n, q ? 1.4 : 1.2, y + (q ? gf + 0.95 : 1), q ? 1.35 : 1.25, k + q * 5);
      if (lod === 0) { f.box(g, 0.12, 0.22, y, y + H, 0, 0.1, col([214, 214, 210]), 'tu'); decal(o, f, 0, L, y + 0.3, y + 1.3, 0.01, 'DECAL2', 0, [200, 190, 176], 0.18, Math.round(L / 3)); } return;
    }
    const room = P.room[e]!, dep = Math.min(1.25, Math.max(0.6, room - 0.1));
    for (const s of [-1, 1]) {
      const a = m + s * 1.42, w = 1.26; // garaj kapısı ve rampası
      f.rect(g, a - w, a + w, y - 0.02, y + 2.2, 0.03, { layer: 'SIDING', col: [246, 246, 242] }); if (lod < 2) { for (const [x0, x1, y0, y1] of [[a - w - 0.1, a - w, y, y + 2.3], [a + w, a + w + 0.1, y, y + 2.3], [a - w, a + w, y + 2.2, y + 2.3]] as const) f.box(g, x0, x1, y0, y1, 0, 0.07, col(trim), ''); const q = P.ground[e]! + ((P.ground[(e + 1) % P.n]! - P.ground[e]!) * a) / L, d = Math.min(2.4, room - 0.1); if (d > 0.4) g.quad(f.p(a - w, q + 0.02, d), f.p(a + w, q + 0.02, d), f.p(a + w, y + 0.01, 0), f.p(a - w, y + 0.01, 0), { layer: 'FLAT', col: [150, 146, 138] }); }
      // balkon: solda camlı, sağda korkuluklu
      const u0 = s < 0 ? m - 2.8 : m + 0.08, u1 = u0 + 2.72, yb = y + gf; f.box(g, u0, u1, yb - 0.1, yb + 0.08, 0, dep, col(trim), ''); f.pic(g, u0 + 0.7, u1 - 0.7, yb + 0.1, yb + 2.2, 0.02, { layer: 'WIN_PVC2', mode: MODE.SUB, variant: s < 0 ? 1 : 2, lit: 0.3 + r.next() * 0.6 });
      if (s < 0) { const S = (x: number, z: number, x2: number, z2: number): void => { const p = f.p(x, 0, z), q = f.p(x2, 0, z2), k = Frame.edge(p[0], p[2], q[0], q[2]); k.rect(g, 0, k.len, yb + 0.08, yb + 0.95, 0, wall); k.pic(g, 0, k.len, yb + 0.95, yb + 2.35, 0, { layer: 'WIN_PVC2', mode: MODE.SUB, variant: 0, lit: 0.5 }); }; S(u0, dep, u1, dep); S(u1, dep, u1, 0); S(u0, 0, u0, dep); f.box(g, u0 - 0.05, u1 + 0.05, yb + 2.35, yb + 2.45, 0, dep + 0.06, col(trim), ''); }
      else if (lod < 2) { const R: Surf = { layer: 'RAIL', mode: MODE.SUBREP, variant: 0, col: [48, 46, 46] }; f.pic(o.cut, u0, u1, yb + 0.08, yb + 1.02, dep - 0.04, R, 3); for (const x of [u0 + 0.03, u1 - 0.03]) o.cut.quad(f.p(x, yb + 0.08, 0), f.p(x, yb + 0.08, dep - 0.04), f.p(x, yb + 1.02, dep - 0.04), f.p(x, yb + 1.02, 0), R, [0, 0, 1, 0, 1, 1, 0, 1]); }
      // uçtaki giriş: üç basamak, kapı, ahşap sundurma
      const u = s < 0 ? 1.75 : L - 1.75, D = Math.min(1.5, room - 0.2), top = y + 2.75; win(f, u, 1.3, y + gf + 0.95, 1.35, s + 9); if (lod === 2) continue;
      f.pic(g, u - 0.5, u + 0.5, y + 0.45, y + 2.5, 0.03, { layer: 'DOOR', mode: MODE.SUB, variant: s < 0 ? 0 : 1, lit: 0.5 }); if (D < 0.7) continue;
      f.box(g, u - 1.1, u + 1.1, bot, y + 0.45, 0, D, { layer: 'FLAT', col: [184, 176, 164] }); for (const k of [0, 1]) { const x0 = s < 0 ? u + 1.1 + k * 0.28 : u - 1.1 - (k + 1) * 0.28; f.box(g, x0, x0 + 0.28, bot, y + 0.3 - k * 0.15, 0.1, D, { layer: 'MARBLE', col: [196, 190, 180] }, ''); }
      for (const x of [u - 1.04, u + 1.04]) f.box(g, x - 0.055, x + 0.055, y + 0.45, top, D - 0.14, D - 0.03, wood, 'Btu'); f.box(g, u - 1.2, u + 1.2, top, top + 0.12, 0, D + 0.02, wood, '');
      const p = (x: number, h: number, z: number) => f.p(u + x, top + 0.12 + h, z), tile: Surf = { layer: 'TILE', col: mixc(hex(b.rc), [176, 88, 62], 0.5) }; g.quad(p(-1.35, 0, D + 0.12), p(1.35, 0, D + 0.12), p(1.35, 0.5, 0), p(-1.35, 0.5, 0), tile); g.quad(p(1.35, -0.02, D + 0.12), p(-1.35, -0.02, D + 0.12), p(-1.35, 0.48, 0), p(1.35, 0.48, 0), { ...wood, ao: 0.6 });
      if (lod === 0) { const R: Surf = { layer: 'RAIL', mode: MODE.SUBREP, variant: 1, col: [70, 46, 32] }; f.pic(o.cut, u - 1.04, u + 1.04, y + 0.45, y + 1.35, D - 0.08, R, 2); }
    }
  });
  const sh = roofShape(P.p, [], 0.5, 12), rc = mixc(hex(b.rc), [176, 88, 62], 0.5), at = slopedRoof(o, sh, y + H, 0.36, { layer: 'TILE', col: rc }, wall, lod, scale(rc, 0.8)); if (lod === 2) return;
  eaves(o, sh.ring, y + H, 0.18, [236, 234, 228], [214, 206, 192]); const f = E[F]!, L = f.len;
  for (const s of [-1, 1]) { const q = f.p(L / 2 + s * L * 0.24, 0, -5.2); chimney(g, q[0], q[2], at(q[0], q[2]) - 0.2, at(q[0], q[2]) + 1.1, 0.55, r); const h = f.p(L / 2 + s * L * 0.2, 0, -2.6); if (r.chance(0.7)) solarHeater(g, h[0], at(h[0], h[2]) + 0.1, h[2], lod, r); const t = f.p(L / 2 + s * L * 0.1, 0, -7); if (lod === 0) dish(g, t[0], at(t[0], t[2]), t[2], r); }
}
/** w1420850956..73: 454. Sokak'ın kuzeybatı yanı ve 401. Sokak'ın güneyi. */
export const SITES: Record<string, (c: Ctx) => void> = Object.fromEntries(Array.from({ length: 18 }, (_, i) => [`w14208509${56 + i}`, dogankent]));
