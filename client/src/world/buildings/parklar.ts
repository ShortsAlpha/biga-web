// Ziyaretçilerin en çok istediği altı park (notlar, 31 Aralık 2026 - 1 Ocak 2027): Gökkuşağı, 85. Yıl, Avcılar, Üç Taş, Soner Dedeoğlu (Kutlu Doğum), Çitlembik. Uydu ve Street View (Ağustos 2024; Avcılar Kasım 2013).
import { kati, kopruluTakim, tahterevalli, yaz } from './adapark';
import { bahceDuvari } from './cayboyu';
import { doseme, eksen, xy } from './dogankent';
import { agac, boyCam, cali, cati, duvarlar, govde, kapi, mazi, siva, topCali, yuzler, BEYAZ } from './evler';
import { Frame, lathe, type Surf, type V3 } from './geo';
import { col } from './kit';
import { board, type Ctx, ring } from './landmarks';
import { bar } from './landmarks2';
import { type RGB } from './rng';
import { masaTakim } from './sira';
import { KOSK } from '../parklar';

type P2 = [number, number];
const SIYAH: RGB = [32, 33, 36], KIRMIZI: RGB = [204, 44, 42], SARI: RGB = [244, 190, 40], MAVI: RGB = [36, 92, 190], AHSAP: Surf = { layer: 'WOOD', col: [132, 88, 58] }, KIREMIT: RGB = [168, 62, 48];
const TUGLA: Surf = { layer: 'ASHLAR', col: [186, 172, 146] };
/** İki gözlü salıncak. */
function salincak(c: Ctx, x: number, z: number, a: number, r: RGB = SARI): void {
  const F = Frame.at(x, z, Math.cos(a), Math.sin(a)), y = c.hAt(x, z), s = col(r), g = c.o.solid;
  for (const e of [-2.2, 0, 2.2]) { for (const q of [-0.8, 0.8]) bar(c, F.p(e, y - 0.1, q), F.p(e, y + 2.4, 0), 0.05, s); const p = xy(F, e, 0); c.solidRing(ring(p[0], p[1], 0.15, 4), y - 0.5, y + 2.4); } bar(c, F.p(-2.2, y + 2.4, 0), F.p(2.2, y + 2.4, 0), 0.05, col(MAVI));
  if (c.lod < 2) for (const e of [-1.1, 1.1]) { for (const q of [-0.22, 0.22]) bar(c, F.p(e + q, y + 0.5, 0), F.p(e + q, y + 2.38, 0), 0.012, col([180, 184, 188])); F.box(g, e - 0.26, e + 0.26, y + 0.45, y + 0.51, -0.14, 0.14, col(KIRMIZI), 'B'); }
}
/** Renkli kule: sarı direkler, mavi külah, kırmızı ve sarı kaydırak, yanda tırmanma merdiveni. */
function kule(c: Ctx, x: number, z: number, a: number): void {
  const F = Frame.at(x, z, Math.cos(a), Math.sin(a)), y = c.hAt(x, z), g = c.o.solid, V = 1.45, sa = col(SARI), T = y + V;
  for (const u of [-0.8, 0.8]) for (const d of [-0.8, 0.8]) { const p = F.p(u, 0, d); lathe(g, p[0], p[2], [[0.06, y - 0.2], [0.06, T + 1.9]], c.lod ? 5 : 8, sa); }
  F.box(g, -0.85, 0.85, T - 0.08, T, -0.85, 0.85, col([60, 64, 72]), 'B'); kati(c, F, -0.9, 0.9, -0.9, 0.9, y - 0.4, T + 1); for (const d of [-0.84, 0.8]) F.box(g, -0.8, d > 0 ? -0.3 : 0.8, T + 0.1, T + 0.8, d, d + 0.04, col(MAVI), 'B'); { const A = F.p(0, 0, 0); lathe(g, A[0], A[2], [[1.35, T + 1.85], [0.7, T + 2.35], [0.06, T + 2.9]], 4, col(MAVI), { flat: true, a0: a + Math.PI / 4, a1: a + Math.PI / 4 + Math.PI * 2 }); }
  const oluk = (o: V3[], s: Surf): void => { for (let i = 0; i + 3 < o.length; i += 2) { g.quad(o[i]!, o[i + 1]!, o[i + 3]!, o[i + 2]!, s); g.quad(o[i + 1]!, o[i]!, o[i + 2]!, o[i + 3]!, s); } };
  for (const [u, yon, r] of [[0.3, 1, KIRMIZI], [-0.3, -1, SARI]] as const) { const P = (t: number, e: number): V3 => F.p(u + e, T - (V - 0.22) * Math.min(1, t / 0.86), yon * (0.85 + t * 2.7)); oluk([0, 0.4, 0.86, 1].flatMap((t) => [P(t, -0.28), P(t, 0.28)]), col(r)); for (const e of [-0.28, 0.28]) { const p0 = P(0, e), p1 = P(0.86, e); p0[1] += 0.16; p1[1] += 0.16; bar(c, p0, p1, 0.045, col(r)); } kati(c, F, u - 0.3, u + 0.3, yon > 0 ? 0.85 : -3.5, yon > 0 ? 3.5 : -0.85, y - 0.3, y + 0.8); }
  if (c.lod < 2) { for (const d of [-0.3, 0.3]) bar(c, F.p(0.85, T, d), F.p(1.75, y, d), 0.035, sa); for (let i = 1; i < 6; i++) bar(c, F.p(0.85 + i * 0.15, T - (i * V) / 6, -0.3), F.p(0.85 + i * 0.15, T - (i * V) / 6, 0.3), 0.025, sa); }
}
/** Ahşap bank. */
const bank = (c: Ctx, x: number, z: number, a: number): void => { const f = Frame.at(x, z, Math.cos(a), Math.sin(a)), y = c.hAt(x, z), g = c.o.solid; if (c.lod < 2) { f.box(g, -0.9, 0.9, y + 0.4, y + 0.46, -0.22, 0.22, AHSAP, 'B'); f.box(g, -0.9, 0.9, y + 0.52, y + 0.9, -0.3, -0.24, AHSAP, 'B'); for (const e of [-0.7, 0.7]) f.box(g, e - 0.05, e + 0.05, y - 0.05, y + 0.8, -0.26, 0.18, col([52, 54, 58]), 'B'); } kati(c, f, -0.9, 0.9, -0.3, 0.22, y - 0.4, y + 0.9); };
/** Delikli beton korkuluk ("dantel" duvar), boyalı direkli; `bosluk`: çizgi boyunca giriş yerleri. */
function dantel(c: Ctx, p: P2[], direk: RGB[], bosluk: readonly (readonly [number, number])[] = []): void {
  const g = c.o.solid, s = siva([222, 218, 208]); let at = 0;
  for (let i = 0; i + 1 < p.length; i++) { const f = eksen(p[i]!, p[i + 1]!), n = Math.max(1, Math.round(f.len / 1.95)), w = f.len / n;
    for (let k = 0; k < n; k++) { const u = k * w, m = at + u + w / 2; if (bosluk.some(([a, b]) => m > a && m < b)) continue; const y = c.hAt(...xy(f, u + w / 2, 0)), d = siva(direk[(k + i) % direk.length]!); f.box(g, u, u + 0.2, y - 0.5, y + 0.98, -0.11, 0.11, d, 'B'); if (k === n - 1) f.box(g, u + w - 0.1, u + w + 0.1, y - 0.5, y + 0.98, -0.11, 0.11, d, 'B');
      f.box(g, u + 0.2, u + w, y - 0.5, y + 0.3, -0.06, 0.06, s, 'B'); f.box(g, u + 0.2, u + w, y + 0.78, y + 0.9, -0.07, 0.07, s, 'B'); if (c.lod < 2) for (let q = 0; q < 4; q++) { const e = u + 0.2 + ((w - 0.2) * (q + 0.5)) / 4, r = (w - 0.2) / 8; for (const k1 of [-1, 1]) bar(c, f.p(e - r * k1, y + 0.3, 0), f.p(e + r * k1, y + 0.78, 0), 0.03, s); }
      kati(c, f, u, u + w, -0.11, 0.11, y - 0.5, y + 0.95); }
    at += f.len; }
}
/** Belediyenin beyaz park levhası: iki ayak üstünde, üstü kavisli. */
function levha(c: Ctx, x: number, z: number, a: number, yazi: string[]): void {
  const f = Frame.at(x, z, Math.cos(a), Math.sin(a)), y = c.hAt(x, z), g = c.o.solid, b = board([246, 247, 248]); for (const u of [-0.6, 0.6]) f.box(g, u - 0.05, u + 0.05, y - 0.3, y + 1.1, -0.05, 0.05, col([150, 156, 162]), 'B'); f.box(g, -0.85, 0.85, y + 0.95, y + 2.5, -0.05, 0.05, b, 'B'); f.box(g, -0.55, 0.55, y + 2.5, y + 2.68, -0.05, 0.05, b, 'B');
  for (const s of [1, -1]) { const F = Frame.at(x, z, f.tx * s, f.tz * s); if (c.lod < 2) F.box(g, -0.24, 0.24, y + 2.06, y + 2.5, 0.05, 0.06, board([20, 62, 128]), 'B'); yazi.forEach((t, i) => yaz(c, F, t, 0, y + 1.78 - i * 0.3, 0.17, 1.5, 0.056, [20, 40, 80])); } kati(c, f, -0.85, 0.85, -0.1, 0.1, y - 0.3, y + 2.5);
}
/** Ahşap kamelya: altı direk, kiremit külah, içinde masa. */
function kamelya(c: Ctx, x: number, z: number, r = 1.7): void {
  const g = c.o.solid, y = c.hAt(x, z); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832, p: P2 = [x + Math.cos(a) * r, z + Math.sin(a) * r]; lathe(g, p[0], p[1], [[0.07, y - 0.2], [0.07, y + 2.35]], 6, AHSAP); c.solidRing(ring(p[0], p[1], 0.1, 4)); }
  lathe(g, x, z, [[r + 0.5, y + 2.3], [r * 0.55, y + 2.95], [0.05, y + 3.45]], 6, { layer: 'TILE', col: [132, 72, 54] }, { flat: true }); lathe(g, x, z, [[0.05, y + 2.6], [r + 0.45, y + 2.28]], 6, { layer: 'WOOD', col: [104, 70, 48] }, { flat: true }); masaTakim(c, x, z, 0.4, y, [150, 104, 70], [120, 80, 54], 'ahsap', 4);
}
/** Kumaş gölgelik: dört direk arasında gerili yeşil bez. */
function bez(c: Ctx, f: Frame, a: number, b: number, d0: number, d1: number, r: RGB): void {
  const g = c.o.solid, y = c.hAt(...xy(f, (a + b) / 2, (d0 + d1) / 2)) + 2.9, s: Surf = { layer: 'AWNING', col: r }, P = (u: number, d: number, h: number): V3 => f.p(u, y + h, d); const m: [number, number] = [(a + b) / 2, (d0 + d1) / 2], K: [number, number, number][] = [[a, d0, 0.3], [b, d0, 0], [b, d1, 0.3], [a, d1, 0]];
  for (let i = 0; i < 4; i++) { const p = K[i]!, q = K[(i + 1) % 4]!, A = P(...p), B = P(...q), M = P(m[0], m[1], -0.28); g.quad(A, B, M, M, s); g.quad(B, A, M, M, s); const w = xy(f, p[0], p[1]), y0 = c.hAt(...w); lathe(g, w[0], w[1], [[0.05, y0 - 0.2], [0.05, y + p[2] + 0.1]], 6, col([92, 96, 100])); c.solidRing(ring(w[0], w[1], 0.1, 4)); }
}
/** Dört ayaklı kırma çatılı açık sundurma. */
function sundurma(c: Ctx, f: Frame, W: number, D: number, h: number, cat: RGB, aydinlik = false): void {
  const Y = yuzler(f, W, D), g = c.o.solid, y = c.hAt(...xy(f, W / 2, -D / 2)); for (const u of [0.15, W / 2, W - 0.15]) for (const d of [-0.15, -D / 2, 0.15 - D]) { if (u === W / 2 && d === -D / 2) continue; const p = xy(f, u, d); lathe(g, p[0], p[1], [[0.08, c.hAt(...p) - 0.2], [0.08, y + h]], 6, AHSAP); c.solidRing(ring(p[0], p[1], 0.12, 4)); }
  for (const e of Y) e.box(g, 0, e.len, y + h - 0.16, y + h, -0.14, 0, AHSAP, 'B'); cati(c, Y, y + h, { egim: 0.36, sacak: 0.5, renk: cat, duvar: AHSAP, alin: [88, 58, 40] }); if (aydinlik) doseme(c, f, 0, W, -D, 0, 0.05, { layer: 'FLAT', col: [188, 180, 166] }, 4);
}
/** Küçük çay ocağı: haritadaki küçük çevrenin üstünde. */
function ocak(c: Ctx, nx: number, nz: number, duvar: RGB, cat: RGB, ad: string): { f: Frame; W: number; D: number } {
  const { f, W, D, bot } = govde(c, nx, nz), Y = yuzler(f, W, D), y = c.P.y0 + 0.12, w = siva(duvar), g = c.o.solid; duvarlar(c, Y, bot, y + 2.7, w); c.solidRing(Y.flatMap((e) => [e.ox, e.oz])); cati(c, Y, y + 2.7, { egim: 0.36, sacak: 0.9, renk: cat, duvar: w, alin: [96, 64, 46], baca: [[W * 0.75, D * 0.5]] });
  for (const e of Y) e.box(g, 0, e.len, bot, y + 0.5, 0, 0.04, TUGLA, 'B'); boyCam(c, f, W * 0.42, W - 0.35, y + 0.95, y + 2.15, 0.04, [104, 66, 46], 2, 'S_CAFE'); kapi(c, f, W * 0.2, y, [104, 66, 46], 1, 2.1); f.box(g, 0.2, W - 0.2, y + 2.24, y + 2.66, 0.02, 0.1, board([24, 84, 52]), 'B'); yaz(c, f, ad, W / 2, y + 2.35, 0.17, W - 0.6, 0.112, BEYAZ); return { f, W, D };
}
const masalar = (c: Ctx, L: readonly P2[], san: RGB[]): void => L.forEach(([x, z], i) => masaTakim(c, x, z, 0.3 + (i % 4) * 0.4, c.hAt(x, z), [226, 220, 206], san[i % san.length]!, 'plastik', 4));
const agaclar = (c: Ctx, L: readonly (readonly [number, number, number, number])[], tur: 'akcaagac' | 'ihlamur' | 'cam' | 'meyve' = 'akcaagac', kirec = false): void => L.forEach(([x, z, h, r]) => agac(c, tur, x, z, h, r, kirec));

/** Gökkuşağı Parkı: Dr. Muammer Kuralay boyunca siyah korkuluklu alçak taş duvar, çınarlar, oyun yeri, çeşme. */
function gokkusagi(c: Ctx): void {
  c.zeminKat([]); const f = eksen([-340, -643.6], [-319.8, -663.8]); // d dışarı, sokağa bakar
  bahceDuvari(c, [xy(f, 0, 0), xy(f, f.len, 0), xy(f, f.len, -12)], { h: 0.55, s: TUGLA, demir: SIYAH, dh: 0.68, bosluk: [[14.6, 17.6]] }); bahceDuvari(c, [xy(f, 0, -14), xy(f, 0, 0)], { h: 0.55, s: TUGLA, demir: SIYAH, dh: 0.68 });
  kule(c, -338.4, -655, 0.8); salincak(c, -331.6, -664.6, -0.78); tahterevalli(c, -343.6, -657.6, 0.9); kamelya(c, -324.8, -669.4); levha(c, ...xy(f, 18.6, -0.9), Math.atan2(f.tz, f.tx), ['GÖKKUŞAĞI', 'PARKI']);
  for (const [u, d] of [[5, -1.4], [11, -1.4], [22, -1.4], [25.6, -1.6]] as const) { const p = xy(f, u, d); bank(c, p[0], p[1], Math.atan2(f.tz, f.tx) + Math.PI); }
  { const k = Frame.at(...xy(f, 12.9, -0.9), f.tx, f.tz), p = xy(k, 0, 0), y = c.hAt(...p), g = c.o.solid, m: Surf = { layer: 'MARBLE', col: [214, 208, 196] }; k.box(g, -0.7, 0.7, y - 0.3, y + 1.9, -0.25, 0.15, m, 'B'); k.box(g, -0.55, 0.55, y + 0.85, y + 1.6, 0.15, 0.17, board([40, 120, 170]), 'B'); k.box(g, -0.6, 0.6, y - 0.1, y + 0.45, 0.15, 0.65, m, 'B'); k.box(g, -0.85, 0.85, y + 1.9, y + 2.05, -0.35, 0.3, col([150, 70, 52]), 'B'); kati(c, k, -0.7, 0.7, -0.25, 0.65, y - 0.3, y + 1.9); } // arıtma çeşmesi
  agaclar(c, [[-336.4, -648.6, 13, 4.8], [-329.8, -655, 14, 5], [-323.2, -661.8, 13, 4.8], [-346, -653, 12, 4.4], [-340.6, -660.6, 13, 4.6], [-334.6, -669, 12.5, 4.6], [-327.4, -674, 12, 4.4]]); for (const u of [1.5, 7, 20.4, 23.8, 27.4]) cali(c, ...xy(f, u, -0.9), 0.5, 0.8);
}
/** 85. Yıl Egemenlik Parkı: halka yolun ortasında kırmızı çatılı köşk, girişte masalı çay bahçesi, kırmızı çatılı sundurmalar, yeşil gölgelik, çam çitler. */
function yil85(c: Ctx): void {
  const red: RGB = [176, 50, 44]; ocak(c, 0.95, -0.3, [232, 224, 208], red, '85. YIL ÇAY BAHÇESİ');
  sundurma(c, Frame.at(KOSK.x - 3.9, KOSK.z + 3.9, 1, 0), 7.8, 7.8, 2.9, red, true); masalar(c, [[KOSK.x - 1.8, KOSK.z - 1.8], [KOSK.x + 1.8, KOSK.z - 1.8], [KOSK.x - 1.8, KOSK.z + 1.8], [KOSK.x + 1.8, KOSK.z + 1.8]], [[120, 80, 54]]);
  sundurma(c, Frame.at(-478, -850.4, 1, 0), 10, 9, 2.8, red); masalar(c, [[-475.4, -857], [-471, -857], [-475.4, -853], [-471, -853]], [KIRMIZI]);
  { const f = Frame.at(-454.6, -843.4, 1, 0); bez(c, f, 0, 8.4, -11.4, -0.4, [38, 110, 88]); masalar(c, [[-452.6, -846], [-448.6, -846.4], [-452.4, -850], [-448.4, -850.4], [-452.6, -853.6]], [[44, 46, 50]]); }
  masalar(c, [[-462.4, -848], [-462.2, -852.4], [-466, -851]], [[44, 46, 50], KIRMIZI]);
  for (let i = 0; i < 9; i++) for (const [x0, yon] of [[-459.8, -1], [-454.2, 1]] as const) { const x = x0 + yon * i * 1.5, z = -828.6 - (x + 457) * 0.33 * 1.0; if (c.onRoad(x, z)) continue; if (i % 3 === 1) mazi(c, x, z - 0.4, 2.4, 0.8); else topCali(c, x, z - 0.4, 0.55); }
  kule(c, -479.6, -873.4, 0.35); salincak(c, -474.4, -881.6, 0.5); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832 + 0.4, r = KOSK.dis + 0.7; if (Math.abs(Math.sin(a) - 1) < 0.1) continue; bank(c, KOSK.x + Math.cos(a) * r, KOSK.z + Math.sin(a) * r, a + Math.PI / 2); }
  levha(c, -453.4, -830.6, -0.32, ['85. YIL', 'EGEMENLİK', 'PARKI']);
}
/** Avcılar Parkı: İstiklal boyunca kırmızı direkli dantel duvar, yaşlı çınarların altında Avcılar Kulübü'nün çay bahçesi. */
function avcilarParki(c: Ctx): void {
  dantel(c, [[-721.6, -1136.6], [-754.4, -1171]], [[168, 52, 46]], [[13.6, 17.4]]); dantel(c, [[-706, -1144.6], [-721.6, -1136.6]], [[168, 52, 46]]);
  ocak(c, -0.72, 0.69, [214, 196, 160], KIREMIT, 'AVCILAR KULÜBÜ'); masalar(c, [[-730, -1157], [-725.4, -1160.6], [-720.6, -1158.4], [-717, -1162.4], [-724.6, -1166], [-719.6, -1168], [-713.4, -1164.4], [-731.6, -1162.4]], [[38, 104, 62], [236, 236, 230]]);
  kule(c, -740.6, -1166, 0.7); salincak(c, -735.4, -1172, 0.42); tahterevalli(c, -745.6, -1170.4, 0.5); levha(c, -729.8, -1149.4, 0.81, ['AVCILAR', 'PARKI']); for (const [x, z, a] of [[-737.4, -1156.6, 0.81], [-742.6, -1162, 0.81], [-706, -1148.4, -0.47]] as const) bank(c, x, z, a + Math.PI);
  agaclar(c, [[-736, -1160.6, 15, 5.4], [-747.6, -1172.6, 14, 5], [-728, -1170.4, 15, 5.2], [-709.4, -1153.6, 15, 5.4], [-708, -1158.6, 14, 5], [-726.4, -1146, 14, 5], [-740, -1176, 13, 4.6], [-703.6, -1152, 13, 4.6]], 'akcaagac', true);
}
/** Üç Taş Parkı: 206 ve 207. sokakların arasındaki üçgende oyun yeri; erik ağaçları, alçak bordür, banklar. */
function ucTas(c: Ctx): void {
  c.zeminKat([]); kule(c, 187.6, 772.4, 2.2); kopruluTakim(c, 189.6, 766.4, 0.9, 0.8); salincak(c, 194.6, 774.6, 0.87, KIRMIZI); tahterevalli(c, 185.8, 777.4, 0.05); levha(c, 203.4, 778.6, 0, ['ÜÇ TAŞ', 'PARKI']);
  bahceDuvari(c, [[207, 780], [189.4, 758.8]], { h: 0.16, s: siva([190, 186, 178]), bosluk: [[9, 12]] }); for (const [x, z, a] of [[182.6, 764.6, 1.57], [182.6, 769.6, 1.57], [191.6, 778.6, Math.PI], [197, 778.6, Math.PI]] as const) bank(c, x, z, a + (a > 3 ? 0 : Math.PI));
  agaclar(c, [[183.4, 775, 7, 2.6], [199.6, 777.4, 7.5, 2.8], [184, 761.8, 6.5, 2.4], [192.4, 763.6, 7, 2.6]], 'meyve'); agac(c, 'ihlamur', 201.6, 778.8, 8.5, 3);
}
/** Soner Dedeoğlu Parkı: sarı-kırmızı direkli dantel duvar, çınarların altı toprak; köşede belediyenin levhası. */
function dedeoglu(c: Ctx): void {
  c.zeminKat([]); dantel(c, [[22.8, 974.6], [28.2, 946], [59, 947.6]], [[214, 150, 62], [170, 58, 48], [214, 150, 62]], [[22, 25.4], [44, 47]]); dantel(c, [[52.8, 985.8], [41, 986]], [[170, 58, 48], [214, 150, 62]], [[4.6, 8.4]]);
  levha(c, 33, 949, -0.35, ['SONER', 'DEDEOĞLU', 'PARKI']); kule(c, 50.6, 955.4, 0.2); salincak(c, 51.6, 963.4, 0.05); tahterevalli(c, 43.4, 953, 0.6); kamelya(c, 34.6, 966.6); kopruluTakim(c, 47.8, 976.6, 1.5, 0.8);
  for (const [x, z, a] of [[36.6, 954.6, 0.6], [42, 961.6, 0.95], [48.6, 969.4, 1.5], [30, 956.6, 1.75], [43.6, 979, 1.57]] as const) bank(c, x, z, a + Math.PI);
  agaclar(c, [[32.6, 953.4, 14, 5], [40.6, 949.8, 14, 5], [55.4, 949.4, 13, 4.8], [30, 968.8, 14, 5.2], [39.6, 971, 14, 5], [54.6, 967.6, 13, 4.8], [49.8, 981.4, 12, 4.4], [43.4, 983, 12, 4.2], [45, 964.4, 13, 4.6]]);
}
/** Çitlembik Parkı: alçak sarı tuğla duvarda siyah korkuluk, oyun yeri, ahşap salıncaklı kamelya, parke yol, pembe basket sahası. */
function citlembik(c: Ctx): void {
  c.zeminKat([]); const g = c.o.solid, f = eksen([-171, 1114.8], [-129, 1123]), sari: Surf = { layer: 'BRICK', col: [206, 186, 140] };
  bahceDuvari(c, [xy(f, 0, 0), xy(f, f.len, 0)], { h: 0.5, s: sari, demir: SIYAH, dh: 0.62, bosluk: [[20, 24.4]] }); bahceDuvari(c, [[-128.8, 1121.6], [-127.8, 1100]], { h: 0.5, s: sari, demir: SIYAH, dh: 0.62 }); bahceDuvari(c, [[-170.2, 1097.4], [-171.2, 1113.4]], { h: 0.5, s: sari, demir: SIYAH, dh: 0.62, bosluk: [[6, 9]] });
  kule(c, -163.4, 1104.6, 0.3); salincak(c, -165.4, 1111, 0.15); tahterevalli(c, -156, 1102.4, 0.5); kamelya(c, -156.4, 1110.4, 1.6); levha(c, ...xy(f, 18, -1), Math.atan2(f.tz, f.tx), ['ÇİTLEMBİK', 'PARKI']);
  { const s = Frame.edge(-146, 1100, -130.6, 1100.6), ln: Surf = { layer: 'WHITE', col: [240, 238, 232] }, q = (a: number, b: number, d0: number, d1: number): void => doseme(c, s, a, b, d0, d1, 0.04, ln, 4), L = s.len, B = 13; for (const u of [0.3, L - 0.4]) q(u, u + 0.08, 0.3, B); for (const d of [0.3, B - 0.08]) q(0.3, L - 0.3, d, d + 0.08); q(L / 2 - 0.04, L / 2 + 0.04, 0.3, B); for (const u of [0.3, L - 4.9]) for (const d of [B / 2 - 2, B / 2 + 2]) q(u, u + 4.6, d, d + 0.08); for (const u of [4.9, L - 4.9]) q(u, u + 0.08, B / 2 - 2, B / 2 + 2);
    for (const [u, yon] of [[0.2, 1], [L - 0.2, -1]] as const) { const p = xy(s, u, B / 2), y = c.hAt(...p), m = col([150, 156, 162]); lathe(g, p[0], p[1], [[0.09, y - 0.3], [0.08, y + 3]], 7, m); c.solidRing(ring(p[0], p[1], 0.15, 5)); bar(c, s.p(u, y + 2.95, B / 2), s.p(u + yon * 1.1, y + 3.15, B / 2), 0.05, m); const k = Frame.at(...xy(s, u + yon * 1.15, B / 2), s.tz * -yon, s.tx * yon); k.box(g, -0.9, 0.9, y + 2.8, y + 3.85, -0.03, 0.03, board([244, 244, 242]), 'B'); k.box(g, -0.3, 0.3, y + 2.95, y + 3.35, 0.03, 0.035, board(KIRMIZI), 'B'); const h = xy(s, u + yon * 1.45, B / 2); if (c.lod < 2) for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832, b = ((i + 1) / 10) * 6.2832; bar(c, [h[0] + Math.cos(a) * 0.23, y + 2.95, h[1] + Math.sin(a) * 0.23], [h[0] + Math.cos(b) * 0.23, y + 2.95, h[1] + Math.sin(b) * 0.23], 0.015, col([230, 96, 36])); } } }
  for (const [x, z, a] of [[-152.2, 1106, 1.57], [-152.6, 1101, 1.57], [-168.6, 1108, -1.57], [-160, 1099, 0]] as const) bank(c, x, z, a);
  agaclar(c, [[-160.6, 1114.2, 7, 2.6], [-147.6, 1118.2, 7.5, 2.6], [-153.6, 1099.4, 7, 2.5]], 'meyve'); agaclar(c, [[-168, 1100.4, 12, 4.6], [-167, 1112.8, 11, 4], [-132.4, 1118.4, 12, 4.4], [-140, 1117.6, 11, 4.2], [-136.6, 1097.6, 12, 4.4]]);
}
/** Küçük mahalle parkı: siyah korkuluk, oyun yeri, banklar, çınarlar. `f`: caddeye bakan kenar, soldan sağa. */
const mahalleParki = (a: P2, b: P2, derin: number, ad: string[]) => (c: Ctx): void => {
  c.zeminKat([]); const f = eksen(a, b), L = f.len, yon = Math.atan2(f.tz, f.tx); bahceDuvari(c, [xy(f, 0, -derin), xy(f, 0, 0), xy(f, L, 0), xy(f, L, -derin)], { h: 0.4, s: TUGLA, demir: SIYAH, dh: 0.66, bosluk: [[derin + L * 0.42, derin + L * 0.42 + 3]] });
  kule(c, ...xy(f, L * 0.28, -derin * 0.5), yon); salincak(c, ...xy(f, L * 0.74, -derin * 0.68), yon); tahterevalli(c, ...xy(f, L * 0.72, -derin * 0.3), yon + 0.5); levha(c, ...xy(f, L * 0.42 + 4.2, -0.8), yon, ad);
  for (const u of [0.14, 0.86]) { const p = xy(f, L * u, -1.3); bank(c, p[0], p[1], yon + Math.PI); } agaclar(c, [[...xy(f, 1.8, -derin + 2), 11, 4], [...xy(f, L - 1.8, -derin + 2), 12, 4.2], [...xy(f, L * 0.5, -derin + 1.6), 11, 4], [...xy(f, L - 1.6, -2.6), 10, 3.6]]);
};
export const PARKLAR: Record<string, (c: Ctx) => void> = { e258: mahalleParki([-33.6, 687], [-33.6, 663], 15, ['YAKARTOP', 'PARKI']), e259: mahalleParki([-304.7, 957], [-305, 938], 12, ['ÖZNUR', 'KAHRAMAN', 'PARKI']), e250: gokkusagi, e251: yil85, e252: avcilarParki, e253: ucTas, e254: dedeoglu, e255: citlembik };
