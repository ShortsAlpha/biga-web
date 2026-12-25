// Biçimi burada üretilen malzemeler (bordür derzi, mozaik karo, yatay kaplama...); yüzey dokusu fotoğraftan gelir. h metre cinsinden.
import { N, aoOf, blur, hex, noise, normalOf, plane, rng } from './goruntu.mjs';
const PX = N * N, clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const each = (f) => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) f(j * N + i, (i + 0.5) / N, (j + 0.5) / N); };
/** Üretilen yüksekliği fotoğrafın normaliyle birleştirir; grain fotoğraf normalinin payı. */
function join(o, h, col, { grain = 1, ao = 1, rough } = {}) {
  const [ax, ay] = normalOf(h, o.s.m), a = aoOf(h, o.s.m, ao), nx = plane(), ny = plane();
  for (let i = 0; i < PX; i++) { nx[i] = ax[i] + o.nx[i] * grain; ny[i] = ay[i] + o.ny[i] * grain; }
  return { c: o.c.map((p, k) => p.map((v, i) => v * col(i, k))), nx, ny, ao: a, h, ro: rough ? o.ro.map(rough) : o.ro };
}
export const YAP = {
  bordur(o) { // 1 m'lik döküm taşlar, u boyunca
    const h = plane(), e = plane(); each((p, u) => { const d = Math.abs(u * 2 - Math.round(u * 2)) * 1; e[p] = d; h[p] = 0.008 * step(0.002, 0.012, d); });
    const n = noise(3, 9), w = noise(4, 40); return join(o, h, (i) => (0.4 + 0.6 * step(0.002, 0.007, e[i])) * (1 + n[i] * 0.05 + w[i] * 0.03));
  },
  kabartma(o) { // 40 cm sarı plaka, dört uzun çıkıntı (u boyunca)
    const h = plane(), e = plane(); each((p, u, v) => {
      const x = (u * 4) % 1, y = (v * 4) % 1, d = Math.min(x, 1 - x, y, 1 - y) * 0.4; e[p] = d;
      const by = Math.abs(((y * 4) % 1) - 0.5) * 0.1, bx = Math.min(x, 1 - x) * 0.4; h[p] = 0.005 * step(0.0015, 0.004, d) + 0.005 * (1 - step(0.012, 0.018, by)) * step(0.02, 0.03, bx);
    });
    const n = noise(5, 14), g = noise(6, 60), r = rng(8), t = Array.from({ length: 16 }, () => 0.92 + 0.16 * r());
    const cell = (i) => t[Math.floor((i % N) / 256) + 4 * Math.floor(i / N / 256)];
    return join(o, h, (i, k) => { const wear = clamp(0.5 + n[i] * 0.25 + g[i] * 0.12), grey = [0.72, 0.86, 1.9][k]; return (0.35 + 0.65 * step(0.0015, 0.004, e[i])) * cell(i) * (h[i] > 0.0075 ? 1.06 : 0.94) * (1 + (grey - 1) * wear * 0.3); });
  },
  delikli(o) { // yatay delikli tuğla: 28,5 x 18,5 cm yüz, yatay yivler, taşkın gri harç
    const cols = 6, rows = 9, h = plane(), brick = plane(), r = rng(21), tone = Array.from({ length: 54 }, () => [0.86 + 0.28 * r(), r(), (r() - 0.5) * 0.03, (r() - 0.5) * 0.004]), id = new Uint8Array(PX), n = noise(5, 90), m = noise(6, 22), f = noise(7, 160);
    each((p, u, v) => {
      const j = Math.floor(v * rows), x = u * cols + (j % 2) * 0.5, i = Math.floor(x) % cols, k = j * cols + i, W = 1.8 / cols, H = 1.8 / rows, dx = Math.min(x % 1, 1 - (x % 1)) * W, y = (v * rows) % 1, dy = Math.min(y, 1 - y) * H, q = 0.0075 + n[p] * 0.0011 + m[p] * 0.0026;
      const b = step(q - 0.0012, q + 0.0012, Math.min(dx, dy)), g = 0.5 - 0.5 * Math.cos(y * Math.PI * 2 * 9); id[p] = k; brick[p] = b;
      h[p] = b * (0.004 + tone[k][3] + 0.0022 * step(0.12, 0.5, g)) + (1 - b) * (0.0035 + n[p] * 0.0012 + m[p] * 0.0012);
    });
    const mortar = [0.36, 0.34, 0.305].map((v, k) => v / hex(o.s.renk)[k] / 0.72);
    return join(o, h, (i, k) => { const t = tone[id[i]], b = brick[i], hue = [1 + t[1] * 0.12, 1, 1 - t[1] * 0.18][k]; return b * t[0] * hue * (1 + m[i] * 0.05 + f[i] * 0.03) + (1 - b) * mortar[k] * (0.72 + n[i] * 0.07 + f[i] * 0.05); }, { grain: 0.5 });
  },
  mozaik(o) { // 2,5 cm cam mozaik karo
    const K = 32, r = rng(31), t = Array.from({ length: K * K }, () => [1 + (r() - 0.5) * 0.34 * (r() < 0.12 ? 1.7 : 0.8), (r() - 0.5) * 0.09, (r() - 0.5) * 0.05, (r() - 0.5) * 0.05]), h = plane(), e = plane(), id = new Uint16Array(PX), n = noise(9, 30);
    each((p, u, v) => { const x = u * K, y = v * K, a = x % 1, b = y % 1, k = Math.floor(y) * K + Math.floor(x), q = Math.hypot(Math.max(0, 0.1 - Math.min(a, 1 - a)), Math.max(0, 0.1 - Math.min(b, 1 - b))); id[p] = k; e[p] = 1 - step(0.035, 0.075, q); h[p] = 0.0012 * (1 - step(0.02, 0.085, q)) + ((a - 0.5) * t[k][2] + (b - 0.5) * t[k][3]) * 0.0125; });
    const out = join(o, h, (i, k) => { const q = t[id[i]], g = e[i]; return g * q[0] * (1 + [q[1], 0, -q[1]][k]) + (1 - g) * (0.62 + n[i] * 0.05); }, { grain: 0.15 });
    out.ro = plane(); for (let i = 0; i < PX; i++) out.ro[i] = e[i] * (0.3 + n[i] * 0.03) + (1 - e[i]) * 0.9; return out;
  },
  siding(o) { // 10 cm'lik yatay plastik/sac lambri: bombeli yüz, altta gölgeli geçme
    const K = 16, W = 0.1, h = plane(), y = plane(), r = rng(41), t = Array.from({ length: K }, () => 0.975 + r() * 0.05), n = noise(8, 5, 90), g = noise(12, 60);
    each((p, u, v) => { const f = (v * K) % 1; y[p] = f; h[p] = f < 0.88 ? 0.006 + 0.004 * Math.sin((f / 0.88) * Math.PI) ** 0.6 : 0.006 - 0.008 * step(0.88, 0.91, f) * (1 - step(0.97, 1, f)); void u; });
    return join(o, h, (i) => t[Math.floor((i / PX) * K)] * (1 - 0.45 * step(0.885, 0.91, y[i]) * (1 - step(0.965, 0.995, y[i]))) * (1 - 0.06 * step(0.55, 0.88, y[i])) * (1 + n[i] * 0.02 + g[i] * 0.012), { grain: 0.35, ao: 0.6, rough: (v) => 0.42 + v * 0.15 }); void W;
  },
  panel(o) { // 120 x 60 cm alüminyum kompozit, 10 mm fuga, her panel hafif eğik
    const r = rng(51), t = Array.from({ length: 8 }, () => [0.965 + r() * 0.07, (r() - 0.5) * 0.004, (r() - 0.5) * 0.004]), h = plane(), e = plane(), id = new Uint8Array(PX), n = noise(9, 6), s = noise(10, 90, 6);
    each((p, u, v) => { const a = (u * 2) % 1, b = (v * 4) % 1, k = Math.floor(v * 4) * 2 + Math.floor(u * 2), d = Math.min(Math.min(a, 1 - a) * 1.2, Math.min(b, 1 - b) * 0.6); id[p] = k; e[p] = step(0.003, 0.0055, d); h[p] = 0.012 * step(0.003, 0.0075, d) + ((a - 0.5) * t[k][1] * 1.2 + (b - 0.5) * t[k][2] * 0.6); });
    return join(o, h, (i) => (0.22 + 0.78 * e[i]) * t[id[i]][0] * (1 + n[i] * 0.012 + s[i] * 0.012), { grain: 0.1, rough: (v) => 0.3 + v * 0.12 });
  },
  membran(o) { // 1 m'lik mineralli rulo, ekte 8 mm basamak ve ziftli kenar
    const h = plane(), y = plane(), w = noise(5, 24, 3), n = noise(9, 7), g = noise(10, 20), r = rng(61), t = [0.95, 1.06, 0.99], end = [0.2, 0.7, 0.45].map((v) => v + r() * 0.05);
    each((p, u, v) => { const f = (v * 3 + w[p] * 0.003 + 1) % 1; y[p] = Math.min(f, 1 - f); const row = Math.floor(v * 3) % 3, d = Math.abs(u - end[row]); h[p] = 0.006 * step(0, 0.012, f) * (1 - f * 0.9) + 0.004 * step(0, 0.004, u - end[row]) * (1 - step(0.02, 0.4, d)); if (d * 3 < y[p]) y[p] = d * 3; });
    return join(o, h, (i) => (0.45 + 0.55 * step(0.006, 0.022 + 0.008 * clamp(g[i], -1, 1), y[i])) * t[Math.floor((i / PX) * 3) % 3] * (1 + n[i] * 0.09 + g[i] * 0.04));
  },
  kursun(o) { // kubbe ve saçak kurşunu: 60 x 120 cm levha, yuvarlak dikey kenet
    const h = plane(), e = plane(), y = plane(), n = noise(9, 8), s = noise(11, 50, 5), r = rng(71), t = Array.from({ length: 8 }, () => 0.92 + r() * 0.16), id = new Uint8Array(PX), b = noise(13, 12);
    each((p, u, v) => { const c = Math.floor(u * 4), a = (u * 4) % 1, d = Math.min(a, 1 - a) * 0.6, f = (v * 2 + (c % 2) * 0.5) % 1; id[p] = c * 2 + (Math.floor(v * 2 + (c % 2) * 0.5) % 2); e[p] = d; y[p] = Math.min(f, 1 - f) * 1.2; h[p] = 0.022 * Math.sqrt(Math.max(0, 1 - (d / 0.02) ** 2)) + 0.004 * step(0, 0.006, f) * (1 - f) + b[p] * 0.0012; });
    return join(o, h, (i) => t[id[i]] * (0.62 + 0.38 * step(0.018, 0.034, e[i]) + (e[i] < 0.014 ? 0.42 : 0)) * (0.7 + 0.3 * step(0.001, 0.007, y[i])) * (1 + n[i] * 0.07 + s[i] * 0.06), { grain: 0.4, rough: (v) => 0.45 + v * 0.2 });
  },
};
