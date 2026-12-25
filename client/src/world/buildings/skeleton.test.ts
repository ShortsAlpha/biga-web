import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ringArea, roofShape, skeleton } from './skeleton';
import { Rng } from './rng';

const SHAPES: Record<string, number[]> = {
  kare: [0, 0, 0, 10, 10, 10, 10, 0],
  dikdortgen: [0, 0, 0, 8, 14, 8, 14, 0],
  L: [0, 0, 0, 20, 8, 20, 8, 9, 18, 9, 18, 0],
  T: [0, 0, 0, 6, 7, 6, 7, 16, 13, 16, 13, 6, 20, 6, 20, 0],
  U: [0, 0, 0, 20, 6, 20, 6, 7, 14, 7, 14, 20, 20, 20, 20, 0],
  arti: [6, 0, 6, 6, 0, 6, 0, 12, 6, 12, 6, 18, 12, 18, 12, 12, 18, 12, 18, 6, 12, 6, 12, 0],
  yamuk: [0, 0, 3, 11, 14, 13, 17, -2],
  kama: [0, 0, 2, 25, 6, 25.3],
};
function checkRoof(p: number[], blocked: boolean[] = p.map(() => false), eave = 0.5) {
  const r = roofShape(p, blocked, eave, 50);
  const area = ringArea(r.ring);
  let sum = 0;
  for (const q of r.sk.quads) {
    for (const v of Object.values(q)) expect(Number.isFinite(v)).toBe(true);
    sum += ringArea([q.ax, q.az, q.bx, q.bz, q.cx, q.cz, q.dx, q.dz]);
  }
  for (const c of r.sk.caps) sum += ringArea(c.ring);
  expect(Math.abs(sum - area)).toBeLessThan(Math.max(0.16, area * 0.011));
  return r;
}

describe('düz iskelet', () => {
  for (const [name, p] of Object.entries(SHAPES)) it(`${name}: yüzler tabanı eksiksiz örter`, () => {
    expect(ringArea(p)).toBeGreaterThan(0);
    const r = checkRoof(p);
    expect(r.sk.caps.length).toBe(0); // düz kapağa düşmedi
    expect(new Set(r.sk.quads.map((q) => q.edge)).size).toBe(r.src.length); // her kenarın yüzü var
  });
  it('karenin tepesi kenar yarısında', () => expect(skeleton(SHAPES.kare!, [1, 1, 1, 1], 99).maxT).toBeCloseTo(5, 3));
  it('kalkan duvarlı sıra ev iki yüzlü çıkar', () => {
    const r = checkRoof(SHAPES.dikdortgen!, [false, true, false, true]);
    expect(r.weight).toEqual([1, 0, 1, 0]);
    expect(r.sk.ridges.length).toBeGreaterThan(0);
  });
  it('yükseklik sınırında düz kapak', () => {
    const r = roofShape(SHAPES.kare!, [], 0, 2);
    expect(r.sk.caps.length).toBe(1);
    expect(ringArea(r.sk.caps[0]!.ring)).toBeCloseTo(36, 1);
  });
  it('rastgele yıldız çokgenler', () => {
    const rng = new Rng(7);
    let flat = 0;
    for (let k = 0; k < 400; k++) {
      const n = 4 + rng.int(12), p: number[] = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rng.range(-0.2, 0.2) / n, r = rng.range(4, 14);
        p.push(Math.round(Math.cos(a) * r * 10) / 10, Math.round(-Math.sin(a) * r * 10) / 10);
      }
      if (ringArea(p) < 5) continue;
      if (checkRoof(p, p.map(() => rng.chance(0.2))).sk.quads.length === 0) flat++;
    }
    expect(flat).toBeLessThan(12);
  });
});

const world = fileURLToPath(new URL('../../../public/world/world.json', import.meta.url));
describe.skipIf(!existsSync(world))('gerçek tabanlar', () => {
  it('bütün binalar', () => {
    const d = JSON.parse(readFileSync(world, 'utf8')) as { buildings: { p: number[]; id: string }[] };
    const flat: string[] = [];
    for (const b of d.buildings) if (roofShape(b.p, [], 0.5, 50).sk.quads.length === 0) flat.push(b.id);
    console.log(`bina ${d.buildings.length}, düz kapağa düşen ${flat.length}`, flat.slice(0, 8));
    expect(flat.length).toBeLessThan(d.buildings.length * 0.01);
  });
});
