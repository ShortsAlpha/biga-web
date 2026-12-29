// Şehir Parkı'ndaki amfi (docs/gezi/not-resimleri.md, data/ref/not-resimleri/amfi-*): kuzeyi saran yedi sıra açık beton basamak, dört merdiven, dışta düz kirli beyaz duvar ve boru korkuluk,
// ortada bej daire, güney-güneybatıda alçak yarım daire sahne. Ölçüler ../amfi.ts'te; afiş ve gösteri yok. Uçlardaki eğik korkuluk görülmedi, düşülmesin diye var.
import { AMFI, amfiAt, onStair, ROW_DEPTH, STAIR_HALF, STAIRS } from '../amfi';
import type { Surf, V3 } from './geo';
import { col } from './kit';
import type { Ctx } from './landmarks';
import { bar } from './landmarks2';

const BASAMAK: Surf = { layer: 'PLASTER', col: [212, 210, 202] }, ALIN: Surf = { layer: 'PLASTER', col: [184, 181, 173] }, MERDIVEN: Surf = { layer: 'PLASTER', col: [226, 225, 219] }, DUVAR: Surf = { layer: 'PLASTER_OLD', col: [228, 225, 214] };
const SAHNE: Surf = { layer: 'PLASTER', col: [146, 149, 148] }, DERZ = col([112, 98, 84]), BORU = col([198, 200, 200]), KOYU = col([44, 52, 66]);

function amfi(c: Ctx): void {
  const { lod } = c, g = c.o.solid, A = AMFI, P = (r: number, d: number, h: number): V3 => { const [x, z] = amfiAt(r, d); return [x, c.hAt(x, z) + h, z]; }; c.zeminKat([]);
  // yay parçaları: merdiven kenarlarında bölünür
  const K: number[] = [A.from, ...STAIRS.flatMap((s) => [s - STAIR_HALF, s + STAIR_HALF]), A.to].sort((a, b) => a - b), adim = lod === 2 ? 15 : lod ? 7 : 4, D: number[] = [];
  for (let i = 1; i < K.length; i++) { const n = Math.ceil((K[i]! - K[i - 1]!) / adim - 1e-6); for (let k = 0; k < n; k++) D.push(K[i - 1]! + ((K[i]! - K[i - 1]!) * k) / n); } D.push(A.to);
  const ust = A.rows * A.rise, kenar = ust + 0.12;
  for (let i = 1; i < D.length; i++) {
    const a = D[i - 1]!, b = D[i]!; if (b - a < 1e-6) continue; const mer = onStair((a + b) / 2), n = mer ? A.rows * 2 : A.rows, dr = ROW_DEPTH / (n / A.rows), dh = A.rise / (n / A.rows);
    for (let k = 0; k < n; k++) { const r = A.in + k * dr, h = (k + 1) * dh; g.quad(P(r, a, h - dh - (k ? 0 : 0.2)), P(r, b, h - dh - (k ? 0 : 0.2)), P(r, b, h), P(r, a, h), mer ? BASAMAK : ALIN); g.quad(P(r, a, h), P(r, b, h), P(r + dr, b, h), P(r + dr, a, h), mer ? MERDIVEN : BASAMAK); }
    // dış duvar, üstünde boru korkuluk
    const R = A.out + 0.25; g.quad(P(R, b, -0.5), P(R, a, -0.5), P(R, a, kenar), P(R, b, kenar), DUVAR); g.quad(P(A.out, a, kenar), P(A.out, b, kenar), P(R, b, kenar), P(R, a, kenar), MERDIVEN); g.quad(P(A.out, a, ust), P(A.out, b, ust), P(A.out, b, kenar), P(A.out, a, kenar), DUVAR);
    bar(c, P(A.out + 0.12, a, kenar + 0.55), P(A.out + 0.12, b, kenar + 0.55), 0.035, BORU); if (lod < 2 && i % (lod ? 1 : 2) === 0) bar(c, P(A.out + 0.12, a, kenar), P(A.out + 0.12, a, kenar + 0.55), 0.03, BORU);
    const q = [P(A.out, a, 0), P(A.out, b, 0), P(R, b, 0), P(R, a, 0)]; c.solidRing(q.flatMap((v) => [v[0], v[2]]), Math.min(...q.map((v) => v[1])) - 1, Math.max(...q.map((v) => v[1])) + kenar + 0.6);
  }
  // merdivenin iki yanında sıraların açıkta kalan yan yüzü (yarım basamak alçakta kalır)
  for (const m of STAIRS) for (const s of [-1, 1]) { const d = m + s * STAIR_HALF; if (d < A.from + 0.1 || d > A.to - 0.1) continue; for (let k = 0; k < A.rows; k++) { const r = A.in + k * ROW_DEPTH, h1 = (k + 1) * A.rise, h0 = h1 - A.rise / 2, q = [P(r, d, h0), P(r + ROW_DEPTH / 2, d, h0), P(r + ROW_DEPTH / 2, d, h1), P(r, d, h1)] as const; if (s < 0) g.quad(q[0], q[1], q[2], q[3], ALIN); else g.quad(q[1], q[0], q[3], q[2], ALIN); } }
  // yayın iki ucu: basamaklı yan yüz ve eğik korkuluk
  for (const [d, s] of [[A.from, -1], [A.to, 1]] as const) {
    for (let k = 0; k < A.rows; k++) { const r = A.in + k * ROW_DEPTH, h = (k + 1) * A.rise, q = [P(r, d, -0.3), P(r + ROW_DEPTH, d, -0.3), P(r + ROW_DEPTH, d, h), P(r, d, h)] as const; if (s > 0) g.quad(q[0], q[1], q[2], q[3], DUVAR); else g.quad(q[1], q[0], q[3], q[2], DUVAR); }
    for (const e of [0.5, 0.95]) bar(c, P(A.in + 0.5, d, e), P(A.out, d, ust + e), 0.03, BORU);
    for (let k = 0; k < A.rows; k++) { const r = A.in + 0.5 + k * ROW_DEPTH, r1 = Math.min(A.out, r + ROW_DEPTH), h = ((k + 0.5) / A.rows) * ust; if (lod < 2) bar(c, P(r, d, h - 0.3), P(r, d, ((r - A.in - 0.5) / (A.out - A.in - 0.5)) * ust + 0.95), 0.028, BORU); const w = 0.05 / r * 57.3, q = [P(r, d - w, 0), P(r, d + w, 0), P(r1, d + w, 0), P(r1, d - w, 0)]; c.solidRing(q.flatMap((v) => [v[0], v[2]]), q[0]![1] - 1, q[0]![1] + h + 1.1); }
  }
  // sahne: ortası oyuk yarım daire
  const S = A.stage, m = lod === 2 ? 8 : lod ? 14 : 26;
  for (let i = 0; i < m; i++) { const a = S.dir - 90 + (180 * i) / m, b = S.dir - 90 + (180 * (i + 1)) / m; g.quad(P(S.bay, a, S.up), P(S.bay, b, S.up), P(S.r, b, S.up), P(S.r, a, S.up), SAHNE); g.quad(P(S.r, b, -0.2), P(S.r, a, -0.2), P(S.r, a, S.up), P(S.r, b, S.up), DERZ); g.quad(P(S.bay, a, -0.2), P(S.bay, b, -0.2), P(S.bay, b, S.up), P(S.bay, a, S.up), DERZ); }
  for (const [d, s] of [[S.dir - 90, 1], [S.dir + 90, -1]] as const) { const q = [P(S.bay, d, -0.2), P(S.r, d, -0.2), P(S.r, d, S.up), P(S.bay, d, S.up)] as const; if (s > 0) g.quad(q[1], q[0], q[3], q[2], DERZ); else g.quad(q[0], q[1], q[2], q[3], DERZ); }
  if (lod === 2) return;
  // bej taş yolun koyu derzleri, dairenin kenarı
  const serit = (r0: number, r1: number, d: number): void => { const w = 0.05, a = P(r0, d - (w / r0) * 57.3, 0.03), b = P(r0, d + (w / r0) * 57.3, 0.03), e = P(r1, d + (w / r1) * 57.3, 0.03), f = P(r1, d - (w / r1) * 57.3, 0.03); g.quad(a, b, e, f, DERZ); };
  for (let i = 0; i < 16; i++) serit(S.r + 0.05, A.in - 0.05, 19 + i * 22.5); for (let i = 0; i < 32; i++) { const a = S.dir + 90 + (180 * i) / 32, b = S.dir + 90 + (180 * (i + 1)) / 32; g.quad(P(S.r - 0.05, a, 0.03), P(S.r - 0.05, b, 0.03), P(S.r + 0.05, b, 0.03), P(S.r + 0.05, a, 0.03), DERZ); }
  // dış duvarda koyu kapı ve küçük pencere (otoparka bakan yan)
  const yuz = (d0: number, d1: number, h0: number, h1: number): void => g.quad(P(A.out + 0.28, d1, h0), P(A.out + 0.28, d0, h0), P(A.out + 0.28, d0, h1), P(A.out + 0.28, d1, h1), KOYU); yuz(-38, -34.8, 0, 2.1); yuz(-24, -21.8, 1.3, 1.95);
}
export const AMFI_MODEL: Record<string, (c: Ctx) => void> = { e78: amfi };
