// Zemini ölçülen yüksekliklere çeker (tools/arazi-hedef.json). Fark, en az bükülen yüzey olarak dağılır: w (f - hedef)² + s |laplace f|²; alanın kenarında ve çayda sıfır (`cay`: çayın kenarından kaç metre). Yüksekliği null olan nokta olduğu gibi kalır.
import { clamp, segDist } from './geo.mjs';
/** g: yükseklik ızgarası (yerinde değişir). water: [{ p, w }]. */
export function pull(g, { cols, minX, minZ, cell }, places, water, S = 2) {
  const out = []; for (const { ad, alan, nokta, cay = 26 } of places) {
    const I = Math.ceil((alan[0] - minX) / cell), J = Math.ceil((alan[1] - minZ) / cell), N = Math.floor((alan[2] - minX) / cell) - I + 1, M = Math.floor((alan[3] - minZ) / cell) - J + 1, n = N * M, at = k => (J + Math.floor(k / N)) * cols + I + (k % N);
    const T = new Float64Array(n), W = new Float64Array(n).fill(.004), fix = new Uint8Array(n);
    for (let k = 0; k < n; k++) { const i = k % N, j = Math.floor(k / N), x = minX + (I + i) * cell, z = minZ + (J + j) * cell; if (i < 2 || j < 2 || i > N - 3 || j > M - 3 || water.some(w => { for (let q = 2; q < w.p.length; q += 2) if (segDist(x, z, w.p[q - 2], w.p[q - 1], w.p[q], w.p[q + 1])[0] < w.w / 2 + cay) return true; return false; })) fix[k] = 1; }
    const bil = (x, z) => { const u = (x - minX) / cell - I, v = (z - minZ) / cell - J, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * N + i; return [[k, (1 - a) * (1 - b)], [k + 1, a * (1 - b)], [k + N, (1 - a) * b], [k + N + 1, a * b]]; };
    const pins = nokta.map(([x, z, h, least]) => { const q = bil(x, z); return { q, d: h === null ? 0 : h - q.reduce((s, [k, w]) => s + g[at(k)] * w, 0), least }; }).filter((p) => !p.least || p.d > 0);
    const f = new Float64Array(n), id = (i, j) => clamp(j, 0, M - 1) * N + clamp(i, 0, N - 1), lap = a => { const o = new Float64Array(n); for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) o[j * N + i] = a[id(i - 1, j)] + a[id(i + 1, j)] + a[id(i, j - 1)] + a[id(i, j + 1)] - 4 * a[j * N + i]; return o; };
    // pins act on the interpolated height, so the street itself hits its level
    const P = 6, mul = a => { const l = lap(lap(a)), o = new Float64Array(n); for (let k = 0; k < n; k++) o[k] = W[k] * a[k] + S * .1 * l[k]; for (const { q } of pins) { const v = q.reduce((s, [k, w]) => s + a[k] * w, 0); for (const [k, w] of q) o[k] += P * v * w; } for (let k = 0; k < n; k++) if (fix[k]) o[k] = a[k]; return o; };
    for (const { q, d } of pins) for (const [k, w] of q) T[k] += P * d * w; for (let k = 0; k < n; k++) if (fix[k]) T[k] = 0;
    const mask = a => { for (let k = 0; k < n; k++) if (fix[k]) a[k] = 0; return a; }, dot = (a, b) => { let s = 0; for (let k = 0; k < n; k++) s += a[k] * b[k]; return s; };
    let r = mask(Float64Array.from(T)), p = Float64Array.from(r), rr = dot(r, r); for (let it = 0; it < 6000 && rr > 1e-10; it++) { const q = mask(mul(p)), al = rr / dot(p, q); for (let k = 0; k < n; k++) { f[k] += al * p[k]; r[k] -= al * q[k]; } const m = dot(r, r), be = m / rr; rr = m; for (let k = 0; k < n; k++) p[k] = r[k] + be * p[k]; }
    for (let k = 0; k < n; k++) g[at(k)] += f[k]; let worst = 0; for (const { q, d } of pins) worst = Math.max(worst, Math.abs(d - q.reduce((s, [k, w]) => s + f[k] * w, 0))); out.push(`${ad}: ${pins.length} nokta, sapma en çok ${worst.toFixed(2)} m, en çok ${Math.max(...f).toFixed(1)} / ${Math.min(...f).toFixed(1)} m`);
  }
  return out;
}
