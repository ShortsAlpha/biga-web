// Zincir mağaza, banka ve benzinlik kimlikleri: renk, tabela düzeni, yazı karakteri ve elle çizilmiş sade amblem.
// Hepsi düz geometri: doku, malzeme ve açılış işi eklemez. Marka dosyası kullanılmaz. Listede olmayan ad nötr tabela alır.
import type { Frame, Geo, Out, Surf } from './geo';
import { MODE } from './layers';
import { hex, type RGB } from './rng';
import { FONT, measure, putText, type FontId } from './text';

const { kalin, duz, serif, elyazi } = FONT;
/** Amblem kalemi: birim kare (-1..1), y yukarı; her çağrı bir öncekinin önüne çizer. */
export class Pen {
  private n = 0;
  constructor(private readonly g: Geo, private readonly f: Frame, private readonly u: number, private readonly y: number, private readonly r: number, private readonly d: number, readonly fg: RGB, readonly bg: RGB, private readonly seg: number) {}
  /** Dışbükey çokgen, saat yönünün tersine [x, y, x, y, ...]. */
  poly(c: RGB, q: readonly number[]): void {
    const s: Surf = { layer: 'WHITE', mode: MODE.SIGN, col: c, lit: 0.01 }, d = this.d + this.n++ * 0.006, k = q.length / 2, P = (i: number) => this.f.p(this.u + q[i * 2]! * this.r, this.y + q[i * 2 + 1]! * this.r, d);
    for (let i = 1; i + 1 < k; i += 2) this.g.quad(P(0), P(i), P(i + 1), P(Math.min(i + 2, k - 1)), s);
  }
  oval(c: RGB, x: number, y: number, a: number, b = a, rot = 0): void { const q: number[] = [], C = Math.cos(rot), S = Math.sin(rot); for (let i = 0; i < this.seg; i++) { const t = (i / this.seg) * Math.PI * 2, X = Math.cos(t) * a, Y = Math.sin(t) * b; q.push(x + X * C - Y * S, y + X * S + Y * C); } this.poly(c, q); }
  box(c: RGB, x0: number, y0: number, x1: number, y1: number): void { this.poly(c, [x0, y0, x1, y0, x1, y1, x0, y1]); }
  /** Kalın çizgi. */
  line(c: RGB, x0: number, y0: number, x1: number, y1: number, w: number): void { const l = Math.hypot(x1 - x0, y1 - y0) || 1, a = (-(y1 - y0) / l) * w / 2, b = ((x1 - x0) / l) * w / 2; this.poly(c, [x0 - a, y0 - b, x1 - a, y1 - b, x1 + a, y1 + b, x0 + a, y0 + b]); }
}
type Badge = (p: Pen) => void;
const W: RGB = [252, 252, 250], h = hex;
const wheat = (c: RGB): Badge => (p) => { p.line(c, 0, -0.95, 0, 0.7, 0.1); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) p.oval(c, s * 0.3, -0.35 + i * 0.32, 0.32, 0.13, s * 0.85); p.oval(c, 0, 0.82, 0.13, 0.26); };
const star = (p: Pen, c: RGB, x: number, y: number, r: number): void => { for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + (i * Math.PI * 2) / 5, k = r * 0.4; p.poly(c, [x + Math.cos(a - 0.63) * k, y + Math.sin(a - 0.63) * k, x + Math.cos(a) * r, y + Math.sin(a) * r, x + Math.cos(a + 0.63) * k, y + Math.sin(a + 0.63) * k, x, y]); } };
const wheel = (p: Pen, c: RGB, back: RGB): void => { for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4; p.line(c, -Math.cos(a), -Math.sin(a), Math.cos(a), Math.sin(a), 0.14); } p.oval(c, 0, 0, 0.72); p.oval(back, 0, 0, 0.52); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4; p.line(c, -0.55 * Math.cos(a), -0.55 * Math.sin(a), 0.55 * Math.cos(a), 0.55 * Math.sin(a), 0.12); } p.oval(c, 0, 0, 0.2); };
/** Deniz tarağı: altta dar taban, üstte yelpaze; kırmızı kenar, sarı iç, kırmızı oluklar. */
const pecten: Badge = (p) => {
  const R = h('#dd1d21'), Y = h('#fbce07'), fan = (k: number, c: RGB) => { const q: number[] = [-0.34 * k, -0.86 * k, 0.34 * k, -0.86 * k, 0.4 * k, -0.62 * k]; for (let i = 0; i <= 12; i++) { const a = -0.28 + (i / 12) * (Math.PI + 0.56); q.push(Math.cos(a) * 0.98 * k, Math.sin(a) * 0.92 * k - 0.02); } q.push(-0.4 * k, -0.62 * k); p.poly(c, q); };
  fan(1, R); fan(0.86, Y); for (let i = -3; i <= 3; i++) { const a = Math.PI / 2 - i * 0.4; p.line(R, i * 0.045, -0.6, Math.cos(a) * 0.82, Math.sin(a) * 0.78, 0.055); }
};
export interface Brand {
  re: RegExp; not?: RegExp; name: string;
  v: readonly [string, string][];              // renk çeşitleri: zemin, yazı; ilki asıl
  font?: FontId; wide?: number; slant?: number; bold?: boolean; track?: number; k?: number; // k: yazı boyu çarpanı
  stripe?: [string, number, 'alt' | 'ust'];    // renk, tabela boyuna oranı
  badge?: Badge;
}
export const BRANDS: readonly Brand[] = [
  // Marketler
  { re: /a ?101/, name: 'A101', v: [['#00a8c0', '#ffffff']], wide: 1.18, bold: true, k: 1.2, stripe: ['#e2001a', 0.1, 'alt'] },
  { re: /(^|\s)bim(\s|$)/, name: 'BİM', v: [['#e2001a', '#ffffff']], wide: 1.25, bold: true, k: 1.3, stripe: ['#1b3f94', 0.1, 'alt'] },
  { re: /^[şs]ok(\s|$)/, name: 'ŞOK', v: [['#ffd400', '#e2001a']], wide: 1.12, slant: 0.18, bold: true, k: 1.3, stripe: ['#e2001a', 0.09, 'alt'] },
  { re: /migros/, name: 'MİGROS', v: [['#ff7a00', '#ffffff'], ['#3d4043', '#ff7a00'], ['#ffffff', '#ff7a00']], bold: true, k: 1.1, badge: (p) => { p.oval(p.fg, 0, 0, 0.96); for (const s of [-1, 1]) { p.line(p.bg, s * 0.52, -0.5, s * 0.52, 0.42, 0.24); p.line(p.bg, s * 0.5, 0.42, 0, -0.16, 0.24); } } },
  { re: /carrefour ?(sa)?/, name: 'Carrefour SA', v: [['#ffffff', '#0e5aa7'], ['#0e7a4b', '#ffffff']], k: 0.95, badge: (p) => { p.poly(h('#e2001a'), [-1, 0, -0.1, -0.85, -0.42, 0, -0.1, 0.85]); p.poly(h('#0e5aa7'), [1, 0, 0.1, 0.85, 0.42, 0, 0.1, -0.85]); } },
  { re: /tar[ıi]m kredi( kooperatif( market)?)?/, name: 'TARIM KREDİ', v: [['#0b7a3b', '#ffffff']], badge: (p) => { p.oval(W, 0, 0, 0.98); wheat(h('#0b7a3b'))(p); } },
  // Bankalar
  { re: /ziraat bank(as[ıi])?/, name: 'Ziraat Bankası', v: [['#d4111b', '#ffffff'], ['#ffffff', '#d4111b']], badge: (p) => wheat(p.fg)(p) },
  { re: /halkbank/, name: 'HALKBANK', v: [['#0072bc', '#ffffff']], font: serif, badge: (p) => peaks(p) },
  { re: /garanti( bbva)?/, name: 'Garanti BBVA', v: [['#ffffff', '#0a7a55'], ['#072146', '#ffffff']], badge: (p) => { for (const [x, y] of [[-0.42, 0.36], [0.42, 0.36], [0, -0.32]] as const) p.oval(h('#0a9a5a'), x, y, 0.46); p.line(h('#0a9a5a'), 0, -0.3, 0.34, -0.98, 0.16); } },
  { re: /akbank/, name: 'AKBANK', v: [['#dc0005', '#ffffff']], bold: true, wide: 1.12, k: 1.05 },
  { re: /yap[ıi] kredi/, name: 'YapıKredi', v: [['#0a2f73', '#ffffff']], badge: (p) => { p.box(p.fg, -0.86, -0.86, 0.86, 0.86); p.line(p.bg, -0.5, 0.55, 0, -0.05, 0.26); p.line(p.bg, 0.5, 0.55, -0.12, -0.62, 0.26); } },
  { re: /(t[üu]rkiye )?i[şs] ?bank(as[ıi])?/, name: 'İŞ BANKASI', v: [['#1b3f94', '#ffffff']], badge: (p) => { p.oval(p.fg, 0, 0, 0.96); p.box(p.bg, -0.42, -0.6, -0.16, 0.28); p.oval(p.bg, -0.29, 0.52, 0.16); p.line(p.bg, 0.5, 0.3, 0.12, 0.08, 0.22); p.line(p.bg, 0.12, 0.08, 0.5, -0.22, 0.22); p.line(p.bg, 0.5, -0.22, 0.1, -0.5, 0.22); } },
  { re: /vak[ıi]f ?bank/, name: 'VakıfBank', v: [['#fdb913', '#1a1a1a']], bold: true, badge: (p) => { p.poly(p.fg, [-0.95, 0.75, -0.3, -0.85, 0.05, -0.85, -0.5, 0.75]); p.poly(p.fg, [0.95, 0.75, 0.5, 0.75, 0.1, -0.3, 0.3, -0.85]); } },
  { re: /deniz ?bank/, name: 'DenizBank', v: [['#0079c1', '#ffffff']], badge: (p) => wheel(p, p.fg, p.bg) },
  { re: /qnb|finansbank/, name: 'QNB', v: [['#870052', '#ffffff']], bold: true, wide: 1.1, k: 1.15, badge: (p) => { for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4; p.line(p.fg, -0.92 * Math.cos(a), -0.92 * Math.sin(a), 0.92 * Math.cos(a), 0.92 * Math.sin(a), 0.2); } p.oval(p.bg, 0, 0, 0.26); } },
  { re: /(^|\s)teb(\s|$)/, name: 'TEB', v: [['#ffffff', '#00915a'], ['#00915a', '#ffffff']], bold: true, k: 1.15, badge: (p) => { p.box(h('#00915a'), -0.92, -0.92, 0.92, 0.92); star(p, W, -0.5, -0.42, 0.2); star(p, W, -0.12, -0.08, 0.26); star(p, W, 0.26, 0.24, 0.32); star(p, W, 0.6, 0.6, 0.24); } },
  { re: /kuveyt( t[üu]rk)?/, name: 'KUVEYT TÜRK', v: [['#ffffff', '#00694b'], ['#00694b', '#e6c26a']], badge: (p) => { const c = p.fg; p.line(c, 0, -0.95, 0, 0.2, 0.16); for (const a of [0.15, 0.75, 1.57, 2.39, 2.99]) p.oval(c, Math.cos(a) * 0.45, 0.2 + Math.sin(a) * 0.42, 0.48, 0.13, a); } },
  { re: /[şs]ekerbank/, name: 'ŞEKERBANK', v: [['#009640', '#ffffff']], badge: (p) => { for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; p.oval(i % 2 ? h('#f7a600') : p.fg, Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.42, 0.22, a); } } },
  { re: /albaraka/, name: 'albaraka', v: [['#e2001a', '#ffffff']] }, { re: /t[üu]rkiye finans/, name: 'TÜRKİYE FİNANS', v: [['#0097a9', '#ffffff']] }, { re: /(^|\s)ing(\s|$)/, name: 'ING', v: [['#ff6200', '#ffffff']], bold: true },
  { re: /(^|\s)ptt/, name: 'PTT', v: [['#ffd400', '#0b3b8c']], bold: true, slant: 0.2, k: 1.25, badge: (p) => { for (let i = 0; i < 3; i++) p.poly(p.fg, [-0.95 + i * 0.3, 0.5 - i * 0.5, 0.35 + i * 0.1, 0.5 - i * 0.5, 0.95 - i * 0.18, 0.86 - i * 0.5, -0.75 + i * 0.3, 0.86 - i * 0.5]); } },
  // Telefon
  { re: /vodafone/, name: 'vodafone', v: [['#e60000', '#ffffff'], ['#1b1b1d', '#ffffff']], badge: (p) => { const r = h('#e60000'); p.oval(W, 0, 0, 0.98); p.oval(r, 0, -0.12, 0.52); p.poly(r, [-0.5, 0.02, -0.2, -0.1, 0.42, 0.74, 0.2, 0.76, -0.24, 0.48]); } },
  { re: /turkcell/, name: 'TURKCELL', v: [['#ffc900', '#0b3b7a'], ['#1f62b8', '#ffc900'], ['#ffffff', '#0b3b7a']], bold: true, badge: (p) => { const b = h('#0b3b7a'), y = h('#ffc900'), on = p.bg[2] < 90 ? b : y, ink = on === y ? b : W; p.line(on, -0.3, 0.2, -0.62, 0.86, 0.12); p.line(on, 0.3, 0.2, 0.62, 0.86, 0.12); p.oval(on, -0.64, 0.84, 0.17); p.oval(on, 0.64, 0.84, 0.17); p.oval(on, 0, -0.22, 0.86, 0.68); p.oval(ink, -0.3, -0.12, 0.13, 0.2); p.oval(ink, 0.3, -0.12, 0.13, 0.2); } },
  { re: /t[üu]rk telekom/, name: 'Türk Telekom', v: [['#00a0df', '#ffffff'], ['#1f62b8', '#ffffff'], ['#ffffff', '#0b2f6b']], badge: (p) => { const n = h('#0b2f6b'), t = p.bg[0] > 200 ? h('#00b5e2') : W; p.oval(t, -0.28, 0, 0.7, 0.92, 0.35); p.oval(n, 0.38, 0, 0.56, 0.9, 0.35); p.line(W, 0.2, -0.45, 0.58, 0.5, 0.16); } },
  { re: /teknosa/, name: 'teknosa', v: [['#f47b20', '#ffffff']], bold: true }, { re: /samsung/, name: 'SAMSUNG', v: [['#1428a0', '#ffffff'], ['#1b1b1d', '#ffffff']], wide: 1.15, track: 0.03 },
  // Beyaz eşya
  { re: /ar[çc]elik/, name: 'arçelik', v: [['#d4111b', '#ffffff'], ['#1b1b1d', '#e2001a']], bold: true, k: 1.15 }, { re: /(^|\s|-)beko/, name: 'beko', v: [['#0b4ea2', '#ffffff'], ['#2e3235', '#2f8ae0'], ['#ffffff', '#0b4ea2']], bold: true, wide: 1.08, k: 1.2 },
  { re: /vestel/, name: 'VESTEL', v: [['#e2001a', '#ffffff'], ['#2e3235', '#e2001a']], bold: true, wide: 1.2, track: 0.02 }, { re: /siemens/, name: 'SIEMENS', v: [['#ffffff', '#009999']], bold: true, track: 0.02 },
  { re: /bosch/, name: 'BOSCH', v: [['#ffffff', '#d50f25']], bold: true, wide: 1.12, badge: (p) => { const g = h('#8b9197'); p.oval(g, 0, 0, 0.92); p.oval(W, 0, 0, 0.74); p.box(g, -0.46, -0.44, -0.24, 0.44); p.box(g, 0.24, -0.44, 0.46, 0.44); p.box(g, -0.3, -0.1, 0.3, 0.1); } },
  { re: /profilo/, name: 'PROFİLO', v: [['#d4111b', '#ffffff'], ['#ffffff', '#1f62b8']], bold: true }, { re: /regal/, name: 'REGAL', v: [['#d4111b', '#ffffff']], bold: true }, { re: /altus/, name: 'ALTUS', v: [['#17407a', '#ffffff']], bold: true, slant: 0.12 },
  // Mobilya, giyim
  { re: /bellona/, name: 'BELLONA', v: [['#b5121b', '#ffffff'], ['#ffffff', '#b5121b']], track: 0.1, k: 0.95 }, { re: /istikbal/, name: 'istikbal', v: [['#1b3f94', '#ffffff'], ['#ffffff', '#1b3f94']], bold: true, k: 1.1 }, { re: /do[ğg]ta[şs]/, not: /lokal/, name: 'DOĞTAŞ', v: [['#1a1a1a', '#ffffff'], ['#ffffff', '#1a1a1a']], track: 0.12, k: 0.9 },
  { re: /enza home/, name: 'ENZA HOME', v: [['#1f1f21', '#ffffff']], font: serif, track: 0.08, k: 0.92 }, { re: /yata[şs]/, name: 'YATAŞ BEDDING', v: [['#1f2a44', '#ffffff']], track: 0.06 }, { re: /^kelebek/, name: 'Kelebek', v: [['#2e3235', '#ffffff']], k: 1.05 }, { re: /english home/, name: 'ENGLISH HOME', v: [['#1f3a5f', '#ffffff']], font: serif }, { re: /madame coco/, name: 'MADAME COCO', v: [['#ffffff', '#1a1a1a']], font: serif },
  { re: /lc wa[iı]k[iı]k[iı]/, name: 'LC WAIKIKI', v: [['#0a5cab', '#ffffff'], ['#ffffff', '#0a5cab']], bold: true }, { re: /defacto/, name: 'DeFacto', v: [['#111111', '#ffffff'], ['#ffffff', '#111111']], bold: true, k: 1.1 }, { re: /colin/, name: "COLIN'S", v: [['#111111', '#ffffff']], track: 0.06 }, { re: /koton/, name: 'KOTON', v: [['#ffffff', '#111111']], track: 0.08 }, { re: /penti/, name: 'PENTİ', v: [['#111111', '#ffffff']], track: 0.08 },
  { re: /deichmann/, name: 'DEICHMANN', v: [['#00825a', '#ffffff']], bold: true }, { re: /(^|\s)flo(\s|$)/, name: 'FLO', v: [['#ff6a13', '#ffffff']], bold: true }, { re: /gratis/, name: 'gratis', v: [['#6b1f7c', '#ffffff']], bold: true, k: 1.15 }, { re: /watsons/, name: 'watsons', v: [['#00a19a', '#ffffff']], bold: true }, { re: /ebebek/, name: 'ebebek', v: [['#1c8ed6', '#ffffff']], bold: true, k: 1.1 },
  // Yemek
  { re: /burger king/, name: 'BURGER KING', v: [['#f5ebdc', '#d62300']], bold: true, k: 0.95, badge: (p) => { const o = h('#ff8732'), r = h('#d62300'); p.poly(o, arc(0, 0.34, 0.92, 0.6, 0, Math.PI)); p.poly(o, arc(0, -0.34, 0.92, 0.52, Math.PI, Math.PI * 2)); p.box(r, -0.96, -0.24, 0.96, 0.24); } },
  { re: /domino/, name: "Domino's", v: [['#006491', '#ffffff']], bold: true, k: 1.05, badge: (p) => { const T = (x: number, y: number) => [(x - y) * 0.7, (x + y) * 0.7]; const sq = (c: RGB, y0: number, y1: number) => p.poly(c, [...T(-0.62, y0), ...T(0.62, y0), ...T(0.62, y1), ...T(-0.62, y1)]); sq(W, -1.02, 1.02); sq(h('#e31837'), 0.02, 0.96); sq(h('#0b4f7d'), -0.96, -0.02); for (const [x, y] of [[0, 0.5], [-0.3, -0.25], [0.3, -0.72]] as const) { const q = T(x, y); p.oval(W, q[0]!, q[1]!, 0.16); } } },
  { re: /popeyes/, name: 'POPEYES', v: [['#ff7d00', '#ffffff']], bold: true }, { re: /starbucks/, name: 'STARBUCKS COFFEE', v: [['#1a1a1a', '#ffffff']], badge: (p) => { p.oval(W, 0, 0, 1); p.oval(h('#00704a'), 0, 0, 0.92); p.oval(W, 0, 0, 0.6); p.oval(h('#00704a'), 0, 0, 0.54); star(p, W, 0, 0.26, 0.22); p.poly(W, arc(0, -0.16, 0.34, 0.3, Math.PI, Math.PI * 2)); } },
  { re: /komagene/, name: 'Komagene', v: [['#d4111b', '#ffffff']], bold: true }, { re: /[öo]zs[üu]t/, name: 'özsüt', v: [['#ffffff', '#7a1f3d']], font: elyazi, k: 1.2 }, { re: /d ?& ?r(\s|$)/, name: 'D&R', v: [['#e4002b', '#ffffff']], bold: true, k: 1.2 },
  // Kargo, yapı, lastik
  { re: /yurti[çc]i kargo/, name: 'Yurtiçi Kargo', v: [['#00549f', '#ffffff'], ['#ffffff', '#00549f']], slant: 0.16, bold: true, stripe: ['#ff7a00', 0.12, 'alt'] }, { re: /aras kargo/, name: 'ARAS KARGO', v: [['#0b4ea2', '#ffffff']], slant: 0.16, bold: true, stripe: ['#ffd400', 0.1, 'alt'] },
  { re: /tekzen/, name: 'TEKZEN', v: [['#e2001a', '#ffffff']], bold: true, wide: 1.1 }, { re: /filli boya/, name: 'Filli Boya', v: [['#e2001a', '#ffffff']], bold: true }, { re: /marshall/, name: 'MARSHALL', v: [['#17407a', '#ffffff']], bold: true, stripe: ['#e2001a', 0.1, 'alt'] },
  { re: /michelin/, name: 'MICHELIN', v: [['#27509b', '#ffffff']], bold: true, slant: 0.14, stripe: ['#fce500', 0.12, 'alt'] }, { re: /petlas/, name: 'PETLAS', v: [['#e2001a', '#ffffff']], bold: true, slant: 0.14 }, { re: /lassa/, name: 'LASSA', v: [['#e2001a', '#ffffff']], bold: true, slant: 0.14 }, { re: /euromaster/, name: 'EUROMASTER', v: [['#006a4d', '#ffffff']], bold: true, stripe: ['#ffd400', 0.12, 'alt'] },
  // Akaryakıt
  { re: /(^|\s)shell(\s|$)/, name: 'Shell', v: [['#fbce07', '#dd1d21']], bold: true, stripe: ['#dd1d21', 0.12, 'alt'], badge: pecten },
  { re: /(^|\s)opet(\s|$)/, name: 'OPET', v: [['#0055a5', '#ffffff']], bold: true, wide: 1.2, slant: 0.14, stripe: ['#f07820', 0.12, 'alt'], badge: (p) => { p.oval(W, 0, 0, 0.94); p.poly(h('#f07820'), arc(0, 0, 0.76, 0.76, 0.6, 0.6 + Math.PI)); p.poly(h('#0055a5'), arc(0, 0, 0.76, 0.76, 0.6 + Math.PI, 0.6 + Math.PI * 2)); p.oval(W, 0, 0, 0.3); } },
  { re: /petrol ofisi/, name: 'PETROL OFİSİ', v: [['#d4111b', '#ffffff']], bold: true, stripe: ['#18306e', 0.12, 'alt'], badge: (p) => { p.oval(W, 0, 0, 0.96); p.oval(h('#d4111b'), -0.36, 0.05, 0.38); p.oval(W, -0.36, 0.05, 0.17); p.line(h('#d4111b'), -0.68, -0.75, -0.68, 0.1, 0.18); p.oval(h('#18306e'), 0.4, 0.05, 0.38); p.oval(W, 0.4, 0.05, 0.17); } },
  { re: /sunpet/, name: 'SUNPET', v: [['#f7a600', '#ffffff']], bold: true, stripe: ['#0e7a4b', 0.12, 'alt'], badge: (p) => { for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 6; p.line(W, -0.95 * Math.cos(a), -0.95 * Math.sin(a), 0.95 * Math.cos(a), 0.95 * Math.sin(a), 0.13); } p.oval(W, 0, 0, 0.6); p.oval(h('#f7a600'), 0, 0, 0.46); } },
];
function arc(x: number, y: number, a: number, b: number, t0: number, t1: number): number[] { const q: number[] = []; for (let i = 0; i <= 12; i++) { const t = t0 + ((t1 - t0) * i) / 12; q.push(x + Math.cos(t) * a, y + Math.sin(t) * b); } return q; }
/** Halkbank: yükselip alçalan beş ince sivri sütun. */
export function peaks(p: Pen): void { [0.35, 0.72, 1, 0.72, 0.35].forEach((k, i) => { const x = -0.76 + i * 0.38; for (const s of [-0.085, 0.085]) p.poly(p.fg, [x + s - 0.06, -0.85, x + s + 0.06, -0.85, x + s + 0.06, -0.85 + k * 1.4, x + s, -0.85 + k * 1.6, x + s - 0.06, -0.85 + k * 1.4]); }); }

export function brandOf(low: string, low2 = ''): Brand | undefined { return BRANDS.find((b) => (b.re.test(low) || (low2 !== '' && b.re.test(low2))) && !b.not?.test(low)); }
/** Zemin ve yazı: gezi notunda görülen renge yakın bir çeşidi varsa o, yoksa asıl renkler. */
export function brandColours(b: Brand, seen?: string): [RGB, RGB] {
  let best = b.v[0]!; if (seen) { const s = hex(seen); let d0 = 50; for (const v of b.v) { const c = hex(v[0]), d = Math.hypot(c[0] - s[0], c[1] - s[1], c[2] - s[2]); if (d < d0) { d0 = d; best = v; } } } return [hex(best[0]), hex(best[1])];
}
/** Amblem ile yazıyı yan yana, (uc, y) merkezli basar; sığmazsa ikisi birlikte küçülür. Kullanılan genişliği döndürür. */
export function brandRow(o: Out, fr: Frame, b: Brand, uc: number, y: number, size: number, maxW: number, d: number, fg: RGB, bg: RGB, lod: number, sub?: string): number {
  const font = b.font ?? kalin, wide = b.wide ?? 1, track = b.track ?? 0; let cap = size * 0.5 * (b.k ?? 1) * (sub ? 0.86 : 1), r = b.badge ? size * 0.4 : 0; const tw = () => (measure(b.name, font, track) * cap * wide) / 0.7, gap = () => (r ? r * 0.55 : 0);
  let w = r * 2 + gap() + tw(); if (w > maxW) { const k = maxW / w; cap *= k; r *= k; w = maxW; }
  const u0 = uc - w / 2, ut = u0 + r * 2 + gap() + tw() / 2, y0 = y - cap / 2 + (sub ? size * 0.11 : 0); if (r) b.badge!(new Pen(o.solid, fr, u0 + r, y, r, d, fg, bg, lod ? 10 : 20));
  const st = { font, col: fg, lit: 0.01, track, wide, slant: b.slant }; putText(o.text, fr, b.name, ut, y0, cap, tw() + 0.01, d + 0.004, st); if (b.bold && lod === 0) for (const s of [-1, 1]) putText(o.text, fr, b.name, ut + s * cap * 0.022, y0, cap, tw() + 0.01, d + 0.003, st);
  if (sub) putText(o.text, fr, sub, ut, y - size * 0.4, size * 0.15, Math.max(tw(), maxW * 0.55), d + 0.004, { font: duz, col: fg, lit: 0.01, track: 0.04 }); return w;
}
/** Bayi adı: "Vodafone Coşkun İletişim" → "Coşkun İletişim". */
export function dealer(b: Brand, name: string): string | undefined {
  const low = name.toLocaleLowerCase('tr-TR'), m = b.re.exec(low); if (!m) return undefined; const rest = (name.slice(0, m.index) + ' ' + name.slice(m.index + m[0].length)).replace(/^[\s-]+|[\s-]+$/g, '').replace(/\s+/g, ' '); return rest.length > 3 && !/^(avm|bankası|showroom|mobilya|bedding|coffee|cafe|bank)$/i.test(rest) ? rest : undefined;
}
