// İnönü bloğunun Kasaplar Sokak yüzü: BTM Alışveriş Merkezi (Eylül 2023 kareleri): lacivert saç alın, kabartma harfler, kiracı levhaları şeridi, antrasit çerçeveli cam kat; altında iki eczane, giriş, manav, Koz Et.
import { Frame, type Surf } from './geo';
import { board, edgesOf, xz, type Ctx } from './landmarks';
import { inonuBlok } from './landmarks2';
import { dukkanCiz, tabelaCiz, type KDukkan } from './kayit';
import { siva } from './evler';
import { col } from './kit';
import { MODE } from './layers';
import { Rng, type RGB } from './rng';
import { FONT, putText } from './text';

const KR: RGB = [206, 34, 40], BZ: RGB = [246, 245, 240], eczane = (ad: string): KDukkan => ({ pay: 3, ad: `${ad} Eczanesi`, tur: 'eczane', tabela: [{ tip: 'bant', yazi: ['ECZANE', ad.toLocaleUpperCase('tr-TR')], zemin: BZ, harf: KR, harf2: [30, 30, 32], h: 1.05, uc: { renk: KR, en: 0.18 } }], bayrak: { yazi: 'E', zemin: KR, harf: BZ, sekil: 'eczane', yer: 0.02 }, vitrin: 'cam', dograma: [240, 240, 238], ayak: { renk: KR, en: 0.45, yazi: ['ECZANE'], harf: BZ } });
const SIRA: KDukkan[] = [eczane('Mine'), eczane('Şifa'), { pay: 2, tur: 'pasaj', tabela: [] }, { pay: 4, tur: 'manav', tabela: [], tente: { renk: [150, 40, 52], d: 1.7, tip: 'egik', harf: [240, 210, 90] }, vitrin: 'acik', onu: [['kasa', 3], ['dolap', 2], ['sebze', 3]] }, { pay: 3.4, ad: 'Koz Et Market', tur: 'kasap', tabela: [{ tip: 'bant', yazi: ['KOZ ET MARKET'], zemin: [74, 65, 56], harf: [226, 60, 44], h: 1.05 }], vitrin: 'cam', dograma: [40, 40, 44], onu: [['dolap', 1]] }];

export function btm(c: Ctx): void {
  inonuBlok(c); const { P, o, lod } = c, g = o.solid, E = edgesOf(P); let ki = 0, v = -9; E.forEach((e, i) => { const q = -e.tz * -0.2 + e.tx * 1; if (q * Math.min(e.len, 20) > v) { v = q * Math.min(e.len, 20); ki = i; } });
  const f = E[ki]!, L = f.len, ga = P.ground[ki]!, gb = P.ground[(ki + 1) % P.n]!, y = Math.min(ga, gb), yk = Math.max(ga, gb) + 3.35, D = 1.2, F = Frame.at(f.ox - f.tz * D, f.oz + f.tx * D, f.tx, f.tz), lac: RGB = [34, 62, 142], gri: Surf = { layer: 'PANEL', col: [226, 224, 216] };
  c.solidRing(xz(f.p(0, 0, 0), f.p(0, 0, 0.12), f.p(L, 0, 0.12), f.p(L, 0, 0))); f.rect(g, 0, L, y - 0.6, yk, 0, siva([226, 222, 212]));
  let u = 0; const T = SIRA.reduce((s, d) => s + d.pay, 0), r = new Rng(862); for (const d of SIRA) { const e = u + (d.pay / T) * L, yb = Math.max(ga + (gb - ga) * (u / L), ga + (gb - ga) * (e / L)) + 0.03; dukkanCiz(c, f, u + 0.05, e - 0.05, yb, yk + 0.02, d, siva([226, 222, 212]), r, false); u = e; }
  // alın: beyaz delikli şerit (giriş üstü), lacivert düşey saç, kiracı levhaları, cam kat
  f.box(g, -0.05, L + 0.05, yk, yk + 0.55, 0, D - 0.1, { layer: 'PERF', col: [222, 222, 218] }, ''); f.box(g, 0, L * 0.04, yk + 0.5, yk + 3.4, 0, D, gri, ''); f.box(g, L * 0.96, L, yk + 0.5, yk + 3.4, 0, D, gri, ''); F.rect(g, L * 0.04, L * 0.96, yk + 0.5, yk + 3.4, 0, board(lac)); if (lod < 2) for (let x = L * 0.04; x < L * 0.96; x += 0.62) F.box(g, x, x + 0.03, yk + 0.5, yk + 3.4, 0, 0.03, col([26, 48, 116]), 'tu');
  f.box(g, 0, L, yk + 3.4, yk + 4.15, 0, D + 0.03, gri, ''); if (lod < 2) { const n = 25, s = (L - 0.6) / n; for (let i = 0; i < n; i++) F.box(g, 0.3 + i * s + 0.05, 0.3 + (i + 1) * s - 0.05, yk + 3.48, yk + 4.02, 0.03, 0.07, board([244, 243, 238]), 'lr'); const AD: [number, string, RGB][] = [[0, 'ÇEVİKLER', KR], [2, 'OFLAZ', [30, 30, 34]], [7, 'AKTAŞ', KR], [8, 'KARDELEN', [60, 60, 70]], [10, 'EZEL', [30, 30, 34]]]; for (const [i, t, z] of AD) putText(o.text, F, t, 0.3 + (i + 0.5) * s, yk + 3.63, 0.22, s - 0.2, 0.09, { font: FONT.kalin, col: z }); }
  const y3 = yk + 4.15, ck = [62, 67, 74] as RGB; f.box(g, 0, L, y3, y3 + 0.12, 0, D, col(ck), ''); const nk = Math.round(L / 3); for (let i = 0; i < nk; i++) f.pic(g, (i * L) / nk + 0.08, ((i + 1) * L) / nk - 0.08, y3 + 0.12, y3 + 2.5, D - 0.12, { layer: 'WIN_ANTH', mode: MODE.SUB, variant: i & 3, lit: 0.3 + (i % 5) * 0.1 }); for (let i = 0; i <= nk; i++) f.box(g, (i * L) / nk - 0.08, (i * L) / nk + 0.08, y3, y3 + 2.55, 0, D - 0.04, col(ck), 'u'); f.box(g, -0.3, L + 0.3, y3 + 2.5, y3 + 3, -0.8, D + 0.25, col(ck), 'B');
  if (lod === 2) return; const m = L * 0.5; for (const [d, k] of [[0.05, [16, 28, 70]], [0.1, BZ]] as const) { putText(o.text, F, 'BTM', m + (d < 0.08 ? 0.04 : 0), yk + 2.12 - (d < 0.08 ? 0.04 : 0), 1, 6, d, { font: FONT.kalin, col: k as RGB, lit: 0.01, track: 0.35 }); putText(o.text, F, 'ALIŞVERİŞ  MERKEZİ', m + (d < 0.08 ? 0.03 : 0), yk + 0.95 - (d < 0.08 ? 0.03 : 0), 0.72, 13, d, { font: FONT.kalin, col: k as RGB, lit: 0.01, track: 0.1 }); }
  for (const s of [-1, 1]) tabelaCiz(c, F, m + s * 5.2 - 0.75, m + s * 5.2 + 0.75, yk + 1.75, 1.5, 0.02, { tip: 'harf', isaret: { sekil: 'daire', renk: BZ, harf: lac, yer: 'orta', yazi: '1870' } });
}
