// Ziyaretçilerin en çok istediği yerler (Aralık 2026 notları; Street View Ağustos 2024, ölçüler uydudan): Ada Düğün Salonu, 18 Eylül Stadı, er meydanı,
// Biga Spor tesisleri, Timsahlı Park, Avcılar çay bahçesi. Sahaların yeri ../istek.ts'te. Kulüp armaları çizilmedi.
import { ER, on, SPOR, STAT, TIMSAH, type Saha } from '../istek';
import { cift, disk, kati, kopruluTakim, tahterevalli, tel, yaz } from './adapark';
import { doseme, eksen, xy, type P2 } from './dogankent';
import { agac, cati, duvarlar, govde, kapi, pen, siva, yuzler, boyCam } from './evler';
import { Frame, lathe, type Surf, type V3 } from './geo';
import { col } from './kit';
import { board, ring, type Ctx } from './landmarks';
import { bar } from './landmarks2';
import { type RGB } from './rng';
import { teras } from './sira';
import { kale } from './stadyum';

const YESIL: RGB = [34, 92, 58], KOYU: RGB = [44, 48, 50], BEYAZ: RGB = [246, 246, 242], KAHVE: RGB = [126, 78, 52], BETON: Surf = { layer: 'RAW', col: [184, 180, 172] };

/** Sahanın beyaz çizgileri: kenar, orta, yuvarlak, ceza sahaları. `k`: tam boya göre oran. */
function cizgiler(c: Ctx, s: Saha, k = 1): void {
  if (c.lod === 2) return;
  const W = board([238, 242, 238]), F = Frame.at(s.x, s.z, s.tx, s.tz), H = s.half - 1.6, a = 1.6, b = s.len - 1.6, m = s.len / 2, up = 0.035, w = 0.07;
  const boy = (u0: number, u1: number, d: number): void => doseme(c, F, u0, u1, d - w, d + w, up, W, 8), en = (d0: number, d1: number, u: number): void => doseme(c, F, u - w, u + w, d0, d1, up, W, 8);
  boy(a, b, -H); boy(a, b, H); en(-H, H, a); en(-H, H, b); en(-H, H, m);
  for (const [g, h] of [[16.5 * k, 20.1 * k], [5.5 * k, 9.2 * k]] as const) for (const [u, e] of [[a, 1], [b, -1]] as const) { en(-h, h, u + e * g); for (const d of [-h, h]) boy(Math.min(u, u + e * g), Math.max(u, u + e * g), d); }
  const n = c.lod ? 16 : 32, r = 9.15 * k, P = (i: number, q: number): V3 => { const t = (i / n) * 6.28319, p = F.p(m + Math.cos(t) * q, 0, Math.sin(t) * q); return [p[0], c.hAt(p[0], p[2]) + up, p[2]]; };
  for (let i = 0; i < n; i++) cift(c, P(i, r - w), P(i + 1, r - w), P(i + 1, r + w), P(i, r + w), W);
}
/** Kale çizginin üstünde, ağı sahanın dışına. */
function kaleler(c: Ctx, s: Saha, w: number, h: number): void {
  for (const [u, e] of [[1.6, -1], [s.len - 1.6, 1]] as const) {
    const [x, z] = on(s, u, 0), f = Frame.at(x, z, s.tz, -s.tx), o = f.p(0, 0, 0), n = f.p(0, 0, -1), dis = ((n[0] - o[0]) * s.tx + (n[2] - o[2]) * s.tz) * e > 0;
    const F = dis ? f : Frame.at(x, z, -s.tz, s.tx), y = c.hAt(x, z); kale(c, x, z, F.tx, F.tz, w, h, 1.6);
    kati(c, F, -w, w, -1.62, -0.95, y - 0.5, y + 2); for (const q of [-w, w]) kati(c, F, q - 0.06, q + 0.06, -1.6, 0.04, y - 0.5, y + h);
  }
}
/** Basamaklı tribün: a'dan b'ye ön kenar, sıralar f'nin arkasına doğru yükselir. */
function tribun(c: Ctx, a: P2, b: P2, sira: number, o: { renk?: RGB; dam?: RGB; dam2?: RGB; h?: number } = {}): void {
  const f = eksen(a, b), g = c.o.solid, L = f.len, R = 0.4, D = 0.85, p = xy(f, L / 2, -1), y = Math.max(c.hAt(...a), c.hAt(...b), c.hAt(...p)) + 0.05, s: Surf = o.renk ? { layer: 'PLASTER', col: o.renk } : BETON;
  for (let i = 0; i < sira; i++) { f.box(g, 0, L, y - 1.6, y + (i + 1) * R, -(i + 1) * D, -i * D, s, 'B'); kati(c, f, 0, L, -(i + 1) * D, -i * D, y - 1.6, y + (i + 1) * R); }
  const top = y + sira * R; f.box(g, 0, L, y - 1.6, top + 0.95, -sira * D - 0.18, -sira * D, siva([206, 202, 192]), 'B'); kati(c, f, 0, L, -sira * D - 0.18, -sira * D, y - 1.6, top + 0.95);
  if (!o.dam) return;
  const h = o.h ?? 2.7, d0 = 0.7, d1 = -sira * D - 0.5, n = Math.max(2, Math.round(L / 4.5)), q = (u: number, d: number, v: number): V3 => f.p(u, v, d), y0 = top + h - 0.35, y1 = top + h + 0.35;
  for (let i = 0; i <= n; i++) { const u = 0.15 + ((L - 0.3) * i) / n; f.box(g, u - 0.07, u + 0.07, top, y1 - 0.1, -sira * D - 0.12, -sira * D + 0.02, col(KOYU), 'B'); f.box(g, u - 0.06, u + 0.06, y0 + 0.15, y0 + 0.3, d1, d0, col(KOYU), ''); }
  const m = o.dam2 && c.lod < 2 ? Math.round(L / 1.3) : 1; for (let i = 0; i < m; i++) cift(c, q((L * i) / m, d0, y1), q((L * (i + 1)) / m, d0, y1), q((L * (i + 1)) / m, d1, y0 + 0.3), q((L * i) / m, d1, y0 + 0.3), { layer: 'METAL', col: i % 2 ? o.dam2! : o.dam });
  f.box(g, 0, L, y1 - 0.16, y1 + 0.02, d0, d0 + 0.05, col(KOYU), 'B');
}
/** Tel çit; `bosluk` ile verilen aralıklar açık kalır (metre, noktalar boyunca). */
function cevre(c: Ctx, p: P2[], h: number, bosluk: readonly (readonly [number, number])[] = [], step = 4): void {
  let s = 0; for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i]!, b = p[i + 1]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (t: number): P2 => [a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L]; let u = 0;
    for (const [k, m] of bosluk) { const q0 = k - s, q1 = m - s; if (q1 <= 0 || q0 >= L) continue; if (q0 > u + 0.4) tel(c, [at(u), at(q0)], h, step); u = Math.min(L, q1); }
    if (L - u > 0.4) tel(c, [at(u), b], h, step); s += L;
  }
}
const direkLamba = (c: Ctx, x: number, z: number, h: number): void => { const y = c.hAt(x, z), s = col([168, 172, 176]); lathe(c.o.solid, x, z, [[0.13, y - 0.3], [0.07, y + h]], c.lod ? 5 : 8, s); c.solidRing(ring(x, z, 0.18, 5), y - 0.5, y + h); if (c.lod < 2) { const f = Frame.at(x, z, 1, 0); for (const v of [0, 0.45]) f.box(c.o.solid, -0.9, 0.9, y + h - 0.2 + v, y + h + 0.12 + v, -0.12, 0.12, col([226, 230, 232]), ''); } };

/** Biga Belediyesi Ada Düğün Salonu: bej, iki katlı uzun salon, kahve söveli pencereler, iki yuvarlak pencere, girişte mavi yazılı tabela. */
function adaDugun(c: Ctx): void {
  const { f, W, D, bot } = govde(c, -0.468, -0.884), g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.1, H = 7.4, T = 10.2, w = siva([222, 212, 198]), kh = siva([150, 104, 78]);
  duvarlar(c, Y, bot, y + H, w);
  // beşik çatı: batı yarısı kiremit kırmızısı, doğu yarısı açık sac
  const P = (u: number, d: number, v: number): V3 => f.p(u, v, d), dg = W / 2;
  for (const [a, b, cc] of [[W + 0.5, dg, [178, 88, 66]], [-0.5, dg, [222, 206, 178]]] as const) cift(c, P(a, 0.6, y + H - 0.1), P(b, 0.6, y + T), P(b, -D - 0.5, y + T), P(a, -D - 0.5, y + H - 0.1), { layer: 'METAL', col: [...cc] as RGB }, siva([150, 146, 138]));
  for (const d of [0, -D]) cift(c, P(0, d, y + H), P(W, d, y + H), P(dg, d, y + T - 0.12), P(dg, d, y + T - 0.12), w);
  c.solidRing(Y.flatMap((e) => [e.ox, e.oz]));
  for (const [i, e] of Y.entries()) {
    const n = Math.max(2, Math.round(e.len / 4.6)), s = e.len / n; e.box(g, 0, e.len, bot, y + 0.55, 0, 0.08, kh, ''); if (c.lod < 2) { e.box(g, 0, e.len, y + 3.65, y + 3.9, 0, 0.1, kh, ''); for (let k = 0; k <= n; k++) if (k % 2 === 0) e.box(g, Math.max(0, k * s - 0.22), Math.min(e.len, k * s + 0.22), y, y + H, 0, 0.09, kh, 'tu'); }
    for (let k = 0; k < n; k++) for (const v of [0.95, 4.55]) { const u = (k + 0.5) * s; if (i === 0 && (Math.abs(u - W * 0.78) < 2.6)) continue; pen(c, e, u, 2.1, y + v, 1.7, { dog: 'kahve', soz: KAHVE, sw: 0.16, esik: KAHVE }); if (c.lod < 2) e.box(g, u - 1.35, u + 1.35, y + v + 1.84, y + v + 2, 0, 0.16, siva(KAHVE), ''); }
  }
  // giriş: sundurmalı kapı boşluğu, tabela, yuvarlak pencereler
  const m = W * 0.78; f.box(g, m - 2.3, m + 2.3, y, y + 2.9, 0, 0.05, siva([170, 158, 146]), ''); boyCam(c, f, m - 1.5, m + 1.5, y + 0.05, y + 2.5, 0.06, KAHVE, 4, 'S_OFFICE', 0.5);
  for (const u of [m - 2.4, m + 2.4]) { const q = xy(f, u, 1.1); lathe(g, q[0], q[1], [[0.2, bot], [0.2, y + 2.9]], c.lod ? 6 : 12, w); c.solidRing(ring(q[0], q[1], 0.24, 6)); }
  f.box(g, m - 2.7, m + 2.7, y + 2.9, y + 3.1, 0, 1.4, w, ''); f.box(g, m - 2.75, m + 2.75, y + 3.1, y + 4.4, 1.2, 1.38, board([236, 240, 246]), '');
  { const t = Frame.at(...xy(f, 0, 1.38), f.tx, f.tz); yaz(c, t, 'BİGA BELEDİYESİ', m, y + 3.82, 0.36, 4.2, 0.02, [36, 62, 140]); yaz(c, t, 'ADA DÜĞÜN SALONU', m, y + 3.28, 0.4, 4.9, 0.02, [36, 62, 140]); }
  for (const u of [m - 0.75, m + 0.75]) { disk(c, f, u, y + 5.7, 0.55, 0.04, siva(KAHVE), 16); disk(c, f, u, y + 5.7, 0.38, 0.06, { layer: 'WHITE', col: [58, 66, 74] }, 14); }
  doseme(c, f, m - 3.4, m + 3.4, 0, 3.2, 0.04, { layer: 'ASHLAR', col: [196, 170, 158] });
}
/** 18 Eylül Stadı: sentetik çim, yeşil tel çit, batıda kiremit damlı tribün ile açık beton sıralar, yedek kulübeleri, kapıda ad. */
function stat(c: Ctx): void {
  c.zeminKat([]); const s = STAT, H = s.half; cizgiler(c, s); kaleler(c, s, 3.66, 2.44);
  const K = (u: number, d: number): P2 => on(s, u, d), e = 3.2;
  // kuzeydoğu köşesinden saat yönünde; kapı kuzeyde, kulüp binasının yanında
  cevre(c, [K(-e, -H + 26), K(-e, H + e), K(s.len + e, H + e), K(s.len + e, -H - e), K(77, -H - 9.5), K(20, -H - 9.5), K(20, -H - e), K(-e + 6, -H - e)], c.lod ? 4 : 4.6, [[2, 5.4]], 5);
  tribun(c, K(72, -H - 2.4), K(46, -H - 2.4), 6, { dam: [172, 82, 60], h: 2.9 }); tribun(c, K(44, -H - 2.4), K(26, -H - 2.4), 4);
  for (const u of [40, 60]) { const f = eksen(K(u + 4, H - 0.2), K(u - 4, H - 0.2)), y = c.hAt(...K(u, H + 0.6)), g = c.o.solid; f.box(g, 0, 8, y, y + 0.45, -1.7, -1.3, col([210, 214, 216]), 'B'); f.box(g, 0, 8, y, y + 1.9, -1.95, -1.88, { layer: 'WHITE', col: [214, 224, 226] }, 'B'); f.box(g, 0, 8, y + 1.86, y + 1.94, -1.95, -0.3, col(YESIL), 'B'); for (const u2 of [0.05, 7.95]) f.box(g, u2 - 0.05, u2 + 0.05, y, y + 1.9, -1.95, -0.4, { layer: 'WHITE', col: [214, 224, 226] }, 'B'); kati(c, f, 0, 8, -2, -1.2, y - 0.5, y + 1.9); }
  for (const [u, d] of [[4, H + 2.4], [s.len - 4, H + 2.4], [4, -H - 2.4], [s.len - 4, -H - 2.4]] as const) direkLamba(c, ...K(u, d), 13);
  // kapının üstünde ad
  { const f = eksen(K(-e, -H + 32), K(-e, -H + 27.4)), g = c.o.solid, y = c.hAt(...K(-e, -H + 30)), t = f.p(0, 0, 1), o = f.p(0, 0, 0), F = (t[2] - o[2]) < 0 ? f : eksen(K(-e, -H + 27.4), K(-e, -H + 32)); for (const u of [0, F.len]) F.box(g, u - 0.1, u + 0.1, y - 0.3, y + 4.4, -0.1, 0.1, col(YESIL), 'B'); F.box(g, -0.1, F.len + 0.1, y + 3.3, y + 4.4, -0.06, 0.06, board([30, 84, 54]), ''); yaz(c, F, '18 EYLÜL STADI', F.len / 2, y + 3.62, 0.44, F.len - 0.4, 0.08, BEYAZ); for (const u of [0, F.len]) { const q = xy(F, u, 0); c.solidRing(ring(q[0], q[1], 0.14, 4), y - 0.5, y + 4.4); } }
}
/** Er meydanı: yağlı güreş çayırı, çevresinde alçak tel ve sıra banklar, köşede siyah ad levhası ile beyaz kulübe. */
function erMeydani(c: Ctx): void {
  const s = ER, H = s.half, K = (u: number, d: number): P2 => on(s, u, d), g = c.o.solid, e = 4.2;
  cevre(c, [K(-e, H + e), K(s.len + e, H + e), K(s.len + e, -H - e), K(-e, -H - e), K(-e, H + e)], 1.7, [[18, 24], [s.len + 2 * e + 20, s.len + 2 * e + 26]], 3);
  tribun(c, K(s.len - 2, -H - 0.9), K(2, -H - 0.9), 3); tribun(c, K(s.len + 0.9, H - 2), K(s.len + 0.9, -H + 2), 3, { renk: [196, 190, 178] });
  { const { f, W, D, bot } = govde(c, 0, -1), Y = yuzler(f, W, D), y = c.P.y0 + 0.1, w = siva([240, 240, 236]); duvarlar(c, Y, bot, y + 2.4, w); f.box(g, -0.25, W + 0.25, y + 2.4, y + 2.56, -D - 0.25, 0.25, siva([214, 214, 208]), ''); c.solidRing(Y.flatMap((q) => [q.ox, q.oz])); boyCam(c, f, 0.3, W - 0.3, y + 1, y + 2.1, 0.02, KOYU, 3, 'S_OFFICE'); kapi(c, Y[1], D / 2, y, [226, 228, 228], 0.8, 2); }
  // ad levhası: kuzey köşesinde, yola bakar
  { const a: P2 = [286.5, 367.2], b: P2 = [293.5, 367.2], f0 = eksen(a, b), o = f0.p(0, 0, 0), t = f0.p(0, 0, 1), f = t[2] - o[2] < 0 ? f0 : eksen(b, a), y = c.hAt(...a); f.box(g, 0, f.len, y - 0.3, y + 3.1, -0.16, 0.16, siva([42, 44, 48]), 'B'); kati(c, f, 0, f.len, -0.18, 0.18, y - 0.5, y + 3.1); for (const [i, q] of ['İRFAN ŞAHİN', 'ER MEYDANI'].entries()) yaz(c, f, q, f.len / 2, y + 1.95 - i * 0.85, 0.56, f.len - 0.7, 0.18, [236, 232, 220]); }
}
/** Biga Spor tesisleri: tel çevrili saha, güneyinde çizgili örtülü basamak tribün, köşede lokal. */
function bigaSpor(c: Ctx): void {
  const s = SPOR, H = s.half, K = (u: number, d: number): P2 => on(s, u, d), e = 1.6; cizgiler(c, s, 0.68); kaleler(c, s, 2.75, 2.2);
  cevre(c, [K(s.len + e, -H - e), K(-e, -H - e), K(-e, H + e), K(s.len + e, H + e), K(s.len + e, -H + 6)], 4.6, [], 5);
  tribun(c, K(s.len + e + 1.2, H - 1), K(s.len + e + 1.2, -H + 10), 6, { dam: [240, 240, 236], dam2: [196, 204, 206], h: 2.6 });
  for (const [u, d] of [[6, -H - 1], [s.len - 6, -H - 1], [6, H + 1], [s.len - 6, H + 1]] as const) direkLamba(c, ...K(u, d), 10);
  const { f, W, D, bot } = govde(c, -0.97, 0.26), Y = yuzler(f, W, D), y = c.P.y0 + 0.1, w = siva([238, 234, 224]), g = c.o.solid; duvarlar(c, Y, bot, y + 3, w); c.solidRing(Y.flatMap((q) => [q.ox, q.oz])); cati(c, Y, y + 3, { egim: 0.36, sacak: 0.5, renk: [184, 92, 66], duvar: w });
  kapi(c, f, W * 0.5, y, [60, 66, 74], 1.2, 2.2); for (const u of [W * 0.2, W * 0.8]) pen(c, f, u, 1.7, y + 0.95, 1.3, {}); for (const q of [Y[1], Y[3]]) pen(c, q, q.len / 2, 1.5, y + 0.95, 1.3, {});
  f.box(g, W * 0.1, W * 0.9, y + 2.36, y + 2.96, 0.02, 0.14, board([28, 52, 104]), ''); yaz(c, f, 'BİGA SPOR LOKALİ', W / 2, y + 2.5, 0.34, W * 0.74, 0.16, BEYAZ);
}

/** Halkaların arasını kaplar: [boyunca, yana, orta yükseklik, yarı en, yarı boy]. */
function govdeSar(c: Ctx, f: Frame, y: number, R: readonly (readonly [number, number, number, number, number])[], ust: Surf, alt: Surf): void {
  const n = c.lod === 2 ? 6 : c.lod ? 8 : 14, P = (r: (typeof R)[number], i: number): V3 => { const t = (i / n) * 6.28319; return f.p(r[0], y + r[2] + Math.sin(t) * r[4], r[1] + Math.cos(t) * r[3]); };
  for (let k = 0; k + 1 < R.length; k++) for (let i = 0; i < n; i++) cift(c, P(R[k]!, i), P(R[k]!, i + 1), P(R[k + 1]!, i + 1), P(R[k + 1]!, i), Math.sin(((i + 0.5) / n) * 6.28319) < -0.35 ? alt : ust);
}
/** Timsahlı Park: ağzı açık dev timsah (sırtına merdivenle çıkılır, yanından kayılır), koyu kauçuk zemin, salıncak, tahterevalli. */
function timsah(c: Ctx): void {
  c.zeminKat([]);
  const T = TIMSAH, f = Frame.at(T.x, T.z, T.tx, T.tz), g = c.o.solid, y = c.hAt(T.x, T.z) + 0.04, yes: Surf = { layer: 'WHITE', col: [40, 132, 66] }, koyu: Surf = { layer: 'WHITE', col: [24, 92, 48] }, kar: Surf = { layer: 'WHITE', col: [198, 204, 116] }, sari = col([240, 190, 44]), kirmizi = col([204, 40, 44]), bz = col([250, 250, 244]);
  doseme(c, f, -13, 9.5, -6, 5.2, 0.03, { layer: 'RAW', col: [74, 78, 86] }, 4);
  // çevresi tel çit, kenarları ağaçlık (not 04bd96); dört yanından girilir
  cevre(c, [[577.2, 99], [589.6, 98.2], [617, 102.8], [614.6, 105.4], [604.6, 116], [590.8, 113.8], [581.8, 108.8], [577.2, 99]], 1.15, [[6, 9], [30, 34], [58, 62], [86, 90]], 2.6);
  for (const [x, z, h, r] of [[580, 101, 9, 3.4], [585.6, 99.8, 10, 3.6], [612, 103.4, 9.5, 3.4], [606.6, 102.2, 8.5, 3], [609.6, 111.4, 10, 3.6], [596, 114.4, 9, 3.2], [586, 111, 9.5, 3.4]] as const) agac(c, 'ihlamur', x, z, h, r);
  govdeSar(c, f, y, [[-5.6, 1.9, 0.14, 0.05, 0.06], [-4.6, 1.5, 0.26, 0.22, 0.22], [-3.5, 0.8, 0.5, 0.46, 0.48], [-2.2, 0.15, 0.95, 0.85, 0.95], [-0.8, 0, 1.3, 1.08, 1.3], [0.7, 0, 1.22, 1.02, 1.22], [1.9, 0, 1.12, 0.78, 0.86], [2.7, 0, 1.28, 0.72, 0.64], [3.3, 0, 1.36, 0.66, 0.56]], yes, kar);
  // çeneler: üst kalkık, alt yere yakın; arada kırmızı ağız
  govdeSar(c, f, y, [[3, 0, 1.62, 0.66, 0.34], [3.8, 0, 1.86, 0.56, 0.24], [4.8, 0, 2.1, 0.44, 0.18], [5.5, 0, 2.28, 0.34, 0.17], [5.72, 0, 2.3, 0.02, 0.02]], yes, kirmizi);
  govdeSar(c, f, y, [[3, 0, 0.92, 0.64, 0.28], [3.8, 0, 0.74, 0.55, 0.19], [4.8, 0, 0.6, 0.42, 0.15], [5.4, 0, 0.56, 0.3, 0.13], [5.6, 0, 0.56, 0.02, 0.02]], yes, kar);
  if (c.lod < 2) {
    cift(c, f.p(3.35, y + 1.08, -0.5), f.p(3.35, y + 1.08, 0.5), f.p(3.35, y + 1.62, 0.5), f.p(3.35, y + 1.62, -0.5), kirmizi); cift(c, f.p(3.3, y + 1.06, -0.4), f.p(5.1, y + 0.74, -0.22), f.p(5.1, y + 0.74, 0.22), f.p(3.3, y + 1.06, 0.4), kirmizi);
    for (let i = 0; i < 6; i++) for (const e of [-1, 1]) { const u = 3.75 + i * 0.32, w = 0.5 - i * 0.045, a = f.p(u, 0, e * w), v = y + 1.72 + i * 0.075, q = y + 0.86 - i * 0.035; lathe(g, a[0], a[2], [[0.001, v - 0.24], [0.075, v]], 5, bz); lathe(g, a[0], a[2], [[0.075, q], [0.001, q + 0.22]], 5, bz); }
    for (const e of [-1, 1]) { const a = f.p(2.95, 0, e * 0.4), b = f.p(3.16, 0, e * 0.46); lathe(g, a[0], a[2], [[0.001, y + 1.78], [0.26, y + 1.95], [0.27, y + 2.1], [0.001, y + 2.34]], 10, sari); lathe(g, b[0], b[2], [[0.001, y + 1.97], [0.1, y + 2.06], [0.001, y + 2.15]], 7, col([20, 22, 22])); }
    for (let i = 0; i < 11; i++) { const t = i / 10, u = -4.4 + t * 6.4, R: [number, number, number][] = [[-4.6, 1.5, 0.48], [-3.5, 0.8, 0.98], [-2.2, 0.15, 1.9], [-0.8, 0, 2.6], [0.7, 0, 2.44], [1.9, 0, 1.98], [2.7, 0, 1.9]], k = Math.max(0, R.findIndex((r) => r[0] > u) - 1), A = R[k]!, B = R[k + 1]!, w = (u - A[0]) / (B[0] - A[0]), d = A[1] + (B[1] - A[1]) * w, v = y + A[2] + (B[2] - A[2]) * w - 0.05, h = 0.2 + 0.22 * Math.sin(t * 3.14); if (u > -1.5 && u < 0.3) continue; cift(c, f.p(u - 0.2, v, d), f.p(u + 0.22, v, d), f.p(u + 0.02, v + h, d), f.p(u + 0.02, v + h, d), koyu); }
  }
  for (const u of [-1.9, 1.35]) for (const e of [-1, 1]) { f.box(g, u - 0.32, u + 0.32, y - 0.2, y + 0.75, e > 0 ? 0.6 : -1.15, e > 0 ? 1.15 : -0.6, yes, 'B'); f.box(g, u - 0.25, u + 0.62, y - 0.2, y + 0.18, e > 0 ? 0.62 : -1.25, e > 0 ? 1.25 : -0.62, koyu, 'B'); }
  kati(c, f, -2.7, 3.4, -1.05, 1.05, y - 0.5, y + 2.4); kati(c, f, -4.2, -2.7, 0.2, 1.1, y - 0.5, y + 0.9); kati(c, f, 3.4, 5.6, -0.55, 0.55, y - 0.5, y + 2.3);
  // sırtta sahanlık, bir yanda merdiven, öbür yanda kaydırak
  f.box(g, -1.5, 0.3, y + 2.5, y + 2.6, -0.75, 0.75, sari, ''); const S = (t: number, q: number): V3 => f.p(-0.6 + q, y + 2.58 - 2.35 * Math.min(1, t / 0.9), 0.75 + t * 3.4);
  for (const [a, b] of [[0, 0.9], [0.9, 1]] as const) cift(c, S(a, -0.36), S(a, 0.36), S(b, 0.36), S(b, -0.36), sari); for (const q of [-0.36, 0.36]) { const a = S(0, q), b = S(0.9, q); cift(c, a, b, [b[0], b[1] + 0.26, b[2]], [a[0], a[1] + 0.26, a[2]], sari); } kati(c, f, -1, -0.2, 1.1, 4.1, y - 0.5, y + 1.3);
  if (c.lod < 2) { for (let i = 0; i < 9; i++) { const v = y + 0.28 * (i + 1), d = -3.3 + i * 0.31; f.box(g, -1, -0.2, v - 0.05, v, d, d + 0.3, koyu, ''); } for (const u of [-1.05, -0.15]) { bar(c, f.p(u, y + 0.9, -3.35), f.p(u, y + 3.4, -0.6), 0.035, sari); bar(c, f.p(u, y, -3.35), f.p(u, y + 0.95, -3.35), 0.035, sari); bar(c, f.p(u, y + 2.55, -0.65), f.p(u, y + 3.42, -0.6), 0.035, sari); bar(c, f.p(u, y + 0.05, -3.3), f.p(u, y + 2.5, -0.65), 0.05, koyu); } } kati(c, f, -1.05, -0.15, -3.4, -1.1, y - 0.5, y + 1.6);
  const Q = (u: number, d: number): P2 => xy(f, u, d); tahterevalli(c, ...Q(8.4, -2.2), 0.7); kopruluTakim(c, ...Q(-9, 1.4), 0.17, 0.8);
  { const F = Frame.at(...Q(9.6, 2.6), T.tx, T.tz); for (const u of [-2.2, 0, 2.2]) { for (const d of [-0.8, 0.8]) bar(c, F.p(u, y - 0.1, d), F.p(u, y + 2.4, 0), 0.05, sari); const q = F.p(u, 0, 0); c.solidRing(ring(q[0], q[2], 0.15, 4), y - 0.5, y + 2.4); } bar(c, F.p(-2.2, y + 2.4, 0), F.p(2.2, y + 2.4, 0), 0.05, col([44, 92, 190])); if (c.lod < 2) for (const u of [-1.1, 1.1]) { for (const e of [-0.22, 0.22]) bar(c, F.p(u + e, y + 0.5, 0), F.p(u + e, y + 2.38, 0), 0.012, col([180, 184, 188])); F.box(g, u - 0.26, u + 0.26, y + 0.45, y + 0.51, -0.14, 0.14, kirmizi, ''); } }
}
/** Avcılar Aile Çay Bahçesi: çamların altında kırmızı örtülü oturma yerleri, küçük çay ocağı. */
function avcilar(c: Ctx): void {
  const { f, W, D, bot } = govde(c, -0.64, 0.77), g = c.o.solid, Y = yuzler(f, W, D), y = c.P.y0 + 0.1, w: Surf = { layer: 'WOOD', col: [138, 96, 66] }; duvarlar(c, Y, bot, y + 2.6, w); c.solidRing(Y.flatMap((q) => [q.ox, q.oz])); cati(c, Y, y + 2.6, { egim: 0.3, sacak: 0.5, renk: [170, 60, 48], duvar: w }); boyCam(c, f, 0.5, W - 0.5, y + 1, y + 2.1, 0.02, KOYU, 3, 'S_CAFE');
  f.box(g, 0.2, W - 0.2, y + 2.14, y + 2.56, 0.02, 0.12, board([24, 84, 52]), ''); yaz(c, f, 'AVCILAR ÇAY BAHÇESİ', W / 2, y + 2.24, 0.24, W * 0.86, 0.14, BEYAZ);
  const san: RGB[] = [[150, 34, 38], [120, 84, 56]]; for (const [u, d] of [[-9.6, 2], [W + 1.6, 2]] as const) teras(c, f, { a: u, b: u + 8, d0: d, d1: d + 4.4, zemin: null, h: 0.02, cevre: null, ust: 'tente', ustR: [176, 40, 42], ustY: 2.6, masa: { ust: [196, 190, 178], san, tip: 'ahsap', ara: 2.3 } });
}

export const ISTEK: Record<string, (c: Ctx) => void> = { e210: adaDugun, e211: stat, e212: erMeydani, e213: bigaSpor, e216: timsah, e217: avcilar };
