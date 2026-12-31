// Biga Belediyesi Karaçayır Mezarlığı: kapı ve çevre duvarı (Street View Ağustos 2024). Mezarlar, ağaçlar ve yollar: ../mezarlik.ts (layout.ts diker). Taşlarda ad yazmaz.
import { DUVAR, DUVAR2, KAPI, KAPI2 } from '../mezarlik';
import { kati, yaz } from './adapark';
import { bahceDuvari } from './cayboyu';
import { siva } from './evler';
import { Frame, lathe, type Surf } from './geo';
import { col } from './kit';
import { board, type Ctx } from './landmarks';
import { bar } from './landmarks2';
import { type RGB } from './rng';

const AK: Surf = siva([240, 240, 236]), YESIL: RGB = [32, 88, 92], DEMIR: RGB = [30, 78, 66], TAS: Surf = { layer: 'RUBBLE', col: [186, 170, 146] };
/** Çerçeve ve çapraz çubuklu demir kanat. */
function kanat(c: Ctx, f: Frame, w: number, h: number, y: number): void {
  const g = c.o.solid, d = col(DEMIR); for (const v of [0.12, h]) f.box(g, 0, w, y + v - 0.03, y + v + 0.03, -0.025, 0.025, d, 'B'); for (const u of [0, w]) f.box(g, u - 0.035, u + 0.035, y + 0.06, y + h + 0.03, -0.035, 0.035, d, 'B'); if (c.lod === 2) return;
  const n = Math.max(2, Math.round(w / 0.34)); for (let i = 1; i < n; i++) bar(c, f.p((w * i) / n, y + 0.12, 0), f.p((w * i) / n, y + h, 0), 0.014, d); if (!c.lod) for (let i = 0; i < n; i++) for (const s of [0, 1]) bar(c, f.p((w * (i + s)) / n, y + h * 0.35, 0), f.p((w * (i + 1 - s)) / n, y + h * 0.75, 0), 0.01, d);
  kati(c, f, 0, w, -0.06, 0.06, y - 0.3, y + h);
}
function kapi(c: Ctx): void {
  const g = c.o.solid, f = Frame.at(KAPI.x, KAPI.z, KAPI.t[0], KAPI.t[1]), y = c.hAt(KAPI.x, KAPI.z), lo = y - 0.8, L = 5.5, H1 = 3.35, H = 6.9, a = 2.45, b = 3.35;
  // dört ayak, yan geçitlerin üstünde kalın beyaz tabla
  for (const s of [-1, 1]) { const q = (u: number, v: number): [number, number] => (s > 0 ? [u, v] : [-v, -u]); for (const [u, v] of [q(a, b), q(4.75, L)]) { f.box(g, u, v, lo, y + H1, -0.45, 0.45, AK, 'B'); kati(c, f, u, v, -0.45, 0.45, lo, y + H1); }
    const [p, r] = q(a - 0.12, L + 0.35); f.box(g, p, r, y + H1, y + H1 + 0.22, -0.62, 0.62, AK, 'uB'); f.box(g, p - 0.1, r + 0.1, y + H1 + 0.22, y + H1 + 0.5, -0.74, 0.74, col([226, 226, 222]), 'uB'); const [m, n] = q(2.55, 3.3); f.box(g, m, n, y + H1 + 0.5, y + H, -0.36, 0.36, AK, 'B'); }
  // yeşil pano: ortası kemerli, iki yüzü de boyalı
  const T = y + H - 0.05, R = a + 0.05, K = y + 2.75, n = c.lod === 2 ? 8 : 20, s = siva(YESIL); for (const d of [0.3, -0.3]) for (let i = 0; i < n; i++) { const u0 = -R + (2 * R * i) / n, u1 = u0 + (2 * R) / n, k = (u: number): number => K + Math.sqrt(Math.max(0, R * R - u * u)) * 1.12, P = f.p(u0, k(u0), d), Q = f.p(u1, k(u1), d), V = f.p(u1, T, d), W = f.p(u0, T, d); if (d > 0) g.quad(P, Q, V, W, s); else g.quad(Q, P, W, V, s); if (d > 0) { const A = f.p(u0, k(u0), -d), B = f.p(u1, k(u1), -d); g.quad(A, B, Q, P, AK); } }
  f.box(g, -3.6, 3.6, y + H, y + H + 0.2, -0.75, 0.75, AK, 'B'); f.box(g, -3.95, 3.95, y + H + 0.2, y + H + 0.6, -1, 1, col([232, 232, 228]), 'uB');
  yaz(c, f, 'BİGA BELEDİYESİ KARAÇAYIR MEZARLIĞI', 0, y + H - 0.62, 0.26, 4.7, 0.315, [244, 240, 214]); for (const u of [-1.95, 1.95]) if (c.lod < 2) { const N = 18; for (let i = 0; i < N; i++) { const p = (i / N) * Math.PI * 2, q = ((i + 1) / N) * Math.PI * 2, v = y + H - 1.35; g.quad(f.p(u, v, 0.312), f.p(u + Math.cos(p) * 0.42, v + Math.sin(p) * 0.42, 0.312), f.p(u + Math.cos(q) * 0.42, v + Math.sin(q) * 0.42, 0.312), f.p(u, v, 0.312), board([240, 240, 234])); } }
  // açık duran demir kanatlar, içeri doğru
  for (const e of [-1, 1]) { const p = f.p(e * 2.42, 0, -0.45), k = Frame.at(p[0], p[2], f.tz, -f.tx); kanat(c, k, 2.1, 1.75, y); } { const p = f.p(-4.7, 0, 0); kanat(c, Frame.at(p[0], p[2], f.tx, f.tz), 1.3, 1.75, y); }
  // kapının yanında çöp konteyneri
  { const p = f.p(7.4, 0, 1.6), Y = c.hAt(p[0], p[2]), k = Frame.at(p[0], p[2], f.tx, f.tz), m: Surf = { layer: 'METAL', col: [168, 174, 176] }; k.box(g, -0.6, 0.6, Y + 0.2, Y + 1.15, -0.45, 0.45, m, 'uB'); for (const u of [-0.5, 0.5]) lathe(g, ...((): [number, number] => { const q = k.p(u, 0, 0); return [q[0], q[2]]; })(), [[0.08, Y], [0.08, Y + 0.2]], 6, col([40, 40, 44])); kati(c, k, -0.6, 0.6, -0.45, 0.45); }
  bahceDuvari(c, DUVAR.map((p) => [p[0], p[1]] as [number, number]), { h: 0.85, s: TAS });
}
/** Çiçeklidede Mezarlığı: tek kemerli beyaz kapı, içi yeşil kuşaklı; badanalı alçak taş duvar. */
function kapi2(c: Ctx): void {
  const g = c.o.solid, f = Frame.at(KAPI2.x, KAPI2.z, KAPI2.t[0], KAPI2.t[1]), y = c.hAt(KAPI2.x, KAPI2.z), a = 2.35, b = 3.3, H = 5.6, n = c.lod === 2 ? 8 : 18;
  for (const s of [-1, 1]) { const [p, q] = s > 0 ? [a, b] : [-b, -a]; f.box(g, p, q, y - 0.8, y + H, -0.4, 0.4, AK, 'B'); f.box(g, p - 0.06, q + 0.06, y - 0.8, y + 0.9, -0.46, 0.46, siva([206, 220, 206]), 'B'); kati(c, f, p, q, -0.4, 0.4, y - 0.8, y + H); }
  const K = y + 2.9, R = a + 0.02, k = (u: number): number => K + Math.sqrt(Math.max(0, R * R - u * u)) * 0.95; for (const d of [0.32, -0.32]) for (let i = 0; i < n; i++) { const u0 = -R + (2 * R * i) / n, u1 = u0 + (2 * R) / n, P = f.p(u0, k(u0), d), Q = f.p(u1, k(u1), d), V = f.p(u1, y + H, d), W = f.p(u0, y + H, d), P2 = f.p(u0, k(u0) + 0.24, d * 1.02), Q2 = f.p(u1, k(u1) + 0.24, d * 1.02), s = siva([70, 138, 104]); if (d > 0) { g.quad(P, Q, V, W, AK); g.quad(f.p(u0, k(u0), d * 1.02), f.p(u1, k(u1), d * 1.02), Q2, P2, s); g.quad(f.p(u0, k(u0), -d), f.p(u1, k(u1), -d), Q, P, AK); } else { g.quad(Q, P, W, V, AK); g.quad(f.p(u1, k(u1), d * 1.02), f.p(u0, k(u0), d * 1.02), P2, Q2, s); } }
  f.box(g, -b - 0.35, b + 0.35, y + H, y + H + 0.3, -0.62, 0.62, col([234, 234, 230]), 'uB'); for (const e of [-1, 1]) { const p = f.p(e * 2.3, 0, -0.4); kanat(c, Frame.at(p[0], p[2], f.tz, -f.tx), 2, 1.6, y); }
  bahceDuvari(c, DUVAR2.map((p) => [p[0], p[1]] as [number, number]), { h: 0.6, s: { layer: 'RUBBLE', col: [240, 240, 234] } });
}
export const MEZARLIK_MODEL: Record<string, (c: Ctx) => void> = { e230: kapi, e232: kapi2 };
