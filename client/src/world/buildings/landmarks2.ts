// Elle modellenen simge yapılar (2): okullar bölgesi, Ticaret Odası, köy otobüsleri büfesi, kavşak camisi, çevre yolu.
// registry.ts bu listeyi LANDMARKS ile birleştirir; kimlikler yalnız dosyanın sonunda durur.
import { brandOf, brandRow, peaks, Pen } from './brands';
import { board, edgesOf, ring as circle, xz, type Ctx } from './landmarks';
import { Frame, flatPoly, lathe, type Surf, type V3 } from './geo';
import { archWin, col, column, dome, drum, minaret } from './kit';
import { LAYER, MODE, type LayerName } from './layers';
import type { Prep } from './prep';
import { hex, Rng, scale, strHash, type RGB } from './rng';
import { eaves, slopedRoof, tris } from './roof';
import { shop } from './shops';
import { planShop } from './shopPlan';
import { roofShape } from './skeleton';
import { building } from './facade';
import { FONT, measure, putText, type FontId } from './text';

const TAU = Math.PI * 2;
const IRON: RGB = [34, 33, 32], WH: RGB = [244, 243, 238], RED: RGB = [206, 26, 34], NAVY: RGB = [28, 48, 104];
export const botOf = (P: Prep, d = 0.8): number => Math.min(...P.ground) - d;
/** (nx, nz) yönüne en çok bakan uzun kenar. */
const facing = (E: Frame[], nx: number, nz: number): number => { let b = 0, s = -1e9; E.forEach((f, i) => { const v = (-f.tz * nx + f.tx * nz) * f.len; if (v > s) { s = v; b = i; } }); return b; };

// ---------------------------------------------------------------- ortak parçalar
interface Grid { bay: number; w: number; h: number; sill: number; win: LayerName; wall: Surf; frame?: RGB; glass?: RGB; seed: number }
/** Kat kat pencereli duvar. `glass` verilirse pencere aynalı camdır. Dönüş: açıklık sayısı ve genişliği. */
function grid(c: Ctx, f: Frame, u0: number, u1: number, yb: number, fh: number, rows: number, q: Grid, blind = false): { n: number; s: number } {
  const g = c.o.solid, n = Math.max(1, Math.round((u1 - u0) / q.bay)), s = (u1 - u0) / n, w = Math.min(q.w, s - 0.3), top = yb + rows * fh;
  if (blind || w < 0.4) { f.rect(g, u0, u1, yb, top, 0, q.wall); return { n: 0, s }; }
  if (c.lod === 2 && !q.glass) { g.quad(f.p(u0, yb, 0), f.p(u1, yb, 0), f.p(u1, top, 0), f.p(u0, top, 0), { ...q.wall, mode: MODE.FACADE, variant: q.seed & 255, fac: [w / s, q.sill / fh, (q.sill + q.h) / fh, LAYER[q.win] / 255] }, [0, 0, n, 0, n, rows, 0, rows]); return { n, s }; }
  f.rect(g, u0, u1, yb, top, 0, q.wall);
  const fr = q.frame, b = 0.1;
  for (let r = 0; r < rows; r++) {
    const a = yb + r * fh + q.sill, t = a + q.h;
    if (c.lod === 2) { f.rect(g, u0 + (s - w) / 2, u1 - (s - w) / 2, a, t, 0.03, { layer: 'CURTAIN', col: q.glass, variant: r }); continue; }
    for (let k = 0; k < n; k++) {
      const m = u0 + (k + 0.5) * s, x0 = m - w / 2, x1 = m + w / 2;
      if (fr) { if (c.lod) f.rect(g, x0 - b, x1 + b, a - b, t + b, 0.03, col(fr)); else f.box(g, x0 - b, x1 + b, a - b, t + b, 0, 0.08, col(fr)); }
      const d = fr ? (c.lod ? 0.05 : 0.09) : 0.03;
      if (q.glass) f.rect(g, x0, x1, a, t, d, { layer: 'CURTAIN', col: q.glass, variant: (q.seed + k * 3 + r) & 255 });
      else { const h = (q.seed * 7 + k * 31 + r * 17) % 97; f.pic(g, x0, x1, a, t, d, { layer: q.win, mode: MODE.SUB, variant: h & 3, lit: 0.02 + h / 110 }); }
      if (!c.lod && !fr) f.box(g, x0 - 0.08, x1 + 0.08, a - 0.07, a, 0, 0.12, col([214, 210, 202]), 'u');
    }
  }
  return { n, s };
}
/** Düz çatı ve korkuluk duvarı. */
function parapet(c: Ctx, p: number[], y: number, h: number, wall: Surf, roof: Surf, t = 0.25): void {
  const g = c.o.solid, T = tris(p), n = p.length / 2; flatPoly(g, T.pts, T.t, y, roof);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, f = Frame.edge(p[i * 2]!, p[i * 2 + 1]!, p[j * 2]!, p[j * 2 + 1]!), L = f.len; f.rect(g, 0, L, y, y + h, 0, wall); if (c.lod === 2) continue; Frame.edge(p[j * 2]!, p[j * 2 + 1]!, p[i * 2]!, p[i * 2 + 1]!).rect(g, 0, L, y, y + h, -t, { ...wall, ao: 0.8 }); g.quad(f.p(0, y + h, 0), f.p(L, y + h, 0), f.p(L, y + h, -t), f.p(0, y + h, -t), wall); }
}
/** Eğimli çatı: `gable` verilen kenarlar kalkan duvarıdır. */
function pitched(c: Ctx, p: number[], y: number, eave: number, slope: number, tile: Surf, wall: Surf, gable: boolean[] = [], tMax = 20): number {
  const s = roofShape(p, gable, eave, tMax, gable.length > 0, c.lod === 2 ? 0.5 : 0.12); slopedRoof(c.o, s, y, slope, tile, wall, c.lod, tile.layer === 'TILE' ? scale(tile.col ?? WH, 0.85) : null); if (c.lod < 2) eaves(c.o, s.ring, y, 0.2, [232, 230, 224], [224, 222, 214]); return y + s.sk.maxT * slope;
}


/** Yazı ve altında ince gölgesi; gece ışıklı. */
export function sign(c: Ctx, f: Frame, s: string, u: number, y: number, cap: number, w: number, d: number, cc: RGB, font: FontId = FONT.kalin): void {
  if (c.lod === 2) return; if (!c.lod) putText(c.o.text, f, s, u + 0.04, y - 0.04, cap, w, d + 0.02, { font, col: [60, 58, 56] }); putText(c.o.text, f, s, u, y, cap, w, d + 0.08, { font, col: cc, lit: 0.01 });
}
interface Fence { h: number; wall: Surf; t?: number; rail?: RGB; mesh?: boolean; railH?: number; post?: RGB; postW?: number; step?: number; bricks?: RGB[] }
/** Bahçe duvarı: arazi boyunca parça parça; yola taşan parça çizilmez. */
function fence(c: Ctx, pts: [number, number][], q: Fence): void {
  if (c.lod === 2) return; const g = c.o.solid, t = q.t ?? 0.12, step = q.step ?? 4, pw = q.postW ?? 0.16, rh = q.rail ? (q.railH ?? 1) : 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i]!, [bx, bz] = pts[i + 1]!, F = Frame.edge(ax, az, bx, bz), n = Math.max(1, Math.round(F.len / step)), s = F.len / n;
    for (let k = 0; k < n; k++) {
      const a = F.p(k * s, 0, 0), b = F.p((k + 1) * s, 0, 0), ya = c.hAt(a[0], a[2]), yb = c.hAt(b[0], b[2]); if (c.onRoad(a[0], a[2]) || c.onRoad(b[0], b[2]) || c.onRoad((a[0] + b[0]) / 2, (a[2] + b[2]) / 2)) continue;
      const y = (ya + yb) / 2, lo = Math.min(ya, yb) - 0.4, f = Frame.edge(a[0], a[2], b[0], b[2]), top = y + q.h;
      f.box(g, 0, s, lo, top, -t, t, q.wall, 'Bulr'); if (!c.lod) f.box(g, 0, s, top, top + 0.06, -t - 0.04, t + 0.04, col(scale(q.wall.col ?? WH, 0.9)), 'Blr');
      if (q.bricks) { const back = Frame.edge(b[0], b[2], a[0], a[2]), bw = c.lod ? 1 : 0.5, bh = c.lod ? 0.42 : 0.21, r = new Rng(i * 131 + k * 17 + 5); for (const e of [f, back]) for (let m = 0, yy = y + 0.05; yy + bh <= top; m++, yy += bh) for (let u = m % 2 ? -bw / 2 : 0; u < s - 0.01; u += bw) { const v = Math.max(0, u), w = Math.min(s, u + bw); if (w - v > 0.08) e.rect(g, v + 0.02, w - 0.02, yy + 0.02, yy + bh - 0.02, t + 0.01, col(r.pick(q.bricks))); } }
      if (q.rail) f.pic(c.o.cut, 0, s, top + 0.04, top + rh, 0, q.mesh ? { layer: 'GRILLE', mode: MODE.SUBREP, variant: 3, col: q.rail } : { layer: 'RAIL', mode: MODE.SUBREP, variant: 0, col: q.rail }, Math.max(1, Math.round(s / (q.mesh ? 0.55 : 1.1))));
      if (q.post) for (const u of k === n - 1 ? [0, s] : [0]) f.box(g, u - pw, u + pw, lo, top + (q.mesh ? rh : 0.22), -pw, pw, col(q.post), 'Bu');
      c.solidRing(xz(f.p(0, 0, -t), f.p(0, 0, t), f.p(s, 0, t), f.p(s, 0, -t)));
    }
  }
}
/** Direkte bayrak: 0 Türk bayrağı, RGB verilirse düz renk flama. */
export function flag(c: Ctx, x: number, z: number, h: number, tx: number, tz: number, plain?: RGB, k0 = 1): void {
  const y = c.hAt(x, z), f = Frame.at(x, z, tx, tz), b = Frame.at(x, z, -tx, -tz), n = c.lod ? 2 : 6, W = 2.1 * k0, H = 1.4 * k0, g = c.o.solid; lathe(g, x, z, [[0.07 * k0 ** 0.6, y - 0.3], [0.04 * k0 ** 0.6, y + h], [0.09, y + h + 0.06], [0.01, y + h + 0.16]], c.lod ? 5 : 8, col([206, 208, 210]));
  if (c.lod === 2) return; const w = (t: number) => Math.sin(t * 7 + x) * 0.16 * t, dip = (t: number) => -0.22 * t * t;
  for (let i = 0; i < n; i++) { const p = i / n, q = (i + 1) / n, y0 = y + h - H, s: Surf = plain ? col(plain) : { layer: 'PAPER', mode: MODE.SUB, variant: 2 }; for (const e of [f, b]) { const k = e === f ? 1 : -1, A = e.p(k * W * p, y0 + dip(p), k * w(p)), B = e.p(k * W * q, y0 + dip(q), k * w(q)), up = (v: V3): V3 => [v[0], v[1] + H, v[2]]; if (k > 0) g.quad(A, B, up(B), up(A), s, [p, 0, q, 0, q, 1, p, 1]); else g.quad(B, A, up(A), up(B), s, [q, 0, p, 0, p, 1, q, 1]); } }
}
/** Selçuklu yıldızı kafesi: iki çapraz kareden sekiz köşeli yıldızlar, aralarında bağ. */
function selcuk(c: Ctx, f: Frame, u0: number, u1: number, y0: number, y1: number, d: number, cc: RGB, back: RGB): void {
  const g = c.o.solid, W = u1 - u0, H = y1 - y0; f.rect(g, u0, u1, y0, y1, d - 0.06, col(back)); if (c.lod === 2) { f.rect(g, u0 + 0.1, u1 - 0.1, y0 + 0.1, y1 - 0.1, d - 0.03, col([(cc[0] + back[0]) / 2, (cc[1] + back[1]) / 2, (cc[2] + back[2]) / 2])); return; }
  const s0 = 1.25, nx = Math.max(1, Math.round(W / s0)), ny = Math.max(1, Math.round(H / s0)), sx = W / nx, sy = H / ny, st = col(cc), bar = (x0: number, a0: number, x1: number, a1: number, w: number) => { const dx = x1 - x0, dy = a1 - a0, l = Math.hypot(dx, dy) || 1, px = (-dy / l) * w, py = (dx / l) * w; g.quad(f.p(x0 - px, a0 - py, d), f.p(x1 - px, a1 - py, d), f.p(x1 + px, a1 + py, d), f.p(x0 + px, a0 + py, d), st); };
  if (c.lod) for (let j = 0; j < ny; j++) f.pic(c.o.cut, u0, u1, y0 + j * sy, y0 + (j + 1) * sy, d, { layer: 'GRILLE', mode: MODE.SUBREP, variant: 0, col: cc }, nx);
  else for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const mx = u0 + (i + 0.5) * sx, my = y0 + (j + 0.5) * sy, rx = sx * 0.47, ry = sy * 0.47;
    for (const o of [0, Math.PI / 4]) for (let k = 0; k < 4; k++) { const a = o + (k * Math.PI) / 2, b = a + Math.PI / 2; bar(mx + Math.cos(a) * rx, my + Math.sin(a) * ry, mx + Math.cos(b) * rx, my + Math.sin(b) * ry, 0.035); }
    if (i) bar(mx - sx * 0.53, my, mx - rx, my, 0.03); if (j) bar(mx, my - sy * 0.53, mx, my - ry, 0.03);
  }
  for (const [a, b, m, n] of [[u0, u1, y0 - 0.06, y0 + 0.06], [u0, u1, y1 - 0.06, y1 + 0.06], [u0 - 0.06, u0 + 0.06, y0, y1], [u1 - 0.06, u1 + 0.06, y0, y1]] as const) f.box(g, a, b, m, n, 0, d + 0.03, st);
}
/** Vitrin: tek dörtgende bütün oda, önünde doğrama. */
export function vitrin(c: Ctx, f: Frame, u0: number, u1: number, y0: number, y1: number, d: number, layer: LayerName, frame: RGB, panes: number, lit = 0.05, seed = 0): void {
  const g = c.o.solid, w = u1 - u0, h = y1 - y0, m = Math.max(1, Math.ceil(w / 12)); for (let k = 0; k < m; k++) f.pic(g, u0 + (k * w) / m, u0 + ((k + 1) * w) / m, y0, y1, d, { layer, mode: MODE.SHOP, col: frame, lit, variant: (seed * 9 + k * 8) & 63, fac: [0, 0, Math.min(1, ((w / m) * 20) / 255), Math.min(1, (h * 20) / 255)] });
  const s = col(frame), t = 0.035; for (let k = 0; k <= panes; k++) { const u = u0 + (k * w) / panes; f.box(g, u - t, u + t, y0, y1, d, d + 0.05, s, 'tu'); } for (const y of [y0 + t, y1 - t]) f.box(g, u0, u1, y - t, y + t, d, d + 0.05, s, 'lr');
}
/** Cam kapılı giriş ve saçağı. */
function entrance(c: Ctx, f: Frame, m: number, y: number, w: number, h: number, d: number, frame: RGB, canopy: RGB, reach = 2.2, posts = true): void {
  const g = c.o.solid, n = Math.max(2, Math.round(w / 1.3)); f.box(g, m - w / 2 - 0.15, m + w / 2 + 0.15, y - 0.4, y + h + 0.15, d, d + 0.08, col(frame), 'u');
  vitrin(c, f, m - w / 2, m + w / 2, y, y + h, d + 0.09, 'S_OFFICE', frame, n);
  if (!reach) return; f.box(g, m - w / 2 - 0.7, m + w / 2 + 0.7, y + h + 0.15, y + h + 0.5, d, d + reach, col(canopy)); f.box(g, m - w / 2 - 0.7, m + w / 2 + 0.7, y - 0.7, y, d, d + reach, { layer: 'MARBLE', col: [206, 200, 190] }, 'u');
  if (posts && c.lod < 2) for (const s of [-1, 1]) { const p = f.p(m + s * (w / 2 + 0.45), 0, d + reach - 0.25); lathe(g, p[0], p[2], [[0.11, y], [0.11, y + h + 0.15]], 8, col([206, 208, 208])); c.solidRing(circle(p[0], p[2], 0.16, 6)); }
}

// ---------------------------------------------------------------- İÇDAŞ Fen Lisesi: beyaz cephe, kahve bantlar, mavi ayna cam, Selçuklu kafes, kahve giriş kulesi
const BROWN: RGB = [112, 74, 54], MIRROR: RGB = [92, 146, 204];
function fenLisesi(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, bot = botOf(P), fh = 3.5, H = fh * 4, E = edgesOf(P), wall: Surf = { layer: 'PANEL', col: WH }, br: Surf = { layer: 'PANEL', col: BROWN }, S = facing(E, 0.2, 1), T = 9;
  E.forEach((f, e) => {
    const L = f.len; f.rect(g, 0, L, bot, y + 0.4, 0, { ...br, ao: 0.75 }); if (e !== T) grid(c, f, 0, L, y + 0.4, fh - 0.1, 4, { bay: 2.7, w: 1.55, h: 2.35, sill: 0.62, win: 'WIN_ANTH', wall, glass: MIRROR, seed: e * 5 }, L < 2.6);
    else f.rect(g, 0, L, y, y + H, 0, br);
    for (let i = 1; i <= 4; i++) f.box(g, 0, L, y + i * (fh - 0.1) + 0.1, y + i * (fh - 0.1) + 0.56, 0, 0.1, br, lod ? 'lru' : 'lr');
    if (lod < 2 && L > 8 && e !== T) for (const u of [0.35, L - 0.35]) f.box(g, u - 0.35, u + 0.35, y, y + H + 0.1, 0, 0.16, br, 'tu');
  });
  // caddeye bakan güney yüzün batı yarısı ve girişin iki yanındaki bloklar: beyaz Selçuklu kafes
  const s = E[S]!; selcuk(c, s, 1.2, 9.4, y + fh + 0.55, y + H - 0.1, 0.3, [250, 250, 247], [150, 142, 134]); selcuk(c, E[2]!, 0.5, E[2]!.len - 0.5, y + fh + 0.55, y + H - 0.1, 0.3, [250, 250, 247], [150, 142, 134]);
  pitched(c, P.p, y + H, 0.55, 0.13, { layer: 'METAL', col: hex(P.b.rc) }, wall);
  // giriş kulesi: batı yüzün ortasında, avluya bakar
  const f = E[T]!, L = f.len, m = L / 2, D = 1.7, yT = y + H + 3.4, x0 = 0.2, x1 = L - 0.2;
  f.box(g, x0, x1, bot, yT, -5, D, br, 'Bu'); f.box(g, x0 - 0.15, x1 + 0.15, yT, yT + 0.25, -5.1, D + 0.15, col([88, 58, 44]), 'B'); c.solidRing(xz(f.p(x0, 0, 0), f.p(x0, 0, D), f.p(x1, 0, D), f.p(x1, 0, 0)));
  f.rect(g, m - 2.1, m + 2.1, y + 3.7, y + H - 0.3, D + 0.04, { layer: 'CURTAIN', col: MIRROR, variant: 3 }); if (lod < 2) for (const u of [m - 2.1, m, m + 2.1]) f.box(g, u - 0.09, u + 0.09, y + 3.6, y + H - 0.2, D, D + 0.16, col([232, 230, 224]), 'u');
  for (const u of [m - 3.5, m + 3.5]) f.rect(g, u - 0.55, u + 0.55, y + 3.9, y + H - 0.5, D + 0.03, { layer: 'CURTAIN', col: MIRROR, variant: 7 });
  entrance(c, f, m, y + 0.15, 4.4, 2.75, D, [40, 42, 46], [74, 50, 38]);
  sign(c, f, 'İÇDAŞ FEN LİSESİ', m, y + H + 0.55, 0.62, L - 1.2, D, [255, 255, 255]);
  if (lod < 2) { f.box(g, m - 2.3, m + 2.3, y + H + 1.55, y + H + 2.95, D, D + 0.12, board([248, 248, 246])); putText(o.text, f, 'İÇ', m - 1.12, y + H + 1.85, 0.8, 1.2, D + 0.15, { font: FONT.kalin, col: RED, lit: 0.01 }); putText(o.text, f, 'DAŞ', m + 0.62, y + H + 1.85, 0.8, 2.4, D + 0.15, { font: FONT.kalin, col: NAVY, lit: 0.01 }); }
  // caddede beyaz duvar üstünde siyah demir çit; ortada kapı boşluğu
  const w: Fence = { h: 0.75, wall: { layer: 'PLASTER', col: WH }, rail: IRON, railH: 1.25, post: WH, postW: 0.2 }; fence(c, [[267, -142], [299, -141]], w); fence(c, [[306, -140.6], [327, -140], [369, -139]], w);
  court(c, 268.5, -175.5, 0.998, -0.06, 24, 14);
  for (let i = 0; i < 3; i++) flag(c, 311 + i * 0.4, -181 + i * 4.2, 9, 0.2, 0.98, i === 1 ? undefined : i ? [240, 240, 240] : [30, 74, 158]);
}
/** Basketbol sahası: kiremit zemin, beyaz çizgiler, iki pota. */
function court(c: Ctx, x: number, z: number, tx: number, tz: number, L: number, W: number): void {
  const g = c.o.solid, f = Frame.at(x, z, tx, tz), n = c.lod === 2 ? 2 : 6, H = (u: number, d: number) => { const p = f.p(u, 0, d); return c.hAt(p[0], p[2]); };
  const flat = (u0: number, u1: number, d0: number, d1: number, e: number, s: Surf) => { const P = (u: number, d: number): V3 => f.p(u, H(u, d) + e, d); g.quad(P(u0, d1), P(u1, d1), P(u1, d0), P(u0, d0), s); };
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) flat(-L / 2 - 1 + ((L + 2) * i) / n, -L / 2 - 1 + ((L + 2) * (i + 1)) / n, -W / 2 - 1 + ((W + 2) * j) / 4, -W / 2 - 1 + ((W + 2) * (j + 1)) / 4, 0.07, { layer: 'PLASTER', col: [186, 88, 70] }); if (c.lod === 2) return;
  const ln = col([240, 238, 232]), q = 0.05; for (let i = 0; i < 6; i++) { const a = -L / 2 + (L * i) / 6, b = a + L / 6; for (const d of [-W / 2, W / 2]) flat(a, b, d - q, d + q, 0.1, ln); } for (let j = 0; j < 4; j++) { const a = -W / 2 + (W * j) / 4; for (const u of [-L / 2, 0, L / 2]) flat(u - q, u + q, a, a + W / 4, 0.1, ln); }
  for (const s of [-1, 1]) {
    for (const d of [-1.8, 1.8]) flat(Math.min(s * (L / 2), s * (L / 2 - 5)), Math.max(s * (L / 2), s * (L / 2 - 5)), d - q, d + q, 0.1, ln); flat(s * (L / 2 - 5) - q, s * (L / 2 - 5) + q, -1.8, 1.8, 0.1, ln);
    const u = s * (L / 2 + 0.5), y = H(u, 0), k = f.p(u, 0, 0), e = Frame.at(k[0], k[2], -f.tz * s, f.tx * s); lathe(g, k[0], k[2], [[0.1, y - 0.3], [0.09, y + 3.1]], 8, col([60, 88, 150])); c.solidRing(circle(k[0], k[2], 0.16, 6)); // e'nin dış yönü sahaya bakar
    for (const v of [e]) { v.box(g, -0.05, 0.05, y + 2.95, y + 3.1, 0, 1.2, col([60, 88, 150])); v.box(g, -0.9, 0.9, y + 2.75, y + 3.85, 1.2, 1.25, col([246, 246, 244]), 'B'); v.box(g, -0.3, 0.3, y + 2.95, y + 3.4, 1.25, 1.26, col(RED)); v.rect(g, -0.25, 0.25, y + 3.0, y + 3.35, 1.265, col([246, 246, 244])); }
    const r = e.p(0, 0, 1.6); lathe(g, r[0], r[2], [[0.23, y + 3.03], [0.23, y + 3.07]], 12, col([226, 92, 30])); lathe(c.o.cut, r[0], r[2], [[0.12, y + 2.65], [0.22, y + 3.03]], 8, { layer: 'GRILLE', mode: MODE.SUBREP, variant: 0, col: [240, 240, 240] }, { ureps: 4 });
  }
}

// ---------------------------------------------------------------- Pansiyon: 5 kat, beyaz-kahve bölmeler, antrasit zemin, düşey desenli kafes, ortada koyu cam
const ANTH: RGB = [84, 88, 95], NIGHT_ROOF: RGB = [70, 78, 94];
function pansiyon(c: Ctx): void {
  const { P } = c, g = c.o.solid, y = P.y0, bot = botOf(P), gf = 3.6, fh = 3.2, H = gf + fh * 4, E = edgesOf(P), W = facing(E, -1, 0.2), wh: Surf = { layer: 'PANEL', col: WH }, br: Surf = { layer: 'PANEL', col: [140, 98, 70] }, an: Surf = { layer: 'PANEL', col: ANTH };
  E.forEach((f, e) => {
    const L = f.len, long = L > 40; f.rect(g, 0, L, bot, y + 0.3, 0, { ...an, ao: 0.7 });
    if (!long) { grid(c, f, 0, L, y + 0.3, gf - 0.3, 1, { bay: 3.2, w: 1.7, h: 1.6, sill: 0.95, win: 'WIN_ANTH', wall: an, seed: e }); grid(c, f, 0, L, y + gf, fh, 4, { bay: 3.2, w: 1.5, h: 1.65, sill: 0.9, win: 'WIN_ANTH', wall: e % 2 ? wh : br, seed: e * 9 }); return; }
    grid(c, f, 0, L, y + 0.3, gf - 0.3, 1, { bay: 3.4, w: 2, h: 1.7, sill: 0.9, win: 'WIN_ANTH', wall: an, seed: e * 3 });
    const m = L / 2, mid = 4.6, side = m - mid, n = 4, s = side / n, k = 1.5; // iki yanda dörder bölme; bölme arası kafes şerit
    for (const base of [0, m + mid]) for (let i = 0; i < n; i++) { const a = base + i * s, b = a + s; grid(c, f, a, b - k, y + gf, fh, 4, { bay: 3.1, w: 1.6, h: 1.7, sill: 0.85, win: 'WIN_ANTH', wall: (i + (base ? 1 : 0)) % 2 ? br : wh, seed: e * 11 + i }); selcuk(c, f, b - k, b, y + gf + 0.2, y + H - 0.2, 0.22, i % 2 ? [240, 238, 232] : [226, 206, 178], [112, 80, 60]); }
    f.rect(g, m - mid, m + mid, y + gf, y + H, 0, an); f.box(g, 0, L, y + gf - 0.12, y + gf + 0.12, 0, 0.14, col([226, 224, 218]), 'lr');
    if (e !== W) { grid(c, f, m - mid, m + mid, y + gf, fh, 4, { bay: 3, w: 2, h: 2.2, sill: 0.5, win: 'WIN_ANTH', wall: an, seed: 5 }); return; }
    f.box(g, m - mid, m + mid, y + gf - 0.2, y + H + 1.1, 0, 0.55, an, ''); f.rect(g, m - mid + 0.5, m + mid - 0.5, y + gf + 0.3, y + H - 0.9, 0.58, { layer: 'CURTAIN', col: [70, 84, 98], variant: 2 });
    entrance(c, f, m, y + 0.15, 5.4, 2.8, 0.05, [36, 38, 42], ANTH, 3); sign(c, f, 'İÇDAŞ FEN LİSESİ PANSİYONU', m, y + H + 0.02, 0.52, mid * 2 - 0.6, 0.55, [255, 255, 255]);
  });
  pitched(c, P.p, y + H, 0.6, 0.32, { layer: 'TILE', col: NIGHT_ROOF }, wh);
}

// ---------------------------------------------------------------- Ayşe Doğan MTAL: 2 kat, kırmızı çerçeveler, antrasit uç cephe, kiremit; leylak duvar
function ayseDogan(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, bot = botOf(P), fh = 3.6, H = 7.4, E = edgesOf(P), wl: Surf = { layer: 'PLASTER', col: [246, 244, 238] }, an: Surf = { layer: 'PANEL', col: ANTH }, N = facing(E.map((f) => (f.len > 5 && f.oz < P.cz - 12 ? f : Frame.edge(0, 0, 1e-3, 0))), 0, -1), nb = [(N + P.n - 1) % P.n, N, (N + 1) % P.n], R: RGB = [200, 34, 38];
  E.forEach((f, e) => {
    const L = f.len; f.rect(g, 0, L, bot, y + 0.55, 0, { layer: 'PLASTER', col: [150, 146, 142], ao: 0.85 });
    if (nb.includes(e)) { f.rect(g, 0, L, y + 0.55, y + H, 0, an); return; }
    grid(c, f, 0, L, y + 0.55, fh - 0.15, 2, { bay: 3, w: 1.9, h: 1.7, sill: 0.85, win: 'WIN_PVC2', wall: wl, frame: R, seed: e * 7 }, L < 2.4 || P.blocked[e]!);
    if (lod < 2 && L > 3) f.box(g, 0, L, y + fh + 0.38, y + fh + 0.52, 0, 0.08, col([222, 218, 210]), 'lr');
  });
  pitched(c, P.p, y + H, 0.6, 0.42, { layer: 'TILE', col: [204, 104, 76] }, wl);
  // uç cephe: çatının önüne yükselen antrasit duvar, üstünde okul adı
  const f = E[N]!, L = f.len, m = L / 2, D = 0.7; f.box(g, -D, L + D, bot, y + H + 1.6, -0.3, D, an, 'Bu'); c.solidRing(xz(f.p(-D, 0, 0), f.p(-D, 0, D), f.p(L + D, 0, D), f.p(L + D, 0, 0))); f.rect(g, 0.5, L - 0.5, y + 1.1, y + 3.3, D + 0.03, { layer: 'CURTAIN', col: [104, 120, 138] });
  if (lod < 2) { const t = (s: string, yy: number, cap: number) => sign(c, f, s, m, yy, cap, L - 0.2, D, [255, 255, 255]); t('T.C. MİLLİ EĞİTİM BAKANLIĞI', y + 7.95, 0.26); t('AYŞE DOĞAN', y + 6.4, 0.78); t('MESLEKİ VE TEKNİK', y + 5.4, 0.52); t('ANADOLU LİSESİ', y + 4.4, 0.62); }
  entrance(c, E[facing(E, -1, 0)]!, E[facing(E, -1, 0)]!.len / 2, y + 0.2, 2.8, 2.4, 0, R, [226, 224, 218], 1.8);
  const lilac: Fence = { h: 0.85, wall: { layer: 'PLASTER', col: [196, 178, 214] }, rail: [44, 118, 72], mesh: true, railH: 1.3, post: [44, 118, 72], postW: 0.05, step: 3 }; fence(c, [[230.5, -72], [238, -121.5], [243, -123.5], [288, -122.5]], lilac); fence(c, [[293, -122.4], [320, -121.4], [321, -101]], lilac);
  bufe17(c);
}
/** Bahçedeki turuncu-lacivert tek katlı ek bina; piramit çatılı. */
function ekBina(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, bot = botOf(P), H = 4.1, OR: RGB = [238, 122, 34], E = edgesOf(P);
  E.forEach((f, e) => {
    const L = f.len, n = Math.max(2, Math.round(L / 3)), s = L / n; f.rect(g, 0, L, bot, y + 0.9, 0, col(NAVY, 0.9));
    for (let k = 0; k < n; k++) { const nv = k % 3 === 1, a = k * s, w: Surf = { layer: 'PLASTER', col: nv ? NAVY : OR }; f.rect(g, a, a + s, y + 0.9, y + H - 0.5, 0, w); if (lod < 2 && !(e === facing(E, 0, -1) && k === n >> 1)) { f.box(g, a + s * 0.17, a + s * 0.83, y + 1.1, y + 2.85, 0, 0.06, col([240, 240, 238]), 'u'); f.pic(g, a + s * 0.19, a + s * 0.81, y + 1.15, y + 2.8, 0.07, { layer: 'WIN_PVC2', mode: MODE.SUB, variant: (k + e) & 3, lit: 0.2 + ((k * 13 + e) % 7) / 10 }); } }
    f.box(g, -0.05, L + 0.05, y + H - 0.5, y + H, 0, 0.12, col(NAVY)); if (e === facing(E, 0, -1)) entrance(c, f, (((n >> 1) + 0.5) * L) / n, y + 0.1, 2.2, 2.4, 0, NAVY, OR, 1.6);
  });
  pitched(c, P.p, y + H, 0.5, 0.2, { layer: 'METAL', col: [222, 222, 218] }, col(OR));
}
/** Spor salonu / atölye: beyaz çelik gövde, kiremit renkli alçak beşik çatı, yüksek ışıklık şeridi. */
function sporSalonu(c: Ctx): void {
  const { P, lod } = c, g = c.o.solid, y = P.y0, bot = botOf(P), H = 8.2, E = edgesOf(P), w: Surf = { layer: 'METAL', col: [240, 241, 240] }, N = facing(E, 0, -1), S = facing(E, 0, 1);
  E.forEach((f, e) => { const L = f.len; f.rect(g, 0, L, bot, y + 1.1, 0, { layer: 'PLASTER', col: [168, 170, 172], ao: 0.85 }); f.rect(g, 0, L, y + 1.1, y + H, 0, w); f.box(g, 0, L, y + 1.05, y + 1.2, 0, 0.06, col([60, 90, 150]), 'lr'); const n = Math.round(L / 4.4), s = L / n; if (lod === 2) { f.rect(g, 0.6, L - 0.6, y + H - 2.2, y + H - 0.8, 0.03, { layer: 'CURTAIN', col: [150, 180, 200] }); return; } for (let k = 0; k < n; k++) { f.rect(g, k * s + 0.4, (k + 1) * s - 0.4, y + H - 2.2, y + H - 0.8, 0.04, { layer: 'CURTAIN', col: [150, 180, 200], variant: k + e }); if (k) f.box(g, k * s - 0.14, k * s + 0.14, y, y + H, 0, 0.18, col([226, 228, 228]), 'tu'); } });
  pitched(c, P.p, y + H, 0.4, 0.17, { layer: 'METAL', col: hex(P.b.rc) }, w, E.map((_, i) => i === N || i === S));
  const f = E[N]!, m = f.len / 2; entrance(c, f, m, y + 0.1, 4.2, 2.7, 0, [60, 90, 150], [236, 238, 238], 2); sign(c, f, 'SPOR SALONU', m, y + 4.4, 0.75, 12, 0, [36, 78, 158]);
}

// ---------------------------------------------------------------- 4 katlı yeni okullar: ortak gövde
interface School { wall: Surf; alt: Surf; base: Surf; fin?: RGB; finEvery?: number; name?: string; nameCol?: RGB; door: number; roof: RGB; floors: number; win?: LayerName; old?: boolean }
function school(c: Ctx, q: School): Frame[] {
  const { P, lod } = c, g = c.o.solid, y = P.y0, bot = botOf(P), gf = 3.6, fh = 3.35, up = q.floors - 1, H = gf + fh * up, E = edgesOf(P), r = new Rng(strHash(P.b.id));
  E.forEach((f, e) => {
    const L = f.len; f.rect(g, 0, L, bot, y + 0.35, 0, { ...q.base, ao: 0.7 }); grid(c, f, 0, L, y + 0.35, gf - 0.35, 1, { bay: 3.3, w: 2.2, h: 1.75, sill: 0.8, win: q.win ?? 'WIN_ANTH', wall: q.base, seed: e * 3 + 1 }, P.blocked[e]);
    // uçlarda ve ortada ikinci renk bölmeler
    const n = Math.max(1, Math.round(L / 11)), s = L / n; let G = { n: 0, s: 1 }; if (up) for (let k = 0; k < n; k++) { const a = k * s; G = grid(c, f, a, a + s, y + gf, fh, up, { bay: 3.3, w: 2.1, h: 1.8, sill: 0.8, win: q.win ?? 'WIN_ANTH', wall: k % 2 === (n > 2 ? 0 : 1) ? q.alt : q.wall, seed: e * 7 + k }, P.blocked[e]); if (q.fin && !P.blocked[e]) for (let b = 0; b <= G.n; b++) if ((b + k * G.n + e) % (q.finEvery ?? 1) === 0) { const u = Math.max(0.42, Math.min(L - 0.42, a + b * G.s)), t = y + H + (r.chance(0.3) ? 0.5 : 0); f.box(g, u - 0.42, u + 0.42, y + gf, t, 0, lod === 2 ? 0.06 : 0.22, col(q.fin), lod === 2 ? 'lrtu' : 'u'); } }
    f.box(g, 0, L, y + gf - 0.14, y + gf + 0.1, 0, 0.12, col([230, 229, 224]), 'lr'); if (lod < 2 && up) f.box(g, 0, L, y + H - 0.3, y + H, 0, 0.1, q.alt, 'lr');
  });
  pitched(c, P.p, y + H, 0.6, q.old ? 0.42 : 0.33, { layer: 'TILE', col: q.roof }, q.wall);
  const f = E[q.door]!, m = f.len / 2, W = 7; if (up > 1) { f.box(g, m - W / 2, m + W / 2, y + gf, y + H + 0.9, 0, 0.8, q.fin ? col(q.fin) : q.alt); f.rect(g, m - W / 2 + 0.8, m + W / 2 - 0.8, y + gf + 0.5, y + H - 1.2, 0.83, { layer: 'CURTAIN', col: [92, 120, 146], variant: 4 }); }
  entrance(c, f, m, y + 0.15, 4.6, 2.75, 0.05, [40, 42, 46], q.fin ?? [90, 66, 52], 2.8);
  if (q.name) { const cc = q.nameCol ?? [255, 255, 255], long = q.name.length > 20; if (long) { const i = q.name.lastIndexOf(' ', Math.ceil(q.name.length / 2) + 3); sign(c, f, q.name.slice(0, i), m, y + H + 0.1, 0.46, W - 0.4, 0.8, cc); sign(c, f, q.name.slice(i + 1), m, y + H - 0.62, 0.46, W - 0.4, 0.8, cc); } else sign(c, f, q.name, m, y + H - 0.4, 0.62, W - 0.4, 0.8, cc); }
  return E;
}
const upTr = (s: string | undefined, d: string) => (s ?? d).toLocaleUpperCase('tr-TR');
/** Mavi-beyaz okul: canlı mavi düşey paneller, antrasit zemin; bahçe duvarı renkli tuğla boyalı, turkuaz babalı. */
function maviOkul(c: Ctx): void {
  const BL: RGB = [22, 104, 214], E = edgesOf(c.P); school(c, { wall: { layer: 'PANEL', col: [248, 249, 248] }, alt: { layer: 'PANEL', col: [248, 249, 248] }, base: { layer: 'PANEL', col: ANTH }, fin: BL, finEvery: 2, name: upTr(c.P.b.name, ''), door: facing(E, 0, -1), roof: NIGHT_ROOF, floors: 4 });
  const w: Fence = { h: 1.3, wall: { layer: 'PLASTER', col: [236, 230, 218] }, post: [36, 184, 186], postW: 0.24, bricks: [[222, 62, 54], [244, 190, 44], [62, 156, 88], [54, 120, 204], [240, 128, 44], [148, 86, 168], [238, 236, 228]] };
  fence(c, [[508, -145.5], [530, -152.6]], w); fence(c, [[537, -155], [562, -161.6]], w); fence(c, [[545.4, -76.5], [546.4, -65.4], [565, -81]], w); fence(c, [[571, -86], [594, -105.2], [590.6, -122]], w);
}
const beyazKahve = (wall: RGB, alt: RGB, dx: number, dz: number, name?: string) => (c: Ctx): void => { school(c, { wall: { layer: 'PANEL', col: wall }, alt: { layer: 'PANEL', col: alt }, base: { layer: 'PANEL', col: [120, 92, 74] }, name: name ?? (c.P.b.name ? upTr(c.P.b.name, '') : undefined), door: facing(edgesOf(c.P), dx, dz), roof: hex(c.P.b.rc), floors: c.P.b.f }); };
/** Kıbrıs Şehitleri bahçesinin arkasındaki turkuaz-sarı boyalı eski blok. */
function eskiBlok(c: Ctx): void { const E = edgesOf(c.P), l = E.reduce((a, f, i) => (f.len > E[a]!.len ? i : a), 0); school(c, { wall: { layer: 'PLASTER', col: [62, 186, 184] }, alt: { layer: 'PLASTER', col: [246, 204, 74] }, base: { layer: 'PLASTER', col: [246, 204, 74] }, door: l, roof: hex(c.P.b.rc), floors: 3, win: 'WIN_PVC2', old: true }); }

// ---------------------------------------------------------------- Sarı anaokulu: tek kat, kiremit; oyun parkı ve kamelya
function anaokulu(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, bot = botOf(P), H = 3.7, E = edgesOf(P), N = facing(E, 0, -1), ye: Surf = { layer: 'PLASTER', col: [250, 204, 52] }, kid: RGB[] = [[226, 60, 56], [52, 128, 214], [66, 170, 92], [240, 128, 44]];
  E.forEach((f, e) => {
    const L = f.len; f.rect(g, 0, L, bot, y + 0.6, 0, { layer: 'PLASTER', col: [70, 150, 206], ao: 0.85 }); f.rect(g, 0, L, y + 0.6, y + H, 0, ye); if (lod === 2) return; const n = Math.max(1, Math.round(L / 3.1)), s = L / n;
    for (let k = 0; k < n; k++) { const m = (k + 0.5) * s; if (e === N && k === n >> 1) continue; f.box(g, m - 1, m + 1, y + 1, y + 2.75, 0, 0.07, col(kid[(k + e) % 4]!)); f.pic(g, m - 0.88, m + 0.88, y + 1.12, y + 2.63, 0.08, { layer: 'WIN_PVC2', mode: MODE.SUB, variant: (k + e) & 3, lit: 0.3 }); if (lod === 0) for (let q = 0; q < 5; q++) { const a = (q / 5) * TAU, u = (k + 1) * s, p = kid[(k + e + 1) % 4]!; if (k < n - 1) f.rect(g, u + Math.cos(a) * 0.16 - 0.08, u + Math.cos(a) * 0.16 + 0.08, y + 1.6 + Math.sin(a) * 0.16 - 0.08, y + 1.6 + Math.sin(a) * 0.16 + 0.08, 0.02, col(p)); } }
  });
  const f = E[N]!, m = ((Math.max(1, Math.round(f.len / 3.1)) >> 1) + 0.5) * (f.len / Math.max(1, Math.round(f.len / 3.1))); entrance(c, f, m, y + 0.1, 2, 2.3, 0, [226, 60, 56], [226, 60, 56], 1.6); if (lod < 2) { f.box(g, m - 2.4, m + 2.4, y + 2.5, y + 3.12, 1.5, 1.66, board([250, 250, 246]), 'B'); putText(o.text, f, upTr(P.b.name, 'ANAOKULU'), m, y + 2.66, 0.32, 4.5, 1.69, { font: FONT.kalin, col: [30, 84, 170], lit: 0.01 }); }
  pitched(c, P.p, y + H, 0.7, 0.42, { layer: 'TILE', col: [200, 100, 72] }, ye); if (lod === 2) return;
  // oyun parkı: iki kule, kaydırak, salıncak; yanında kamelya
  const B = Frame.at(423.5, -112, 0.98, -0.17), gy = (u: number, d: number) => { const p = B.p(u, 0, d); return c.hAt(p[0], p[2]); }, post = (u: number, d: number, h: number, cc: RGB) => { const p = B.p(u, 0, d); lathe(g, p[0], p[2], [[0.07, gy(u, d) - 0.2], [0.07, gy(u, d) + h]], 6, col(cc)); };
  for (const [u, k] of [[-2.2, 0], [2.2, 1]] as const) { const q = gy(u, 0); for (const a of [-0.7, 0.7]) for (const d of [-0.7, 0.7]) post(u + a, d, 2.7, kid[k + 1]!); B.box(g, u - 0.8, u + 0.8, q + 1.2, q + 1.3, -0.8, 0.8, col([120, 124, 128]), 'B'); const A = B.p(u, q + 3.5, 0); for (let i = 0; i < 4; i++) { const w = [[-0.95, 0.95], [0.95, 0.95], [0.95, -0.95], [-0.95, -0.95]] as const, [a, b] = w[i]!, [a2, b2] = w[(i + 1) % 4]!; g.quad(B.p(u + a, q + 2.65, b), B.p(u + a2, q + 2.65, b2), A, A, col(kid[k * 3]!)); } }
  { const q = gy(0, 0); B.box(g, -1.4, 1.4, q + 1.2, q + 1.28, -0.5, 0.5, col([226, 60, 56]), 'B'); const sl = (u: number, d0: number, d1: number, cc: RGB) => { g.quad(B.p(u - 0.28, q + 0.2, d1), B.p(u + 0.28, q + 0.2, d1), B.p(u + 0.28, q + 1.28, d0), B.p(u - 0.28, q + 1.28, d0), col(cc)); for (const s of [-0.28, 0.28]) { const a = B.p(u + s, q + 0.2, d1), b = B.p(u + s, q + 1.28, d0), a2: V3 = [a[0], a[1] + 0.2, a[2]], b2: V3 = [b[0], b[1] + 0.2, b[2]]; g.quad(a, b, b2, a2, col(cc)); g.quad(b, a, a2, b2, col(cc)); } }; sl(-2.2, 0.8, 3, [250, 204, 52]); sl(2.2, 0.8, 3, [66, 170, 92]); c.solidRing(xz(B.p(-3, 0, -0.8), B.p(-3, 0, 0.8), B.p(3, 0, 0.8), B.p(3, 0, -0.8))); }
  const kx = 422, kz = -99.5, q = c.hAt(kx, kz), wd: Surf = { layer: 'WOOD', col: [150, 100, 64] }; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, b = ((i + 1) / 6) * TAU, X = kx + Math.cos(a) * 1.8, Z = kz - Math.sin(a) * 1.8; lathe(g, X, Z, [[0.08, q - 0.2], [0.08, q + 2.3]], 6, wd); c.solidRing(circle(X, Z, 0.14, 5)); const k = Frame.edge(X, Z, kx + Math.cos(b) * 1.8, kz - Math.sin(b) * 1.8); if (i) { k.box(g, 0, k.len, q + 0.4, q + 0.46, -0.4, 0, wd, 'B'); k.pic(o.cut, 0, k.len, q + 0.45, q + 0.95, 0, { layer: 'RAIL', mode: MODE.SUBREP, variant: 3, col: [150, 100, 64] }, 1); } } lathe(g, kx, kz, [[2.4, q + 2.2], [2.4, q + 2.3], [0.05, q + 3.4]], 6, { layer: 'TILE', col: [196, 98, 72] }, { flat: true });
}

// ---------------------------------------------------------------- Ticaret ve Sanayi Odası: 3 kat beyaz gövde, siyah camlı kule, bayraklar
function ticaretOdasi(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, bot = botOf(P), gf = 4, fh = 3.6, H = gf + fh * 2, E = edgesOf(P), F = facing(E, -0.85, 0.5), wh: Surf = { layer: 'PANEL', col: [250, 250, 248] }, bk: RGB = [44, 50, 58];
  E.forEach((f, e) => {
    const L = f.len, bl = P.blocked[e]!; f.rect(g, 0, L, bot, y + 0.2, 0, { ...wh, col: [120, 122, 126], ao: 0.7 }); if (L < 2.4 || bl) { f.rect(g, 0, L, y + 0.2, y + H, 0, wh); return; }
    grid(c, f, 0, L, y + 0.2, gf - 0.8, 1, { bay: 3.2, w: 2.3, h: 2.3, sill: 0.5, win: 'WIN_ANTH', wall: wh, glass: bk, seed: e }); f.box(g, 0, L, y + gf - 0.6, y + gf + 0.5, 0, 0.25, wh, 'lr'); // beyaz kuşaklar ve ayaklar arasında koyu cam
    for (let i = 0; i < 2; i++) { const a = y + gf + 0.5 + i * fh; f.rect(g, 0, L, a, a + fh - 1.2, 0, { layer: 'CURTAIN', col: bk, variant: e + i * 3 }); f.box(g, 0, L, a + fh - 1.2, a + fh, 0, 0.25, wh, 'lr'); if (lod < 2) { const n = Math.round(L / 3.2); for (let k = 0; k <= n; k++) { const u = Math.max(0.22, Math.min(L - 0.22, (k * L) / n)); f.box(g, u - 0.22, u + 0.22, a, a + fh - 1.2, 0, 0.25, wh, 'tu'); } } }
  });
  parapet(c, P.p, y + H, 1, wh, { layer: 'FLAT', col: hex(P.b.rc) });
  // siyah cam kule: kavşağa bakan batı köşesi
  const f = E[F]!, a = -0.35, b = 8.6, yT = y + H + 3.6, D = 0.7, B = -8.5, gl = (v: number): Surf => ({ layer: 'CURTAIN', col: [30, 34, 40], variant: v }); f.box(g, a, b, y + gf, yT, B, D, gl(1), 'uB'); f.box(g, a - 0.1, b + 0.1, yT - 0.05, yT + 0.35, B - 0.1, D + 0.1, col([24, 26, 30]), 'B'); f.box(g, a, b, y + gf - 0.35, y + gf + 0.05, B, D + 1.6, col([24, 26, 30]), 'B'); f.box(g, a + 0.2, b - 0.2, bot, y + gf, B, D - 0.3, gl(5), 'tu');
  entrance(c, f, (a + b) / 2, y + 0.1, 3.8, 2.9, D - 0.28, [24, 26, 30], [24, 26, 30], 0); c.solidRing(xz(f.p(a, 0, 0), f.p(a, 0, D), f.p(b, 0, D), f.p(b, 0, 0)));
  if (lod === 2) return; const m = (a + b) / 2;
  for (let k = 0; k < 20; k++) { const t = (k / 20) * TAU, u = m + Math.cos(t) * 0.95, yy = yT - 1.7 + Math.sin(t) * 0.95; f.rect(g, u - 0.1, u + 0.1, yy - 0.1, yy + 0.1, D + 0.03, board([240, 240, 240])); } putText(o.text, f, 'BTSO', m, yT - 1.95, 0.52, 1.5, D + 0.06, { font: FONT.kalin, col: [255, 255, 255], lit: 0.01 }); // amblem yerine sade halka
  sign(c, f, 'BİGA TİCARET VE SANAYİ ODASI', (b + f.len) / 2, y + H + 0.14, 0.62, f.len - b - 1.2, 0.2, [28, 52, 110]); sign(c, E[(F + P.n - 1) % P.n]!, 'BİGA TSO', E[(F + P.n - 1) % P.n]!.len / 2, y + H + 0.14, 0.62, 8, 0.2, [28, 52, 110]);
  for (let i = 0; i < 3; i++) { const p = f.p(12 + i * 2.4, 0, 3.2); if (!c.onRoad(p[0], p[2])) { flag(c, p[0], p[2], 8.5, f.tx, f.tz, i === 1 ? undefined : i ? [36, 84, 160] : [246, 246, 246]); c.solidRing(circle(p[0], p[2], 0.14, 6)); } }
}
/** Odanın arkasındaki alçak ek: beyaz, düz çatılı. */
function odaEki(c: Ctx): void { const { P } = c, y = P.y0, H = 7.2, w: Surf = { layer: 'PANEL', col: [246, 246, 243] }; edgesOf(P).forEach((f, e) => { f.rect(c.o.solid, 0, f.len, botOf(P), y + 0.3, 0, w); grid(c, f, 0, f.len, y + 0.3, 3.4, 2, { bay: 3, w: 1.8, h: 1.6, sill: 1, win: 'WIN_ANTH', wall: w, seed: e }, P.blocked[e]); }); parapet(c, P.p, y + H, 0.7, w, { layer: 'FLAT', col: hex(P.b.rc) }); }

// ---------------------------------------------------------------- Köy otobüsleri: uzun beyaz "Büfe 17" ve bekleme yeri (haritada izi yok, uydudan yerleştirildi)
function bufe17(c: Ctx): void {
  const { o, lod } = c, g = o.solid, x = 216, z = -149.6, f = Frame.at(x, z, 0.978, -0.206), y = c.hAt(x, z) + 0.12, L = 7.2, D = 3.4, H = 3.1, wh: Surf = { layer: 'PLASTER', col: [248, 248, 245] }, R: RGB = [204, 28, 32], back = Frame.at(x, z, -0.978, 0.206);
  f.box(g, -L, L, y - 1, y + H, -D, D, wh, 'uB'); f.box(g, -L - 0.5, L + 0.5, y + H, y + H + 0.28, -D - 0.5, D + 0.9, col([236, 236, 232]), 'B'); c.solidRing(xz(f.p(-L, 0, -D), f.p(-L, 0, D), f.p(L, 0, D), f.p(L, 0, -D))); if (lod === 2) return;
  // güney yüz: servis pencereleri, tezgâh, kırmızı-beyaz tabela ve tente; kuzey yüz otobüslere bakar
  for (const e of [f, back]) {
    for (let k = 0; k < 4; k++) { const a = -L + 0.5 + k * 3.45, w = 3.1, dr = k === 3; e.box(g, a - 0.06, a + w + 0.06, y + (dr ? 0 : 0.95), y + 2.3, D, D + 0.05, col([210, 212, 212])); vitrin(c, e, a, a + w, y + (dr ? 0.02 : 1), y + 2.25, D + 0.06, dr ? 'S_CAFE' : 'S_MARKET', [214, 216, 216], 3, 0.05 + k * 0.06, k); if (!dr) e.box(g, a - 0.1, a + w + 0.1, y + 0.88, y + 0.95, D, D + 0.4, col([190, 192, 194])); }
    const n = 24, s = (2 * L) / n; for (let k = 0; k < n; k++) { const a = -L + k * s, cc = col(k % 2 ? [246, 246, 244] : R); g.quad(e.p(a, y + 2.3, D + 1.5), e.p(a + s, y + 2.3, D + 1.5), e.p(a + s, y + 2.75, D + 0.02), e.p(a, y + 2.75, D + 0.02), cc); g.quad(e.p(a + s, y + 2.29, D + 1.5), e.p(a, y + 2.29, D + 1.5), e.p(a, y + 2.74, D + 0.02), e.p(a + s, y + 2.74, D + 0.02), { ...cc, ao: 0.6 }); }
    e.box(g, -3.4, 3.4, y + H + 0.1, y + H + 1.05, D - 0.2, D - 0.05 + 0.97, board(R)); e.box(g, -3.4, 3.4, y + H + 1.05, y + H + 1.12, D - 0.2, D + 0.94, col([250, 250, 248])); putText(o.text, e, 'BÜFE 17', 0, y + H + 0.33, 0.52, 6, D + 0.95, { font: FONT.kalin, col: [255, 255, 255], lit: 0.01 });
    for (const [t, u] of [['TOST', -5.6], ['ÇAY - AYRAN', 5.4]] as const) putText(o.text, e, t, u, y + H + 0.06, 0.17, 2.6, (e === f ? D + 0.9 : D + 0.5) + 0.02, { font: FONT.kalin, col: R });
  }
  if (!lod) for (const [u, d] of [[-4.6, D + 2.6], [-1.6, D + 2.6]] as const) { const p = f.p(u, 0, d); if (c.onRoad(p[0], p[2])) continue; lathe(g, p[0], p[2], [[0.24, y - 0.15], [0.05, y - 0.08], [0.05, y + 0.95], [0.38, y + 0.98], [0.38, y + 1.02], [0.01, y + 1.02]], 12, col([232, 232, 228])); }
  // bekleme yeri: direkli sundurma, banklar
  const s = Frame.at(212.5, -161.5, 0.978, -0.206), ys = c.hAt(212.5, -161.5) + 0.1; s.box(g, -4.4, 4.4, ys + 2.6, ys + 2.85, -2, 2, col([238, 238, 234]), 'B'); s.box(g, -4.2, 4.2, ys - 0.6, ys, -1.8, 1.8, { layer: 'FLAT', col: [186, 182, 174] }, 'uB'); s.box(g, -4.2, 4.2, ys, ys + 2.6, -1.85, -1.72, wh, 'uB'); c.solidRing(xz(s.p(-4.2, 0, -1.9), s.p(-4.2, 0, -1.7), s.p(4.2, 0, -1.7), s.p(4.2, 0, -1.9)));
  for (const u of [-4.1, 0, 4.1]) { const p = s.p(u, 0, 1.7); lathe(g, p[0], p[2], [[0.06, ys], [0.06, ys + 2.6]], 6, col([120, 124, 128])); c.solidRing(circle(p[0], p[2], 0.12, 5)); } for (const u of [-2.1, 2.1]) { s.box(g, u - 1.5, u + 1.5, ys + 0.42, ys + 0.48, -1.6, -1.15, { layer: 'WOOD', col: [150, 98, 60] }, 'B'); for (const k of [-1.3, 1.3]) s.box(g, u + k - 0.04, u + k + 0.04, ys, ys + 0.42, -1.55, -1.2, col([60, 62, 64]), 'uB'); }
  putText(o.text, s, 'KÖY OTOBÜSLERİ', 0, ys + 2.65, 0.15, 5, 2.02, { font: FONT.kalin, col: NAVY });
}

// ---------------------------------------------------------------- AVM kavşağındaki cami: açık renk, tek kubbe, kemerli pencereler, tek yüksek taş minare
function kavsakCamii(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, bot = botOf(P), H = 5.9, E = edgesOf(P), wl: RGB = [240, 232, 214], st: Surf = { layer: 'PLASTER', col: wl }, tr: Surf = { layer: 'MARBLE', col: [226, 216, 196] }, NW = facing(E, -0.7, -0.7), lead: RGB = [122, 130, 138], rot = Math.atan2(-E[NW]!.tz, E[NW]!.tx);
  E.forEach((f, e) => {
    const L = f.len; f.rect(g, 0, L, bot, y + H, 0, st); f.box(g, -0.08, L + 0.08, bot, y + 0.6, 0, 0.1, { ...tr, ao: 0.85 }); f.box(g, -0.2, L + 0.2, y + H - 0.35, y + H, 0, 0.24, tr); if (lod === 2) return; for (const u of [0.3, L - 0.3]) f.box(g, u - 0.3, u + 0.3, y + 0.6, y + H - 0.35, 0, 0.12, tr, 'tu');
    const n = e === NW ? 2 : Math.max(2, Math.round(L / 3.4)), s = L / n; for (let k = 0; k < n; k++) { const u = (k + 0.5) * s; archWin(o, f, u, 1.35, y + 1.1, y + 2.9, 0, lod, { layer: 'WIN_ARCH', variant: k & 3, border: [250, 248, 240], bw: 0.18, sill: [226, 216, 196], lit: 0.25 + k * 0.08 }); archWin(o, f, u, 0.8, y + 4.2, y + 4.75, 0, lod, { layer: 'WIN_ARCH', variant: 3, border: [250, 248, 240], bw: 0.12, lit: 0.4 }); }
  });
  const T = tris(P.p); flatPoly(g, T.pts, T.t, y + H, { layer: 'LEAD', col: lead }); const [cx, cz] = [P.cx, P.cz], R = 4.35;
  drum(o, cx, y + H, y + H + 1.5, cz, R + 0.2, 8, st, lod, { layer: 'WIN_ARCH', variant: 3, border: [250, 248, 240], bw: 0.1, w: 0.7, h: 1, lit: 0.3 }, [226, 216, 196], rot + Math.PI / 8); dome(g, cx, y + H + 1.55, cz, R, R * 0.82, lod, lead, 1.5);
  // son cemaat yeri: kuzeybatıda üç kemer, üç küçük kubbe
  const f = E[NW]!, L = f.len, D = 3.6, h = 3.7, m = L / 2; f.box(g, 0, L, y + 3.05, y + h, 0, D, tr, ''); f.box(g, -0.15, L + 0.15, y + h, y + h + 0.16, 0, D + 0.15, col(lead)); f.box(g, -0.1, L + 0.1, bot, y + 0.05, 0, D + 0.1, { layer: 'MARBLE', col: [206, 200, 190] });
  for (let k = 0; k < 4; k++) { const p = f.p(0.25 + (k * (L - 0.5)) / 3, 0, D - 0.25); column(g, p[0], p[2], y + 0.05, y + 3.05, 0.17, { layer: 'MARBLE', col: [232, 226, 214] }, Math.max(1, lod)); c.solidRing(circle(p[0], p[2], 0.25, 6)); }
  for (let k = 0; k < 3; k++) { const u = 0.25 + ((k + 0.5) * (L - 0.5)) / 3, p = f.p(u, 0, D / 2); dome(g, p[0], y + h + 0.12, p[2], 1.35, 0.95, Math.max(1, lod), lead, 0.6); if (lod < 2) { const hw = (L - 0.5) / 6 - 0.17; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI, b = ((i + 1) / 8) * Math.PI, q = (t: number): [number, number] => [u - Math.cos(t) * hw, y + 2.25 + Math.sin(t) * 0.8], [ua, ya] = q(a), [ub, yb] = q(b); g.quad(f.p(ua, ya, D), f.p(ub, yb, D), f.p(ub, y + 3.06, D), f.p(ua, y + 3.06, D), tr); g.quad(f.p(ub, yb, D - 0.3), f.p(ua, ya, D - 0.3), f.p(ua, y + 3.06, D - 0.3), f.p(ub, y + 3.06, D - 0.3), tr); g.quad(f.p(ua, ya, D - 0.3), f.p(ub, yb, D - 0.3), f.p(ub, yb, D), f.p(ua, ya, D), { ...tr, ao: 0.6 }); } } }
  archWin(o, f, m, 1.7, y + 0.05, y + 2.05, 0.02, lod, { layer: 'DOOR', variant: 0, arch: 'sivri', border: [226, 216, 196], borderLayer: 'MARBLE', bw: 0.28, lit: 0.1 });
  // minare: kuzey köşesinde, duvardan ayrı yükselir
  const [vx, vz] = [f.ox, f.oz], ux = vx - P.cx, uz = vz - P.cz, l = Math.hypot(ux, uz), x = vx + (ux / l) * 0.6, z = vz + (uz / l) * 0.6, stone: Surf = { layer: 'ASHLAR', col: [232, 216, 186] }, sq = Frame.at(x, z, f.tx, f.tz);
  minaret(o, x, z, y, { r: 0.92, base: 2.5, baseTop: y + H + 0.6, shaftTop: y + 25.4, balcony: [y + 20.6], cone: y + 31, s: stone, coneCol: [92, 100, 110], sq, lod }); c.solidRing(xz(sq.p(-1.3, 0, -1.3), sq.p(1.3, 0, -1.3), sq.p(1.3, 0, 1.3), sq.p(-1.3, 0, 1.3)));
}

// ---------------------------------------------------------------- İnönü Caddesi otelleri ve testere dişi cepheli lokanta sırası
/** Pencere üstünde yuvarlak (çeyrek silindir) tente. */
function roundAwning(c: Ctx, f: Frame, u: number, w: number, y: number, r: number, d: number, cc: RGB): void {
  const g = c.o.solid, n = c.lod ? 2 : 5, a = u - w / 2, b = u + w / 2, q = (t: number): [number, number] => [y + Math.sin(t) * r, d + Math.cos(t) * r], s = col(cc), z = col(cc, 0.6);
  for (let i = 0; i < n; i++) { const [y0, d0] = q((i / n) * Math.PI * 0.5), [y1, d1] = q(((i + 1) / n) * Math.PI * 0.5); g.quad(f.p(a, y0, d0), f.p(b, y0, d0), f.p(b, y1, d1), f.p(a, y1, d1), s); g.quad(f.p(b, y0, d0), f.p(a, y0, d0), f.p(a, y1, d1), f.p(b, y1, d1), z); if (!c.lod) { const A = (e: number): V3 => f.p(e, y, d); g.quad(A(a), f.p(a, y0, d0), f.p(a, y1, d1), f.p(a, y1, d1), s); g.quad(A(b), f.p(b, y1, d1), f.p(b, y0, d0), f.p(b, y0, d0), s); } }
  f.box(g, a, b, y - 0.16, y, d + r - 0.03, d + r, s, 'B');
}
/** Cepheden çıkan düşey levha; harfler alt alta. */
function blade(c: Ctx, f: Frame, u: number, y0: number, y1: number, d0: number, d1: number, text: string, bg: RGB, fg: RGB, font: FontId = FONT.serif): void {
  const g = c.o.solid; f.box(g, u - 0.09, u + 0.09, y0, y1, d0, d1, board(bg), ''); if (c.lod === 2) return; const ch = [...text], s = (y1 - y0 - 0.2) / ch.length, m = (d0 + d1) / 2, a = f.p(u + 0.1, 0, m), b = f.p(u - 0.1, 0, m), A = Frame.at(a[0], a[2], f.tz, -f.tx), B = Frame.at(b[0], b[2], -f.tz, f.tx);
  ch.forEach((t, i) => { if (t !== ' ') for (const k of [A, B]) putText(c.o.text, k, t, 0, y1 - 0.1 - (i + 1) * s + s * 0.14, s * 0.72, d1 - d0 - 0.1, 0.01, { font, col: fg, lit: 0.01 }); });
}
interface Hotel { floors: number; fh: number; gf: number; wall: Surf; ground: Surf; awn?: RGB; name: string; blade: string; tall?: boolean; bay: number; arch: RGB; gold: RGB; groundAwn?: RGB; flags?: number; side?: string }
/** Otel cephesi: kemerli zemin camları, düzenli pencereler, tenteler, düşey altın yazı. */
function hotelFace(c: Ctx, f: Frame, y: number, q: Hotel, e: number, d = 0): void {
  const { lod, o } = c, g = o.solid, L = f.len, n = Math.max(1, Math.round(L / q.bay)), s = L / n, H = q.gf + (q.floors - 1) * q.fh; f.rect(g, 0, L, y - 1.2, y + q.gf, d, q.ground); f.rect(g, 0, L, y + q.gf, y + H, d, q.wall); f.box(g, -0.1, L + 0.1, y + H - 0.35, y + H + 0.15, d - 0.3, d + 0.3, q.wall); f.box(g, 0, L, y + q.gf - 0.15, y + q.gf + 0.12, d, d + 0.14, col([232, 224, 206]), 'lr');
  if (lod === 2) { for (let r = 1; r < q.floors; r++) f.rect(g, 0.5, L - 0.5, y + q.gf + (r - 1) * q.fh + 0.6, y + q.gf + (r - 1) * q.fh + 2.2, d + 0.03, col([112, 112, 112])); f.rect(g, 0.4, L - 0.4, y + 0.4, y + 2.6, d + 0.03, col([50, 52, 56])); return; }
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) * s, w = Math.min(s - 0.6, 2.4), dr = k === n >> 1; archWin(o, f, u, w, y + (dr ? 0.05 : 0.45), y + 2.1, d, lod, { layer: 'CURTAIN', mode: MODE.TILE, glassCol: [84, 92, 100], border: q.arch, bw: 0.16, arch: 'basik' }); if (q.groundAwn) roundAwning(c, f, u, w + 0.3, y + 2.45, 0.85, d, q.groundAwn);
    for (let r = 0; r < q.floors - 1; r++) { const a = y + q.gf + r * q.fh, ww = 1.35, y0 = a + (q.tall ? 0.18 : 0.75), y1 = a + 2.3; f.box(g, u - ww / 2 - 0.1, u + ww / 2 + 0.1, y0 - 0.05, y1 + 0.1, d, d + 0.06, col([244, 238, 224]), 'u'); f.pic(g, u - ww / 2, u + ww / 2, y0, y1, d + 0.07, { layer: q.tall ? 'WIN_TALL' : 'WIN_BROWN', mode: MODE.SUB, variant: (k + r * 3 + e) & 3, lit: 0.05 + ((k * 7 + r * 5) % 11) / 13 }); if (q.tall) { f.pic(o.cut, u - ww / 2 - 0.12, u + ww / 2 + 0.12, y0, y0 + 0.95, d + 0.2, { layer: 'RAIL', mode: MODE.SUBREP, variant: 1, col: IRON }, 1); } if (q.awn) roundAwning(c, f, u, ww + 0.25, y1 - 0.42, 0.62, d + 0.05, q.awn); }
  }
}
/** Edahan ve Çamlık: bitişik nizamda tek yüzlü otel. */
const townHotel = (q: Hotel, nx: number, nz: number) => (c: Ctx): void => {
  const { P, lod } = c, g = c.o.solid, E = edgesOf(P), front = facing(E, nx, nz), y = Math.max(P.ground[front]!, P.ground[(front + 1) % P.n]!) + 0.05, H = q.gf + (q.floors - 1) * q.fh; E.forEach((f, e) => { if (e === front) return; if (!P.blocked[e] && P.clear[e]! > 2.4) { f.rect(g, 0, f.len, y - 1.5, y + q.gf, 0, q.wall); grid(c, f, 0, f.len, y + q.gf, q.fh, q.floors - 1, { bay: 3.1, w: 1.3, h: 1.45, sill: 0.8, win: 'WIN_BROWN', wall: q.wall, seed: e }); } else f.rect(g, 0, f.len, y - 1.5, y + H, 0, { layer: 'PLASTER_OLD', col: [206, 198, 184] }); });
  parapet(c, P.p, y + H, 0.8, q.wall, { layer: 'FLAT', col: hex(P.b.rc) }); const f = E[front]!, L = f.len; hotelFace(c, f, y, q, 0); if (lod === 2) return;
  f.box(g, 0.4, L - 0.4, y + q.gf - 0.72, y + q.gf - 0.18, 0, 0.18, board([44, 34, 28])); putText(c.o.text, f, q.name, L / 2, y + q.gf - 0.6, 0.32, L - 1.2, 0.2, { font: FONT.serif, col: q.gold, lit: 0.01 }); blade(c, f, L - 0.35, y + q.gf + 0.6, y + H - 1, 0.12, 0.95, q.blade, [52, 38, 30], q.gold);
  if (q.side) { f.box(g, 0.3, 3.1, y + q.gf - 1.45, y + q.gf - 0.8, 0.02, 0.16, board([20, 20, 22])); putText(c.o.text, f, q.side, 1.7, y + q.gf - 1.28, 0.32, 2.5, 0.18, { font: FONT.kalin, col: [226, 34, 38], lit: 0.01 }); }
  for (let i = 0; i < (q.flags ?? 0); i++) { const u = 1 + (i * (L - 2)) / Math.max(1, (q.flags ?? 1) - 1), yy = y + q.gf + 0.4, w = i % 2 ? 0 : 1; g.quad(f.p(u, yy, 0), f.p(u + 0.05, yy, 0), f.p(u + 0.05, yy + 1, 1.3), f.p(u, yy + 1, 1.3), col([210, 210, 206])); for (const v of [f, Frame.at(f.p(2 * u, 0, 0)[0], f.p(2 * u, 0, 0)[2], -f.tx, -f.tz)]) { const k = v === f ? 1 : -1; v.pic(g, u * 1 - (k > 0 ? 0 : 1.2) + 0.02, u * 1 + (k > 0 ? 1.2 : 0), yy + 0.15, yy + 0.95, k > 0 ? 1.28 : -1.27, w ? { layer: 'PAPER', mode: MODE.SUB, variant: 2 } : col([36, 84, 160])); } }
};
/** İnönü Caddesi'nin uzun bloğu: güneyde testere dişi cepheli lokanta sırası, kuzeyde Casa Grande Otel; arka cepheler genel üreticiden. */
function inonuBlok(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, E = edgesOf(P), east = E.map((f) => -f.tz > 0.8 && f.ox > 60), b = { ...P.b, f: 4, h: 12.4 }; const ki = facing(E, -0.2, 1), hid = E.map((f, i) => i === ki || (f.ox > 60 && f.oz < -88)); building(o, { ...P, b: { ...b, shops: b.shops?.filter((q) => !hid[q.edge]) }, blocked: P.blocked.map((v, i) => v || hid[i]!), clear: P.clear.map((v, i) => (east[i] ? Math.min(v, 3.3) : v)) }, lod, c.places); // otelin arkasında kalan kenarlar sağır
  const y = P.y0, y1 = y + 3.75, fh = 2.9, wl: Surf = { layer: 'PLASTER', col: [240, 234, 220] }, dk: Surf = { layer: 'PLASTER', col: [214, 204, 184] };
  E.forEach((f, e) => {
    if (!east[e] || f.len < 5.5 || f.oz < -80) return; const L = f.len, n = Math.round(L / 3.6), s = L / n; f.box(g, 0, L, y1 - 0.12, y1 + 0.2, 0, 1.35, wl);
    for (let r = 0; r < 2; r++) { const a = y1 + 0.2 + r * fh, t = a + fh - 0.05; for (let k = 0; k < n; k++) { const u0 = k * s, u1 = u0 + s, A = 0.45, B = 1.35, P4 = f.p.bind(f), S = Frame.edge(P4(u0, 0, A)[0], P4(u0, 0, A)[2], P4(u1, 0, B)[0], P4(u1, 0, B)[2]); S.rect(g, 0, S.len, a, t, 0, wl); g.quad(P4(u1, a, B), P4(u1, a, A), P4(u1, t, A), P4(u1, t, B), dk); if (lod === 2) { S.rect(g, 0.5, S.len - 0.5, a + 0.8, a + 2.3, 0.03, col([96, 100, 104])); continue; } S.box(g, 0.45, S.len - 0.35, a + 0.7, a + 2.4, 0, 0.06, col([236, 236, 232]), 'u'); S.pic(g, 0.55, S.len - 0.45, a + 0.8, a + 2.3, 0.07, { layer: 'WIN_PVC2', mode: MODE.SUB, variant: (k + r) & 3, lit: 0.1 + ((k * 5 + r * 3) % 9) / 11 }); } f.box(g, 0, L, t - 0.05, t + 0.12, 0, 1.4, wl); }
    const a = y1 + 0.2 + 2 * fh; f.box(g, 0, L, a, a + fh, 0, 0.55, { layer: 'CURTAIN', col: [92, 98, 106], variant: e }, 'u'); f.box(g, -0.1, L + 0.1, a + fh, a + fh + 0.3, -0.6, 0.95, col([70, 74, 80]), 'B');
    if (e === 24 && lod < 2) { const w: Fence = { h: 0.3, wall: { layer: 'MARBLE', col: [196, 190, 180] }, rail: IRON, railH: 0.95 }, q = (u: number, d: number): [number, number] => { const p = f.p(u, 0, d); return [p[0], p[2]]; }; fence(c, [q(0.6, 2.9), q(10.6, 2.9)], w); fence(c, [q(12.8, 2.9), q(L - 0.6, 2.9)], w); }
  });
  // güneyde Kasaplar Sokak: BTM Alışveriş Merkezi, dev lacivert alınlık ve üstünde camlı kat
  const kf = E[ki]!, kl = kf.len, gW = P.ground[ki]!, gE = P.ground[(ki + 1) % P.n]!, yk = Math.max(gW, gE) + 2.95; // sokak doğuya iner: alınlık yatay, dükkânlar zemine uyar
  kf.box(g, 0, kl, yk + 2.4, y + 12.5, 0, 1.35, { layer: 'CURTAIN', col: [112, 132, 150], variant: 9 }, 'u'); kf.box(g, -0.1, kl + 0.1, yk, yk + 2.5, 0, 1.5, board([22, 38, 92])); kf.box(g, -0.1, kl + 0.1, y + 12.4, y + 12.9, -0.3, 1.5, col([232, 232, 228]), 'B'); kf.rect(g, 0, kl, Math.min(gW, gE) - 0.6, yk, 0, { layer: 'PLASTER', col: [206, 202, 194] }); if (lod < 2) { putText(o.text, kf, 'BTM ALIŞVERİŞ MERKEZİ', kl / 2, yk + 0.85, 1.05, kl * 0.7, 1.53, { font: FONT.kalin, col: [255, 255, 255], lit: 0.01 }); putText(o.text, kf, 'BİGA BELEDİYESİ', kl / 2, yk + 0.3, 0.34, 8, 1.53, { font: FONT.kalin, col: [255, 255, 255], lit: 0.01 }); }
  { const own = [['Mine Eczanesi', 'eczane'], ['BTM Et Market', 'kasap']] as const, a = kf.p(0, 0, 0.35), b2 = kf.p(kl, 0, 0.35), fr = Frame.edge(a[0], a[2], b2[0], b2[2]); let q = 0; for (const v of P.b.shops?.filter((k) => k.edge === ki) ?? []) { const m = v.place < 0 ? own[q++] : undefined, pl = v.place >= 0 ? c.places[v.place] : m ? { name: m[0], cat: m[1], x: 0, z: 0, conf: 1 } : undefined, plan = planShop(P.b.id, v, kl, pl, 4), yb = Math.max(gW + (gE - gW) * v.t0, gW + (gE - gW) * v.t1) + 0.03; if (plan.spec) plan.spec = { ...plan.spec, blade: null }; shop(o, { fr, plan, yb, yt: yk, d: 0, lod, room: 0, wall: wl, clear: 4 }); fr.rect(g, plan.u0 - 0.1, plan.u1 + 0.1, Math.min(gW, gE) - 0.6, yb, 0.01, { layer: 'MARBLE', col: [150, 146, 140] }); } }
  const ho: Hotel = { floors: 5, fh: 3.05, gf: 3.8, wall: { layer: 'PLASTER', col: [248, 234, 204] }, ground: { layer: 'PLASTER', col: [240, 224, 190] }, name: 'casa grande', blade: 'casa grande OTEL', tall: true, bay: 2.75, arch: [214, 190, 140], gold: [214, 168, 62], groundAwn: [26, 84, 56] }, H = ho.gf + 4 * ho.fh, ring = [71.4, -91.2, 71.3, -105.6, 65.3, -130, 50, -129, 50, -91.2]; c.solidRing(ring);
  for (let i = 0; i < 5; i++) { const j = (i + 1) % 5, f = Frame.edge(ring[i * 2]!, ring[i * 2 + 1]!, ring[j * 2]!, ring[j * 2 + 1]!); if (i < 2) hotelFace(c, f, y + 0.05, ho, i); else { f.rect(g, 0, f.len, y - 1, y + ho.gf, 0, ho.wall); grid(c, f, 0, f.len, y + ho.gf, ho.fh, 4, { bay: 3.2, w: 1.3, h: 1.5, sill: 0.8, win: 'WIN_PVC', wall: ho.wall, seed: i }, i === 3); } }
  parapet(c, ring, y + H + 0.05, 0.9, ho.wall, { layer: 'METAL', col: [236, 236, 230] }); if (lod === 2) return; const F = Frame.edge(71.4, -91.2, 71.3, -105.6), G = Frame.edge(71.3, -105.6, 65.3, -130); blade(c, F, F.len - 0.3, y + ho.gf + 0.5, y + H - 0.4, 0.1, 1.15, ho.blade, [58, 42, 32], [240, 196, 92]);
  for (const f of [F, G]) { sign(c, f, 'casa grande OTEL', f.len / 2, y + H + 0.3, 0.62, 9, 0.02, [176, 122, 30], FONT.serif); } for (let i = 0; i < 3; i++) { const p = G.p(3 + i * 2.2, 0, 1.6); if (!c.onRoad(p[0], p[2])) { flag(c, p[0], p[2], 6.5, G.tx, G.tz, i ? (i === 1 ? [36, 84, 160] : [246, 246, 246]) : undefined); c.solidRing(circle(p[0], p[2], 0.14, 6)); } }
}
const BORDO: RGB = [122, 26, 42];
const edahan = townHotel({ floors: 6, fh: 2.95, gf: 4, wall: { layer: 'ASHLAR', col: [236, 218, 184] }, ground: { layer: 'ASHLAR', col: [226, 204, 166] }, awn: BORDO, name: 'EDAHAN OTEL', blade: 'EDAHAN OTEL', bay: 2.9, arch: [206, 180, 136], gold: [228, 186, 84], flags: 3, side: 'MOTOLUX' }, 0.88, -0.48);
const camlik = townHotel({ floors: 5, fh: 2.95, gf: 3.8, wall: { layer: 'PLASTER', col: [250, 249, 244] }, ground: { layer: 'ASHLAR', col: [230, 210, 174] }, awn: BORDO, name: 'BİGA ÇAMLIK OTEL', blade: 'OTEL', bay: 2.6, arch: [206, 180, 136], gold: [228, 186, 84] }, 0.88, -0.48);

// ---------------------------------------------------------------- İlyas Bayram Stadyumu: tek yanlı kapalı tribün, karşısında alçak soyunma binası
function tribun(c: Ctx): void {
  const { o, lod } = c, g = o.solid, f = Frame.edge(1047.6, -431.2, 1084.8, -486.8), L = f.len, y = c.P.y0, rows = lod === 2 ? 4 : 10, D = 7.6, step = D / rows, rise = 3.6 / rows, seat: RGB[] = [[34, 58, 122], [240, 240, 238]]; // dış yön sahaya bakar; basamaklar geriye yükselir
  const wl: Surf = { layer: 'PLASTER', col: [236, 234, 228] }; f.box(g, 0, L, y - 1, y + 1.3, -0.25, 0.04, { layer: 'PLASTER', col: [236, 234, 228] }, 'uB');
  for (let r = 0; r < rows; r++) { const d = -r * step, h = y + 1.1 + (r + 1) * rise; f.box(g, 0, L, y - 1, h, d - step, d, { layer: 'FLAT', col: [196, 194, 188] }, 'uB'); if (lod < 2) { const n = lod ? 9 : 27, s = L / n; for (let k = 0; k < n; k++) if (lod || k % 9 !== 4) f.box(g, k * s + 0.12, (k + 1) * s - 0.12, h, h + 0.32, d - step + 0.08, d - step + 0.42, col(seat[(lod ? k : Math.floor(k / 9) + (r > 4 ? 1 : 0)) % 2]!), 'uB'); } }
  const T = y + 8.6; f.box(g, 0, L, y - 1, T - 0.4, -D - 0.3, -D, wl, 'u'); const back = Frame.at(f.p(L / 2, 0, -D - 0.3)[0], f.p(L / 2, 0, -D - 0.3)[2], -f.tx, -f.tz); back.rect(g, -L / 2, L / 2, y - 1, T - 0.4, 0.01, wl); for (const [a, b] of [[0, 0.25], [L - 0.25, L]] as const) f.box(g, a, b, y - 1, T - 0.4, -D, -3.5, wl, 'uB');
  // germe örtü: açıklık başına kabarık iki yüzlü membran, altında uzay kafes, açık mavi-gri kolonlar
  const P4 = f.p.bind(f), mem: Surf = { layer: 'MEMBRANE', col: [250, 246, 234] }, bays = 7, bw = (L + 1) / bays, nu = lod === 2 ? 2 : lod ? 4 : 8, nv = lod === 2 ? 1 : 3, stl = col([232, 234, 232]), d0 = 2.2, d1 = -D - 1.4;
  const h = (u: number, v: number) => T - 0.5 + 1.9 * Math.sin(Math.PI * u) * (0.55 + 0.45 * v) + v * 1.5; for (let b = 0; b < bays; b++) for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const Q = (iu: number, iv: number): V3 => P4(-0.5 + (b + iu / nu) * bw, h(iu / nu, iv / nv), d1 + ((d0 - d1) * iv) / nv), A = Q(i, j + 1), B = Q(i + 1, j + 1), C = Q(i + 1, j), E = Q(i, j); g.quad(A, B, C, E, mem); g.quad(B, A, E, C, { ...mem, ao: 0.96 }); }
  const rod = (a: V3, b: V3, w = 0.05) => { const dy = Math.abs(a[1] - b[1]) > 0.02; for (const s of [1, -1]) { const q = (p: V3, e: number): V3 => (dy ? [p[0] + f.tx * e * s, p[1], p[2] + f.tz * e * s] : [p[0], p[1] + e, p[2]]); if (dy) g.quad(q(a, -w), q(b, -w), q(b, w), q(a, w), stl); else if (s > 0) g.quad(q(a, -w), q(b, -w), q(b, w), q(a, w), stl); else g.quad(q(b, -w), q(a, -w), q(a, w), q(b, w), stl); } };
  for (let b = 0; b <= bays; b++) { const u = -0.5 + b * bw, uu = Math.max(0.2, Math.min(L - 0.2, u)); for (const d of [-D + 0.4, -3.2]) { const p = P4(uu, 0, d); lathe(g, p[0], p[2], [[0.17, y], [0.17, T - 0.7]], lod ? 6 : 10, col([164, 188, 206])); } if (lod === 2) continue; const m = lod ? 4 : 8; for (let i = 0; i < m; i++) { const a = d1 + ((d0 - d1) * i) / m, e = d1 + ((d0 - d1) * (i + 1)) / m, t0 = T - 0.55 + (1.5 * i) / m, t1 = T - 0.55 + (1.5 * (i + 1)) / m; f.box(g, uu - 0.05, uu + 0.05, t0 - 0.9, t0 - 0.8, a, e, stl, 'B'); const A = P4(uu, t0 - 0.85, a), B = P4(uu, t1, e), C = P4(uu, t0, a), G = P4(uu, t1 - 0.85, e); if (i % 2) { g.quad(P4(uu, A[1] - 0.05, a), P4(uu, B[1] - 0.05, e), P4(uu, B[1] + 0.05, e), P4(uu, A[1] + 0.05, a), stl); g.quad(P4(uu, B[1] - 0.05, e), P4(uu, A[1] - 0.05, a), P4(uu, A[1] + 0.05, a), P4(uu, B[1] + 0.05, e), stl); } else { g.quad(P4(uu, C[1] - 0.05, a), P4(uu, G[1] - 0.05, e), P4(uu, G[1] + 0.05, e), P4(uu, C[1] + 0.05, a), stl); g.quad(P4(uu, G[1] - 0.05, e), P4(uu, C[1] - 0.05, a), P4(uu, C[1] + 0.05, a), P4(uu, G[1] + 0.05, e), stl); } } }
  if (lod < 2) { rod(P4(-0.5, T + 0.75, d0), P4(L + 0.5, T + 0.75, d0), 0.1); for (let k = 0; k < 14; k++) { const a = (k * L) / 14, e = ((k + 1) * L) / 14; rod(P4(a, T + (k % 2 ? 0.75 : -0.1), d0 - 0.05), P4(e, T + (k % 2 ? -0.1 : 0.75), d0 - 0.05)); } rod(P4(-0.5, T - 0.1, d0), P4(L + 0.5, T - 0.1, d0), 0.06); }
  grid(c, back, -L / 2 + 0.5, L / 2 - 0.5, y + 3.6, 3.2, 1, { bay: 5, w: 3, h: 1.1, sill: 1.3, win: 'WIN_ANTH', wall: wl, glass: [92, 120, 146], seed: 3 }); sign(c, back, 'İLYAS BAYRAM STADYUMU', 0, y + 3.6, 0.7, L * 0.5, 0.05, [30, 60, 130]);
  if (lod < 2) for (let i = 0; i < 3; i++) entrance(c, back, -L / 3 + (i * L) / 3, y, 3, 2.5, 0.02, [120, 124, 128], [226, 228, 228], 1.2, false);
  // caddeye karşı iki sıra lacivert-beyaz sponsor panosu
  const ads = ['KURTOĞLU', 'PETEK AKARYAKIT', 'KORKMAZ', 'BİGAM', 'BİGA OTOMOTİV', 'ÇAKIROĞULLARI', 'DOSTLAR TARIM', 'METİN', 'PROFİM'], bp = back.p(0, 0, 9), bf = Frame.at(bp[0], bp[2], -f.tx, -f.tz), n = 9, aw = 6, NV: RGB = [26, 44, 104];
  for (let i = 0; i < n; i++) { const a = -(n * aw) / 2 + i * aw, p = bf.p(a + aw / 2, 0, 0); if (c.onRoad(p[0], p[2])) continue; const yy = c.hAt(p[0], p[2]); for (const e of [a + 0.1, a + aw - 0.1]) bf.box(g, e - 0.06, e + 0.06, yy - 0.4, yy + 4.7, -0.1, 0.02, col([150, 156, 160]), 'uB'); for (let r = 0; r < 2; r++) { const nv = (i + r) % 2 === 0; bf.box(g, a + 0.15, a + aw - 0.15, yy + 0.9 + r * 1.9, yy + 2.65 + r * 1.9, 0, 0.06, col(nv ? NV : [246, 246, 246]), 'B'); if (lod < 2) { const crest = (i + r * 4) % 3 === 2; putText(o.text, bf, crest ? 'BİGA SPOR' : ads[(i + r * 5) % 9]!, a + aw / 2, yy + 1.5 + r * 1.9, crest ? 0.62 : 0.5, aw - 0.9, 0.08, { font: FONT.kalin, col: nv ? [255, 255, 255] : NV }); } } c.solidRing(xz(bf.p(a, 0, -0.12), bf.p(a, 0, 0.08), bf.p(a + aw, 0, 0.08), bf.p(a + aw, 0, -0.12))); }
  c.solidRing(xz(P4(0, 0, -D - 0.3), P4(0, 0, 0), P4(L, 0, 0), P4(L, 0, -D - 0.3)));
  // dört projektör direği
  for (const [x, z] of [[1052, -412], [1110, -379], [1122, -523], [1181, -487]] as const) { const h = c.hAt(x, z), a = Math.atan2(1116 - x, -450 - z), e = Frame.at(x, z, Math.cos(a), -Math.sin(a)); lathe(g, x, z, [[0.3, h - 0.5], [0.13, h + 24]], lod ? 6 : 10, col([176, 180, 182])); e.box(g, -1.8, 1.8, h + 22.6, h + 25, -0.15, 0.1, col([150, 154, 156]), 'B'); if (!lod) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) e.rect(g, -1.6 + i * 0.85, -0.95 + i * 0.85, h + 22.8 + j * 1.1, h + 23.7 + j * 1.1, 0.13, board([250, 250, 236])); c.solidRing(circle(x, z, 0.5, 6)); }
}
function soyunma(c: Ctx): void { const { P } = c, y = P.y0, w: Surf = { layer: 'PLASTER', col: [240, 236, 226] }; edgesOf(P).forEach((f, e) => { f.rect(c.o.solid, 0, f.len, botOf(P), y + 0.3, 0, w); grid(c, f, 0, f.len, y + 0.3, 3.2, 1, { bay: 3.2, w: 1.5, h: 1.1, sill: 1.4, win: 'WIN_PVC', wall: w, seed: e }); }); pitched(c, P.p, y + 3.5, 0.6, 0.3, { layer: 'TILE', col: hex(P.b.rc) }, w); }

// ---------------------------------------------------------------- Atatürk Kültür Merkezi: ortada yeşil ayna camlı silindir, bej panelli kanatlar, yamalı renkli köşe kuleleri
/** Yazıyı silindir yüzeyine harf harf dizer; mid = yazının ortasındaki açı. */
export function arcText(c: Ctx, x: number, z: number, R: number, mid: number, y: number, cap: number, s: string, cc: RGB): void {
  if (c.lod === 2) return; const em = cap / 0.7, W = measure(s, FONT.kalin, 0.05) * em; let u = -W / 2; for (const t of s) { const w = measure(t, FONT.kalin) * em, a = mid + (u + w / 2) / R; if (t !== ' ') putText(c.o.text, Frame.at(x + Math.cos(a) * R, z - Math.sin(a) * R, -Math.sin(a), -Math.cos(a)), t, 0, y, cap, w * 1.1, 0.05, { font: FONT.kalin, col: cc, lit: 0.01 }); u += w + 0.05 * em; }
}
function kulturMerkezi(c: Ctx): void {
  const { lod } = c, g = c.o.solid, y = c.P.y0, bot = botOf(c.P), bj: Surf = { layer: 'PANEL', col: [226, 212, 186] }, GR: RGB = [58, 142, 96], fr: RGB = [36, 112, 74], gl: RGB = [112, 146, 138], base: Surf = { layer: 'MARBLE', col: [170, 166, 158] }, white: Surf = { layer: 'METAL', col: hex(c.P.b.rc) }, patch: RGB[] = [[232, 116, 40], [150, 154, 158], [46, 48, 52], [226, 212, 186]];
  const wins = (f: Frame, h0: number, h1: number, bay: number, w: number) => { const n = Math.max(1, Math.round(f.len / bay)), s = f.len / n; if (f.len < 1.6) return; for (let k = 0; k < n; k++) { const u = (k + 0.5) * s; f.box(g, u - w / 2 - 0.14, u + w / 2 + 0.14, y + h0 - 0.14, y + h1 + 0.14, 0, 0.08, col(fr), lod ? 'lrtu' : 'u'); f.rect(g, u - w / 2, u + w / 2, y + h0, y + h1, 0.1, { layer: 'CURTAIN', col: gl, variant: k }); } };
  const mass = (r: number[], h: number, face: (f: Frame, i: number) => void) => { for (let i = 0; i < r.length / 2; i++) { const j = (i + 1) % (r.length / 2), f = Frame.edge(r[i * 2]!, r[i * 2 + 1]!, r[j * 2]!, r[j * 2 + 1]!); f.rect(g, 0, f.len, bot, y + 0.6, 0, { ...base, ao: 0.85 }); f.rect(g, 0, f.len, y + 0.6, y + h, 0, bj); face(f, i); } parapet(c, r, y + h, 0.8, bj, white); };
  mass([772.8, -286, 800.9, -308.8, 794.2, -316.9, 782.3, -331.5, 778.1, -336.1, 770.7, -328.4, 768, -322.5, 765.1, -315, 765.3, -305, 767.8, -295.8], 8.6, (f, i) => { if (i === 0 || i > 4) wins(f, 1.2, 6.6, 4.4, 3.3); });
  mass([836, -341.1, 853.6, -356.4, 811.6, -402.4, 795.1, -386.1], 12.6, (f, i) => { wins(f, 1.2, i === 0 || i === 1 ? 6.6 : 3.2, 5.6, i < 2 ? 3.8 : 2.4); f.box(g, 0, f.len, y + 9.2, y + 9.5, 0, 0.1, col([170, 166, 158]), 'lr'); });
  // fuaye: gövde ve beyaz beşik tonoz
  const A = Frame.edge(794.2, -316.9, 830, -350.5), W = 13.5, L = A.len + 1, seg = lod === 2 ? 4 : 10; for (const d of [0, -W]) { const p = A.p(0, 0, d), q = A.p(L, 0, d), f = d ? Frame.edge(q[0], q[2], p[0], p[2]) : Frame.edge(p[0], p[2], q[0], q[2]); f.rect(g, 0, f.len, bot, y + 8.2, 0, bj); wins(f, 1.2, 6.8, 4.2, 3.1); }
  for (let i = 0; i < seg; i++) { const q = (t: number): [number, number] => [-W / 2 + Math.cos(t) * (W / 2 + 0.4), y + 8.2 + Math.sin(t) * 3], [d0, y0] = q((i / seg) * Math.PI), [d1, y1] = q(((i + 1) / seg) * Math.PI); g.quad(A.p(-1, y0, d0), A.p(L, y0, d0), A.p(L, y1, d1), A.p(-1, y1, d1), white, [0, i / 2, L / 2, i / 2, L / 2, (i + 1) / 2, 0, (i + 1) / 2]); for (const [u, k] of [[-1, 0], [L, 1]] as const) { const C = A.p(u, y + 8.2, -W / 2), a = A.p(u, y0, d0), b = A.p(u, y1, d1); if (k) g.quad(C, a, b, b, bj); else g.quad(C, b, a, a, bj); } }
  // caddeye bakan yeşil ayna camlı silindir; tepesinde beyaz ad
  const cx = 811.5, cz = -340.5, S = lod === 2 ? 14 : lod ? 24 : 44, R = 12.1, H = y + 11.4; lathe(g, cx, cz, [[R + 0.1, bot], [R + 0.1, y + 0.6]], S, base); lathe(g, cx, cz, [[R, y + 0.6], [R, H]], S, { layer: 'CURTAIN', col: GR }, { ureps: 19 });
  lathe(g, cx, cz, [[R, H], [R + 0.25, H], [R + 0.25, H + 0.5], [R - 0.3, H + 0.5], [0.05, H + 0.55]], S, { layer: 'METAL', col: [236, 236, 230] }); if (lod < 2) for (const h of [y + 4.2, y + 7.8]) lathe(g, cx, cz, [[R, h - 0.12], [R + 0.12, h - 0.12], [R + 0.12, h + 0.12], [R, h + 0.12]], S, col(fr));
  const mid = Math.atan2(-0.732, 0.681); arcText(c, cx, cz, R + 0.14, mid, y + 9.1, 1.05, 'ATATÜRK KÜLTÜR MERKEZİ', [255, 255, 255]); const dr = Frame.at(cx + Math.cos(mid) * (R - 0.35), cz - Math.sin(mid) * (R - 0.35), -Math.sin(mid), -Math.cos(mid)); entrance(c, dr, 0, y + 0.15, 5.4, 2.9, 0.55, [44, 48, 50], [232, 232, 226], 2.8);
  // köşe kuleleri ve şeritler: turuncu-gri-siyah-bej yamalı panel, düz kiremit rengi çatı
  const quilt = (e: Frame, u0: number, u1: number, y0: number, y1: number, d: number, k0: number) => { const nx = Math.max(1, Math.round((u1 - u0) / (lod ? 2 : 1.2))), ny = Math.max(1, Math.round((y1 - y0) / (lod ? 1.9 : 0.95))), a = (u1 - u0) / nx, b = (y1 - y0) / ny, r = new Rng(k0 * 97 + 11); if (lod === 2) { e.rect(g, u0, u1, y0, y1, d, col([188, 140, 104])); return; } for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) e.rect(g, u0 + i * a, u0 + (i + 1) * a, y0 + j * b, y0 + (j + 1) * b, d, { layer: 'PLASTER', col: r.pick(patch) }); };
  for (const [x, z, s] of [[778.6, -329.6, 4], [793.2, -305.8, 4.4]] as const) { const f = Frame.at(x, z, A.tx, A.tz); for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2, C = Math.round(Math.cos(a)), Z = Math.round(Math.sin(a)), e = Frame.at(x, z, f.tx * C - f.tz * Z, f.tz * C + f.tx * Z); e.rect(g, -s, s, bot, y + 0.6, s, base); quilt(e, -s, s, y + 0.6, y + 10.6, s, k + (x > 780 ? 4 : 0)); e.box(g, -s - 0.15, s + 0.15, y + 10.6, y + 11.1, s - 0.3, s + 0.15, col([150, 52, 44]), ''); } const q = xz(f.p(-s, 0, -s), f.p(-s, 0, s), f.p(s, 0, s), f.p(s, 0, -s)), T = tris(q); flatPoly(g, T.pts, T.t, y + 10.9, { layer: 'FLAT', col: [196, 84, 72] }); }
  const st = Frame.edge(836, -341.1, 853.6, -356.4); quilt(st, 0, 2.6, y + 0.6, y + 13.4, 0.06, 21); quilt(st, st.len - 2.6, st.len, y + 0.6, y + 13.4, 0.06, 22); const hl = Frame.edge(772.8, -286, 800.9, -308.8); quilt(hl, 0, 2.2, y + 0.6, y + 9.4, 0.06, 23);
}

// ---------------------------------------------------------------- Benzinlikler: sundurma, pompalar, fiyat direği; marka yalnız yazı ve renkle
interface Station { x: number; z: number; tx: number; tz: number; w: number; d: number; brand: string; bg: RGB; fg: RGB; band?: RGB; totem?: [number, number]; h?: number }
/** Sundurma (x, z merkez; w = t yönündeki boy). Altından araç geçer: yalnız direkler ve pompa adaları katıdır. */
function station(c: Ctx, q: Station): void {
  const { o, lod } = c, g = o.solid, f = Frame.at(q.x, q.z, q.tx, q.tz), y = c.hAt(q.x, q.z), h = q.h ?? 5, W = q.w / 2, D = q.d / 2, T = y + h, wh = col([244, 245, 245]);
  f.box(g, -W, W, T, T + 0.95, -D, D, board(q.bg), 'B'); f.box(g, -W + 0.3, W - 0.3, T - 0.04, T + 0.05, -D + 0.3, D - 0.3, col([236, 238, 238], 0.9), 'B'); if (q.band) f.box(g, -W - 0.03, W + 0.03, T + 0.06, T + 0.26, -D - 0.03, D + 0.03, board(q.band), 'Btu');
  const faces: [Frame, number, number][] = [[f, W, D], [Frame.at(q.x, q.z, -q.tx, -q.tz), W, D], [Frame.at(q.x, q.z, q.tz, -q.tx), D, W], [Frame.at(q.x, q.z, -q.tz, q.tx), D, W]]; const B = brandOf(q.brand.toLocaleLowerCase('tr-TR')); if (lod < 2) for (const [k, w, d] of faces) if (B) brandRow(o, k, B, 0, T + 0.56, 0.86, Math.min(7, w * 1.6), d + 0.06, q.fg, q.bg, lod); else putText(o.text, k, q.brand, 0, T + 0.34, 0.46, 6, d + 0.06, { font: FONT.kalin, col: q.fg, lit: 0.01 });
  const nu = q.w > 14 ? 3 : 2, us = Array.from({ length: nu }, (_, i) => -W + q.w * ((i + 0.5) / nu)), ds = q.d > 11 ? [-D * 0.45, D * 0.45] : [0];
  for (const u of us) for (const d of ds) {
    const p = f.p(u, 0, d), a = c.hAt(p[0], p[2]); f.box(g, u - 0.2, u + 0.2, a - 0.4, T, d - 0.2, d + 0.2, wh, 'tuB'); f.box(g, u - 2.3, u + 2.3, a - 0.3, a + 0.16, d - 0.55, d + 0.55, col([206, 204, 198]), 'uB'); c.solidRing(xz(f.p(u - 2.3, 0, d - 0.55), f.p(u - 2.3, 0, d + 0.55), f.p(u + 2.3, 0, d + 0.55), f.p(u + 2.3, 0, d - 0.55))); if (lod === 2) continue;
    for (const v of [u - 1.35, u + 1.35]) { f.box(g, v - 0.45, v + 0.45, a + 0.16, a + 1.95, d - 0.25, d + 0.25, wh, 'uB'); f.box(g, v - 0.47, v + 0.47, a + 1.55, a + 2.05, d - 0.27, d + 0.27, board(q.bg), 'B'); for (const k of [1, -1]) { const e = k > 0 ? f : Frame.at(q.x, q.z, -q.tx, -q.tz), vv = v * k, dd = d * k + 0.26; e.rect(g, vv - 0.32, vv + 0.32, a + 1.02, a + 1.42, dd, board([26, 34, 40])); if (!lod) for (const m of [-0.3, -0.1, 0.1, 0.3]) e.box(g, vv + m - 0.05, vv + m + 0.05, a + 0.5, a + 0.9, dd, dd + 0.1, col(m < 0 ? [30, 30, 32] : [40, 130, 70]), ''); } }
  }
  if (q.totem) { const [x, z] = q.totem, a = c.hAt(x, z), t = Frame.at(x, z, -q.tz, q.tx); t.box(g, -1, 1, a - 0.4, a + 6.4, -0.18, 0.18, wh, 'B'); t.box(g, -1.05, 1.05, a + 4.7, a + 6.5, -0.22, 0.22, board(q.bg), 'B'); c.solidRing(xz(t.p(-1, 0, -0.2), t.p(-1, 0, 0.2), t.p(1, 0, 0.2), t.p(1, 0, -0.2))); if (lod < 2) for (const e of [t, Frame.at(x, z, q.tz, -q.tx)]) { if (B?.badge) { B.badge(new Pen(g, e, 0, a + 5.85, 0.52, 0.235, q.fg, q.bg, lod ? 10 : 20)); putText(o.text, e, B.name, 0, a + 4.86, 0.3, 1.8, 0.25, { font: FONT.kalin, col: q.fg, lit: 0.01, wide: B.wide, slant: B.slant }); } else putText(o.text, e, q.brand, 0, a + 5.35, 0.5, 1.9, 0.25, { font: FONT.kalin, col: q.fg, lit: 0.01 }); ['KURŞUNSUZ', 'MOTORİN', 'LPG'].forEach((n, i) => { const yy = a + 3.7 - i * 0.95; putText(o.text, e, n, -0.9, yy, 0.17, 1, 0.2, { font: FONT.duz, col: [40, 42, 46] }, 'l'); e.rect(g, 0.15, 0.9, yy - 0.12, yy + 0.3, 0.19, board([18, 20, 22])); putText(o.text, e, ['53.4', '54.8', '27.9'][i]!, 0.52, yy - 0.02, 0.22, 0.66, 0.21, { font: FONT.dar, col: [255, 70, 40], lit: 0.01 }); }); } }
}
/** Alçak market/büro binası: camlı ön, üstte marka bandı. */
function stationShop(c: Ctx, p: number[], y: number, h: number, bg: RGB, fg: RGB, text: string, front: [number, number], wall: RGB = [252, 252, 250], floors = 1): void {
  const g = c.o.solid, n = p.length / 2, w: Surf = { layer: 'PANEL', col: wall }, E = Array.from({ length: n }, (_, i) => { const j = (i + 1) % n; return Frame.edge(p[i * 2]!, p[i * 2 + 1]!, p[j * 2]!, p[j * 2 + 1]!); }), F = facing(E, ...front), H = h * floors;
  E.forEach((f, e) => { const L = f.len; f.rect(g, 0, L, y - 1, y + 0.15, 0, { ...w, ao: 0.7 }); f.box(g, -0.2, L + 0.2, y + 2.85, y + 3.6, 0, 0.25, board(bg)); if (e === F) { const k = Math.max(1, Math.round(L / 2.2)); f.rect(g, 0, L, y + 0.15, y + h, 0, w); vitrin(c, f, 0.2, L - 0.2, y + 0.15, y + 2.7, 0.04, 'S_MARKET', [70, 74, 78], k); if (c.lod < 2) putText(c.o.text, f, text, L / 2, y + 3.04, 0.38, L * 0.85, 0.28, { font: FONT.kalin, col: fg, lit: 0.01 }); } else grid(c, f, 0, L, y + 0.15, h - 0.15, 1, { bay: 4, w: 1.6, h: 1.1, sill: 1.3, win: 'WIN_ANTH', wall: w, seed: e }); if (floors > 1) grid(c, f, 0, L, y + h, h, floors - 1, { bay: 3.2, w: 1.8, h: 1.5, sill: 0.8, win: 'WIN_ANTH', wall: w, seed: e + 5 }); });
  parapet(c, p, y + H, 0.6, w, { layer: 'FLAT', col: [200, 198, 192] });
}

/** Shell (stadyumun karşısı): sarı-kırmızı; kaldırım boyunca yelken bayraklar. */
function shell(c: Ctx): void {
  const Y: RGB = [250, 206, 22], R: RGB = [212, 30, 38], t = [0.671, 0.741] as const; station(c, { x: 958.6, z: -460.6, tx: t[0], tz: t[1], w: 20.5, d: 15, brand: 'SHELL', bg: Y, fg: R, band: R, totem: [972, -443], h: 5.2 }); if (c.lod === 2) return;
  const g = c.o.solid; for (let i = 0; i < 9; i++) { const x = 950 + i * 4.2, z = -427.5 - i * 3.73; if (c.onRoad(x, z)) continue; const y = c.hAt(x, z), f = Frame.at(x, z, 0.746, -0.666), s = col(i % 2 ? R : Y), n = 6; lathe(g, x, z, [[0.03, y - 0.2], [0.02, y + 4]], 5, col([210, 212, 212])); for (let k = 0; k < n; k++) { const w = (q: number) => 0.95 * Math.sin(Math.min(1, q * 1.3 + 0.18) * Math.PI * 0.56) * (q > 0.75 ? 1 - (q - 0.75) * 3 : 1), a = k / n, b = (k + 1) / n, A = f.p(0, y + 0.8 + a * 3.2, 0), B = f.p(w(a), y + 0.8 + a * 3.2, 0), C = f.p(w(b), y + 0.8 + b * 3.2, 0), D = f.p(0, y + 0.8 + b * 3.2, 0); g.quad(A, B, C, D, s); g.quad(B, A, D, C, s); } }
}
const shellMarket = (c: Ctx): void => stationShop(c, c.P.p, c.P.y0, 3.8, [212, 30, 38], [255, 255, 255], 'MARKET', [0.4, 0.9]);
/** Opet (D200'e yakın): mavi saçak, dev mavi totem. */
function opet(c: Ctx): void {
  const B: RGB = [16, 74, 158], P = c.P; station(c, { x: 2552.3, z: -1780, tx: 0.587, tz: 0.81, w: 19, d: 13.6, brand: 'OPET', bg: B, fg: [255, 255, 255], band: [240, 120, 30], totem: [2536, -1793], h: 5.2 }); stationShop(c, [2550, -1765.6, 2557.9, -1754.8, 2573.7, -1766.7, 2565.5, -1777.5], P.y0, 3.8, B, [255, 255, 255], 'AYGAZ - OTO YIKAMA', [-0.6, -0.8]); const fx = 2578, fz = -1893; if (!c.onRoad(fx, fz)) { flag(c, fx, fz, 26, 0.8, -0.6, undefined, 4); c.solidRing(circle(fx, fz, 0.4, 6)); } // D200 kavşağındaki dev bayrak
}

// ---------------------------------------------------------------- Hastaneler ve Şirintepe tarafı
function devletHastanesi(c: Ctx): void { // krem taş panel, içine gömülü bordo çerçeveli mavi ayna cam bölmeler, batıda dar kule, çatıda bordo ad
  const { P } = c, g = c.o.solid, y = P.y0, fh = 3.6, H = fh * 4, E = edgesOf(P), BR: RGB = [104, 34, 40], w: Surf = { layer: 'PANEL', col: [236, 224, 198] }; E.forEach((f, e) => { f.rect(g, 0, f.len, botOf(P), y + 0.3, 0, { ...w, col: [150, 140, 122] }); grid(c, f, 0, f.len, y + 0.3, fh, 4, { bay: 5, w: 3, h: 3.05, sill: 0.3, win: 'WIN_ANTH', wall: w, glass: [58, 92, 156], frame: BR, seed: e * 5 }, f.len < 4); }); parapet(c, P.p, y + H + 0.3, 1, w, { layer: 'FLAT', col: [206, 202, 194] });
  const W = E[facing(E, -1, 0.2)]!, m = W.len * 0.42; const wp = W.p(m, 0, 3), wy = Math.min(y + 0.1, c.hAt(wp[0], wp[2]) + 0.1); W.box(g, m - 2.6, m + 2.6, botOf(P), y + H + 3.4, -1.5, 1.6, w, 'uB'); W.rect(g, m - 1.5, m + 1.5, y + 3.8, y + H + 2, 1.64, { layer: 'CURTAIN', col: [58, 92, 156], variant: 1 }); c.solidRing(xz(W.p(m - 2.6, 0, 0), W.p(m - 2.6, 0, 1.6), W.p(m + 2.6, 0, 1.6), W.p(m + 2.6, 0, 0))); entrance(c, W, m, wy, 4, 2.9, 1.6, BR, [236, 224, 198], 3);
  sign(c, W, 'BİGA DEVLET HASTANESİ', W.len * 0.72, y + H + 1.45, 1.5, Math.min(26, W.len * 0.5), -0.1, BR); const e = E[facing(E, 0.9, 0.4)]!; sign(c, e, 'BİGA DEVLET HASTANESİ', e.len / 2, y + H + 1.45, 1.3, Math.min(24, e.len - 2), -0.1, BR); entrance(c, e, e.len / 2, y + 0.15, 7, 3, 0.1, BR, [236, 224, 198], 4.5);
}
/** Ağız ve Diş Sağlığı Polikliniği: 4 kat koyu arduvaz kutu, ortasında beyaz düşey şeritler, koyu cam. */
function disPoliklinigi(c: Ctx): void {
  const { P } = c, g = c.o.solid, y = P.y0, fh = 3.6, H = fh * 4, E = edgesOf(P), w: Surf = { layer: 'PANEL', col: [92, 98, 106] }; E.forEach((f, e) => { const L = f.len; f.rect(g, 0, L, botOf(P), y + 0.3, 0, w); grid(c, f, 0, L, y + 0.3, fh, 4, { bay: 4, w: 2.5, h: 1.9, sill: 0.9, win: 'WIN_ANTH', wall: w, glass: [62, 74, 88], seed: e * 3 }); for (let k = -3; k <= 3; k++) f.box(g, L / 2 + k * 1.3 - 0.22, L / 2 + k * 1.3 + 0.22, y + 3.8, y + H + 0.6, 0, 0.3, col([246, 246, 244]), 'u'); }); parapet(c, P.p, y + H + 0.3, 0.9, w, { layer: 'FLAT', col: hex(P.b.rc) });
  const f = E[facing(E, 0.9, 0.4)]!; entrance(c, f, f.len / 2, y + 0.1, 5, 2.8, 0.05, [40, 44, 50], [246, 246, 244], 3); sign(c, f, 'AĞIZ VE DİŞ SAĞLIĞI POLİKLİNİĞİ', f.len / 2, y + H + 0.35, 0.6, f.len - 3, 0.02, [255, 255, 255]);
}
/** Hastanenin caddeye bakan uzun tek katlı bloğu: somon duvar, kiremit çatı, kırmızı ACİL yazısı. */
function acil(c: Ctx): void { const { P } = c, g = c.o.solid, y = P.y0, w: Surf = { layer: 'PLASTER', col: [240, 176, 148] }, E = edgesOf(P), i = facing(E, 0.7, 0.7), H = 3.9; E.forEach((f, e) => { f.rect(g, 0, f.len, botOf(P), y + 0.4, 0, { ...w, col: [150, 120, 110] }); grid(c, f, 0, f.len, y + 0.4, H - 0.4, 1, { bay: 3.2, w: 1.7, h: 1.5, sill: 0.8, win: 'WIN_PVC2', wall: w, seed: e }); }); pitched(c, P.p, y + H, 0.8, 0.4, { layer: 'TILE', col: hex(P.b.rc) }, w); const f = E[i]!, m = f.len / 2; entrance(c, f, m, y + 0.1, 3.6, 2.5, 0.05, [230, 232, 232], [206, 26, 34], 3.2); f.box(g, m - 2.2, m + 2.2, y + 2.65, y + 3.45, 3.2, 3.32, board([206, 26, 34])); if (c.lod < 2) putText(c.o.text, f, 'ACİL', m, y + 2.82, 0.48, 4, 3.35, { font: FONT.kalin, col: [255, 255, 255], lit: 0.01 }); }
/** Özel Biga Royal Hastanesi (data/ref/kavsak): 4 kat; kavşağa bakan kör turkuaz uçta yangın merdiveni ve üstünde kemerli gri alında kırmızı ad;
 *  kavisli uzun cephe gümüş dikmelerle bölmelere ayrılır, ilk ve son bölme turkuaz, arası gri. */
function royalHastanesi(c: Ctx): void {
  const { P, lod } = c, g = c.o.solid, y = P.y0, fh = 3.35, H = fh * 4 + 0.3, E = edgesOf(P), TQ: Surf = { layer: 'PANEL', col: [74, 178, 168] }, GR: Surf = { layer: 'PANEL', col: [184, 188, 190] }, AL: Surf = { layer: 'PANEL', col: [206, 209, 210] }, RED: RGB = [196, 26, 34], END = facing(E, -0.79, -0.62), long = E.map((_, i) => i).filter((i) => i >= 3), total = long.reduce((n, i) => n + E[i]!.len, 0); let run = 0;
  E.forEach((f, e) => {
    const L = f.len; f.rect(g, 0, L, botOf(P), y + 0.3, 0, { ...AL, col: [120, 124, 126], ao: 0.75 });
    if (e === END || e === 0) { f.rect(g, 0, L, y + 0.3, y + H, 0, TQ); const n = e === END ? [[0.62, 1], [0.62, 2], [0.62, 3], [0.8, 2], [0.8, 3]] : [[0.2, 1], [0.2, 2], [0.2, 3], [0.5, 1], [0.5, 2], [0.5, 3], [0.8, 1], [0.8, 2], [0.8, 3]]; for (const [u, r] of n as [number, number][]) f.pic(g, L * u - 0.65, L * u + 0.65, y + r * fh + 1, y + r * fh + 2.3, 0.03, { layer: 'WIN_ANTH', mode: MODE.SUB, variant: r & 3, lit: 0.3 }); f.box(g, 0, L, y + H * 0.62, y + H * 0.62 + 0.09, 0, 0.05, AL, 'lr'); }
    else if (e < 3) grid(c, f, 0, L, y + 0.3, fh, 4, { bay: 3.6, w: 1.9, h: 1.5, sill: 1, win: 'WIN_ANTH', wall: GR, seed: e * 5 });
    else { const a = run / total, b = (run + L) / total; run += L; const end = b < 0.24 || a > 0.8; grid(c, f, 0, L, y + 0.3, fh, 4, { bay: 2.6, w: 1.5, h: 1.45, sill: 1, win: 'WIN_ANTH', wall: end ? TQ : GR, frame: [58, 64, 68], seed: e * 5 }, L < 2.4); f.box(g, -0.28, 0.28, y + 0.1, y + H + 0.1, 0, 0.38, AL); f.box(g, 0, L, y + fh * 3 + 0.35, y + fh * 3 + 0.5, 0, 0.12, AL, 'lr'); if (e === long.at(-1)) f.box(g, L - 0.28, L + 0.28, y + 0.1, y + H + 0.1, 0, 0.38, AL); }
  });
  parapet(c, P.p, y + H, 1.25, AL, { layer: 'FLAT', col: [198, 200, 200] });
  const N = E[END]!, L = N.len, n = lod === 2 ? 4 : 16; for (let i = 0; i < n; i++) { const a = (i / n) * L, b = ((i + 1) / n) * L, top = (u: number) => y + H + 1.25 + Math.sin((u / L) * Math.PI) * 0.95; for (const [d, q] of [[0.14, 0], [-0.26, 1]] as const) { const A = N.p(a, y + H - 0.1, d), B = N.p(b, y + H - 0.1, d), C = N.p(b, top(b), d), D = N.p(a, top(a), d); if (q) g.quad(B, A, D, C, AL); else g.quad(A, B, C, D, AL); } g.quad(N.p(a, top(a), 0.14), N.p(b, top(b), 0.14), N.p(b, top(b), -0.26), N.p(a, top(a), -0.26), AL); }
  sign(c, N, 'ÖZEL BİGA ROYAL HASTANESİ', L / 2, y + H + 0.35, 1.15, L - 1.6, 0.16, RED);
  // yangın merdiveni: kör uçta, dikmeler arasında zikzak kollar
  const u0 = L * 0.16, u1 = u0 + 4.2, st = col([92, 104, 106]); for (const u of [u0, u1]) N.box(g, u - 0.12, u + 0.12, y - 0.4, y + fh * 3 + 1.2, 1.5, 1.74, st, 'B'); if (lod < 2) for (let r = 1; r <= 3; r++) { const t = y + r * fh + 0.3; N.box(g, u0 - 0.3, u1 + 0.3, t - 0.14, t, 0.05, 1.75, st, ''); N.box(g, u0 - 0.3, u1 + 0.3, t + 0.95, t + 1.02, 1.7, 1.75, st, ''); const m = r % 2 ? [u0, u1] : [u1, u0]; bar(c, N.p(m[0]!, t - fh, 1.2), N.p(m[1]!, t, 1.2), 0.1, st); bar(c, N.p(m[0]!, t - fh + 0.95, 1.72), N.p(m[1]!, t + 0.95, 1.72), 0.03, st); N.rect(g, u1 - 1.2, u1 - 0.2, t, t + 2.1, 0.05, col([172, 52, 46])); }
  const f = E[long.reduce((m, i) => (E[i]!.len > E[m]!.len && i > 3 && i < 9 ? i : m), 5)]!, m = f.len / 2; entrance(c, f, m, y + 0.15, 5, 2.8, 0.05, [44, 50, 56], [206, 209, 210], 3.5); sign(c, f, 'ÖZEL BİGA ROYAL HASTANESİ', m, y + fh + 0.42, 0.42, f.len - 0.8, 0.4, RED);
}
/** Biga Atatürk Anadolu Lisesi: 4 kat bej düz cephe, küçük mavi çerçeveler, iki uçta siyah kafesli yangın merdiveni. */
function ataturkLisesi(c: Ctx): void {
  ustGecit(c, [1837.3, -1225.3], [1857.6, -1201.9], [248, 248, 246], [206, 26, 34], [['BU TOPRAKLARDA DOĞDUK', 0.4, 0.6], ['DOĞTAŞ', 0.84, 0.2]]);
  const { P, lod } = c, g = c.o.solid, y = P.y0, fh = 3.3, H = fh * 4 + 0.4, E = edgesOf(P), w: Surf = { layer: 'PLASTER', col: [232, 218, 192] }, F = facing(E, 0.7, 0.7); E.forEach((f, e) => { f.rect(g, 0, f.len, botOf(P), y + 0.4, 0, { ...w, col: [168, 158, 140] }); grid(c, f, 0, f.len, y + 0.4, fh, 4, { bay: 2.9, w: 1.35, h: 1.4, sill: 0.95, win: 'WIN_PVC', wall: w, frame: [36, 96, 186], seed: e * 3 }, f.len < 3); }); parapet(c, P.p, y + H, 0.9, w, { layer: 'FLAT', col: hex(P.b.rc) });
  const f = E[F]!, m = f.len / 2; entrance(c, f, m, y + 0.2, 4, 2.7, 0.05, [40, 44, 50], [36, 96, 186], 2.6); sign(c, f, 'BİGA ATATÜRK ANADOLU LİSESİ', m, y + H + 0.1, 0.7, Math.min(24, f.len - 2), 0.05, [24, 24, 26]);
  const L = f.len; for (const [a, b] of [[0.4, 3.4], [L - 3.4, L - 0.4]] as const) { for (let i = 1; i <= 4; i++) f.box(g, a, b, y + i * fh - 0.2, y + i * fh - 0.1, 0.1, 1.9, col([70, 72, 76]), 'B'); if (lod === 2) { f.rect(g, a, b, y, y + H, 0.12, col([90, 90, 88])); continue; } for (let i = 0; i < 4; i++) { const yy = y + i * fh; f.pic(c.o.cut, a, b, yy, yy + fh, 1.9, { layer: 'GRILLE', mode: MODE.SUBREP, variant: 3, col: IRON }, 2); for (const u of [a, b]) { const p = f.p(u, 0, 0.1), q = f.p(u, 0, 1.9); Frame.edge(p[0], p[2], q[0], q[2]).pic(c.o.cut, 0, 1.8, yy, yy + fh, 0, { layer: 'GRILLE', mode: MODE.SUBREP, variant: 3, col: IRON }, 1); } const u0 = i % 2 ? b : a, u1 = i % 2 ? a : b; if (i < 4) { const A = f.p(Math.min(u0, u1), yy + (u0 < u1 ? 0 : fh - 0.15), 1.7), B = f.p(Math.max(u0, u1), yy + (u0 < u1 ? fh - 0.15 : 0), 1.7), C = f.p(Math.max(u0, u1), B[1], 0.9), D = f.p(Math.min(u0, u1), A[1], 0.9); g.quad(A, B, C, D, col([96, 98, 102])); g.quad(B, A, D, C, col([96, 98, 102], 0.7)); } } c.solidRing(xz(f.p(a, 0, 0), f.p(a, 0, 1.9), f.p(b, 0, 1.9), f.p(b, 0, 0))); }
}
/** Yeni çarşı blokları (veride e22, e23, e24): gri panel, pas rengi yatay bantlar, camlı teras korkuluğu; ebebek, Migros, DeFacto. */
const carsiBlogu = (name: string, bg: RGB, fg: RGB, totem: boolean) => (c: Ctx): void => {
  const { P, lod, o } = c, g = o.solid, y = P.y0, E = edgesOf(P), front = P.b.front[0] ?? 0, gr: Surf = { layer: 'PANEL', col: [150, 154, 158] }, rust: Surf = { layer: 'PANEL', col: [158, 82, 48] }, fl = Math.max(2, P.b.f), fh = (P.b.h - 0.9) / fl, H = fl * fh;
  E.forEach((f, e) => {
    const M = f.len, on = e === front; f.rect(g, 0, M, botOf(P), y + 0.1, 0, { ...gr, ao: 0.7 }); f.rect(g, 0, M, y + 0.1, y + H, 0, gr); for (let h = 1; h <= fl; h++) f.box(g, -0.1, M + 0.1, y + h * fh - 0.75, y + h * fh, 0, 0.35, rust);
    if (e !== (front + 2) % P.n) { const n = Math.max(2, Math.round(M / (on ? 4.4 : 7))), s = M / n; for (let h = 0; h < fl; h++) for (let k = 0; k < n; k++) { const b = y + h * fh + (h ? 0.5 : 0.1), t = y + (h + 1) * fh - 0.8; if (on && !h && lod < 2) { if (!k) vitrin(c, f, 0.2, M - 0.2, b, t, 0.04, name === 'MİGROS' ? 'S_MARKET2' : 'S_CLOTHES2', [44, 48, 52], n, 0.06, M | 0); } else if (on || k % 2 === 0) f.rect(g, k * s + 0.2, (k + 1) * s - 0.2, b, t, 0.04, { layer: 'CURTAIN', col: [96, 108, 118], variant: k + h }); } }
    if (on) { const m = M / 2, yy = y + fh - 0.9; f.box(g, m - 5.5, m + 5.5, yy, yy + 1.5, 0.3, 0.55, board(bg)); const B = brandOf(name.toLocaleLowerCase('tr-TR')); if (lod < 2 && B) brandRow(o, f, B, m, yy + 0.75, 1.5, 10, 0.58, fg, bg, lod); }
    if (lod < 2) f.box(g, 0, M, y + H, y + H + 1.05, -0.12, -0.06, { layer: 'WHITE', mode: MODE.SIGN, variant: 1, col: [150, 176, 186] }, 'B');
  });
  const T = tris(P.p); flatPoly(g, T.pts, T.t, y + H, { layer: 'FLAT', col: [186, 184, 178] }); if (!totem || lod === 2) return;
  const F = E[front]!, p = F.p(F.len - 4, 0, Math.min(6, P.room[front]! - 1)); if (P.room[front]! < 2 || c.onRoad(p[0], p[2])) return; const yy = c.hAt(p[0], p[2]), t = Frame.at(p[0], p[2], -F.tz, F.tx), b = Frame.at(p[0], p[2], F.tz, -F.tx);
  t.box(g, -0.25, 0.25, yy - 0.3, yy + 6, -0.12, 0.12, col([90, 94, 98]), 'B'); t.box(g, -1.5, 1.5, yy + 6, yy + 8, -0.2, 0.2, board(bg), 'B'); for (const e of [t, b]) putText(o.text, e, name, 0, yy + 6.7, 0.62, 2.7, 0.23, { font: FONT.kalin, col: fg, lit: 0.01 }); c.solidRing(circle(p[0], p[2], 0.35, 6));
};

// ---------------------------------------------------------------- Yaya üst geçidi, trafo merkezi, güney Çan'daki çeşmeli meydan
/** İki nokta arasında çelik çubuk: birbirine dik iki şerit (uzakta tek), iki yüzlü. */
export function bar(c: Ctx, a: V3, b: V3, w: number, s: Surf): void {
  const g = c.o.solid, d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, up: V3 = Math.abs(d[1]) > l * 0.9 ? [1, 0, 0] : [0, 1, 0], X = (p: V3, q: V3): V3 => { const r: V3 = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], m = Math.hypot(...r) || 1; return [(r[0] / m) * w, (r[1] / m) * w, (r[2] / m) * w]; }, u = X(d, up), v = X(d, u);
  for (const k of c.lod ? [v] : [u, v]) { const A: V3 = [a[0] - k[0], a[1] - k[1], a[2] - k[2]], B: V3 = [b[0] - k[0], b[1] - k[1], b[2] - k[2]], C: V3 = [b[0] + k[0], b[1] + k[1], b[2] + k[2]], D: V3 = [a[0] + k[0], a[1] + k[1], a[2] + k[2]]; g.quad(A, B, C, D, s); g.quad(B, A, D, C, s); }
}
/** Gri çelik yaya üst geçidi: boydan pano, iki uçta yola koşut merdiven. text = [yazı, merkez 0..1, genişlik 0..1] */
function ustGecit(c: Ctx, p0: [number, number], p1: [number, number], bg: RGB, fg: RGB, text: [string, number, number][], stairs: [number[], number[]] = [[-1, 1], [-1, 1]]): void {
  const { o, lod } = c, g = o.solid, f = Frame.edge(...p0, ...p1), L = f.len, y = Math.max(...[0.3, 0.5, 0.7].map((t) => c.hAt(p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t))), T = y + 5.6, st = col([150, 156, 160]), dk = col([112, 118, 122]), W = 1.4;
  f.box(g, -1.6, L + 1.6, T - 0.35, T, -W, W, st, 'B'); for (const d of [-W, W]) f.box(g, -1.6, L + 1.6, T + 1.15, T + 1.25, d - 0.05, d + 0.05, dk, 'B');
  for (const e of [f, Frame.edge(...p1, ...p0)]) { e.box(g, 1.2, L - 1.2, T - 0.3, T + 1.55, W + 0.02, W + 0.1, board(bg), ''); if (lod < 2) for (const [t, u, w] of text) putText(o.text, e, t, L * u, T + 0.38, 0.74, L * w, W + 0.13, { font: FONT.kalin, col: fg, lit: 0.01 }); }
  for (const u of [-0.4, L + 0.4]) {
    const p = f.p(u, 0, 0), b = c.hAt(p[0], p[2]); f.box(g, u - 0.35, u + 0.35, b - 0.6, T - 0.35, -0.9, 0.9, { layer: 'PLASTER', col: [186, 184, 178] }, 'tuB'); c.solidRing(xz(f.p(u - 0.35, 0, -0.9), f.p(u - 0.35, 0, 0.9), f.p(u + 0.35, 0, 0.9), f.p(u + 0.35, 0, -0.9)));
    const o2 = f.p(u + (u < 0 ? -0.5 : 0.5), 0, 0); for (const s of stairs[u < 0 ? 0 : 1]!) { // merdiven: tabladan kaldırıma, caddeye koşut
      const run = 9.6, q = Frame.at(o2[0], o2[2], -f.tz * s, f.tx * s), e = q.p(W + run, 0, 0), lo = c.hAt(e[0], e[2]), n = lod === 2 ? 4 : lod ? 12 : 30, hw = 0.75; for (let i = 0; i < n; i++) { const a = W + (i * run) / n, yy = T - ((T - lo) * (i + 0.5)) / n; q.box(g, a, a + run / n, yy - 0.26, yy, -hw, hw, i % 2 ? st : dk, 'lB'); }
      for (const d of [-hw, hw]) for (const h of lod ? [1] : [0.55, 1]) bar(c, q.p(W, T + h, d), q.p(W + run, lo + h, d), 0.035, dk); const m = q.p(W + run * 0.5, 0, 0); bar(c, [m[0], c.hAt(m[0], m[2]) - 0.3, m[2]], [m[0], (T + lo) / 2 - 0.2, m[2]], 0.12, st); c.solidRing(xz(q.p(W, 0, -hw), q.p(W, 0, hw), q.p(W + run, 0, hw), q.p(W + run, 0, -hw)));
    }
  }
}
/** Kafes direk: dört ayak, çapraz bağlar, travers kolları. Dönen noktalar izolatör uçlarıdır. */
function pylon(c: Ctx, x: number, z: number, h: number, w: number, arms: number[], reach: number, a: number): V3[] {
  const y = c.hAt(x, z), s = col([158, 164, 168]), n = c.lod === 2 ? 1 : c.lod ? 4 : 8, C = Math.cos(a), Z = Math.sin(a), tips: V3[] = [], half = (t: number) => (w / 2) * (1 - t) ** 1.25 + 0.28, P = (i: number, t: number): V3 => { const j = i % 4, q = half(t), u = (j === 0 || j === 3 ? -1 : 1) * q, v = (j < 2 ? -1 : 1) * q; return [x + u * C - v * Z, y - 0.3 + t * h, z + u * Z + v * C]; };
  for (let i = 0; i < 4; i++) for (let k = 0; k < n; k++) { const t = 1 - (1 - k / n) ** 1.15, t2 = 1 - (1 - (k + 1) / n) ** 1.15; bar(c, P(i, t), P(i, t2), 0.1, s); if (c.lod === 2) continue; bar(c, P(i, t), P(i + 1, t2), 0.045, s); if (!c.lod) { bar(c, P(i + 1, t), P(i, t2), 0.045, s); bar(c, P(i, t2), P(i + 1, t2), 0.04, s); } }
  for (const t of arms) for (const k of [-1, 1]) { const e: V3 = [x + C * reach * k, y + t * h, z + Z * reach * k]; tips.push([e[0], e[1] - 1.1, e[2]]); bar(c, [x, y + t * h, z], e, 0.07, s); bar(c, [x, y + t * h + 1.3, z], e, 0.05, s); if (c.lod < 2) bar(c, e, [e[0], e[1] - 1.1, e[2]], 0.07, col([92, 60, 44])); }
  const r = w / 2; c.solidRing([x - r, z - r, x - r, z + r, x + r, z + r, x + r, z - r]); return tips;
}
/** Biga TM: kafes direkler, portallar, izolatörler, teller, tel çit; içindeki küçük beton yapı genel üreticiden. */
function trafoMerkezi(c: Ctx): void {
  building(c.o, c.P, c.lod, c.places); const s = col([158, 164, 168]), { lod } = c, g = c.o.solid, por = col([112, 62, 44]), wire = col([40, 42, 46]), t = [0.705, -0.709] as const; // t = sahanın uzun kenarı
  const sag = (a: V3, b: V3, q: number) => { const n = lod ? 3 : 8; let p = a; for (let i = 1; i <= n; i++) { const m = i / n, e: V3 = [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m - q * 4 * m * (1 - m), a[2] + (b[2] - a[2]) * m]; bar(c, p, e, 0.025, wire); p = e; } };
  const A = pylon(c, 1541, -877, 34, 6, [0.66, 0.79, 0.92], 5.5, 0.9), B = pylon(c, 1556, -822, 34, 6, [0.66, 0.79, 0.92], 5.5, 0.5); if (lod === 2) return;
  const portal = (x: number, z: number, W: number, h: number): V3[] => {
    const f = Frame.at(x, z, t[0], t[1]), y = c.hAt(x, z), out: V3[] = [];
    for (const u of [-W / 2, W / 2]) { for (const e of [-0.35, 0.35]) bar(c, f.p(u + e, y - 0.3, e), f.p(u, y + h, 0), 0.07, s); const n = lod ? 3 : 7; for (let i = 0; i < n; i++) { const k = 0.35 * (1 - i / n), q = 0.35 * (1 - (i + 1) / n); bar(c, f.p(u - k, y + (h * i) / n, -k), f.p(u + q, y + (h * (i + 1)) / n, q), 0.035, s); } const p = f.p(u, 0, 0); c.solidRing(circle(p[0], p[2], 0.5, 5)); }
    for (const e of [0, 0.8]) bar(c, f.p(-W / 2, y + h - e, 0), f.p(W / 2, y + h - e, 0), 0.07, s); const m = lod ? 6 : 14; for (let i = 0; i < m; i++) bar(c, f.p(-W / 2 + (W * i) / m, y + h - (i % 2 ? 0.8 : 0), 0), f.p(-W / 2 + (W * (i + 1)) / m, y + h - (i % 2 ? 0 : 0.8), 0), 0.035, s);
    for (const u of [-W / 3, 0, W / 3]) { const p = f.p(u, y + h - 0.8, 0), q: V3 = [p[0], p[1] - 1.3, p[2]]; bar(c, p, q, 0.08, por); out.push(q); } return out;
  };
  const R = [portal(1507, -856, 14, 11), portal(1497, -845, 14, 11), portal(1511, -822, 16, 9), portal(1530, -823, 14, 11), portal(1521, -808, 14, 9)]; for (let k = 0; k < 3; k++) { sag(R[0]![k]!, R[1]![k]!, 0.4); sag(R[1]![k]!, R[2]![k]!, 0.9); sag(R[2]![k]!, R[4]![k]!, 0.4); sag(R[3]![k]!, R[4]![k]!, 0.5); sag(A[k * 2]!, R[0]![k]!, 1.4); sag(B[k * 2]!, R[3]![k]!, 1.4); sag(A[k * 2 + 1]!, B[k * 2 + 1]!, 2); }
  for (const [x, z] of [[1504, -834], [1513, -812]] as const) { const y = c.hAt(x, z), f = Frame.at(x, z, t[0], t[1]); f.box(g, -2.6, 2.6, y - 0.3, y + 3.2, -1.5, 1.5, { layer: 'METAL', col: [128, 142, 140] }, 'uB'); for (const u of [-1.6, 0, 1.6]) { const p = f.p(u, 0, 0.6); lathe(g, p[0], p[2], [[0.2, y + 3.2], [0.12, y + 3.4], [0.2, y + 3.6], [0.12, y + 3.8], [0.2, y + 4], [0.05, y + 4.6]], 6, por); } c.solidRing(xz(f.p(-2.6, 0, -1.5), f.p(-2.6, 0, 1.5), f.p(2.6, 0, 1.5), f.p(2.6, 0, -1.5))); }
  for (let i = 0; i < 12; i++) { const f = Frame.at(1490 + (i % 4) * 9, -838 + Math.floor(i / 4) * 12 - (i % 4) * 5, t[0], t[1]), y = c.hAt(f.ox, f.oz); for (const u of [-2, 0, 2]) { const p = f.p(u, 0, 0); lathe(g, p[0], p[2], [[0.09, y - 0.2], [0.09, y + 2.2]], 5, s); lathe(g, p[0], p[2], lod ? [[0.13, y + 2.2], [0.13, y + 3.6]] : [[0.16, y + 2.2], [0.09, y + 2.4], [0.16, y + 2.6], [0.09, y + 2.8], [0.16, y + 3], [0.09, y + 3.2], [0.14, y + 3.6]], 6, por); } }
  fence(c, [[1473, -850], [1507, -874], [1536, -833]], { h: 0.3, wall: { layer: 'PLASTER', col: [178, 176, 170] }, rail: [150, 156, 158], mesh: true, railH: 2, post: [150, 156, 158], postW: 0.05, step: 3 });
}
/** Sekiz köşe, geniş saçaklı çeşme; güney Çan'daki meydanda kesme taş (yanında kabartma yıldız), Egemenlik Parkı'nda beyaz mermer. */
function octFountain(c: Ctx, x: number, z: number, R: number, st: Surf, roofS: Surf): void {
  const { o, lod } = c, g = o.solid, y = c.hAt(x, z), rot = Math.PI / 8, A = { flat: true, a0: rot, a1: rot + TAU }, mb: Surf = { layer: 'MARBLE', col: [214, 206, 192] };
  lathe(g, x, z, [[R + 1.1, y - 0.6], [R + 1.1, y + 0.16], [R + 0.7, y + 0.16], [R + 0.7, y + 0.3], [0.1, y + 0.3]], 8, mb, A); lathe(g, x, z, [[R, y + 0.3], [R, y + 2.75]], 8, st, A); lathe(g, x, z, [[R + 0.12, y + 0.3], [R + 0.12, y + 0.5], [R, y + 0.56]], 8, mb, A);
  lathe(g, x, z, [[R - 0.05, y + 2.72], [R + 1.15, y + 2.95], [R + 1.15, y + 3.12]], 8, { layer: 'WOOD', col: [142, 88, 54], ao: 0.85 }, A); lathe(g, x, z, [[R + 1.22, y + 3.08], [R + 1.22, y + 3.18], [0.12, y + 4.15]], 8, roofS, A); lathe(g, x, z, [[0.1, y + 4.1], [0.16, y + 4.3], [0.02, y + 4.7]], 6, col([176, 146, 70])); c.solidRing(circle(x, z, R + 0.6, 8)); if (lod === 2) return;
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, ap = R * Math.cos(Math.PI / 8), f = Frame.at(x + Math.cos(a) * ap, z - Math.sin(a) * ap, -Math.sin(a), -Math.cos(a)); if (i % 2) { f.box(g, -0.32, 0.32, y + 1.1, y + 1.95, 0, 0.05, mb); continue; } archWin(o, f, 0, 0.72, y + 0.6, y + 1.7, 0, lod, { layer: 'WHITE', mode: MODE.TILE, glassCol: [150, 132, 108], arch: 'sivri', border: [240, 230, 208], bw: 0.1, borderLayer: 'MARBLE' }); f.box(g, -0.04, 0.04, y + 1.12, y + 1.18, 0.02, 0.2, col([186, 152, 74])); f.box(g, -0.42, 0.42, y + 0.3, y + 0.66, 0.06, 0.44, mb); }
}
function canCesmesi(c: Ctx): void {
  const x = -160.5, z = 695, g = c.o.solid, mb: Surf = { layer: 'MARBLE', col: [214, 206, 192] }; building(c.o, c.P, c.lod, c.places); octFountain(c, x, z, 1.45, { layer: 'ASHLAR', col: [230, 212, 178] }, { layer: 'TILE', col: [186, 98, 72] }); if (c.lod === 2) return;
  const sx = x + 3.8, sz = z + 0.6, sy = c.hAt(sx, sz); for (let k = 0; k < 8; k++) { const a = (k * TAU) / 8, q = (r: number, e: number): V3 => [sx + Math.cos(e) * r, sy + (r < 0.1 ? 0.5 : 0.16), sz - Math.sin(e) * r]; g.quad(q(0, a), q(0.42, a - TAU / 16), q(1.05, a), q(1.05, a), mb); g.quad(q(0, a), q(1.05, a), q(0.42, a + TAU / 16), q(0.42, a + TAU / 16), { ...mb, ao: 0.8 }); }
}

// ---------------------------------------------------------------- Çevre yolu: otogar ve Biga İsmet
/** Biga Terminali: uçları yuvarlatılmış beyaz panel kabuk, altında ayna cam bandı ve kobalt mavi panel; güneybatıda koyu camlı peron cephesi. */
function otogar(c: Ctx): void {
  const { P, lod, o } = c, g = o.solid, y = P.y0, bot = botOf(P), F = Frame.edge(-1347.9, -1727, -1391.5, -1770.5), L = F.len, D = 44, B = Frame.edge(-1423.6, -1738.8, -1381.5, -1697), H = 9, th = 1.5, R = 3.6, wh: Surf = { layer: 'PANEL', col: [244, 245, 244] }, blue: RGB = [24, 72, 176], navy: RGB = [22, 40, 104], P4 = F.p.bind(F);
  const path = (q: number): [number, number][] => { const v: [number, number][] = [[q, bot - y]], n = lod === 2 ? 2 : lod ? 5 : 12, k = Math.max(0.6, R - q); for (let i = 0; i <= n; i++) { const a = Math.PI - (i / n) * Math.PI * 0.5; v.push([q + k + Math.cos(a) * k, H - q - k + Math.sin(a) * k]); } for (let i = 0; i <= n; i++) { const a = Math.PI * 0.5 * (1 - i / n); v.push([L - q - k + Math.cos(a) * k, H - q - k + Math.sin(a) * k]); } v.push([L - q, bot - y]); return v; };
  const O = path(0), I = path(th), d0 = -D - 1.6, d1 = 1.6; for (let i = 0; i + 1 < O.length; i++) { const [a, ya] = O[i]!, [b, yb] = O[i + 1]!, [e, ye] = I[i]!, [h, yh] = I[i + 1]!, l = Math.hypot(b - a, yb - ya) / 2.4; g.quad(P4(a, y + ya, d1), P4(b, y + yb, d1), P4(b, y + yb, d0), P4(a, y + ya, d0), wh, [0, 0, l, 0, l, (d1 - d0) / 2.4, 0, (d1 - d0) / 2.4]); g.quad(P4(e, y + ye, d1), P4(h, y + yh, d1), P4(b, y + yb, d1), P4(a, y + ya, d1), wh); g.quad(P4(h, y + yh, d0), P4(e, y + ye, d0), P4(a, y + ya, d0), P4(b, y + yb, d0), wh); g.quad(P4(h, y + yh, d1), P4(e, y + ye, d1), P4(e, y + ye, d0), P4(h, y + yh, d0), { ...wh, ao: 0.6 }); }
  c.solidRing(xz(P4(0, 0, d0), P4(0, 0, d1), P4(L, 0, d1), P4(L, 0, d0))); F.rect(g, th, L - th, bot, y + 0.3, 0.2, { layer: 'PANEL', col: [150, 154, 158] }); F.rect(g, th, L - th, y + 0.3, y + 4, 0.2, { layer: 'PANEL', col: blue }); F.rect(g, th, L - th, y + 4, y + H - th, 0.2, { layer: 'CURTAIN', col: [50, 112, 116], variant: 2 }); B.rect(g, th, B.len - th, bot, y + H - th, 0.1, { layer: 'CURTAIN', col: [54, 62, 72], variant: 5 });
  if (lod < 2) for (let k = 1; k < 20; k++) B.box(g, (k * B.len) / 20 - 0.07, (k * B.len) / 20 + 0.07, y, y + H - th, 0.1, 0.28, col([206, 210, 212]), 'tu');
  const banners = (f: Frame, m: number, d: number) => { if (lod === 2) return; f.pic(g, m - 6.2, m - 2.4, y + 4.4, y + 6.9, d, { layer: 'PAPER', mode: MODE.SUB, variant: 2, lit: 0.01 }); f.rect(g, m - 2, m + 2, y + 4.4, y + 6.9, d, board([248, 248, 248])); putText(o.text, f, 'BİGA BELEDİYESİ', m, y + 5.4, 0.42, 3.7, d + 0.03, { font: FONT.kalin, col: navy, lit: 0.01 }); f.rect(g, m + 2.4, m + 6.2, y + 4.4, y + 6.9, d, board([214, 22, 36])); }; banners(F, L / 2, 0.32); banners(B, B.len / 2, 0.36);
  entrance(c, F, L / 2, y + 0.1, 6.4, 3, 0.22, [40, 44, 50], [244, 245, 244], 3); entrance(c, B, B.len / 2, y + 0.1, 5, 3, 0.12, [40, 44, 50], [244, 245, 244], 0);
  sign(c, F, 'BİGA TERMİNALİ', L - 11, y + H - th + 0.32, 0.85, 14, 1.6, navy); if (lod < 2) for (const k of [0, 1]) for (let i = 0; i < 24; i++) { const a = L - 17.5 + i * 0.54, w = (t: number) => y + H - th - 0.3 - k * 0.35 + Math.sin(t * 1.1) * 0.12; g.quad(P4(a, w(i) - 0.05, 0.3), P4(a + 0.54, w(i + 1) - 0.05, 0.3), P4(a + 0.54, w(i + 1) + 0.05, 0.3), P4(a, w(i) + 0.05, 0.3), col([240, 244, 250])); }
  for (const [u, t] of [[L * 0.3, undefined], [L * 0.36, [248, 248, 248] as RGB]] as const) { const p = F.p(u, 0, 14); flag(c, p[0], p[2], 10, F.tx, F.tz, t); c.solidRing(circle(p[0], p[2], 0.15, 6)); }
  const tx = -1395, tz = -1838, ty = c.hAt(tx, tz); if (lod < 2 && !c.onRoad(tx, tz)) { const t = Frame.at(tx, tz, 0.7, 0.71); t.box(g, -2.6, 2.6, ty + 1.2, ty + 3.4, -0.15, 0.15, board([112, 116, 122]), 'B'); for (const u of [-2.2, 2.2]) t.box(g, u - 0.1, u + 0.1, ty - 0.3, ty + 1.2, -0.1, 0.1, col([90, 94, 98]), 'tuB'); for (const e of [t, Frame.at(tx, tz, -0.7, -0.71)]) putText(o.text, e, 'BİGA TERMİNALİ', 0, ty + 2.05, 0.5, 4.8, 0.18, { font: FONT.kalin, col: [255, 255, 255], lit: 0.01 }); c.solidRing(xz(t.p(-2.6, 0, -0.2), t.p(-2.6, 0, 0.2), t.p(2.6, 0, 0.2), t.p(2.6, 0, -0.2))); }
}
/** İsmet Kasap Et Mangal ve Küçükler AVM: basamaklı uzun yapı; altı cam, üstü turuncu-kiremit panel. */
function bigaIsmet(c: Ctx): void {
  const { P, lod, o } = c, g = o.solid, y = P.y0, E = edgesOf(P), gf = 3.8, H = 8.2, w: Surf = { layer: 'METAL', col: [236, 238, 238] }, or: RGB = [204, 92, 48], S = E.map((f, i) => [f, i] as const).filter(([f]) => f.len > 9 && f.len < 20 && f.tx > 0.8 - 0 && f.tz < 0), bl: RGB = [30, 74, 170], red: RGB = [206, 28, 34];
  E.forEach((f, e) => { const L = f.len; f.rect(g, 0, L, botOf(P), y + 0.3, 0, { ...w, col: [150, 150, 150] }); if (S.some((q) => q[1] === e) || (L < 6 && f.tz < 0.5 && f.oz > P.cz)) return; f.rect(g, 0, L, y + 0.3, y + H, 0, w); });
  E.forEach((f, e) => { const front = S.some((q) => q[1] === e), L = f.len, k = front ? 1 : L < 6 && f.oz > P.cz ? 1 : 0; if (!k) { if (L > 14 && L < 20 && f.tz > 0.5) f.box(g, 0, L, y + gf, y + H + 0.6, 0, 0.3, { layer: 'PANEL', col: or }, ''); return; } f.rect(g, 0, L, y + 0.3, y + gf, 0, { layer: 'CURTAIN', col: [112, 120, 126], variant: e }); f.box(g, -0.3, L + 0.3, y + gf, y + H + 0.6, -0.2, 0.7, { layer: 'PANEL', col: or }); });
  pitched(c, P.p, y + H, 0.3, 0.1, { layer: 'METAL', col: hex(P.b.rc) }, w); if (lod === 2) return;
  const txt = (f: Frame, s: string, u: number, yy: number, h: number, W: number, bg: RGB | null, fg: RGB) => { if (bg) f.box(g, u - W / 2, u + W / 2, yy, yy + h, 0.7, 0.85, board(bg), ''); putText(o.text, f, s, u, yy + h * 0.24, h * 0.55, W * 0.9, bg ? 0.88 : 0.75, { font: FONT.kalin, col: fg, lit: 0.01 }); };
  const A = [...S].sort((a, b) => a[0].ox - b[0].ox).map((q) => q[0]); if (A[0]) { const f = A[0], L = f.len, m = L / 2; txt(f, 'İSMET', m, y + 6.6, 1.7, 6.4, [24, 24, 26], [255, 255, 255]); txt(f, 'KASAP ET MANGAL', m, y + 5.2, 1.1, L - 1, null, [255, 236, 214]); ['LAHMACUN', 'ÇORBA', 'KAHVALTI'].forEach((t, i) => txt(f, t, (L * (i + 0.5)) / 3, y + 4.05, 0.8, L / 3 - 0.4, bl, [255, 255, 255])); entrance(c, f, m, y + 0.1, 4, 2.7, 0.05, [60, 40, 32], red, 2.4); }
  if (A[1]) { txt(A[1], 'KÜÇÜKLER AVM', A[1].len / 2, y + 6.2, 1.7, 11, bl, [255, 255, 255]); txt(A[1], 'ALIŞVERİŞ MERKEZİ', A[1].len / 2, y + 4.6, 1, 10, null, [255, 255, 255]); entrance(c, A[1], A[1].len / 2, y + 0.1, 5, 2.8, 0.05, [40, 44, 50], bl, 2.4); } if (A[2]) { txt(A[2], 'MARKET', A[2].len * 0.3, y + 5.4, 1.3, 5.5, bl, [255, 255, 255]); txt(A[2], 'OYUNCAK', A[2].len * 0.72, y + 5.4, 1.3, 5.5, red, [255, 255, 255]); }
  // totem ve top-koni budanmış çalılar
  const x = -556, z = -1172, h = c.hAt(x, z), t = Frame.at(x, z, 0.96, -0.28); if (!c.onRoad(x, z)) { t.box(g, -1, 1, h - 0.3, h + 6.5, -0.2, 0.2, col([40, 40, 42]), 'B'); for (const e of [t, Frame.at(x, z, -0.96, 0.28)]) { putText(o.text, e, 'İSMET', 0, h + 5.4, 0.56, 1.8, 0.23, { font: FONT.kalin, col: [255, 255, 255], lit: 0.01 }); e.rect(g, -0.8, 0.8, h + 4.9, h + 5.1, 0.22, board(red)); } c.solidRing(xz(t.p(-1, 0, -0.2), t.p(-1, 0, 0.2), t.p(1, 0, 0.2), t.p(1, 0, -0.2))); }
  if (A[0]) for (let i = 0; i < 6; i++) { const p = A[0].p(-1 + i * 2.6 + (i > 2 ? 1.6 : -1), 0, 3.6), q = c.hAt(p[0], p[2]), n = lod ? 7 : 12, gr = col(i % 2 ? [150, 170, 52] : [104, 142, 50]); if (c.onRoad(p[0], p[2])) continue; if (i % 2) lathe(g, p[0], p[2], [[0.6, q - 0.1], [0.62, q + 0.25], [0.04, q + 1.9]], n, gr); else lathe(g, p[0], p[2], [[0.2, q - 0.1], [0.6, q + 0.25], [0.7, q + 0.65], [0.55, q + 1.05], [0.05, q + 1.28]], n, gr, { smoothY: true }); }
}
/** İsmet'in sağındaki siyah düşey panelli büyük mağaza (adı okunamadı, tabela konmadı). */
function siyahMagaza(c: Ctx): void {
  const { P, lod } = c, g = c.o.solid, y = P.y0, E = edgesOf(P), S = facing(E, 0.15, 1), W = facing(E, -1, 0.3), H = 7.6; E.forEach((f, e) => { const L = f.len, on = e === S || e === W; f.rect(g, 0, L, botOf(P), y + H, 0, { layer: 'METAL', col: on ? [44, 45, 48] : [206, 206, 200] }); if (!on || lod === 2) return; const n = Math.round(L / 0.9); for (let k = 0; k <= n; k += lod ? 3 : 1) f.box(g, Math.max(0, (k * L) / n - 0.12), Math.min(L, (k * L) / n + 0.12), y + 3.6, y + H + 0.5, 0, 0.18, col([32, 33, 36]), 'u'); f.rect(g, 0.6, L - 0.6, y + 0.3, y + 3.4, 0.04, { layer: 'CURTAIN', col: [96, 104, 112], variant: e }); });
  pitched(c, P.p, y + H, 0.3, 0.12, { layer: 'METAL', col: hex(P.b.rc) }, { layer: 'METAL', col: [206, 206, 200] }); entrance(c, E[S]!, E[S]!.len / 2, y + 0.1, 5, 2.8, 0.06, [30, 32, 36], [36, 37, 40], 2.2);
}

// ---------------------------------------------------------------- Park kapıları, Kurşunlu Cami, Biga Palas, diğer benzinlikler
/** 85. Yıl Milli Egemenlik Parkı: siyah kapı takı, beyaz mermer çeşme, sarı taksi kulübesi (yandaki binaya bağlı). */
function egemenlikParki(c: Ctx): void {
  building(c.o, c.P, c.lod, c.places); octFountain(c, -434, -853, 1.7, { layer: 'MARBLE', col: [244, 243, 240] }, { layer: 'LEAD', col: [176, 182, 184] }); const { o, lod } = c, g = o.solid;
  const f = Frame.at(-443.3, -885.5, -0.342, -0.94), y = c.hAt(-443.3, -885.5), bk = col([30, 31, 34]); for (const u of [-3.6, 3.6]) { f.box(g, u - 0.35, u + 0.35, y - 0.4, y + 4.4, -0.35, 0.35, bk, 'uB'); c.solidRing(xz(f.p(u - 0.35, 0, -0.35), f.p(u - 0.35, 0, 0.35), f.p(u + 0.35, 0, 0.35), f.p(u + 0.35, 0, -0.35))); }
  f.box(g, -4.3, 4.3, y + 3.7, y + 4.9, -0.28, 0.28, bk, 'B'); if (lod < 2) for (const e of [f, Frame.at(-443.3, -885.5, 0.342, 0.94)]) { putText(o.text, e, '85. YIL MİLLİ EGEMENLİK PARKI', 0, y + 4.1, 0.42, 7.8, 0.31, { font: FONT.kalin, col: [240, 206, 110], lit: 0.01 }); }
  const x = -427.6, z = -847, t = Frame.at(x, z, -0.342, -0.94), h = c.hAt(x, z), Y: RGB = [246, 200, 30]; t.box(g, -1.5, 1.5, h - 0.3, h + 2.5, -1.1, 1.1, { layer: 'PLASTER', col: Y }, 'uB'); t.box(g, -1.8, 1.8, h + 2.5, h + 2.65, -1.4, 1.6, col([60, 60, 62]), 'B'); c.solidRing(xz(t.p(-1.5, 0, -1.1), t.p(-1.5, 0, 1.1), t.p(1.5, 0, 1.1), t.p(1.5, 0, -1.1))); if (lod === 2) return; t.pic(g, -1.3, 0.3, h + 0.9, h + 2.1, 1.12, { layer: 'WIN_ANTH', mode: MODE.SUB, variant: 1, lit: 0.05 }); t.pic(g, 0.45, 1.3, h, h + 2.1, 1.12, { layer: 'DOOR', mode: MODE.SUB, variant: 1 }); t.box(g, -1.5, 1.5, h + 2.65, h + 3.2, 1.2, 1.3, board(Y), ''); putText(o.text, t, 'ADA TAKSİ', 0, h + 2.78, 0.3, 2.7, 1.32, { font: FONT.kalin, col: [24, 24, 26], lit: 0.01 });
}
/** Adapark ana girişi: kalın beyaz çerçeve biçimli kapı. */
function adaparkKapisi(c: Ctx): void {
  building(c.o, c.P, c.lod, c.places); const { o, lod } = c, g = o.solid, x = -274, z = -779, f = Frame.at(x, z, -0.51, -0.86), y = c.hAt(x, z), wh: Surf = { layer: 'PLASTER', col: [250, 250, 248] };
  for (const u of [-3.7, 3.7]) { f.box(g, u - 0.55, u + 0.55, y - 0.5, y + 4.6, -0.6, 0.6, wh, 'uB'); c.solidRing(xz(f.p(u - 0.55, 0, -0.6), f.p(u - 0.55, 0, 0.6), f.p(u + 0.55, 0, 0.6), f.p(u + 0.55, 0, -0.6))); } f.box(g, -4.25, 4.25, y + 3.6, y + 4.7, -0.6, 0.6, wh, 'B'); if (lod < 2) for (const e of [f, Frame.at(x, z, 0.51, 0.86)]) putText(o.text, e, 'ADAPARK', 0, y + 3.82, 0.62, 5, 0.63, { font: FONT.kalin, col: [28, 96, 60], lit: 0.01 });
}
/** Kurşunlu Cami: eski sarı sıva, taş köşeler, kırma kiremit çatı, kemerli pencereler, tek kalın taş minare. */
function kursunlu(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, H = 5.8, E = edgesOf(P), st: Surf = { layer: 'PLASTER_OLD', col: [244, 214, 138] }, tr: Surf = { layer: 'ASHLAR', col: [226, 206, 172] }, F = P.b.front[0] ?? 0;
  E.forEach((f, e) => { const L = f.len; f.rect(g, 0, L, botOf(P, 0.6), y + H, 0, st); f.box(g, -0.12, L + 0.12, y + H - 0.4, y + H, 0, 0.2, tr); if (lod === 2) return; for (const u of [0.3, L - 0.3]) f.box(g, u - 0.3, u + 0.3, y - 0.4, y + H - 0.4, 0, 0.08, tr, 'tu'); if (P.blocked[e]) return; const n = Math.max(2, Math.round(L / 3)), s = L / n; for (let k = 0; k < n; k++) { const u = (k + 0.5) * s; if (e === F && k === n >> 1) archWin(o, f, u, 1.6, y + 0.05, y + 2.1, 0, lod, { layer: 'DOOR', variant: 0, arch: 'sivri', border: [232, 214, 182], borderLayer: 'ASHLAR', bw: 0.28, lit: 0.1 }); else archWin(o, f, u, 1.1, y + 1.1, y + 2.6, 0, lod, { layer: 'WIN_ARCH', variant: k & 3, border: [232, 214, 182], borderLayer: 'ASHLAR', bw: 0.18, sill: [220, 210, 190], lit: 0.3 }); archWin(o, f, u, 0.7, y + 4, y + 4.5, 0, lod, { layer: 'WIN_ARCH', variant: 1, border: [232, 214, 182], borderLayer: 'ASHLAR', bw: 0.12, lit: 0.4 }); } });
  pitched(c, P.p, y + H, 0.7, 0.45, { layer: 'TILE', col: [188, 98, 72] }, st); const i = E.reduce((b, f, k) => (f.oz < E[b]!.oz ? k : b), 0), v = E[i]!, ux = v.ox - P.cx, uz = v.oz - P.cz, l = Math.hypot(ux, uz), x = v.ox + (ux / l) * 0.5, z = v.oz + (uz / l) * 0.5, sq = Frame.at(x, z, v.tx, v.tz); // kuzey köşesi
  minaret(o, x, z, y, { r: 1.05, base: 2.7, baseTop: y + H + 0.4, shaftTop: y + 21, balcony: [y + 17], cone: y + 25.5, s: { layer: 'ASHLAR', col: [234, 216, 184] }, coneCol: [98, 106, 114], sq, lod }); c.solidRing(xz(sq.p(-1.2, 0, -1.2), sq.p(1.2, 0, -1.2), sq.p(1.2, 0, 1.2), sq.p(-1.2, 0, 1.2)));
}
/** Yuvarlak (lomboz) pencere: cam disk ve kalın söve halkası. */
function porthole(c: Ctx, f: Frame, u: number, y: number, r: number, cc: RGB): void { const g = c.o.solid, n = c.lod ? 8 : 16; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, q = (t: number, R: number, d: number) => f.p(u + Math.cos(t) * R, y + Math.sin(t) * R, d); g.quad(q(0, 0, 0.05), q(a, r, 0.05), q(b, r, 0.05), q(b, r, 0.05), { layer: 'WHITE', mode: MODE.SIGN, variant: 1, col: [70, 84, 98] }); g.quad(q(a, r, 0.12), q(a, r * 1.35, 0.12), q(b, r * 1.35, 0.12), q(b, r, 0.12), col(cc)); if (!c.lod) g.quad(q(a, r * 1.35, 0), q(b, r * 1.35, 0), q(b, r * 1.35, 0.12), q(a, r * 1.35, 0.12), col(cc, 0.8)); } }
/** Biga Palas Hotel: krem, neoklasik; yivli yarım sütunlar, silmeler, lomboz pencereler, siyah ferforje balkonlar, köşede siyah camlı giriş. */
function bigaPalas(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, gf = 4, fh = 3, H = gf + fh * 5, E = edgesOf(P), w: Surf = { layer: 'PLASTER', col: [248, 236, 208] }, tr: RGB = [252, 246, 230], D = facing(E, -0.95, 0.2);
  E.forEach((f, e) => {
    const L = f.len; f.rect(g, 0, L, botOf(P), y + 0.3, 0, { ...w, col: [120, 110, 98] }); f.rect(g, 0, L, y + 0.3, y + H, 0, P.blocked[e] ? { layer: 'PLASTER_OLD', col: [206, 198, 184] } : w); if (P.blocked[e] || L < 1.8) return;
    for (const [h, t, d] of [[gf, 0.35, 0.3], [gf + fh * 4, 0.25, 0.22], [H - 0.3, 0.5, 0.45]] as const) { f.box(g, -0.1, L + 0.1, y + h - t / 2, y + h + t / 2, 0, d, col(tr)); if (!lod) f.box(g, -0.05, L + 0.05, y + h - t / 2 - 0.16, y + h - t / 2, 0, d * 0.5, col(tr)); }
    if (lod === 2) { for (let r = 0; r < 5; r++) f.rect(g, 0.6, L - 0.6, y + gf + r * fh + 0.7, y + gf + r * fh + 2.2, 0.02, col([104, 100, 96])); return; }
    for (const u of [0.32, L - 0.32]) { const y0 = y + gf + 0.2, y1 = y + gf + fh * 4 - 0.15; f.box(g, u - 0.3, u + 0.3, y0, y1, 0, 0.1, col(tr), 'tu'); for (const v of lod ? [0] : [-0.17, 0, 0.17]) f.box(g, u + v - 0.055, u + v + 0.055, y0 + 0.4, y1 - 0.45, 0.1, 0.19, col(tr)); f.box(g, u - 0.36, u + 0.36, y1 - 0.45, y1, 0, 0.24, col(tr)); f.box(g, u - 0.36, u + 0.36, y0, y0 + 0.35, 0, 0.22, col(tr)); }
    const n = Math.max(1, Math.round((L - 1.2) / 2.2)), s = (L - 1.2) / n; for (let k = 0; k < n; k++) { const u = 0.6 + (k + 0.5) * s; for (let r = 0; r < 4; r++) { const a = y + gf + r * fh + 0.3; f.box(g, u - 0.72, u + 0.72, a - 0.05, a + 2.3, 0, 0.07, col(tr), 'u'); f.pic(g, u - 0.6, u + 0.6, a, a + 2.15, 0.08, { layer: 'WIN_TALL', mode: MODE.SUB, variant: (k + r) & 3, lit: 0.1 + ((k * 5 + r * 3 + e) % 9) / 11 }); f.box(g, u - 0.85, u + 0.85, a - 0.12, a, 0, 0.5, col(tr)); f.pic(o.cut, u - 0.8, u + 0.8, a, a + 0.95, 0.46, { layer: 'RAIL', mode: MODE.SUBREP, variant: 1, col: IRON }, 2); } porthole(c, f, u, y + gf + fh * 4 + 1.4, 0.5, tr); }
    f.rect(g, 0.3, L - 0.3, y + 0.35, y + gf - 0.5, 0.03, { layer: 'CURTAIN', col: [36, 38, 44], variant: e });
  });
  parapet(c, P.p, y + H, 0.9, w, { layer: 'FLAT', col: hex(P.b.rc) }); const f = E[D]!, m = f.len / 2; entrance(c, f, m, y + 0.15, 2.4, 2.6, 0.05, [22, 22, 26], [22, 22, 26], 1.3, false); f.box(g, 0.1, f.len - 0.1, y + 3.1, y + 3.75, 0, 0.32, col([24, 24, 28])); if (lod < 2) putText(o.text, f, 'BİGA PALAS HOTEL', m, y + 3.27, 0.34, f.len - 0.5, 0.35, { font: FONT.serif, col: [248, 238, 210], lit: 0.01 }); const p = f.p(0.4, 0, 1.5); if (!c.onRoad(p[0], p[2])) flag(c, p[0], p[2], 5, f.tx, f.tz);
}
/** İstiklal'deki kubbesiz küçük cami: pembemsi bej, beyaz köşe taşı, iki uzun kemerli pencere, arkada taş minare. */
function kucukCami(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, H = 6.4, E = edgesOf(P), F = facing(E, 0.72, -0.68), w: Surf = { layer: 'PLASTER', col: [238, 208, 190] }, wh: RGB = [250, 248, 242]; E.forEach((f, e) => { const L = f.len; f.rect(g, 0, L, botOf(P), y + H, 0, w); if (e !== F || lod === 2) return; for (const u of [0.25, L - 0.25]) for (let k = 0; k < 10; k++) { const h = k % 2 ? 0.38 : 0.25; f.box(g, Math.max(0, u - h), Math.min(L, u + h), y + k * 0.64, y + k * 0.64 + 0.58, 0, 0.07, col(wh)); } const dw = 1.3, m = L / 2; archWin(o, f, m, dw, y + 0.5, y + 2.4, 0, lod, { layer: 'DOOR', variant: 0, border: wh, bw: 0.16 }); for (let k = 0; k < 3; k++) f.box(g, m - 1.1, m + 1.1, y - 0.5, y + 0.5 - k * 0.17, 0.08 + k * 0.3, 0.38 + k * 0.3, { layer: 'MARBLE', col: [214, 208, 198] }, 'uB'); for (const u of [L * 0.2, L * 0.8]) archWin(o, f, u, Math.min(1, L * 0.18), y + 1.3, y + 4.6, 0, lod, { layer: 'WIN_ARCH', variant: 1, border: wh, bw: 0.14, sill: wh, lit: 0.3 }); });
  pitched(c, P.p, y + H, 0.5, 0.5, { layer: 'TILE', col: [190, 98, 72] }, w); const f = E[F]!, q = f.p(f.len / 2, 0, -13.5); minaret(o, q[0], q[2], y, { r: 0.75, base: 2, baseTop: y + 5, shaftTop: y + 21, balcony: [y + 17], cone: y + 25.5, s: { layer: 'ASHLAR', col: [226, 222, 212] }, coneCol: [112, 118, 124], sq: Frame.at(q[0], q[2], f.tx, f.tz), lod });
}
/** Diyarbakırlı Ekrem Ergün İlkokulu: beyaz, düz hatlı 3 kat, sarı-turuncu pencere çerçeveleri. */
function ilkokul(c: Ctx): void { const { P } = c, y = P.y0, E = edgesOf(P), w: Surf = { layer: 'PLASTER', col: [250, 249, 244] }, OR: RGB = [246, 166, 36]; E.forEach((f, e) => { f.rect(c.o.solid, 0, f.len, botOf(P), y + 0.4, 0, { ...w, col: [176, 172, 164] }); grid(c, f, 0, f.len, y + 0.4, 3.3, 3, { bay: 3.1, w: 2, h: 1.7, sill: 0.8, win: 'WIN_PVC2', wall: w, frame: OR, seed: e * 3 }, P.blocked[e]! || f.len < 2.4); }); parapet(c, P.p, y + 10.3, 0.8, w, { layer: 'FLAT', col: hex(P.b.rc) }); const f = E[facing(E, -0.9, 0.3)]!; entrance(c, f, f.len / 2, y + 0.2, 3.2, 2.6, 0.02, OR, [250, 249, 244], 2.2); }
/** Yeşil Ada Camii: büyük, açık sarı 3 katlı yapı; fıstık yeşili silmeler, bazı üst pencereler kemerli. */
function yesilAda(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, fh = 3.4, H = fh * 3 + 0.3, E = edgesOf(P), w: Surf = { layer: 'PLASTER', col: [250, 238, 184] }, gr: RGB = [150, 196, 104], F = P.b.front[0] ?? 0; E.forEach((f, e) => { const L = f.len; f.rect(g, 0, L, botOf(P), y + 0.3, 0, { ...w, col: gr }); grid(c, f, 0, L, y + 0.3, fh, 2, { bay: 3.2, w: 1.7, h: 1.6, sill: 0.9, win: 'WIN_PVC', wall: w, frame: [248, 248, 244], seed: e * 3 }, P.blocked[e]); f.rect(g, 0, L, y + 0.3 + fh * 2, y + H, 0, w); for (let k = 1; k <= 3; k++) f.box(g, -0.05, L + 0.05, y + 0.3 + k * fh - 0.16, y + 0.3 + k * fh + 0.12, 0, 0.16, col(gr)); if (lod === 2 || P.blocked[e]) return; const n = Math.round(L / 3.2), s = L / n; for (let k = 0; k < n; k++) archWin(o, f, (k + 0.5) * s, 1.4, y + fh * 2 + 1.1, y + fh * 2 + 2.3, 0, lod, { layer: 'WIN_PVC', variant: k & 3, border: gr, bw: 0.14, lit: 0.3 }); });
  parapet(c, P.p, y + H, 0.8, w, { layer: 'FLAT', col: hex(P.b.rc) }); entrance(c, E[F]!, E[F]!.len / 2, y + 0.1, 3, 2.5, 0.02, [110, 78, 52], gr, 2); const f = E[F]!, q = f.p(1.6, 0, -f.len + 1.6); minaret(o, q[0], q[2], y, { r: 0.85, base: 2.2, baseTop: y + H + 0.6, shaftTop: y + 24, balcony: [y + 19.5], cone: y + 29, s: { layer: 'ASHLAR', col: [236, 228, 208] }, coneCol: [104, 116, 112], sq: Frame.at(q[0], q[2], f.tx, f.tz), lod });
}
/** El Azizli H. İbrahim Bozkurt Camii: bal rengi kesme taş, açık yeşil sekizgen kasnak ve alçak kubbe, beyaz petek kafesler, ince beyaz minare. */
function elAzizli(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, H = 6.6, E = edgesOf(P), st: Surf = { layer: 'ASHLAR', col: [244, 212, 160] }, dk: Surf = { layer: 'ASHLAR', col: [220, 188, 138] }, gr: Surf = { layer: 'PLASTER', col: [170, 214, 170] }, wh: RGB = [246, 246, 242]; let ap = 1e9; E.forEach((f, e) => { const L = f.len; ap = Math.min(ap, Math.abs((P.cx - f.ox) * f.tz - (P.cz - f.oz) * f.tx)); f.rect(g, 0, L, botOf(P, 0.6), y + H, 0, st); f.box(g, -0.15, L + 0.15, y + H - 0.35, y + H, 0, 0.24, dk); if (lod === 2 || L < 3) return; for (const u of [0.35, L - 0.35]) f.box(g, u - 0.35, u + 0.35, y - 0.4, y + H - 0.35, 0, 0.14, dk, 'tu'); const n = Math.max(2, Math.round(L / 3.2)), s = L / n; for (let k = 0; k < n; k++) { const u = (k + 0.5) * s; if (e === (P.b.front[0] ?? 0) && k === n >> 1) { archWin(o, f, u, 1.7, y + 0.05, y + 2.3, 0, lod, { layer: 'DOOR', variant: 0, border: wh, bw: 0.25 }); continue; } archWin(o, f, u, 1.3, y + 1.2, y + 3.4, 0, lod, { layer: 'WHITE', mode: MODE.TILE, glassCol: [70, 78, 88], border: wh, bw: 0.18 }); archWin(o, f, u, 1.3, y + 1.2, y + 3.4, 0.03, lod, { layer: 'GRILLE', variant: 2, cut: true, glassCol: wh }); } });
  const T = tris(P.p), R = Math.min(ap - 0.7, 6.5), rot = Math.atan2(-E[0]!.tz, E[0]!.tx); flatPoly(g, T.pts, T.t, y + H, { layer: 'LEAD', col: [170, 196, 174] }); drum(o, P.cx, y + H, y + H + 1.9, P.cz, R * 1.04, 8, gr, lod, { layer: 'WIN_ARCH', variant: 3, border: wh, bw: 0.1, w: 0.8, h: 1.2, lit: 0.3 }, [226, 236, 224], rot + Math.PI / 8); dome(g, P.cx, y + H + 1.95, P.cz, R, R * 0.55, lod, [150, 200, 158], 1.4);
  const i = E.reduce((b, f, k) => (f.oz - f.ox > E[b]!.oz - E[b]!.ox ? k : b), 0), v = E[i]!, l = Math.hypot(v.ox - P.cx, v.oz - P.cz), x = v.ox + ((v.ox - P.cx) / l) * 0.6, z = v.oz + ((v.oz - P.cz) / l) * 0.6, sq = Frame.at(x, z, v.tx, v.tz); minaret(o, x, z, y, { r: 0.78, base: 2.1, baseTop: y + H + 0.4, shaftTop: y + 25, balcony: [y + 20], cone: y + 30, s: { layer: 'PLASTER', col: wh }, coneCol: [130, 178, 140], sq, lod }); c.solidRing(xz(sq.p(-1.1, 0, -1.1), sq.p(1.1, 0, -1.1), sq.p(1.1, 0, 1.1), sq.p(-1.1, 0, 1.1))); // güneybatı köşesi
}
/** D200'deki Şirintepe yaya üst geçidi, lacivert afişli. */
function d200Gecidi(c: Ctx): void { building(c.o, c.P, c.lod, c.places); ustGecit(c, [2112, -1762], [2102, -1797], [28, 48, 120], [255, 255, 255], [['30.000 KM BÖLÜNMÜŞ YOL', 0.5, 0.8]], [[-1, 1], [1]]); }
/** D200 benzinliği: kırmızı alınlı, beyaz kolonlu kanopi; totem adı notlarda "Petroll?", kesin okunan pano Biryıldıran. */
function d200Benzinlik(c: Ctx): void { const R: RGB = [214, 28, 36]; station(c, { x: 278.4, z: -1249.9, tx: 0.957, tz: -0.29, w: 17.2, d: 17.6, brand: 'BİRYILDIRAN', bg: R, fg: [255, 255, 255], band: [250, 250, 248], totem: [262, -1259] }); stationShop(c, [277.5, -1226.6, 289.4, -1231.5, 288.2, -1240.6, 275.4, -1237], c.hAt(282, -1234), 3.8, R, [255, 255, 255], 'MİNİMARKET', [-0.2, -1]); }
const petrolOfisi = (c: Ctx): void => station(c, { x: -1870, z: -2319.6, tx: 0.73, tz: 0.683, w: 22, d: 17, brand: 'PETROL OFİSİ', bg: [206, 22, 34], fg: [255, 255, 255], band: [24, 48, 110], h: 5.3 });

// ---------------------------------------------------------------- Halkbank (halkbank-1..5): ayrık, zemin + 5 kat; güneyinde balıkçılar ve taksi
function halkbank(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, bot = botOf(P), gf = 4.3, fh = 3.15, H = gf + fh * 5, E = edgesOf(P), rib: Surf = { layer: 'METAL', col: [222, 222, 222] }, an = col([74, 78, 86]), dk = col([42, 45, 52]), wh: Surf = { layer: 'PLASTER', col: [248, 248, 246] }, BL: RGB = [0, 98, 184], Ea = facing(E, 1, 0), No = facing(E, 0, -1), We = facing(E, -1, 0);
  const pane = (f: Frame, a: number, b: number, r: number) => { const y0 = y + gf + r * fh + 0.42, y1 = y + gf + (r + 1) * fh - 0.42; f.rect(g, a, b, y0, y1, -0.14, { layer: 'CURTAIN', col: [104, 130, 156], variant: (r * 5 + Math.round(a)) & 63 }); if (lod) return; for (const u of [a, b]) f.box(g, u - 0.05, u + 0.05, y0, y1, -0.14, 0.03, dk, 'tu'); f.box(g, a, b, y0, y0 + 0.09, -0.14, 0.03, dk, 'lr'); f.box(g, a, b, y1 - 0.09, y1, -0.14, 0.03, dk, 'lr'); };
  E.forEach((f, e) => {
    const L = f.len; f.rect(g, 0, L, bot, y + 0.12, 0, { layer: 'MARBLE', col: [120, 122, 126] });
    // üst katlar: oluklu açık gri panel, geniş pencere, çift düşey antrasit kanat arasında dar pencere
    const n = Math.max(1, Math.round((L - 1.2) / 7.6)), s = (L - 1.2) / n; f.rect(g, 0, L, y + gf, y + H, -0.16, rib); if (lod < 2) { const q: [number, number][] = [[0, 0.6], [L - 0.6, L]]; for (let k = 0; k < n; k++) { const a = 0.6 + k * s; q.push([a, a + 0.75], [a + s - 1.35, a + s]); } for (const [a, b] of q) f.box(g, a, b, y + gf, y + H, -0.16, 0, rib, 'tu'); }
    for (let k = 0; k < n; k++) { const a = 0.6 + k * s, w = s - 2.1, p = a + 0.75, x1 = p + w * 0.27, x2 = x1 + w * 0.2; for (let r = 0; r < 5; r++) { if (lod === 2) { f.rect(g, p, p + w, y + gf + r * fh + 0.42, y + gf + (r + 1) * fh - 0.42, -0.1, { layer: 'CURTAIN', col: [104, 130, 156], variant: r + k }); continue; } pane(f, p, x1 - 0.12, r); pane(f, x1 + 0.12, x2 - 0.12, r); pane(f, x2 + 0.12, p + w, r); } if (lod < 2) for (const u of [x1, x2]) f.box(g, u - 0.13, u + 0.13, y + gf, y + H, -0.14, 0.24, dk, 'tu'); }
    for (let r = 0; r <= 5; r++) f.box(g, -0.12, L + 0.12, y + gf + r * fh - 0.38, y + gf + r * fh + 0.38, -0.1, 0.16, an);
    // zemin: beyaz kolonlar, aralarında cam; üstte boydan mavi kuşak
    f.rect(g, 0, L, y + 0.12, y + gf, -0.35, e === We ? wh : { layer: 'PLASTER', col: [210, 212, 212] }); const m = Math.round(L / 5), t = L / m; if (e !== We && lod < 2) for (let k = 0; k < m; k++) { const atm = (e === Ea && k === m - 1) || (e === No && k === 0); if (atm && e === Ea) continue; vitrin(c, f, k * t + 0.5, (k + 1) * t - 0.5, y + 0.15, y + 3, -0.3, 'S_OFFICE', [34, 36, 42], 3, 0.03, k + e * 4); for (const h of [0.95, 1.35, 1.75]) f.rect(g, k * t + 0.55, (k + 1) * t - 0.55, y + h, y + h + 0.07, -0.24, col([226, 120, 70])); }
    for (let k = 0; k <= m; k++) { const u = Math.max(0.42, Math.min(L - 0.42, k * t)); f.box(g, u - 0.42, u + 0.42, y, y + 3.1, -0.35, 0, wh, 'tu'); }
    f.box(g, -0.3, L + 0.3, y + 3.05, y + 4.5, -0.35, 0.32, board(BL)); if (lod === 2) return; if (!lod) for (let k = 0; k < 7; k++) { const a = L * 0.62 + k * 0.42, z = 0.335; if (a + 1.4 < L) g.quad(f.p(a, y + 3.1, z), f.p(a + 0.07, y + 3.1, z), f.p(a + 1.3, y + 4.45, z), f.p(a + 1.23, y + 4.45, z), board([64, 142, 210])); }
    if (e !== We) { const u = L * 0.4; putText(o.text, f, 'HALKBANK', u, y + 3.42, 0.78, 7, 0.36, { font: FONT.serif, col: [255, 255, 255], lit: 0.01 }); peaks(new Pen(g, f, u - 3.45, y + 3.82, 0.6, 0.34, [255, 255, 255], BL, 12)); } // amblem: halkbank-2-kamyonlu.png
  });
  // kuzeydoğu köşesi: kuşağın yere inen mavi parçası ve petrol yeşili panelde yan yana üç ATM
  const f = E[Ea]!, L = f.len, t = L / Math.round(L / 5), a0 = L - t + 0.42, tq: RGB = [0, 132, 128]; f.box(g, L - 1.15, L + 0.3, y - 0.2, y + 3.1, -0.3, 0.3, board(BL)); f.box(g, a0, L - 1.15, y, y + 3.1, -0.35, -0.02, col(tq), 'tu'); f.box(g, a0 - 0.3, L - 0.9, bot, y + 0.12, 0, 1.5, { layer: 'MARBLE', col: [150, 152, 154] }, 'u');
  if (lod < 2) { const n = 3, s = (L - 1.2 - a0) / n; for (let k = 0; k < n; k++) { const u = a0 + (k + 0.5) * s, w = Math.min(0.5, s * 0.44); f.box(g, u - w, u + w, y + 0.65, y + 2.95, -0.02, 0.12, board([20, 74, 158]), ''); f.box(g, u - w - 0.02, u + w + 0.02, y + 2.86, y + 2.98, 0.12, 0.42, col([232, 238, 244])); f.rect(g, u - w * 0.8, u + w * 0.8, y + 2.4, y + 2.75, 0.13, board([240, 242, 244])); f.box(g, u - w * 0.72, u + w * 0.72, y + 1.1, y + 2.2, 0.12, 0.17, col([176, 178, 180])); f.rect(g, u - w * 0.5, u + w * 0.35, y + 1.6, y + 2.08, 0.18, board([44, 92, 150])); f.box(g, u - w * 0.55, u + w * 0.55, y + 1.28, y + 1.42, 0.17, 0.32, col([150, 152, 156])); f.rect(g, u - w * 0.8, u + w * 0.8, y + 0.78, y + 1, 0.13, board([240, 242, 244])); putText(o.text, f, 'BANKAMATİK', u, y + 2.53, 0.1, w * 1.4, 0.15, { font: FONT.kalin, col: BL, lit: 0.01 }); } putText(o.text, f, '24 SAAT AÇIK', (a0 + L - 1.15) / 2, y + 0.3, 0.2, s * 2.6, 0.02, { font: FONT.kalin, col: [255, 255, 255] }); }
  // düz çatı, geniş antrasit saçak
  const r4 = P.p, cx = P.cx, cz = P.cz, out: number[] = []; for (let i = 0; i < P.n; i++) out.push(r4[i * 2]! + Math.sign(r4[i * 2]! - cx) * 0.95, r4[i * 2 + 1]! + Math.sign(r4[i * 2 + 1]! - cz) * 0.95); for (let i = 0; i < P.n; i++) { const j = (i + 1) % P.n; const k = Frame.edge(out[i * 2]!, out[i * 2 + 1]!, out[j * 2]!, out[j * 2 + 1]!); k.rect(g, 0, k.len, y + H + 0.3, y + H + 1, 0, an); } const T = tris(out); flatPoly(g, T.pts, T.t, y + H + 1, { layer: 'FLAT', col: hex(P.b.rc) }); flatPoly(g, T.pts, T.t, y + H + 0.3, { ...an, ao: 0.7 }, false); solid4(c, cx, cz, 4.4, 3.2, y + H + 1, y + H + 3.4, { layer: 'PANEL', col: [150, 152, 156] });
  taksiKulubesi(c);
}
function solid4(c: Ctx, x: number, z: number, w: number, d: number, y0: number, y1: number, s: Surf): void { Frame.at(x, z, 1, 0).box(c.o.solid, -w / 2, w / 2, y0, y1, -d / 2, d / 2, s, 'uB'); }
/** Eğimli sokağa uyan cephe: u boyunca zeminle birlikte yükselir, dikeyler dik kalır. */
class SlopeFrame extends Frame { constructor(f: Frame, private readonly k: number) { super(f.ox, f.oz, f.tx, f.tz, f.len); } override p(u: number, y: number, d: number): V3 { const q = super.p(u, y, d); q[1] += this.k * u; return q; } }
export const glow = (c: RGB): Surf => ({ layer: 'WHITE', mode: MODE.SIGN, col: c, lit: 0.004 });
/** Balıkçılar ara yolu (balikcilar-1..7): Halkbank'ın güney duvarı ile bitişik balıkçı sırası arasında yaya yolu. Kuzey kenarı cephedir;
 *  u doğudan (Arnavutoğlu) batıya (Kemer), d kuzeye, bankaya doğru. Yolun üstünde ağlar, kabuk dizileri, şamandıralar, ampuller. */
function balikcilar(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, E = edgesOf(P), N = E[facing(E, -0.1, -1)]!, L = N.len, LANE = 4.1, hu = (u: number) => { const p = N.p(u, 0, 2); return c.hAt(p[0], p[2]); }, k = (hu(L) - hu(0)) / L, F = new SlopeFrame(N, k), Y = hu(0), D = -Math.min(...P.p.map((_, i) => (i % 2 ? 1e9 : -(P.p[i]! - N.ox) * N.tz + (P.p[i + 1]! - N.oz) * N.tx)).filter((v) => v < 1e8)), P4 = F.p.bind(F), rr = new Rng(1717);
  const NV: RGB = [20, 46, 118], SV: RGB = [226, 232, 240], wh: RGB = [246, 247, 246], brick: Surf = { layer: 'PLASTER', col: [240, 240, 236] }, steel = col([190, 196, 200]), Hs = Y + 3.95, sk = Y + 0.17, stl: Surf = { layer: 'WHITE', col: [206, 210, 212] };
  // gövde: arka ve yan duvarlar, eğime uyan çatı
  const wl: Surf = { layer: 'PLASTER', col: [232, 232, 226] }, wall = (a: V3, b: V3, ta: number, tb: number) => g.quad([a[0], Math.min(a[1], b[1]) - 0.8, a[2]], [b[0], Math.min(a[1], b[1]) - 0.8, b[2]], [b[0], b[1] + tb, b[2]], [a[0], a[1] + ta, a[2]], wl, [0, 0, 2, 0, 2, 1, 0, 1]);
  wall(P4(0, Y, -D), P4(0, Y, 0), 3.7, 3.95); wall(P4(L, Y, 0), P4(L, Y, -D), 3.95, 3.7); wall(P4(L, Y, -D), P4(0, Y, -D), 3.7, 3.7); g.quad(P4(0, Hs, 0), P4(L, Hs, 0), P4(L, Y + 3.7, -D), P4(0, Y + 3.7, -D), { layer: 'METAL', col: hex(P.b.rc) }, [0, 0, L / 2, 0, L / 2, D / 2, 0, D / 2]);
  // seki, lacivert kuşak (çıkmalı), altında aydınlık tavan
  F.box(g, -0.1, L + 0.1, Y - 0.8, sk, -0.6, 0.78, { layer: 'MARBLE', col: [168, 168, 164] }, 'u'); F.box(g, -0.15, L + 0.15, Y + 2.86, Hs, 0, 0.86, board(NV), 'u'); F.box(g, -0.15, L + 0.15, Hs, Hs + 0.26, 0, 0.8, board([46, 118, 196]), 'u'); g.quad(P4(-0.15, Y + 2.86, -0.62), P4(L + 0.15, Y + 2.86, -0.62), P4(L + 0.15, Y + 2.86, 0.86), P4(-0.15, Y + 2.86, 0.86), glow([226, 222, 208]));
  const A1 = L * 0.49, A2 = L * 0.69, A3 = L * 0.83; // game/npc/doors.ts FISH_LANE aynı payları kullanır: ayak, tezgâh, masa yeri değişirse orası da değişir
  const shops: { u0: number; u1: number; name: string; alt?: string; cap: number }[] = [{ u0: 0, u1: A1, name: 'Arnavutoğlu Balıkçılık', cap: 0.6 }, { u0: A1, u1: A2, name: 'Balıkçı Murat', cap: 0.56 }, { u0: A2, u1: A3, name: 'Meze & Balık', cap: 0.42 }, { u0: A3, u1: L, name: 'Kemer Balıkçısı', alt: 'Özlem', cap: 0.38 }];
  if (lod === 2) { for (const q of shops) F.rect(g, q.u0 + 0.3, q.u1 - 0.3, sk, Y + 2.5, 0.02, glow([176, 176, 164])); return; }
  for (const [i, q] of shops.entries()) { const m = (q.u0 + q.u1) / 2, w = q.u1 - q.u0, sh = i < 2 ? 0.46 : 0; putText(o.text, F, q.name, m + sh, Y + (q.alt ? 3.36 : 3.2), q.cap, w - 0.35 - 2 * sh, 0.89, { font: FONT.elyazi, col: SV, lit: 0.01 }); if (q.alt) putText(o.text, F, q.alt, m, Y + 2.98, 0.27, w - 0.5, 0.89, { font: FONT.elyazi, col: SV, lit: 0.01 }); putText(o.text, F, q.name, m, Hs + 0.06, 0.13, w * 0.6, 0.83, { font: FONT.elyazi, col: SV, lit: 0.01 }); F.box(g, q.u1 - 0.03, q.u1 + 0.03, Y + 2.86, Hs, 0.86, 0.88, board([70, 140, 214]), 'ut'); }
  if (!lod) for (let j = 0; j < 3; j++) for (let i = 0; i < 68; i++) { const a = (i * L) / 68, b = ((i + 1) * L) / 68, h = (u: number) => Y + 2.93 + j * 0.06 + Math.sin(u * 2.1 + j * 0.9) * 0.035; g.quad(P4(a, h(a) - 0.011, 0.875), P4(b, h(b) - 0.011, 0.875), P4(b, h(b) + 0.011, 0.875), P4(a, h(a) + 0.011, 0.875), glow([92, 156, 222])); }
  for (let u = 0.45, i = 0; u < L; u += lod ? 1.6 : 0.8, i++) { const n = lod ? 4 : 8, C = P4(u, Y + 2.85, 0.5); for (let j = 0; j < n; j++) { const a = (j / n) * TAU, b = ((j + 1) / n) * TAU, e = (t: number) => P4(u + Math.cos(t) * 0.075, Y + 2.85, 0.5 + Math.sin(t) * 0.075); g.quad(C, e(a), e(b), e(b), glow([255, 252, 236])); } }
  const chair = (u: number, d: number, a: number, t: number, base = Y) => { const p = P4(u, base, d), f = Frame.at(p[0], p[2], N.tx * Math.cos(a) - N.tz * Math.sin(a), N.tz * Math.cos(a) + N.tx * Math.sin(a)), y = p[1], s: Surf = t === 2 ? col([124, 26, 48]) : { layer: 'WOOD', col: t ? [58, 118, 190] : [246, 246, 242] }, lg = t === 2 ? col([48, 48, 52]) : s; f.box(g, -0.2, 0.2, y + 0.42, y + (t === 2 ? 0.5 : 0.46), -0.2, 0.2, s); for (const x of [-0.18, 0.18]) for (const z of [-0.18, 0.18]) f.box(g, x - 0.018, x + 0.018, y, y + (z < 0 ? 0.88 : 0.42), z - 0.018, z + 0.018, lg, lod ? 'tub' : 'uB'); if (t === 2) f.box(g, -0.2, 0.2, y + 0.58, y + 0.9, -0.21, -0.16, s, 'B'); else for (const h of [0.58, 0.72, 0.85]) f.box(g, -0.19, 0.19, y + h, y + h + 0.06, -0.2, -0.17, s, 'B'); };
  // cephe gözleri
  const waves = (a: number, b: number) => { F.rect(g, a, b, sk, Y + 0.72, 0.01, col([238, 243, 247])); if (lod) return; const n = Math.round((b - a) / 0.16); for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const x0 = a + ((b - a) * i) / n, x1 = a + ((b - a) * (i + 1)) / n, h = (x: number) => Y + 0.3 + j * 0.1 + Math.abs(Math.sin(x * 3.4 + j)) * 0.1; g.quad(P4(x0, sk, 0.013 + j * 0.002), P4(x1, sk, 0.013 + j * 0.002), P4(x1, h(x1) + (2 - j) * 0.08 - 0.1, 0.013 + j * 0.002), P4(x0, h(x0) + (2 - j) * 0.08 - 0.1, 0.013 + j * 0.002), col([[112, 178, 222], [44, 118, 190], [22, 66, 146]][j] as RGB)); } };
  /** Küçük balık lokantası: içi gerçek; masa, iskemle, çerçeveler, aydınlık tavan. */
  const cam = (a: number, b: number, seed: number) => {
    const B = -Math.min(2.7, D - 0.2), top = Y + 2.86, side = (u: number, d0: number, d1: number, s2: Surf, y0: number, y1: number) => g.quad(P4(u, y0, d0), P4(u, y0, d1), P4(u, y1, d1), P4(u, y1, d0), s2), cr = glow([232, 226, 208]), bl = glow([70, 128, 178]);
    F.rect(g, a - 0.2, b + 0.2, sk, Y + 1.15, B, bl); F.rect(g, a - 0.2, b + 0.2, Y + 1.15, top, B, cr); for (const [y0, y1, m] of [[sk, Y + 1.15, bl], [Y + 1.15, top, cr]] as const) { side(a - 0.02, 0, B, m, y0, y1); side(b + 0.02, B, 0, m, y0, y1); }
    g.quad(P4(a, sk, 0), P4(b, sk, 0), P4(b, sk, B), P4(a, sk, B), glow([150, 128, 104])); g.quad(P4(a, top - 0.02, B), P4(b, top - 0.02, B), P4(b, top - 0.02, 0), P4(a, top - 0.02, 0), glow([236, 234, 226])); F.box(g, a + 0.3, b - 0.3, top - 0.08, top - 0.03, B / 2 - 0.08, B / 2 + 0.08, glow([255, 252, 238]));
    waves(a, b); F.box(g, a, b, sk, Y + 0.72, -0.08, 0, col(wh), 'u'); const m = Math.max(1, Math.round((b - a) / 1.4)); for (let q = 0; q <= m; q++) { const u = a + ((b - a) * q) / m; F.box(g, u - 0.035, u + 0.035, Y + 0.72, Y + 2.52, -0.04, 0.03, col(wh), 'tuB'); } F.box(g, a, b, Y + 0.7, Y + 0.76, -0.06, 0.06, col(wh), 'uB');
    const rm = new Rng(40 + seed); for (let u = a + 0.45; u < b - 0.3; u += 0.8) { F.box(g, u - 0.22, u + 0.22, Y + 1.5, Y + 2.05, B, B + 0.03, col([60, 44, 34]), 'u'); F.rect(g, u - 0.18, u + 0.18, Y + 1.54, Y + 2.01, B + 0.035, glow(rm.pick<RGB>([[92, 156, 196], [214, 176, 112], [150, 186, 170], [206, 96, 70]]))); }
    const n = Math.max(1, Math.floor((b - a) / 1.7)); for (let q = 0; q < n; q++) { const u = a + ((b - a) * (q + 0.5)) / n, d = B / 2, y = Y + 0.17; F.box(g, u - 0.38, u + 0.38, y + 0.7, y + 0.74, d - 0.36, d + 0.36, { layer: 'WOOD', col: [150, 108, 72] }, 'B'); F.box(g, u - 0.05, u + 0.05, y, y + 0.7, d - 0.05, d + 0.05, col([54, 50, 48]), 'tuB'); chair(u - 0.62, d, -Math.PI / 2, q % 2, y); chair(u + 0.62, d, Math.PI / 2, q % 2, y); F.box(g, u - 0.05, u + 0.05, y + 0.74, y + 0.86, d - 0.04, d + 0.04, col([244, 244, 240]), 'uB'); }
  };
  const band = (a: number, b: number, t: string) => { F.box(g, a, b, Y + 2.52, Y + 2.84, 0, 0.09, glow([244, 246, 244])); putText(o.text, F, t, (a + b) / 2, Y + 2.61, 0.16, b - a - 0.3, 0.11, { font: FONT.serif, col: NV, lit: 0.01 }); };
  const fish = (u: number, y: number, d: number, dy: number, l: number, back: RGB) => { const w = l * 0.115, Q = (a: number, b: number, e = 0.012): V3 => P4(u + b, y + a * dy + e, d + a), sl = col([206, 214, 220]), bk = col(back); g.quad(Q(l * 0.5, 0), Q(0.02, w, 0.03), Q(-l * 0.32, 0), Q(0, 0, 0.035), bk); g.quad(Q(l * 0.5, 0), Q(0, 0, 0.035), Q(-l * 0.32, 0), Q(0.02, -w, 0.02), sl); g.quad(Q(-l * 0.3, 0), Q(-l * 0.5, w * 0.9), Q(-l * 0.5, -w * 0.9), Q(-l * 0.5, -w * 0.9), bk); };
  const backs: RGB[] = [[74, 92, 112], [96, 112, 124], [126, 104, 92], [60, 84, 96], [168, 96, 84]];
  /** Strafor kasa: beyaz kenarlı tepsi, içinde buz ve yan yana balık; dy = d boyunca eğim. */
  const tray = (u: number, y: number, d: number, w: number, l: number, dy: number, kind: number) => { const Q = (a: number, b: number, e: number): V3 => P4(u + a * w, y + b * l * dy + e, d + b * l), ice = glow([214, 226, 234]), rim = col([250, 251, 251]); g.quad(Q(-0.5, 0.5, 0.02), Q(0.5, 0.5, 0.02), Q(0.5, -0.5, 0.02), Q(-0.5, -0.5, 0.02), ice); for (const [a, b, e, f] of [[-0.5, -0.5, -0.5, 0.5], [0.5, 0.5, 0.5, -0.5], [-0.5, 0.5, 0.5, 0.5], [0.5, -0.5, -0.5, -0.5]] as const) { g.quad(Q(a, b, -0.05), Q(e, f, -0.05), Q(e, f, 0.075), Q(a, b, 0.075), rim); g.quad(Q(e, f, -0.05), Q(a, b, -0.05), Q(a, b, 0.075), Q(e, f, 0.075), rim); } const n = lod ? 2 : Math.max(3, Math.round(w / 0.078)); for (let i = 0; i < n; i++) fish(u - w * 0.42 + ((i + 0.5) * w * 0.84) / n, y + 0.03, d + rr.range(-0.02, 0.02), dy, l * rr.range(0.78, 0.92), backs[(kind + (rr.chance(0.15) ? 1 : 0)) % 5]!); };
  const counter = (a: number, b: number, seed: number) => { // açık satış ağzı: arkada dükkân içi, önde paslanmaz tezgâh ve eğimli buz
    vitrin(c, F, a, b, sk, Y + 2.5, -0.55, 'S_FOOD', [214, 220, 224], 1, 0.004, seed); F.rect(g, a - 0.1, b + 0.1, Y + 2.48, Y + 2.87, -0.5, glow([222, 226, 224])); for (const [u, t] of [[a, 1], [b, -1]] as const) { const A = P4(u, sk, t > 0 ? 0 : -0.55), B = P4(u, sk, t > 0 ? -0.55 : 0); g.quad(A, B, [B[0], B[1] + 2.33, B[2]], [A[0], A[1] + 2.33, A[2]], brick, [0, 0, 0.35, 0, 0.35, 1.4, 0, 1.4]); }
    F.box(g, a + 0.12, b - 0.12, sk, Y + 0.86, -0.42, 0.62, steel, 'uB'); F.box(g, a + 0.1, b - 0.1, Y + 0.84, Y + 0.94, 0.6, 0.66, col([232, 236, 238]), 'B'); const n = Math.max(2, Math.round((b - a - 0.3) / 0.56)), w = (b - a - 0.3) / n; for (let i = 0; i < n; i++) for (const [d, y] of [[0.36, 0.97], [-0.12, 1.2]] as const) tray(a + 0.15 + (i + 0.5) * w, Y + y, d, w * 0.94, 0.46, -0.48, i + seed);
    for (let i = 0; i < n; i++) { const p = P4(a + 0.15 + (i + 0.5) * w, Y, 0.25); if (i % 2 && lod) continue; F.box(g, a + 0.145 + (i + 0.5) * w, a + 0.155 + (i + 0.5) * w, Y + 2.12, Y + 2.86, 0.245, 0.255, col([40, 40, 42]), 'tu'); lathe(g, p[0], p[2], [[0.02, p[1] + 2.13], [0.055, p[1] + 2.08], [0.055, p[1] + 2.02], [0.01, p[1] + 1.95]], lod ? 5 : 8, glow([255, 244, 204])); }
    c.solidRing(xz(P4(a, 0, 0), P4(a, 0, 0.66), P4(b, 0, 0.66), P4(b, 0, 0)));
  };
  const pier = (u: number, w: number) => { // beyaz tuğla kaplama: gri derz üstünde tek tek tuğlalar
    F.box(g, u - w / 2, u + w / 2, sk - 0.1, Y + 2.86, -0.6, 0.1, brick, 'tu'); if (lod) return; F.rect(g, u - w / 2, u + w / 2, sk, Y + 2.86, 0.102, col([172, 174, 174])); const n = 26, h = (2.86 - 0.17) / n; for (let j = 0; j < n; j++) for (let x = -w / 2 - (j % 2 ? 0.11 : 0); x < w / 2 - 0.02; x += 0.22) { const a = Math.max(x, -w / 2) + 0.008, b = Math.min(x + 0.22, w / 2) - 0.008, v = rr.range(0.9, 1.02); if (b - a > 0.03) F.rect(g, u + a, u + b, sk + j * h + 0.008, sk + (j + 1) * h - 0.008, 0.112, col([246 * v, 246 * v, 243 * v])); }
  };
  const fener = (u: number) => { const y = Y + 2.12, n = lod ? 10 : 20, q = (t: number, R: number, d: number) => P4(u + Math.cos(t) * R, y + Math.sin(t) * R, d); for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, cc = glow(Math.floor((i / n) * 8) % 2 ? [236, 92, 40] : [214, 44, 34]); g.quad(q(a, 0.2, 0.3), q(a, 0.31, 0.24), q(b, 0.31, 0.24), q(b, 0.2, 0.3), cc); g.quad(q(a, 0.31, 0.24), q(a, 0.33, 0.12), q(b, 0.33, 0.12), q(b, 0.31, 0.24), cc); g.quad(q(0, 0, 0.27), q(a, 0.2, 0.27), q(b, 0.2, 0.27), q(b, 0.2, 0.27), glow([255, 186, 84])); } F.box(g, u - 0.07, u + 0.07, y - 0.1, y + 0.1, 0.27, 0.36, glow([255, 236, 170])); for (const e of [-0.07, 0.07]) F.box(g, u + e - 0.012, u + e + 0.012, y - 0.12, y + 0.12, 0.36, 0.38, col([44, 34, 30])); };
  const piers: number[] = [0.24, A1 * 0.35, A1 * 0.62, A1, A2, A3, L - 0.24]; for (const u of piers) { pier(u, 0.46); }
  const gap = (i: number): [number, number] => [piers[i]! + 0.23, piers[i + 1]! - 0.23]; cam(...gap(0), 2); cam(...gap(1), 5); counter(...gap(2), 0); counter(...gap(3), 3); cam(...gap(4), 9); counter(...gap(5), 1); band(gap(0)[0], gap(2)[1], 'Arnavutoğlu Balıkçılık'); band(...gap(3), 'Balıkçı Murat'); band(...gap(4), 'Meze & Balık'); band(...gap(5), 'Kemer Balıkçısı Özlem'); for (const i of [1, 2, 3, 5]) fener(piers[i]!);
  { const [a] = gap(1), x = a + 0.55; F.box(g, x - 0.33, x + 0.33, sk, Y + 2.05, -0.62, -0.24, glow([206, 26, 34]), 'u'); F.rect(g, x - 0.26, x + 0.26, Y + 0.45, Y + 1.8, -0.23, glow([232, 238, 240])); if (!lod) for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) F.rect(g, x - 0.24 + i * 0.08, x - 0.18 + i * 0.08, Y + 0.5 + j * 0.32, Y + 0.72 + j * 0.32, -0.22, col([[206, 30, 36], [40, 130, 70], [240, 150, 30], [40, 90, 180]][(i + j) % 4] as RGB)); } // kırmızı içecek dolabı
  for (const [u, h] of [[0.52, 3.42], [A1 + 0.52, 3.42]] as const) { const n = lod ? 8 : 18, R = 0.4, y = Y + h, q = (t: number, a: number, b: number, d: number) => P4(u + Math.cos(t) * a, y + Math.sin(t) * b, d); for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; g.quad(q(0, 0, 0, 0.9), q(a, R, R, 0.9), q(b, R, R, 0.9), q(b, R, R, 0.9), glow([240, 240, 236])); g.quad(q(0, 0, 0, 0.91), q(a, 0.32, 0.17, 0.91), q(b, 0.32, 0.17, 0.91), q(b, 0.32, 0.17, 0.91), glow([214, 150, 78])); } for (let i = -2; i < 3; i++) F.rect(g, u + i * 0.1 - 0.04, u + i * 0.1 + 0.04, y - 0.05, y + 0.05, 0.92, glow(i % 2 ? [92, 160, 60] : [236, 226, 206])); } // "balık ekmek" görseli
  // tezgâh önünde üst üste strafor kasalar
  const stack = (u: number, d: number, n: number, kind: number) => { const y = P4(u, Y, d)[1] - k * u; for (let i = 0; i < n; i++) { const e = (i % 2) * 0.02; F.box(g, u - 0.3 + e, u + 0.3 + e, y + i * 0.2 + 0.005, y + i * 0.2 + 0.19, d - 0.21, d + 0.21, col([248, 250, 250]), 'B'); F.box(g, u - 0.31 + e, u + 0.31 + e, y + i * 0.2 + 0.15, y + i * 0.2 + 0.195, d - 0.22, d + 0.22, col(wh), 'uB'); } tray(u, y + n * 0.2 + 0.05, d, 0.58, 0.42, 0, kind); c.solidRing(xz(P4(u - 0.31, 0, d - 0.22), P4(u - 0.31, 0, d + 0.22), P4(u + 0.31, 0, d + 0.22), P4(u + 0.31, 0, d - 0.22))); };
  { const [a, b] = gap(2), [e, f] = gap(5), [m] = gap(3); stack(b - 0.45, 1.02, 3, 0); stack(b - 1.1, 1.04, 2, 2); stack(a + 0.4, 1.02, 1, 1); stack(e + 0.4, 1.02, 4, 3); stack(e + 1.05, 1.04, 2, 0); stack(f - 0.35, 1.02, 1, 4); stack(m + 0.4, 1.02, 2, 1); }
  // Halkbank duvarı boyunca masalar
  [0.07, 0.21, 0.35, 0.52, 0.68, 0.84, 0.96].forEach((t, i) => { const u = t * L, d = LANE - 0.72, y = P4(u, Y, d)[1] - k * u, top: Surf = { layer: 'WOOD', col: i % 3 === 1 ? [64, 118, 182] : [92, 66, 48] }; F.box(g, u - 0.55, u + 0.55, y + 0.71, y + 0.75, d - 0.36, d + 0.36, top, 'B'); for (const e of [-0.42, 0.42]) { bar(c, P4(u + e, y, d - 0.3), P4(u + e, y + 0.71, d + 0.3), 0.018, col([44, 44, 48])); bar(c, P4(u + e, y, d + 0.3), P4(u + e, y + 0.71, d - 0.3), 0.018, col([44, 44, 48])); } c.solidRing(xz(P4(u - 0.55, 0, d - 0.36), P4(u - 0.55, 0, d + 0.36), P4(u + 0.55, 0, d + 0.36), P4(u + 0.55, 0, d - 0.36)));
    const ty = i % 3; chair(u - 0.78, d, -Math.PI / 2, ty); chair(u + 0.78, d, Math.PI / 2, ty); if (i % 2 === 0) chair(u, d - 0.56, 0, (ty + 1) % 3); if (lod) return; for (const [e, z] of [[-0.25, 0.1], [0.22, -0.12]] as const) { const q = P4(u + e, y + 0.75, d + z); lathe(g, q[0], q[2], [[0.001, q[1] + 0.012], [0.12, q[1] + 0.02]].reverse() as [number, number][], 10, col([248, 248, 246])); fish(u + e, y + 0.77, d + z, 0, 0.2, [150, 92, 54]); } const q = P4(u + 0.02, y + 0.75, d + 0.18); lathe(g, q[0], q[2], [[0.03, q[1]], [0.03, q[1] + 0.15], [0.012, q[1] + 0.2]], 6, col([150, 200, 226])); });
  // --- başın üstü: halatlar, balık ağları, kabuk dizileri, şamandıralar, renkli ampuller, bayrak
  const top = (d: number) => 4.05 + 0.32 * (d - 0.8) / (LANE - 0.8), over = (u: number, d: number): V3 => { const t = (d - 0.8) / (LANE - 0.8); return P4(u, Y + top(d) - 0.34 * 4 * t * (1 - t) * (0.75 + 0.25 * Math.sin(u * 1.7)) - 0.05 * Math.sin(u * 2.9), d); }, rope = col([52, 50, 54]), awn = L * 0.6;
  const bulbs: RGB[] = [[255, 60, 48], [70, 220, 90], [70, 130, 255], [255, 214, 70], [255, 250, 230]], ds = [1.5, 2.4, 3.3];
  const nu = lod ? 14 : 36, nv = lod ? 2 : 4; for (const [a, b] of [[0.2, A1 * 0.52], [A1 * 0.56, awn - 0.25]] as const) { const n = Math.max(3, Math.round((nu * (b - a)) / L)); for (let i = 0; i < n; i++) for (let j = 0; j < nv; j++) { const u0 = a + ((b - a) * i) / n, u1 = a + ((b - a) * (i + 1)) / n, d0 = 1.7 + ((LANE - 1.7) * j) / nv, d1 = 1.7 + ((LANE - 1.7) * (j + 1)) / nv, m = Math.max(1, Math.round((u1 - u0) / 0.5)); o.cut.quad(over(u0, d1), over(u1, d1), over(u1, d0), over(u0, d0), { layer: 'GRILLE', mode: MODE.SUBREP, variant: 3, col: [255, 255, 250] }, [0, 0, m, 0, m, 1, 0, 1]); } }
  for (let i = 0; i <= 9; i++) { const u = 0.15 + ((awn - 0.3) * i) / 9, n = lod ? 4 : 8; for (let j = 0; j < n; j++) bar(c, over(u, 0.8 + ((LANE - 0.8) * j) / n), over(u, 0.8 + ((LANE - 0.8) * (j + 1)) / n), 0.012, rope); for (let j = 1; j < (lod ? 5 : 9); j++) { const p = over(u, 0.8 + ((LANE - 0.8) * j) / (lod ? 5 : 9)); lathe(g, p[0], p[2], [[0.012, p[1] - 0.13], [0.042, p[1] - 0.075], [0.012, p[1]]], lod ? 4 : 5, glow(bulbs[(i * 3 + j) % 5]!)); } }
  for (const d of ds) for (let i = 0; i < (lod ? 10 : 24); i++) { const n = lod ? 10 : 24; bar(c, over(0.15 + ((awn - 0.3) * i) / n, d), over(0.15 + ((awn - 0.3) * (i + 1)) / n, d), 0.01, rope); }
  const shell: RGB[] = [[236, 222, 198], [214, 184, 150], [244, 238, 226], [196, 142, 112]], ball: RGB[] = [[208, 36, 44], [246, 246, 242], [36, 92, 186], [246, 196, 44]];
  for (let i = 0; i < (lod ? 16 : 44); i++) { const u = rr.range(0.3, awn - 0.4), d = i % 3 ? rr.range(0.95, 1.5) : rr.range(1.6, LANE - 0.4), p = over(u, d), n = rr.int(4) + 3; let y = p[1]; if (d > 1.6 && n > 5) continue; bar(c, p, [p[0], y - n * 0.105, p[2]], 0.005, rope); for (let j = 0; j < n; j++) { const R = rr.range(0.026, 0.05), x = p[0] + rr.range(-0.012, 0.012), z = p[2] + rr.range(-0.012, 0.012); lathe(g, x, z, [[0.004, y - 0.1], [R, y - 0.045], [0.004, y]], 4, col(rr.pick(shell))); y -= 0.105; } }
  for (let i = 0; i < (lod ? 10 : 24); i++) { const u = rr.range(0.3, awn - 0.3), d = rr.range(1.1, LANE - 0.3), p = over(u, d), R = rr.range(0.07, 0.13), y = p[1] - rr.range(0.02, 0.28) - R, prof: [number, number][] = [], n = lod ? 4 : 6; for (let j = 0; j <= n; j++) { const a = -Math.PI / 2 + (j / n) * Math.PI; prof.push([Math.max(0.002, Math.cos(a) * R), y + Math.sin(a) * R]); } bar(c, p, [p[0], y + R, p[2]], 0.006, rope); lathe(g, p[0], p[2], prof, lod ? 6 : 9, col(ball[i % 4]!), { smoothY: true }); }
  { const u = A1 * 0.55, d = 2.15, W = 0.52, p = over(u, d), t = p[1] - 0.06, b = t - 1.5, q = (e: number, y: number): V3 => { const v = N.p(u, 0, d + e); return [v[0], y, v[2]]; }, s: Surf = { layer: 'PAPER', mode: MODE.SUB, variant: 2, lit: 0.01 }; g.quad(q(-W, b), q(W, b), q(W, t), q(-W, t), s, [1, 0, 1, 1, 0, 1, 0, 0]); g.quad(q(W, b), q(-W, b), q(-W, t), q(W, t), s, [1, 0, 1, 1, 0, 1, 0, 0]); bar(c, q(-W - 0.05, t), q(W + 0.05, t), 0.014, rope); } // asılı bayrak, ay üstte
  // --- batı yarısında lacivert-beyaz çizgili açılır tente, kenarında sarı ve turkuaz abajurlar
  { const a = awn, b = L - 0.1, y0 = Y + 3.6, y1 = Y + 2.95, d0 = 0.88, d1 = LANE - 0.45, n = Math.round((b - a) / (lod ? 0.4 : 0.2)), s = (b - a) / n; for (let i = 0; i < n; i++) { const u = a + i * s, cc = col(i % 2 ? [244, 246, 248] : [28, 52, 122]); g.quad(P4(u, y1, d1), P4(u + s, y1, d1), P4(u + s, y0, d0), P4(u, y0, d0), cc); g.quad(P4(u, y0 - 0.015, d0), P4(u + s, y0 - 0.015, d0), P4(u + s, y1 - 0.015, d1), P4(u, y1 - 0.015, d1), glow(i % 2 ? [176, 180, 184] : [22, 40, 92])); } F.box(g, a, b, y1 - 0.16, y1 + 0.03, d1 - 0.02, d1 + 0.03, board([34, 96, 176]), ''); for (const u of [a + 0.3, (a + b) / 2, b - 0.3]) bar(c, P4(u, y0 - 0.25, 0.88), P4(u, y1 - 0.05, d1), 0.025, stl); for (let i = 0; i < 4; i++) { const u = a + ((b - a) * (i + 0.5)) / 4; F.box(g, u - 0.45, u + 0.45, Y + 3.02, Y + 3.07, 2.1, 2.16, glow([255, 252, 240])); }
    const m = Math.round((b - a) / 0.55); for (let i = 0; i < m; i++) { const p = P4(a + ((i + 0.5) * (b - a)) / m, y1 - 0.16, d1), cc: RGB = i % 2 ? [255, 206, 84] : [64, 214, 200]; bar(c, p, [p[0], p[1] - 0.08, p[2]], 0.006, rope); lathe(g, p[0], p[2], [[0.105, p[1] - 0.3], [0.065, p[1] - 0.08]], lod ? 6 : 10, glow(cc)); lathe(g, p[0], p[2], [[0.01, p[1] - 0.3], [0.1, p[1] - 0.299]], 6, glow([255, 246, 214])); } }
  zeminTasi(c, F, Y, L, LANE);
}
/** Koyu gri küçük küp taş, yelpaze (balık pulu) desen: her yelpazede eş merkezli halkalar, kenarda iki sıra düz taş. Zemin düzdür. */
function zeminTasi(c: Ctx, F: Frame, Y: number, L: number, LANE: number): void {
  const g = c.o.solid, a = -1.2, b = L + 0.4, d0 = 0.78, d1 = LANE + 0.02, y = Y + 0.04, st: Surf = { layer: 'MOSAIC', col: [112, 110, 107] }, lt: Surf = { layer: 'MOSAIC', col: [132, 129, 124] }, K = 1 / 2.1, P4 = F.p.bind(F); // K: karodaki 20 taş 2,1 m, taş yaklaşık 10 cm
  const strip = (u0: number, u1: number, e0: number, e1: number) => g.quad(P4(u0, y + 0.004, e1), P4(u1, y + 0.004, e1), P4(u1, y + 0.004, e0), P4(u0, y + 0.004, e0), lt, [u0 * K, e0 * K, u1 * K, e0 * K, u1 * K, e1 * K, u0 * K, e1 * K]); if (c.lod) { g.quad(P4(a, y, d1), P4(b, y, d1), P4(b, y, d0), P4(a, y, d0), st, [a * K, 0, b * K, 0, b * K, (d1 - d0) * K, a * K, (d1 - d0) * K]); return; }
  strip(a, b, d0, d0 + 0.21); strip(a, b, d1 - 0.21, d1); strip(a, a + 0.21, d0, d1); strip(b - 0.21, b, d0, d1);
  const R = 1.1, na = 16, nb = 3, cl = (u: number, d: number): V3 => P4(Math.max(a + 0.1, Math.min(b - 0.1, u)), y, Math.max(d0 + 0.1, Math.min(d1 - 0.1, d))), mid = (d0 + d1) / 2;
  for (let j = -1; j * R < b - a + 2 * R; j++) for (let i = -2; i <= 2; i++) { const cu = a + j * R, cd = mid + i * 2 * R + (j % 2 ? R : 0); for (let q = 0; q < na; q++) { // yelpaze +u yönüne açılır; alt yarıyı önceki sıranın halkaları keser
      const t0 = -Math.PI + (q / na) * TAU, t1 = -Math.PI + ((q + 1) / na) * TAU, rho = (t: number) => { const cs = Math.cos(t), k = Math.abs(cs) + Math.abs(Math.sin(t)); return cs >= -1e-6 ? R : R * (k - Math.sqrt(Math.max(0, k * k - 1))); }, r0 = rho(t0), r1 = rho(t1); for (let k = 0; k < nb; k++) { const lo = (k * R) / nb, hi = ((k + 1) * R) / nb, A = Math.min(lo, r0), B = Math.min(hi, r0), C = Math.min(lo, r1), D = Math.min(hi, r1); if (B - A < 1e-3 && D - C < 1e-3) continue; const m = ((lo + hi) / 2) * TAU, turns = Math.max(3, Math.round(m / 0.105)) / 20, p = (t: number, w: number) => [cu + Math.cos(t) * w, cd + Math.sin(t) * w] as const, pts = [p(t0, A), p(t0, B), p(t1, D), p(t1, C)] as const; if (pts.every(([u, d]) => u < a || u > b || d < d0 || d > d1) && !(cu > a && cu < b && cd > d0 && cd < d1)) continue; const v = (w: number) => (w / R) * (10 / 20), s0 = (q / na) * turns, s1 = ((q + 1) / na) * turns; g.quad(cl(...pts[0]), cl(...pts[3]), cl(...pts[2]), cl(...pts[1]), k === nb - 1 ? lt : st, [s0, v(A), s1, v(C), s1, v(D), s0, v(B)]); } } }
}
/** BİGA TAKSİ kulübesi. */
function taksiKulubesi(c: Ctx): void {
  const { o } = c, g = o.solid;
  const t = Frame.at(60.5, 20, 0, -1), h = c.hAt(60.5, 20), Y: RGB = [246, 200, 30]; t.box(g, -1.6, 1.6, h - 0.3, h + 2.5, -1.3, 1.3, { layer: 'PLASTER', col: Y }, 'uB'); t.box(g, -1.9, 1.9, h + 2.5, h + 2.65, -1.6, 1.8, col([60, 60, 62]), 'B'); c.solidRing(xz(t.p(-1.6, 0, -1.3), t.p(-1.6, 0, 1.3), t.p(1.6, 0, 1.3), t.p(1.6, 0, -1.3))); t.pic(g, -1.4, 0.3, h + 0.9, h + 2.1, 1.32, { layer: 'WIN_ANTH', mode: MODE.SUB, variant: 1, lit: 0.05 }); t.pic(g, 0.5, 1.4, h, h + 2.1, 1.32, { layer: 'DOOR', mode: MODE.SUB, variant: 1 }); for (const e of [t, Frame.at(60.5, 20, 1, 0)]) { e.box(g, -1.6, 1.6, h + 2.65, h + 3.25, 1.35, 1.45, board(Y), ''); putText(o.text, e, 'BİGA TAKSİ', 0, h + 2.8, 0.32, 2.9, 1.48, { font: FONT.kalin, col: [24, 24, 26], lit: 0.01 }); }
}

// ---------------------------------------------------------------- Çarşı: üçgen bina, Sakarya İlkokulu, Festival AVM
/** Cengiz Topel ile Bayram arasındaki üçgen bina: beyaz bantlar arasında petek delikli metal, kahve kuşak, güney ucunda baklava desenli kiremit rengi panel. */
function ucgenBina(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, gf = 4.1, fh = 2.9, H = gf + 0.7 + fh * 4, E = edgesOf(P), wh: Surf = { layer: 'PLASTER', col: [248, 247, 243] }, pf: Surf = { layer: 'PERF', col: [186, 192, 196] }, W = facing(E, -1, 0.15), B = facing(E, 0.93, 0.36), T = E.findIndex((f, i) => i !== W && i !== B && f.tx > 0.9 && f.oz > P.cz + 15);
  // batı kenarı kuzeyden uca, uç kenarı batıdan doğuya, doğu kenarı uçtan kuzeye
  const names: Record<number, ([string, string] | null)[]> = { [W]: [null, null, null, null, null, null, ['Telefon Aksesuar', 'telefon'], ['Nisa Gelinlik', 'gelinlik']], [T]: [['Elit Büfe', 'bufe'], ['Zabıta Noktası', 'kamu']], [B]: [['Nurdan Giyim', 'giyim'], ['İnanç Bilgisayar', 'elektronik'], ['Milangaz', 'magaza'], ['Aktaş Peynir-Kasap', 'kasap'], ['Urfa Yörem Baklavaları', 'pastane']] };
  E.forEach((f, e) => {
    const L = f.len, on = e === W || e === B || e === T, i = e, ga = P.ground[i]!, gb = P.ground[(i + 1) % P.n]!; if (!on) { f.rect(g, 0, L, botOf(P), y + H, 0, P.blocked[e] ? { layer: 'PLASTER_OLD', col: [204, 198, 188] } : wh); return; }
    const q = names[e]; f.rect(g, 0, L, botOf(P), y + gf, q ? -0.6 : 0, wh); if (q) f.rect(g, 0, L, botOf(P), Math.min(ga, gb) + 0.05, 0, wh);
    if (q) { const own = (P.b.shops ?? []).filter((v) => v.edge === e), n = Math.round(L / 5.2), S = own.length ? own : Array.from({ length: n }, (_, k) => ({ edge: e, t0: k / n, t1: (k + 1) / n, place: -1 })); S.forEach((v, k) => { const m = q[k], pl = v.place >= 0 ? c.places[v.place] : own.length || !m ? undefined : { name: m[0], cat: m[1], x: 0, z: 0, conf: 1 }, plan = planShop(P.b.id, v, L, pl, P.clear[e]!), yb = Math.max(ga + (gb - ga) * v.t0, ga + (gb - ga) * v.t1) + 0.03; if (m?.[1] === 'kamu' && plan.spec) plan.spec = { ...plan.spec, inside: 'S_OFFICE', bg: [24, 52, 128], fg: [255, 255, 255], accent: undefined, sub: 'BİGA BELEDİYESİ', awning: undefined }; shop(o, { fr: f, plan, yb, yt: y + gf, d: 0, lod, room: 0, wall: wh, clear: P.clear[e]! }); }); }
    f.box(g, -0.05, L + 0.05, y + gf, y + gf + 0.7, 0, 0.45, { layer: 'METAL', col: [104, 70, 50] }); const yb = y + gf + 0.7;
    if (e === T) { f.rect(g, 0, L, yb, y + H, 0.06, { layer: 'PLASTER', col: [186, 84, 58] }); if (lod === 2) return; const nx = Math.round(L / 1.5), ny = Math.round((H - gf - 0.7) / 1.9), a = L / nx, b = (H - gf - 0.7) / ny; for (let k = 0; k < nx; k++) for (let j = 0; j < ny; j++) { const u = (k + 0.5) * a, h = yb + (j + 0.5) * b, d = (z: number, w: number, cc: RGB) => g.quad(f.p(u, h - b * w, z), f.p(u + a * w, h, z), f.p(u, h + b * w, z), f.p(u - a * w, h, z), col(cc)); d(0.09, 0.47, [214, 116, 82]); d(0.11, 0.3, [160, 66, 46]); } return; }
    for (let r = 0; r < 4; r++) { const h = yb + r * fh; f.rect(g, 0, L, h, h + 0.85, 0.12, wh); f.box(g, 0, L, h + 0.8, h + 0.92, 0, 0.16, wh, 'lr'); f.rect(g, 0, L, h + 0.85, h + fh, 0.02, pf); if (!lod) { const n = Math.round(L / 2.8); for (let k = 0; k <= n; k++) { const u = Math.max(0.05, Math.min(L - 0.05, (k * L) / n)); f.box(g, u - 0.05, u + 0.05, h + 0.9, h + fh, 0, 0.1, col([150, 154, 158]), 'tu'); } } } f.rect(g, 0, L, y + H, y + H + 0.01, 0.12, wh);
  });
  parapet(c, P.p, y + H, 0.9, wh, { layer: 'FLAT', col: hex(P.b.rc) });
}
/** Sakarya İlkokulu: caddeye bitişik uzun 4 kat; gri-mavi benekli cephe, düşey şeritlerde renkli yaprak motifi, mavi tabela. */
function sakaryaIlkokulu(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, fh = 3.3, H = fh * 4 + 0.4, E = edgesOf(P), w: Surf = { layer: 'MOSAIC', col: [158, 176, 194] }, S = facing(E, 1, -0.17), leaf: RGB[] = [[226, 74, 58], [246, 178, 44], [92, 170, 74], [44, 134, 200], [238, 122, 44], [150, 84, 168]];
  E.forEach((f, e) => { const L = f.len; f.rect(g, 0, L, botOf(P), y + 0.4, 0, { layer: 'PLASTER', col: [116, 124, 134] }); if (L < 4 || P.blocked[e]) { f.rect(g, 0, L, y + 0.4, y + H, 0, w); return; } const n = Math.max(1, Math.round(L / 7.5)), s = L / n, sw = 1.1; for (let k = 0; k < n; k++) { grid(c, f, k * s + sw, (k + 1) * s, y + 0.4, fh, 4, { bay: 3.1, w: 2.1, h: 1.75, sill: 0.8, win: 'WIN_PVC2', wall: w, seed: e * 7 + k }); f.rect(g, k * s, k * s + sw, y + 0.4, y + H, 0.02, { layer: 'PLASTER', col: [246, 246, 240] }); if (lod === 2) continue; const r = new Rng(311 + e * 17 + k), m = lod ? 9 : 22; for (let i = 0; i < m; i++) { const u = k * s + r.range(0.25, sw - 0.25), h = y + 0.8 + ((i + r.next() * 0.6) * (H - 1)) / m, a = r.range(-0.9, 0.9) + (i % 2 ? 1.57 : 0), l = lod ? 0.34 : 0.26, C = Math.cos(a), Z = Math.sin(a), q = (p: number, t: number) => f.p(u + (p * C - t * Z) * l, h + (p * Z + t * C) * l, 0.04); g.quad(q(-1, 0), q(0, -0.42), q(1, 0), q(0, 0.42), col(r.pick(leaf))); } } f.box(g, 0, L, y + H - 0.3, y + H + 0.1, 0, 0.18, col([236, 238, 238]), 'lr'); });
  pitched(c, P.p, y + H, 0.6, 0.36, { layer: 'TILE', col: hex(P.b.rc) }, w); const f = E[S]!, m = f.len / 2 + 0.5; entrance(c, f, m, y + 0.15, 3.2, 2.5, 0.04, [44, 92, 170], [44, 92, 170], 1, false); f.box(g, m - 4.6, m + 4.6, y + 3.3, y + 4.25, 0, 0.16, board([28, 82, 176])); if (lod < 2) putText(o.text, f, 'SAKARYA İLKOKULU', m, y + 3.55, 0.5, 8.6, 0.19, { font: FONT.kalin, col: [255, 255, 255], lit: 0.01 });
}
/** Festival AVM: 5 kat, kobalt mavi mozaik düşey şeritler, siyah-kırmızı tabela, kırmızı tente. */
function festivalAvm(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, E = edgesOf(P), gf = 3.7, H = P.b.h, f = E[facing(E, -0.95, -0.3)]!, b = { ...P.b, look: 'plaster', wc: '#eeeae0', shops: P.b.shops?.filter((s) => E[s.edge] !== f) }; building(o, { ...P, b }, lod, c.places); E.forEach((k, e) => { if (P.blocked[e] || k.len < 3 || P.clear[e]! < 3) return; const n = Math.max(1, Math.round(k.len / 3.6)), s = k.len / n; for (let i = 0; i <= n; i++) { const u = Math.max(0.3, Math.min(k.len - 0.3, i * s)); k.box(g, u - 0.3, u + 0.3, y + gf, y + H, 0, 0.12, { layer: 'MOSAIC', col: [24, 72, 190] }, 'u'); } });
  const L = f.len, m = L / 2; f.rect(g, 0, L, y, y + gf, 0.03, col([30, 30, 32])); if (lod === 2) return; vitrin(c, f, 0.3, L - 0.3, y + 0.12, y + 2.5, 0.06, 'S_CLOTHES', [30, 30, 32], 5, 0.02, 7); f.box(g, 0, L, y + 2.7, y + 3.75, 0, 0.3, board([18, 18, 20])); putText(o.text, f, 'FESTİVAL AVM', m, y + 2.95, 0.55, L * 0.9, 0.33, { font: FONT.kalin, col: [230, 32, 38], lit: 0.01 }); const q = col([200, 30, 36]); g.quad(f.p(0.1, y + 2.3, 1.5), f.p(L - 0.1, y + 2.3, 1.5), f.p(L - 0.1, y + 2.72, 0.05), f.p(0.1, y + 2.72, 0.05), q); g.quad(f.p(L - 0.1, y + 2.28, 1.5), f.p(0.1, y + 2.28, 1.5), f.p(0.1, y + 2.7, 0.05), f.p(L - 0.1, y + 2.7, 0.05), { ...q, ao: 0.6 });
}

/** Nilüfer Hatun Camii: krem taş, iki sıra pencere, üstte yarım daire alınlıklar, koyu yatay bantlar; batı köşelerinde altın şerefeli, mavi külahlı iki minare. */
function niluferHatun(c: Ctx): void {
  const { o, P, lod } = c, g = o.solid, y = P.y0, H = 9.6, E = edgesOf(P), st: Surf = { layer: 'ASHLAR', col: [250, 244, 230] }, bd = col([112, 96, 84]), wh: RGB = [252, 250, 244], gold: RGB = [222, 178, 74], W = facing(E, -0.86, 0.5); let ap = 1e9;
  E.forEach((f, e) => {
    const L = f.len; ap = Math.min(ap, Math.abs((P.cx - f.ox) * f.tz - (P.cz - f.oz) * f.tx)); f.rect(g, 0, L, botOf(P, 0.6), y + H, 0, st); for (const h of [0.9, 4.6, 8.4]) f.box(g, -0.05, L + 0.05, y + h, y + h + 0.28, 0, 0.1, bd); f.box(g, -0.15, L + 0.15, y + H - 0.3, y + H + 0.05, 0, 0.3, { layer: 'MARBLE', col: wh }); if (lod === 2 || L < 4) return;
    const n = Math.round(L / 3.4), s = L / n; for (let k = 0; k < n; k++) { const u = (k + 0.5) * s; if (e === W && k === n >> 1) { archWin(o, f, u, 2.1, y + 0.1, y + 2.9, 0, lod, { layer: 'DOOR', variant: 0, border: wh, bw: 0.35 }); for (let q = 0; q < 3; q++) f.box(g, u - 2.2, u + 2.2, y - 0.8, y + 0.1 - q * 0.17, q * 0.32, (q + 1) * 0.32, { layer: 'MARBLE', col: [226, 222, 212] }, 'uB'); } else archWin(o, f, u, 1.4, y + 1.6, y + 3.4, 0, lod, { layer: 'WIN_ARCH', variant: k & 3, arch: 'basik', border: wh, bw: 0.18, lit: 0.3 }); archWin(o, f, u, 1.4, y + 5.2, y + 6.8, 0, lod, { layer: 'WIN_ARCH', variant: (k + 1) & 3, border: wh, bw: 0.18, lit: 0.35 }); archWin(o, f, u, s * 0.66, y + H, y + H + 0.02, -0.12, lod, { layer: 'ASHLAR', mode: MODE.TILE, glassCol: [250, 244, 230], border: wh, bw: 0.2, depth: 0.2 }); }
  });
  const T = tris(P.p), R = Math.min(ap - 1.2, 7.4), rot = Math.atan2(-E[0]!.tz, E[0]!.tx), lead: RGB = [146, 158, 170]; flatPoly(g, T.pts, T.t, y + H, { layer: 'LEAD', col: lead }); drum(o, P.cx, y + H, y + H + 2.2, P.cz, R * 1.04, 12, st, lod, { layer: 'WIN_ARCH', variant: 3, border: wh, bw: 0.1, w: 0.8, h: 1.3, lit: 0.3 }, wh, rot + Math.PI / 12); dome(g, P.cx, y + H + 2.25, P.cz, R, R * 0.78, lod, lead, 1.6);
  const f = E[W]!; for (const u of [0.2, f.len - 0.2]) { const p = f.p(u, 0, -0.4), sq = Frame.at(p[0], p[2], f.tx, f.tz), by = y + 24; minaret(o, p[0], p[2], y, { r: 0.95, base: 2.5, baseTop: y + H + 1, shaftTop: y + 30, balcony: [by], cone: y + 36, s: { layer: 'ASHLAR', col: [250, 246, 236] }, coneCol: [52, 104, 176], sq, lod }); lathe(g, p[0], p[2], [[1.68, by + 0.1], [1.72, by + 0.9], [1.74, by + 1.04]], lod === 2 ? 8 : 12, col(gold), { flat: true }); c.solidRing(xz(sq.p(-1.3, 0, -1.3), sq.p(1.3, 0, -1.3), sq.p(1.3, 0, 1.3), sq.p(-1.3, 0, 1.3))); }
}
/** Sanayi sitesinin ana girişi: sokağın üstünde kafes kirişli tak, iki kalın reklamlı ayak. */
function sanayiTaki(c: Ctx): void {
  building(c.o, c.P, c.lod, c.places); const { o, lod } = c, g = o.solid, f = Frame.at(590.5, -1215.6, 0.66, -0.751), W = 6.6, y = c.hAt(590.5, -1215.6), st = col([150, 156, 160]), b = Frame.at(590.5, -1215.6, -0.66, 0.751), ads: [string, RGB, RGB][] = [['BOSCH', [246, 246, 246], [206, 26, 34]], ['KURTOĞLU', [24, 60, 140], [255, 255, 255]], ['MERT DEMİR', [30, 90, 180], [255, 60, 50]], ['MİNAR', [200, 30, 36], [255, 255, 255]]];
  for (const u of [-W, W]) { const p = f.p(u, 0, 0), h = c.hAt(p[0], p[2]); f.box(g, u - 0.75, u + 0.75, h - 0.5, y + 6.2, -0.75, 0.75, col([236, 238, 240]), 'uB'); c.solidRing(xz(f.p(u - 0.75, 0, -0.75), f.p(u - 0.75, 0, 0.75), f.p(u + 0.75, 0, 0.75), f.p(u + 0.75, 0, -0.75))); if (lod < 2) for (const e of [f, b]) ads.forEach(([t, bg, fg], k) => { const m = e === f ? u : -u, a = h + 0.7 + k * 1.3; e.rect(g, m - 0.68, m + 0.68, a, a + 1.15, 0.77, board(bg)); putText(o.text, e, t, m, a + 0.42, 0.26, 1.2, 0.79, { font: FONT.kalin, col: fg, lit: 0.01 }); }); }
  for (const d of [-0.5, 0.5]) { for (const h of [6.2, 7.6]) bar(c, f.p(-W - 0.7, y + h, d), f.p(W + 0.7, y + h, d), 0.07, st); const n = lod === 2 ? 0 : 12; for (let i = 0; i < n; i++) bar(c, f.p(-W + (2 * W * i) / n, y + (i % 2 ? 7.6 : 6.2), d), f.p(-W + (2 * W * (i + 1)) / n, y + (i % 2 ? 6.2 : 7.6), d), 0.04, st); }
  for (const e of [f, b]) { e.box(g, -W + 0.8, W - 0.8, y + 6.35, y + 7.5, 0.56, 0.64, board([250, 250, 250]), ''); e.box(g, -W + 1.6, W - 1.6, y + 5.45, y + 6.2, 0.4, 0.48, board([24, 24, 26]), ''); if (lod === 2) continue; putText(o.text, e, 'S.S. 2 NOLU BİGA KÜÇÜK SANAYİ SİTESİ', 0, y + 6.72, 0.44, 2 * W - 2.2, 0.67, { font: FONT.kalin, col: NAVY, lit: 0.01 }); putText(o.text, e, 'EMİN VİNÇ - HAFRİYAT - AĞIR NAKLİYAT', 0, y + 5.7, 0.28, 2 * W - 3.8, 0.51, { font: FONT.kalin, col: [246, 140, 36], lit: 0.01 }); }
  if (lod < 2) for (const u of [-W, W]) for (const e of [f, b]) { const m = e === f ? u : -u; e.pic(g, m - 0.75, m + 0.75, y + 7.8, y + 8.8, 0.02, { layer: 'PAPER', mode: MODE.SUB, variant: 2 }); }
}

/** Haritada bina sanılmış, gerçekte Fen Lisesi'nin sahası olan izler: çizilmez. */
const yok = (): void => {};

/** Yapı kimliği → model. `w` = OSM way, `e` = elle eklenen iz, `m` = Overture. */
export const LANDMARKS2: Record<string, (c: Ctx) => void> = {
  w1323976057: fenLisesi,
  mbe003f3ad6: yok, m7db4f2e0e6: yok, m0f4f69df79: yok,
  e1: pansiyon,
  w1323975829: ayseDogan, // + köy otobüsleri alanındaki Büfe 17
  m1df8fd49d9: ekBina,
  w1323975768: sporSalonu,
  e6: maviOkul,
  w658396817: anaokulu,
  e2: beyazKahve([246, 244, 238], [150, 104, 74], 0, 1),
  e3: beyazKahve([246, 244, 238], [150, 104, 74], 0, 1),
  e4: beyazKahve([240, 236, 226], [164, 118, 86], 0, -1),
  e5: beyazKahve([246, 244, 238], [132, 88, 64], -1, 0.3),
  w659794434: eskiBlok,
  w659794520: eskiBlok,
  w1323976429: ticaretOdasi,
  mfa1a152c18: odaEki,
  w310034039: kavsakCamii,
  w1323975862: inonuBlok,
  w1323976200: edahan,
  w1323975960: camlik,
  m1eeda47134: tribun,
  w1558304165: kulturMerkezi,
  m37632eb75b: shell,
  m4c93180943: shellMarket,
  w1588831876: opet,
  w1258522294: devletHastanesi,
  w1420850976: acil,
  w573340491: royalHastanesi,
  w1420705750: ataturkLisesi, // + hastane önündeki yaya üst geçidi
  e22: carsiBlogu('ebebek', [28, 142, 214], [255, 255, 255], false),
  e23: carsiBlogu('MİGROS', [255, 122, 0], [255, 255, 255], true),
  e24: carsiBlogu('DeFacto', [250, 250, 248], [24, 24, 28], true),
  mc0dcbf376f: trafoMerkezi,
  w1323973263: canCesmesi, // yanındaki meydanda çeşme
  w1558304163: otogar,
  w1323977673: siyahMagaza,
  w1323977128: adaparkKapisi, // sokağın karşısındaki park girişi
  w1323977231: egemenlikParki, // yanındaki parkın kapısı, çeşmesi, taksi durağı
  w310034033: kursunlu,
  w1323972025: bigaPalas,
  m88b9fd6520: d200Benzinlik,
  w1323977688: bigaIsmet,
  w1583714708: disPoliklinigi,
  w1323976639: kucukCami,
  w1592186079: niluferHatun,
  m0e546cb2db: sanayiTaki, // önündeki sokak ağzında giriş takı
  w1323977296: ilkokul,
  w310034031: yesilAda,
  w310034045: elAzizli,
  w1323974783: ucgenBina,
  w1323975149: sakaryaIlkokulu,
  w1323974551: festivalAvm,
  e12: halkbank, // + taksi kulübesi
  e16: balikcilar,
  m6b4b7b9bf7: d200Gecidi,
  w1202747366: petrolOfisi,
  m03f2e67a27: soyunma,
};
