import { describe, expect, it } from 'vitest';
import { figure, type Level } from '../client/src/game/models/body/figure';
import { newPose, poseOf, randomLook, stride } from '../client/src/game/models/human';
import { random } from '../client/src/game/math';

describe('the body', () => {
  it.each([0, 1, 2] as Level[])('lines up corner by corner in every shape at level %i', (level) => {
    const base = figure(level, { fem: 0, fat: 0, cut: 0 });
    for (const s of [{ fem: 1, fat: 0, cut: 0 }, { fem: 0, fat: 1, cut: 0 }, { fem: 0, fat: 0, cut: 1 }]) {
      const o = figure(level, s);
      expect(o.slot.join() === base.slot.join() && o.need.join() === base.need.join()).toBe(true);
      expect(o.pos).toHaveLength(base.pos.length);
    }
    expect(base.pos.every(Number.isFinite) && base.nor.every(Number.isFinite)).toBe(true);
    let low = Infinity;
    let high = -Infinity;
    for (let i = 1; i < base.pos.length; i += 3) (low = Math.min(low, base.pos[i]!)), (high = Math.max(high, base.pos[i]!));
    expect(low).toBeGreaterThan(-0.004);
    expect(low).toBeLessThan(0.012);
    expect(high).toBeLessThan(1.83);
  });

  it('has no slits: every tube closes where it began', () => {
    // Along the seams at the back of trunk and head each corner has to have a twin at the same place.
    for (const style of [0, 1, 2, 3, 4]) {
      const c = figure(2, { fem: 0, fat: 0.4, cut: 0.5 }, { style, wear: [0, 0, 0] });
      const edges = new Map<string, number>();
      const key = (i: number) => `${Math.round(c.pos[i * 3]! * 2e4)},${Math.round(c.pos[i * 3 + 1]! * 2e4)},${Math.round(c.pos[i * 3 + 2]! * 2e4)}`;
      for (let t = 0; t < c.slot.length; t += 3) {
        // The upper garment only, between hem and collar.
        if (c.slot[t] !== 1 || c.need[t] || Math.max(c.pos[t * 3 + 1]!, c.pos[t * 3 + 4]!, c.pos[t * 3 + 7]!) > 1.44 || Math.min(c.pos[t * 3 + 1]!, c.pos[t * 3 + 4]!, c.pos[t * 3 + 7]!) < 0.95) continue;
        for (const [a, b] of [[t, t + 1], [t + 1, t + 2], [t + 2, t]] as const) {
          const [p, q] = [key(a), key(b)];
          if (p !== q) edges.set(p < q ? `${p}|${q}` : `${q}|${p}`, (edges.get(p < q ? `${p}|${q}` : `${q}|${p}`) ?? 0) + 1);
        }
      }
      // Only the two rims of the piece that was looked at are open.
      const open = [...edges].filter(([, n]) => n === 1).map(([k]) => Number(k.split(',')[1]) / 2e4);
      expect(open.every((y) => y < 1.0 || y > 1.38)).toBe(true);
    }
  });

  it('is dressed: every look keeps a face, a top, trousers or a skirt, and shoes', () => {
    for (let i = 0; i < 8; i++) {
      const l = randomLook(random(i));
      const c = figure(1, l.shape, { style: l.style, wear: [l.wear.top, l.wear.bottom, l.wear.cut] });
      for (const slot of [0, 1, 2, 3, 4]) expect(c.slot.filter((s) => s === slot).length).toBeGreaterThan(100);
      expect(c.slot.length / 3).toBeLessThan(9000);
    }
  });
});

describe('hair and head wear', () => {
  /** Height of the highest triangle of a slot over a place, looking straight down. */
  const top = (c: ReturnType<typeof figure>, slot: number, x: number, z: number) => {
    let best = -Infinity;
    for (let t = 0; t < c.slot.length; t += 3) {
      // Only the head; everything else is far below.
      if (c.slot[t] !== slot || c.pos[t * 3 + 1]! < 1.68) continue;
      const [ax, ay, az, bx, by, bz, qx, qy, qz] = c.pos.slice(t * 3, t * 3 + 9) as [number, number, number, number, number, number, number, number, number];
      const d = (bz - qz) * (ax - qx) + (qx - bx) * (az - qz);
      if (Math.abs(d) < 1e-14) continue;
      const u = ((bz - qz) * (x - qx) + (qx - bx) * (z - qz)) / d;
      const v = ((qz - az) * (x - qx) + (ax - qx) * (z - qz)) / d;
      if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9) best = Math.max(best, u * ay + v * by + (1 - u - v) * qy);
    }
    return best;
  };
  it.each([[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [3, 0], [4, 0]])('style %i, cut %i covers the crown at every level', (style, cut) => {
    for (const level of [0, 1, 2] as Level[]) {
      const c = figure(level, { fem: style === 1 || style === 2 || style === 4 ? 1 : 0, fat: 0, cut: 0 }, { style, wear: [1, 1, cut] });
      let least = Infinity;
      for (let i = 0; i < 12; i++) {
        const r = 0.052 * Math.sqrt(i / 12);
        const [x, z] = [Math.cos(i * 2.4) * r, 0.012 + Math.sin(i * 2.4) * r];
        least = Math.min(least, top(c, 4, x, z) - top(c, 0, x, z));
      }
      expect(least).toBeGreaterThan(0.001);
    }
  });
});

describe('walking', () => {
  /** Height of heel and ball of both feet over the ground, as the skeleton puts them. */
  const soles = (r: Float32Array, hip: number) =>
    [[7, 8, 11], [9, 10, 12]].flatMap(([leg, shin, foot]) => {
      const a = r[leg! * 3]! + r[0]!;
      const b = a + r[shin! * 3]!;
      const c = b + r[foot! * 3]!;
      const side = Math.cos(r[leg! * 3 + 2]! + r[2]!);
      const ankle = 0.9 + hip - (0.4 * Math.cos(a) + 0.415 * Math.cos(b)) * side;
      return [0.07, -0.13].map((z) => ankle - 0.085 * Math.cos(c) - z * Math.sin(c));
    });
  it.each(['dur', 'yuru', 'konus'] as const)('%s: one foot is always on the ground, none in it', (move) => {
    for (let i = 0; i < 200; i++) {
      const p = poseOf(move, i * 0.1, newPose());
      const low = Math.min(...soles(p.r, p.hip[1]));
      expect(Math.abs(low)).toBeLessThan(0.004);
    }
  });
  it('running leaves the ground, but not far', () => {
    let most = 0;
    for (let i = 0; i < 200; i++) {
      const p = poseOf('kos', i * 0.0628, newPose());
      const low = Math.min(...soles(p.r, p.hip[1]));
      expect(low).toBeGreaterThan(-0.004);
      most = Math.max(most, low);
    }
    expect(most).toBeGreaterThan(0.02);
    expect(most).toBeLessThan(0.08);
  });
  it('has no jumps in it, and steps get longer with speed', () => {
    for (const move of ['yuru', 'kos'] as const) {
      let most = 0;
      let last = poseOf(move, 0, newPose());
      for (let i = 1; i <= 400; i++) {
        const p = poseOf(move, (i / 200) * Math.PI * 2, newPose());
        for (let k = 0; k < p.r.length; k++) most = Math.max(most, Math.abs(p.r[k]! - last.r[k]!));
        last = p;
      }
      expect(most).toBeLessThan(0.12);
    }
    expect(stride(1.4)).toBeLessThan(stride(2.1));
  });
});
