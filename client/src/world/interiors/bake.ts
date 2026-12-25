/** Works out shade, lamp light and daylight for every corner of a room. No three.js: runs in bake.worker.ts. */
export interface Block { x: number; z: number; hx: number; hz: number; c: number; s: number; y0: number; y1: number }
export interface BakeInput {
  p: number[]; zones: { p: number[]; a: number; gx: number; gz: number }[]; y: number; ceil: number; blocks: Block[]; /** x, y, z of small things that take one light for all their corners. */ items: Float32Array;
  /** x, y, z, strength, length of a tube. */ lamps: number[][]; /** Parts of doors and windows: middle, direction inwards, area. */ lights: { x: number; y: number; z: number; nx: number; nz: number; a: number }[];
  meshes: { pos: Float32Array; nor: Float32Array; item: Int32Array }[];
}
const inside = (p: number[], x: number, z: number) => { let c = false; for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) if (p[i + 1]! > z !== p[j + 1]! > z && x < ((p[j]! - p[i]!) * (z - p[i + 1]!)) / (p[j + 1]! - p[i + 1]!) + p[i]!) c = !c; return c; };

/** Per mesh four bytes a corner: shade, lamps, daylight as square roots (the last two up to 2), and 255. */
export function bake(q: BakeInput): Uint8Array[] {
  const { blocks, p, ceil } = q, n = p.length / 2, walls = Array.from({ length: n }, (_, e) => [p[e * 2]!, p[e * 2 + 1]!, p[((e + 1) % n) * 2]!, p[((e + 1) % n) * 2 + 1]!] as const);
  const floor = (x: number, z: number) => { for (const f of q.zones) if (inside(f.p, x, z)) return f.a + f.gx * x + f.gz * z; return q.y; };
  /** Nearest box along a ray, or `far`. */
  const hit = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number, any: boolean): number => {
    for (const b of blocks) {
      const rx = ox - b.x, rz = oz - b.z, px = rx * b.c - rz * b.s, pz = rx * b.s + rz * b.c, vx = dx * b.c - dz * b.s, vz = dx * b.s + dz * b.c; let t0 = 0.004, t1 = far;
      if (Math.abs(vx) < 1e-7) { if (px < -b.hx || px > b.hx) continue; } else { const a = (-b.hx - px) / vx, c = (b.hx - px) / vx; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); if (t0 >= t1) continue; }
      if (Math.abs(dy) < 1e-7) { if (oy < b.y0 || oy > b.y1) continue; } else { const a = (b.y0 - oy) / dy, c = (b.y1 - oy) / dy; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); if (t0 >= t1) continue; }
      if (Math.abs(vz) < 1e-7) { if (pz < -b.hz || pz > b.hz) continue; } else { const a = (-b.hz - pz) / vz, c = (b.hz - pz) / vz; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); if (t0 >= t1) continue; }
      far = t0; if (any) return far;
    } return far;
  };
  const R = 1.3, N = 14, dirs = Array.from({ length: N }, (_, i) => { const u = (i + 0.5) / N, a = i * 2.39996, r = Math.sqrt(u); return [r * Math.cos(a), Math.sqrt(1 - u), r * Math.sin(a)] as const; });
  /** `soft` counts light from the side too: small things stand for all their corners. */
  const at = (x: number, y: number, z: number, nx: number, ny: number, nz: number, soft: boolean): [number, number, number] => {
    const ox = x + nx * 0.012, oy = y + ny * 0.012, oz = z + nz * 0.012, up = Math.abs(ny) > 0.9, f = floor(ox, oz); let bx = up ? 0 : nz, by = up ? -nz : 0, bz = up ? ny : -nx; const l = Math.hypot(bx, by, bz) || 1; bx /= l; by /= l; bz /= l; const cx = ny * bz - nz * by, cy = nz * bx - nx * bz, cz = nx * by - ny * bx;
    let ao = 0; for (const [u, v, w] of dirs) {
      const dx = bx * u + nx * v + cx * w, dy = by * u + ny * v + cy * w, dz = bz * u + nz * v + cz * w; let t = hit(ox, oy, oz, dx, dy, dz, R, false); if (dy > 1e-4) t = Math.min(t, Math.max(0, (ceil - oy) / dy)); else if (dy < -1e-4) t = Math.min(t, Math.max(0, (oy - f) / -dy));
      for (const [ax, az, ex, ez] of walls) { const px = ex - ax, pz = ez - az, k = dx * pz - dz * px; if (Math.abs(k) < 1e-7) continue; const wx = ax - ox, wz = az - oz, a = (wx * pz - wz * px) / k, b = (wx * dz - wz * dx) / k; if (a > 0.004 && a < t && b >= 0 && b <= 1) t = a; } ao += Math.min(1, 0.18 + (0.82 * t) / R);
    } ao /= N;
    let lamp = 0; for (const [lx, ly, lz, k, tube] of q.lamps as [number, number, number, number, number][]) for (let e = tube ? -1 : 0; e < 2; e += 2) { const dx = lx + (e * tube) / 3 - ox, dy = ly - oy, dz = lz - oz, d = Math.hypot(dx, dy, dz), c = (dx * nx + dy * ny + dz * nz) / d, w = soft ? 0.5 + 0.5 * Math.max(0, c) : c; if (w > 0 && hit(ox, oy, oz, dx / d, dy / d, dz / d, d - 0.2, true) >= d - 0.21) lamp += ((tube ? k / 2 : k) * w) / (d * d + 0.35); }
    let win = 0; for (const g of q.lights) { const dx = g.x - ox, dy = g.y - oy, dz = g.z - oz, d = Math.hypot(dx, dy, dz) || 1e-3, c = (dx * nx + dy * ny + dz * nz) / d, w = soft ? 0.45 + 0.55 * Math.max(0, c) : c, b = -(dx * g.nx + dz * g.nz) / d; if (w > 0 && b > 0 && hit(ox, oy, oz, dx / d, dy / d, dz / d, d, true) >= d - 0.05) win += (g.a * w * b) / (3.1416 * (d * d + 0.3)); }
    return [ao, lamp, win];
  };
  const cache: [number, number, number][][] = [], SIX = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]] as const, it = q.items;
  return q.meshes.map(({ pos, nor, item }) => {
    const count = pos.length / 3, out = new Uint8Array(count * 4), put = (i: number, a: number, b: number, c: number) => { out[i * 4] = 255 * Math.sqrt(Math.min(1, a)); out[i * 4 + 1] = 255 * Math.sqrt(Math.min(1, b / 2)); out[i * 4 + 2] = 255 * Math.sqrt(Math.min(1, c / 2)); out[i * 4 + 3] = 255; };
    for (let i = 0; i < count; i++) {
      const nx = nor[i * 3]!, ny = nor[i * 3 + 1]!, nz = nor[i * 3 + 2]!, k = item[i]!; if (k < 0) { const v = at(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!, nx, ny, nz, false); put(i, v[0], v[1], v[2]); continue; }
      const c = (cache[k] ??= SIX.map((d) => at(it[k * 3]! + d[0] * 0.05, it[k * 3 + 1]!, it[k * 3 + 2]! + d[2] * 0.05, d[0], d[1], d[2], true))), w = [Math.max(0, ny) + 0.12, Math.max(0, nx), Math.max(0, -nx), Math.max(0, nz), Math.max(0, -nz)], under = ny < -0.5 ? 0.55 : 1; let s = 0, a = 0, b = 0, e = 0; for (let j = 0; j < 5; j++) { s += w[j]!; a += w[j]! * c[j]![0]; b += w[j]! * c[j]![1]; e += w[j]! * c[j]![2]; } put(i, (a / s) * under, (b / s) * under, (e / s) * under);
    } return out;
  });
}
