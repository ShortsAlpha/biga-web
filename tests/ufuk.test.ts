import { describe, expect, it } from 'vitest';
import { duvarlar } from '../client/src/world/buildings/duvar';
import { GROUPS, newOut, ROW } from '../client/src/world/buildings/geo';
import { squares } from '../client/src/world/karo';
import type { MeshData } from '../client/src/world/layers';
import { Horizon, SAVING } from '../client/src/world/ufuk';
import { real, town } from './tarama';

/** A wall along x at z = -10, outside towards the eye at the origin (z grows to the south), given in metres. */
const wall = (x0: number, x1: number, z: number, top: number) => [x0, z, x1, z, top].map((v) => v * 10);
const see = (...w: number[][]) => {
  const h = new Horizon(Int16Array.from(w.flat()));
  h.on = true;
  h.look(0, 1.7, 0);
  return h;
};

describe('what a row of houses hides', () => {
  it('only what stands completely behind it and stays below its edge', () => {
    const h = see(wall(-20, 20, -10, 8));
    expect(h.hides(-5, -40, 5, -30, 6)).toBe(true);
    expect(h.hides(-5, -40, 5, -30, 30)).toBe(false); // a tower looks over it
    expect(h.hides(-5, -9, 5, -7, 3)).toBe(false); // in front of the wall
    expect(h.hides(-5, -14, 5, -6, 3)).toBe(false); // half in front
    expect(h.hides(60, -40, 90, -30, 3)).toBe(false); // beside it
    expect(h.hides(-5, 30, 5, 40, 3)).toBe(false); // behind the eye
  });
  it('from high above, as from the map, a yard stays visible', () => {
    const h = see(wall(-20, 20, -10, 8));
    h.look(0, 260, 0);
    expect(h.hides(-5, -20, 5, -14, 5)).toBe(false); // hardly anything lies in the shade of a wall seen so steeply
    expect(h.hides(30, 5, 40, 15, 5)).toBe(false); // and nothing where there is no wall at all
  });
  it('a gap between two houses stays open, two that touch leave none', () => {
    expect(see(wall(-20, -0.6, -10, 8), wall(0.6, 20, -10, 8)).hides(-5, -60, 5, -50, 4)).toBe(false);
    expect(see(wall(-20, 0.3, -10, 8), wall(0.3, 20, -10, 8)).hides(-5, -60, 5, -50, 4)).toBe(true);
  });
  it('a wall seen from its back does not count, and switched off nothing is hidden', () => {
    expect(see([20, -10, -20, -10, 8].map((v) => v * 10)).hides(-5, -40, 5, -30, 3)).toBe(false);
    const h = see(wall(-20, 20, -10, 8));
    h.on = false;
    expect(h.hides(-5, -40, 5, -30, 3)).toBe(false);
  });
});

describe('ground tiles in squares', () => {
  it('keep every triangle exactly once', () => {
    const pos: number[] = [], idx: number[] = [];
    for (let i = 0; i < 400; i++) {
      const x = (i * 37) % 250, z = (i * 91) % 250;
      idx.push(pos.length / 3, pos.length / 3 + 1, pos.length / 3 + 2);
      pos.push(x, 0, z, x + 2, 1, z, x, 0, z + 2);
    }
    const d = { pos: new Float32Array(pos), idx: new Uint32Array(idx) } as MeshData;
    const q = squares(d, 250);
    expect(q.from.at(-1)).toBe(idx.length);
    const first = Array.from({ length: 400 }, (_, i) => d.idx[i * 3]! / 3).sort((a, b) => a - b);
    expect(first).toEqual(Array.from({ length: 400 }, (_, i) => i));
  });
});

describe.skipIf(!real || !SAVING)('in the real town', () => {
  if (!real || !SAVING) return;
  const T = town();
  const near = (k: number, r: number) => Math.hypot(T.builder.prep[k]!.cx, T.builder.prep[k]!.cz) < r;
  const all = T.builder.prep.map((_, k) => k).filter((k) => near(k, 330));

  it('the groups of a house hold all its triangles', () => {
    for (const k of all.filter((_, i) => i % 9 === 0)) {
      const a = newOut(), b = newOut();
      T.builder.one(a, k, 0);
      const rows = T.builder.near(b, [k], 0);
      if (!rows.length) continue;
      expect(rows).toHaveLength(ROW);
      expect(rows.slice(1, 1 + GROUPS * 2).reduce((q, v) => q + v, 0)).toBe(a.solid.ni);
      const sum = (o: typeof a) => { const g = o.solid.raw(); let s = 0; for (const i of g.index) s += i; return s; };
      expect(sum(b)).toBe(sum(a));
    }
  });

  it('whatever is called hidden lies behind a real wall', () => {
    const h = new Horizon(duvarlar(T.builder, 330));
    h.on = true;
    // All triangles of the houses, by squares of 10 m on the ground.
    const p: Float32Array[] = [], grid = new Map<string, [number, number][]>();
    for (const k of all) {
      const o = newOut();
      T.builder.one(o, k, 1);
      const g = o.solid.raw(), n = p.push(g.position) - 1;
      for (let i = 0; i < g.index.length; i += 3) {
        const v = [0, 1, 2].map((q) => g.index[i + q]! * 3), xs = v.map((q) => g.position[q]!), zs = v.map((q) => g.position[q + 2]!);
        const t = tris.push([n, ...v] as [number, number, number, number]) - 1;
        for (let a = Math.floor(Math.min(...xs) / 10); a <= Math.floor(Math.max(...xs) / 10); a++) for (let b = Math.floor(Math.min(...zs) / 10); b <= Math.floor(Math.max(...zs) / 10); b++) { const key = `${a},${b}`, l = grid.get(key); if (l) l.push([t, 0]); else grid.set(key, [[t, 0]]); }
      }
    }
    /** Does a ray from the eye to a point meet a triangle? */
    const blocked = (e: number[], q: number[]): boolean => {
      const d = [q[0]! - e[0]!, q[1]! - e[1]!, q[2]! - e[2]!], len = Math.hypot(d[0]!, d[2]!), seen = new Set<string>();
      for (let s = 0; s <= len; s += 2) {
        const key = `${Math.floor((e[0]! + (d[0]! * s) / len) / 10)},${Math.floor((e[2]! + (d[2]! * s) / len) / 10)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        for (const [t] of grid.get(key) ?? []) {
          const [n, a, b, c] = tris[t]!, P = p[n]!, u = [P[b]! - P[a]!, P[b + 1]! - P[a + 1]!, P[b + 2]! - P[a + 2]!], v = [P[c]! - P[a]!, P[c + 1]! - P[a + 1]!, P[c + 2]! - P[a + 2]!];
          const hx = d[1]! * v[2]! - d[2]! * v[1]!, hy = d[2]! * v[0]! - d[0]! * v[2]!, hz = d[0]! * v[1]! - d[1]! * v[0]!, A = u[0]! * hx + u[1]! * hy + u[2]! * hz;
          if (Math.abs(A) < 1e-9) continue;
          const f = 1 / A, sx = e[0]! - P[a]!, sy = e[1]! - P[a + 1]!, sz = e[2]! - P[a + 2]!, U = f * (sx * hx + sy * hy + sz * hz);
          if (U < -1e-4 || U > 1.0001) continue;
          const qx = sy * u[2]! - sz * u[1]!, qy = sz * u[0]! - sx * u[2]!, qz = sx * u[1]! - sy * u[0]!, V = f * (d[0]! * qx + d[1]! * qy + d[2]! * qz), W = f * (v[0]! * qx + v[1]! * qy + v[2]! * qz);
          if (V >= -1e-4 && U + V <= 1.0001 && W > 0 && W < 1) return true;
        }
      }
      return false;
    };
    let asked = 0, hidden = 0;
    const open: string[] = [];
    for (const [x, z] of [[-31, 122], [-29, 200], [-55, 155], [-78, 212], [6, 263], [52, 205], [13, -92], [19, -41], [70, -5], [52, 74], [69, 44], [-40, 98]] as const) {
      const e = [x, T.heightAt(x, z) + 2.4, z];
      h.look(e[0]!, e[1]!, e[2]!);
      for (let i = 0; i < 260; i++) {
        const a = i * 2.39996, r = 14 + ((i * 7) % 150), tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r, y = T.heightAt(tx, tz) + (i % 4) * 1.5;
        if (Math.hypot(tx, tz) > 300) continue;
        asked++;
        if (!h.hidesAt(tx, tz, 0.5, y + 0.5)) continue;
        hidden++;
        if (!blocked(e, [tx, y + 0.4, tz])) open.push(`${x},${z} -> ${tx.toFixed(0)},${tz.toFixed(0)} (${y.toFixed(1)})`);
      }
    }
    expect(hidden).toBeGreaterThan(asked * 0.4); // else it is not worth the trouble
    expect(open.length / hidden).toBeLessThan(0.004); // cracks thinner than a pixel
  }, 300_000);
});
const tris: [number, number, number, number][] = [];
