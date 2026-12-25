import { clamp } from '../../math';
import type { Shell } from '../shell';

/**
 * How open every place of a model is to its surroundings, 0..1: dark in wheel arches, gaps, under the floor and in the
 * footwells. The model is filled into a grid of little cubes, the grid is blurred twice, and each point looks a hand's
 * breadth and an arm's length away from the surface how much stands there.
 */
export function openness(shells: Shell[], half: [number, number, number]): (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number {
  const H = 0.05;
  const pad = 7;
  const [nx, ny, nz] = [Math.ceil((half[0] * 2) / H) + pad * 2, Math.ceil(half[1] / H) + pad * 2, Math.ceil((half[2] * 2) / H) + pad * 2];
  const [ox, oy, oz] = [-(nx * H) / 2, -pad * H, -(nz * H) / 2];
  const g = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  for (const s of shells)
    s.points(0.045, (x, y, z) => {
      const i = Math.floor((x - ox) / H);
      const j = Math.floor((y - oy) / H);
      const k = Math.floor((z - oz) / H);
      if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) g[at(i, j, k)] = 1;
    });
  // The road.
  for (let k = 0; k < nz; k++) for (let j = 0; j < pad; j++) for (let i = 0; i < nx; i++) g[at(i, j, k)] = 0.55;
  const blur = (src: Float32Array, r: number) => {
    let a = src;
    const size = a.length;
    for (const [step, count] of [[1, nx], [nx, ny], [nx * ny, nz]] as const) {
      const b = new Float32Array(size);
      const [k, line, ahead] = [1 / (2 * r + 1), step * count, (r + 1) * step];
      for (let block = 0; block < size; block += line)
        for (let start = block; start < block + step; start++) {
          const last = start + line;
          let sum = 0;
          for (let q = 0; q <= r; q++) sum += a[start + q * step]!;
          for (let at = start; at < last; at += step) {
            b[at] = sum * k;
            if (at + ahead < last) sum += a[at + ahead]!;
            if (at - r * step >= start) sum -= a[at - r * step]!;
          }
        }
      a = b;
    }
    return a;
  };
  const near = blur(g, 1);
  const wide = blur(blur(g, 3), 2);
  const read = (a: Float32Array, x: number, y: number, z: number) => {
    const u = clamp((x - ox) / H - 0.5, 0, nx - 1.001);
    const v = clamp((y - oy) / H - 0.5, 0, ny - 1.001);
    const w = clamp((z - oz) / H - 0.5, 0, nz - 1.001);
    const [i, j, k] = [Math.floor(u), Math.floor(v), Math.floor(w)];
    const [p, q, r] = [u - i, v - j, w - k];
    const o = at(i, j, k);
    const row = (n: number) => a[n]! * (1 - p) + a[n + 1]! * p;
    const face = (n: number) => row(n) * (1 - q) + row(n + nx) * q;
    return face(o) * (1 - r) + face(o + nx * ny) * r;
  };
  return (x, y, z, a, b, c) => {
    const s = read(near, x + a * 0.13, y + b * 0.13, z + c * 0.13);
    const l = read(wide, x + a * 0.42, y + b * 0.42, z + c * 0.42);
    return clamp((1 - clamp(s * 1.6 - 0.04, 0, 0.72)) * (1 - clamp(l * 2.1 - 0.05, 0, 0.78)), 0.05, 1);
  };
}
