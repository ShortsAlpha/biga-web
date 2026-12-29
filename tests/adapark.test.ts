import { beforeAll, describe, expect, it } from 'vitest';
import { shapeOf } from '../client/src/game/car';
import { SPECS } from '../client/src/game/specs';
import { makeWalker, stepWalker } from '../client/src/game/walker';
import { ADA_COURSE, ADA_FLOORS, ADA_FLOWER, ADA_PIECES, ADA_ROUND, ADA_STREET, ADA_TREES, ADA_WALK, adaLawn, beside } from '../client/src/world/adapark';
import { inPoly, lineAt, lineLen } from '../client/src/world/geo';
import { solids } from './sokak';
import { real, town as data } from './laidout';

describe.skipIf(!real)('Adapark', () => {
  let S: ReturnType<typeof solids>;
  beforeAll(() => { S = solids(); }, 300_000);
  const free = (x: number, z: number, r: number): boolean => !S.ground.collide(x, z, r, S.ground.groundAt(x, z) + 0.1).hit;
  /** Places along a line where a circle of radius `r` does not fit. */
  const blocked = (p: number[], r: number, off: readonly number[] = [0]): string[] => { const out: string[] = []; for (let t = 0.5, L = lineLen(p); t < L; t += 0.8) { const [x, z, dx, dz] = lineAt(p, t); for (const o of off) { const a = x - dz * o, b = z + dx * o; if (!free(a, b, r)) out.push(`${a.toFixed(1)}, ${b.toFixed(1)}`); } } return out; };

  it('the river walk is free over its whole length, and dry', () => {
    expect(blocked([...ADA_WALK], 0.35, [-2, 0, 2])).toEqual([]);
    const wet: string[] = []; for (const o of [-3.4, 0, 3.4]) { const p = beside(ADA_WALK, o, undefined, undefined, 3); for (let i = 0; i < p.length; i += 2) if (S.surface.inWater(p[i]!, p[i + 1]!, 1)) wet.push(`${p[i]}, ${p[i + 1]}`); } expect(wet).toEqual([]);
  });
  it('the two walks of the map lead through it, from the street to the river and back to the street', () => {
    for (const id of ['w1305535362', 'w1305535363']) { const r = data.roads.find((q) => q.id === id)!; expect(r, id).toBeTruthy(); expect(blocked(r.p, 0.35), id).toEqual([]); for (const e of [r.p.slice(0, 2), r.p.slice(-2)]) expect(Math.min(...data.roads.filter((q) => q.id !== id).flatMap((q) => Array.from({ length: q.p.length / 2 }, (_, i) => Math.hypot(q.p[i * 2]! - e[0]!, q.p[i * 2 + 1]! - e[1]!)))), id).toBeLessThan(0.2); }
  });
  it('one gets in from the street at the gate, at the brown paths and at the round plaza', () => {
    for (const p of [[-302.5, -804, -297, -802.6, -288, -807.4], [-294.8, -791.4, -275.4, -779.4, -258.3, -768], [-253, -718, -238.6, -735], [-281, -1080, -270, -1080], [-206.4, -648.4, -205, -654.5]]) expect(blocked(p, 0.35), p.slice(0, 2).join(', ')).toEqual([]);
  });
  it('cars, minibuses and buses drive Bahtiyar Çavuş past it in both directions', () => {
    const bad = new Set<string>(), street = ADA_STREET.slice(0, -2);
    for (const kind of ['sedan', 'minibus', 'otobus'] as const) { const { at, r } = shapeOf(SPECS[kind]); for (const o of [-1.4, 1.4]) for (let t = 8, L = lineLen(street); t < L - 8; t += 0.6) { const [x, z, dx, dz] = lineAt(street, t); for (const f of at) { const a = x + dx * f - dz * o, b = z + dz * f + dx * o; if (!free(a, b, r)) bad.add(`${kind} ${a.toFixed(0)}, ${b.toFixed(0)}`); } } }
    expect([...bad]).toEqual([]);
  });
  it('nothing stands in the way or in another thing: lamps, benches and trees keep off the street and the river', () => {
    const bad: string[] = []; for (const [k, x, z] of [...ADA_PIECES.map((q) => [q[0], q[1], q[2]] as const), ...ADA_TREES.map((q) => [q[0], q[1], q[2]] as const)]) { const n = S.surface.near(x, z); if (n.c < 0.3 || S.surface.inWater(x, z, 0.5)) bad.push(`${k} ${x}, ${z}`); } expect(bad).toEqual([]);
    const paths = ADA_FLOORS.filter((q) => q.c === 30 || q.c === 51); expect(ADA_TREES.filter(([, x, z]) => paths.some((q) => inPoly(x, z, q.p))).map((q) => q.slice(0, 3).join(' '))).toEqual([]);
  });
  it('grass grows on the lawns and not on what is paved', () => {
    expect(adaLawn(-250, -745)).toBe(true); expect(adaLawn(ADA_FLOWER[0] + 9, ADA_FLOWER[1])).toBe(false); expect(adaLawn(ADA_ROUND[0], ADA_ROUND[1])).toBe(false); expect(adaLawn(-20, 0)).toBeUndefined();
  });
  it('the climbing board can be climbed: up one side, down the other', () => {
    const { at, u } = ADA_COURSE, P = (s: number, k: number): [number, number] => [at[0] + u[0] * s + u[1] * k, at[1] + u[1] * s - u[0] * k];
    const ground = { groundAt: (a: number, b: number, y?: number) => S.ground.groundAt(a, b, y) + S.surface.lift(a, b), collide: S.ground.collide.bind(S.ground) };
    for (const k of [1.75, 5]) {
      const [x, z] = P(21.2, k), w = makeWalker(x, ground.groundAt(x, z), z, 0), low = w.y; let high = 0;
      for (let i = 0; i < 60 * 8; i++) { stepWalker(w, { dx: u[0], dz: u[1], run: false, jump: false }, ground, [], null, 1 / 60); high = Math.max(high, w.y - low); if ((w.x - at[0]) * u[0] + (w.z - at[1]) * u[1] > 25.9) break; }
      expect(high, `lane ${k}`).toBeGreaterThan(1.6); expect((w.x - at[0]) * u[0] + (w.z - at[1]) * u[1], `lane ${k}`).toBeGreaterThan(25.8); expect(Math.abs(w.y - low)).toBeLessThan(0.4);
    }
  });
});
