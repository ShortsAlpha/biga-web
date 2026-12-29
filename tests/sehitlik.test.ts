import { beforeAll, describe, expect, it } from 'vitest';
import { circles } from '../client/src/game/car';
import { SPECS } from '../client/src/game/specs';
import { CARS, buildLayout, STRIDE } from '../client/src/world/layout';
import { newOut } from '../client/src/world/buildings/geo';
import { GATE, inMemorial, MONUMENT, STONES, terraceLift, TREES } from '../client/src/world/sehitlik';
import { find, indexOf } from '../client/src/ui/search';
import { real, town as animals, zooOf } from './hayvan-sehir';
import { town as crowd, townsfolk, type Town } from './kacma';
import { solids } from './sokak';
import { town as built } from './tarama';

/** Biga Şehitliği: gezilir, içinde kimse oturmaz, satmaz, beklemez; hayvan ve araç giremez; hiçbir yerde ad yazmaz. */
describe.skipIf(!real)('Biga Şehitliği', () => {
  let S: ReturnType<typeof solids>;
  let T: Town;
  beforeAll(async () => { S = solids(); T = await crowd(); }, 600_000);

  /** Every place a circle of this size gets to from the street in front of the gate, on a net of 10 cm. */
  const reach = (r: number) => {
    const [X, Z, N, D] = [-512, -272, 760, 0.1];
    const seen = new Uint8Array(N * N);
    const at = (i: number, j: number): [number, number] => [X + i * D, Z + j * D];
    const list = [Math.round((GATE.x - 1.5 - X) / D) + N * Math.round((GATE.z + 3 - Z) / D)];
    seen[list[0]!] = 1;
    const ground = (x: number, z: number) => S.surface.groundAt(x, z, S.surface.h(x, z) + 0.4) + S.surface.lift(x, z);
    for (let k = 0; k < list.length; k++) {
      const [i, j] = [list[k]! % N, Math.floor(list[k]! / N)];
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const [p, q] = [i + a, j + b];
        if (p < 0 || q < 0 || p >= N || q >= N || seen[q * N + p]) continue;
        const [x, z] = at(p, q);
        if (S.ground.collide(x, z, r, ground(x, z)).hit) continue;
        seen[q * N + p] = 1;
        list.push(q * N + p);
      }
    }
    return { has: (x: number, z: number) => !!seen[Math.round((z - Z) / D) * N + Math.round((x - X) / D)], inside: list.filter((k) => inMemorial(...at(k % N, Math.floor(k / N)))).length, all: () => { let [free, lost] = [0, 0]; const where: string[] = []; for (let j = 0; j < N; j += 3) for (let i = 0; i < N; i += 3) { const [x, z] = at(i, j); if (!inMemorial(x, z) || S.ground.collide(x, z, r, ground(x, z)).hit) continue; free++; if (!seen[j * N + i]) { lost++; if (where.length < 8) where.push(`${x.toFixed(1)}, ${z.toFixed(1)}`); } } return { free, lost, where }; } };
  };
  it('ziyaretçi kapıdan girer, terasa ve anıta varır; içeride kapalı kalan yer yoktur', () => {
    const q = reach(0.3);
    expect(q.has(-460, -228)).toBe(true); // terrace
    expect([0, 1, 2, 3].some((i) => q.has(MONUMENT.x + Math.cos(i * 1.57) * 2.2, MONUMENT.z + Math.sin(i * 1.57) * 2.2))).toBe(true);
    const a = q.all();
    expect(a.free).toBeGreaterThan(5000);
    expect(a.lost, a.where.join(' | ')).toBeLessThan(a.free * 0.005);
    expect(terraceLift(-460, -228)).toBeGreaterThan(0.2);
  }, 120_000);
  it('hiçbir araç giremez, motosiklet de', () => {
    const slim = Math.min(...Object.values(SPECS).map((s) => circles(s).r));
    expect(slim).toBeLessThan(0.45);
    expect(reach(slim).inside).toBe(0);
  }, 120_000);
  it('sıralar taşların durduğu yerdedir; ağaç ve anıt boştadır', () => {
    expect(STONES.length).toBeGreaterThan(150);
    for (const s of STONES) {
      expect(inMemorial(s.x, s.z)).toBe(true);
      for (const t of TREES) expect(Math.hypot(t[1] - s.x, t[2] - s.z)).toBeGreaterThan(1);
      expect(S.ground.collide(s.x, s.z, 0.3, S.surface.h(s.x, s.z)).hit).toBe(true);
    }
  });
  it('içinde kimsenin yeri yok: insan, tezgâh, hayvan, araç, kendiliğinden ağaç', () => {
    const bad: string[] = [];
    const say = (what: string, x: number, z: number) => { if (inMemorial(x, z)) bad.push(`${what} ${x.toFixed(1)}, ${z.toFixed(1)}`); };
    for (const p of T.scene.people) if (!p.walk) say(p.kind, p.x, p.z);
    for (const q of T.scene.things) say(q.piece, q.x, q.z);
    const round = [[-470, -209], [-452, -230], [-490, -218], [-444, -250]].map(([x, z]) => ({ x: x!, z: z! }));
    for (let t = 0; t < 600; t += 7) for (const h of townsfolk(T, round, t)) say(h.kind, h.out.x, h.out.z);
    const { zoo } = zooOf(animals().around);
    for (const w of zoo.walkers) for (const s of w.spots) say(w.cins, s.x, s.z);
    for (const f of zoo.flocks) for (const s of f.sites) if (s.kind === 'yer') say(f.cins, s.x, s.z);
    const l = buildLayout(S.surface);
    for (const [k, v] of Object.entries(l.items)) for (let i = 0; i < v.length; i += STRIDE) say(CARS.includes(k as never) ? 'araç ' + k : k, v[i]!, v[i + 2]!);
    let trees = 0;
    for (let i = 0; i < l.trees.length; i += 8) if (inMemorial(l.trees[i + 1]!, l.trees[i + 3]!)) trees++;
    expect(bad).toEqual([]);
    expect(trees).toBeLessThanOrEqual(TREES.length);
  }, 300_000);
  it('hiçbir yerde yazı yok', () => {
    const { builder } = built();
    const k = builder.prep.findIndex((p) => p.b.id === 'e75');
    expect(k).toBeGreaterThan(-1);
    for (const lod of [0, 1, 2]) {
      const o = newOut();
      builder.one(o, k, lod);
      expect(o.solid.raw().index.length).toBeGreaterThan(1000);
      expect(o.text.raw().index.length).toBe(0);
    }
  });
  it('aramada bulunur, haritada durur', () => {
    const f = find(indexOf(S.data), 'şehitliği')[0];
    expect(f?.name).toBe('Biga Şehitliği');
    expect(find(indexOf(S.data), 'biga sehitligi')[0]?.name).toBe('Biga Şehitliği');
    expect(inMemorial(f!.x, f!.z)).toBe(true);
    expect(S.data.areas.some((a) => a.kind === 'cemetery' && Math.hypot(a.p[0]! + 480, a.p[1]! + 235) < 60)).toBe(true);
  });
});
