// pbr.ts'in işçisi: WebP'yi çözer, ara boyları (mip) kurar, BC7 / BC5'e sıkıştırır. Sıkıştırma ekran kartı belleğini dörtte bire indirir.
'use strict';
const LIN = new Float32Array(256), SRGB = new Uint8Array(4097);
for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
for (let i = 0; i <= 4096; i++) { const c = i / 4096; SRGB[i] = Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)); }
async function pixels(url) {
  const r = await fetch(url, { priority: 'low' }); if (!r.ok) throw new Error(`${r.status} ${url}`);
  const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), g = new OffscreenCanvas(b.width, b.height).getContext('2d', { willReadFrequently: true });
  g.drawImage(b, 0, 0); b.close(); return g.getImageData(0, 0, g.canvas.width, g.canvas.height).data;
}
/** n boyundaki RGBA'nın yarısı; srgb renkte ortalama doğrusal uzayda alınır. */
function half(a, n, srgb) {
  const m = n >> 1, o = new Uint8Array(m * m * 4);
  for (let y = 0, q = 0; y < m; y++) for (let x = 0; x < m; x++, q += 4) {
    const p = (y * 2 * n + x * 2) * 4, r = p + n * 4;
    for (let k = 0; k < 3; k++) o[q + k] = srgb ? SRGB[((LIN[a[p + k]] + LIN[a[p + 4 + k]] + LIN[a[r + k]] + LIN[a[r + 4 + k]]) * 1024 + 0.5) | 0] : (a[p + k] + a[p + 4 + k] + a[r + k] + a[r + 4 + k] + 2) >> 2;
    o[q + 3] = 255;
  }
  return o;
}
/** BC7, kip 6: tek doğru, 16 basamak. */
function bc7(a, n) {
  const w = Math.max(1, n >> 2), out = new Uint32Array(w * w * 4), P = new Float32Array(48), I = new Uint8Array(16);
  for (let by = 0, o = 0; by < w; by++) for (let bx = 0; bx < w; bx++, o += 4) {
    let mr = 0, mg = 0, mb = 0;
    for (let i = 0, q = 0; i < 16; i++, q += 3) { const p = (Math.min(by * 4 + (i >> 2), n - 1) * n + Math.min(bx * 4 + (i & 3), n - 1)) * 4; mr += P[q] = a[p]; mg += P[q + 1] = a[p + 1]; mb += P[q + 2] = a[p + 2]; }
    mr /= 16; mg /= 16; mb /= 16;
    let rr = 0, rg = 0, rb = 0, gg = 0, gb = 0, bb = 0;
    for (let q = 0; q < 48; q += 3) { const r = P[q] - mr, g = P[q + 1] - mg, b = P[q + 2] - mb; rr += r * r; rg += r * g; rb += r * b; gg += g * g; gb += g * b; bb += b * b; }
    let x = rr > gg && rr > bb ? rr : rg || rb || 1e-3, y = rr > gg && rr > bb ? rg : gg > bb ? gg : gb, z = rr > gg && rr > bb ? rb : gg > bb ? gb : bb;
    if (gg >= rr && gg > bb) x = rg; else if (bb >= rr && bb >= gg) x = rb;
    for (let k = 0; k < 3; k++) { const X = rr * x + rg * y + rb * z, Y = rg * x + gg * y + gb * z, Z = rb * x + gb * y + bb * z, l = Math.max(Math.abs(X), Math.abs(Y), Math.abs(Z)); if (l < 1e-6) break; x = X / l; y = Y / l; z = Z / l; }
    const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    let lo = 1e9, hi = -1e9; for (let q = 0; q < 48; q += 3) { const t = (P[q] - mr) * x + (P[q + 1] - mg) * y + (P[q + 2] - mb) * z; if (t < lo) lo = t; if (t > hi) hi = t; }
    if (hi < lo) lo = hi = 0;
    const c = (m, d, t) => { const v = m + d * t; return v < 0 ? 0 : v > 255 ? 255 : v; };
    const fit = (r, g, b) => { // iki tek-çift bitinden az hatalı olanı
      let best = 1e9, pr = 0, pg = 0, pb = 0, pp = 0;
      for (let p = 0; p < 2; p++) { const R = Math.max(0, Math.min(127, Math.round((r - p) / 2))), G = Math.max(0, Math.min(127, Math.round((g - p) / 2))), B = Math.max(0, Math.min(127, Math.round((b - p) / 2))), e = (R * 2 + p - r) ** 2 + (G * 2 + p - g) ** 2 + (B * 2 + p - b) ** 2; if (e < best) { best = e; pr = R; pg = G; pb = B; pp = p; } }
      return [pr, pg, pb, pp];
    };
    let A = fit(c(mr, x, lo), c(mg, y, lo), c(mb, z, lo)), B = fit(c(mr, x, hi), c(mg, y, hi), c(mb, z, hi));
    const ar = A[0] * 2 + A[3], ag = A[1] * 2 + A[3], ab = A[2] * 2 + A[3], dr = B[0] * 2 + B[3] - ar, dg = B[1] * 2 + B[3] - ag, db = B[2] * 2 + B[3] - ab, s = 15 / (dr * dr + dg * dg + db * db || 1);
    for (let i = 0, q = 0; i < 16; i++, q += 3) { const t = ((P[q] - ar) * dr + (P[q + 1] - ag) * dg + (P[q + 2] - ab) * db) * s + 0.5; I[i] = t < 0 ? 0 : t > 15 ? 15 : t; }
    if (I[0] > 7) { const T = A; A = B; B = T; for (let i = 0; i < 16; i++) I[i] = 15 - I[i]; }
    out[o] = 0x40 | (A[0] << 7) | (B[0] << 14) | (A[1] << 21) | (B[1] << 28);
    out[o + 1] = (B[1] >> 4) | (A[2] << 3) | (B[2] << 10) | (127 << 17) | (127 << 24) | (A[3] << 31);
    out[o + 2] = B[3] | (I[0] << 1) | (I[1] << 4) | (I[2] << 8) | (I[3] << 12) | (I[4] << 16) | (I[5] << 20) | (I[6] << 24) | (I[7] << 28);
    out[o + 3] = I[8] | (I[9] << 4) | (I[10] << 8) | (I[11] << 12) | (I[12] << 16) | (I[13] << 20) | (I[14] << 24) | (I[15] << 28);
  }
  return new Uint8Array(out.buffer);
}
/** BC5: x ve y ayrı ayrı, 8 basamak. */
function bc5(a, n) {
  const w = Math.max(1, n >> 2), out = new Uint8Array(w * w * 16);
  for (let by = 0, o = 0; by < w; by++) for (let bx = 0; bx < w; bx++) for (let ch = 0; ch < 2; ch++, o += 8) {
    let lo = 255, hi = 0; const v = [];
    for (let i = 0; i < 16; i++) { const t = a[(Math.min(by * 4 + (i >> 2), n - 1) * n + Math.min(bx * 4 + (i & 3), n - 1)) * 4 + ch]; v.push(t); if (t < lo) lo = t; if (t > hi) hi = t; }
    if (hi === lo) { if (hi < 255) hi++; else lo--; }
    out[o] = hi; out[o + 1] = lo; const s = 7 / (hi - lo); let bits = 0, nb = 0, q = o + 2;
    for (let i = 0; i < 16; i++) { const k = ((v[i] - lo) * s + 0.5) | 0; bits |= (k === 7 ? 0 : k === 0 ? 1 : 8 - k) << nb; nb += 3; if (nb === 24) { out[q++] = bits & 255; out[q++] = (bits >> 8) & 255; out[q++] = (bits >> 16) & 255; bits = nb = 0; } }
  }
  return out;
}
/** Yan yana duran gri düzlemleri RGBA'ya toplar, satırları çevirir (v yukarı). */
function planar(d, n, w) { const o = new Uint8Array(n * n * 4).fill(255); for (let y = 0; y < n; y++) for (let x = 0, q = (n - 1 - y) * n * 4; x < n; x++, q += 4) for (let k = 0; k < w; k++) o[q + k] = d[(y * w * n + k * n + x) * 4]; return o; }
function flip(d, n) { const o = new Uint8Array(n * n * 4), r = n * 4; for (let y = 0; y < n; y++) o.set(d.subarray(y * r, y * r + r), (n - 1 - y) * r); return o; }
self.onmessage = async ({ data: { id, base, res, bc, thin } }) => {
  try {
    if (thin) { // telefon: yalnız renk, istenen boydan başlayarak
      const color = []; let a = flip(await pixels(`${base}-c.webp`), res); for (let n = res; ; n >>= 1) { if (n <= thin) color.push(bc ? bc7(a, n) : a); if (n === 1) break; a = half(a, n, true); }
      self.postMessage({ id, color, normal: [], orh: [] }, color.map((x) => x.buffer)); return;
    }
    const [c, nn, oo] = await Promise.all(['c', 'n', 'o'].map((k) => pixels(`${base}-${k}.webp`)));
    const color = [], normal = [], orh = [], seven = (a, n) => (bc ? bc7(a, n) : a);
    let a = flip(c, res); for (let n = res; ; n >>= 1) { color.push(seven(a, n)); if (n === 1) break; a = half(a, n, true); }
    // Normalin kısalması uzakta pürüzlülüğe eklenir: ıslak ve parlak yüzeyler uzakta pırıldamaz.
    let v = planar(nn, res, 2), o = planar(oo, res, 3), N = new Float32Array(res * res * 3);
    for (let i = 0; i < res * res; i++) { const x = v[i * 4] / 127.5 - 1, y = v[i * 4 + 1] / 127.5 - 1; N[i * 3] = x; N[i * 3 + 1] = y; N[i * 3 + 2] = Math.sqrt(Math.max(0.05, 1 - x * x - y * y)); }
    for (let n = res; ; n >>= 1) {
      const V = new Uint8Array(n * n * 4), O = o.slice();
      for (let i = 0; i < n * n; i++) {
        const x = N[i * 3], y = N[i * 3 + 1], z = N[i * 3 + 2], l = Math.min(1, Math.hypot(x, y, z)) || 1;
        V[i * 4] = (x / l) * 127.5 + 128; V[i * 4 + 1] = (y / l) * 127.5 + 128; V[i * 4 + 2] = (z / l) * 127.5 + 128; V[i * 4 + 3] = 255;
        if (n < res) { const r = o[i * 4 + 1] / 255; O[i * 4 + 1] = Math.min(255, 255 * Math.sqrt(Math.sqrt(Math.min(1, r ** 4 + Math.min(0.5, 2 * (1 - l)))))); }
      }
      normal.push(bc ? bc5(V, n) : V); orh.push(seven(O, n)); if (n === 1) break;
      const m = n >> 1, M = new Float32Array(m * m * 3);
      for (let y = 0, q = 0; y < m; y++) for (let x = 0; x < m; x++, q += 3) { const p = (y * 2 * n + x * 2) * 3, r = p + n * 3; for (let k = 0; k < 3; k++) M[q + k] = (N[p + k] + N[p + 3 + k] + N[r + k] + N[r + 3 + k]) / 4; }
      N = M; o = half(o, n, false);
    }
    self.postMessage({ id, color, normal, orh }, [...color, ...normal, ...orh].map((x) => x.buffer));
  } catch (e) { self.postMessage({ id, error: String(e) }); }
};
