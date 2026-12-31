import { beforeAll, describe, expect, it } from 'vitest';
import { circles } from '../client/src/game/car';
import { SPECS } from '../client/src/game/specs';
import { newOut } from '../client/src/world/buildings/geo';
import { buildLayout, CARS, STRIDE } from '../client/src/world/layout';
import { inQuiet } from '../client/src/world/sehitlik';
import { HAZIRE_HOUSE, HAZIRE_STONES, HAZIRE_TREES, inHazire, PITCH, STANDS, TENT, uluFloor, YARD, yardLevel } from '../client/src/world/sehitlikmah';
import { find, indexOf } from '../client/src/ui/search';
import { real, town as animals, zooOf } from './hayvan-sehir';
import { town as crowd, townsfolk, type Town } from './kacma';
import { solids } from './sokak';
import { town as built } from './tarama';

/** The Şehitlik neighbourhood (docs/gezi/sehitlik-mahallesi.md): old graveyard, Ulu Cami on its terrace, Teşvikiye Camii, the facility under the white tent. */
describe.skipIf(!real)('Şehitlik mahallesi', () => {
  let S: ReturnType<typeof solids>;
  let T: Town;
  beforeAll(async () => { S = solids(); T = await crowd(); }, 600_000);
  const h = (x: number, z: number) => S.surface.h(x, z), floor = (x: number, z: number) => S.surface.groundAt(x, z, h(x, z) + 0.4) + S.surface.lift(x, z);
  /** Where a circle of this size gets to from a place, on a net of 20 cm inside a box, never climbing more than `step` between two neighbours. */
  const reach = (from: readonly [number, number], box: readonly [number, number, number, number], r: number, step = 0.5) => {
    const D = 0.2, N = Math.ceil((box[2] - box[0]) / D), M = Math.ceil((box[3] - box[1]) / D), seen = new Uint8Array(N * M), id = (x: number, z: number) => Math.round((z - box[1]) / D) * N + Math.round((x - box[0]) / D), list = [id(...from)]; seen[list[0]!] = 1;
    for (let k = 0; k < list.length; k++) {
      const i = list[k]! % N, j = Math.floor(list[k]! / N), y0 = floor(box[0] + i * D, box[1] + j * D);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= N || q >= M || seen[q * N + p]) continue; const x = box[0] + p * D, z = box[1] + q * D, y = floor(x, z); if (Math.abs(y - y0) > step || S.ground.collide(x, z, r, y).hit) continue; seen[q * N + p] = 1; list.push(q * N + p); }
    }
    return { has: (x: number, z: number) => !!seen[id(x, z)], count: (f: (x: number, z: number) => boolean) => list.filter((k) => f(box[0] + (k % N) * D, box[1] + Math.floor(k / N) * D)).length };
  };

  it('eski mezarlığa kimse giremez: ne insan ne araç; taşların yeri boş', () => {
    const box = [-356, -52, -296, 6] as const, slim = Math.min(...Object.values(SPECS).map((s) => circles(s).r));
    for (const r of [0.3, slim]) expect(reach([-316, -28], box, r).count((x, z) => inHazire(x, z, -0.3))).toBe(0);
    expect(HAZIRE_STONES.length).toBeGreaterThan(40);
    for (const [x, z] of HAZIRE_STONES) { expect(inHazire(x, z)).toBe(true); expect(Math.hypot(x - HAZIRE_HOUSE[0], z - HAZIRE_HOUSE[1])).toBeGreaterThan(4); for (const t of HAZIRE_TREES) expect(Math.hypot(t[1] - x, t[2] - z)).toBeGreaterThan(1); }
  }, 120_000);
  it('mezarlıkta kimsenin yeri yok: insan, tezgâh, hayvan, araç, kendiliğinden ağaç', () => {
    const bad: string[] = [], say = (what: string, x: number, z: number) => { if (inQuiet(x, z)) bad.push(`${what} ${x.toFixed(1)}, ${z.toFixed(1)}`); };
    for (const p of T.scene.people) if (!p.walk) say(p.kind, p.x, p.z);
    for (const q of T.scene.things) say(q.piece, q.x, q.z);
    const round = [[-316, -26], [-330, 0], [-306, -10], [-350, -30]].map(([x, z]) => ({ x: x!, z: z! }));
    for (let t = 0; t < 600; t += 7) for (const q of townsfolk(T, round, t)) say(q.kind, q.out.x, q.out.z);
    const { zoo } = zooOf(animals().around);
    for (const w of zoo.walkers) for (const s of w.spots) say(w.cins, s.x, s.z);
    for (const f of zoo.flocks) for (const s of f.sites) if (s.kind === 'yer') say(f.cins, s.x, s.z);
    const l = buildLayout(S.surface); for (const [k, v] of Object.entries(l.items)) for (let i = 0; i < v.length; i += STRIDE) if (k !== 'mezar' && k !== 'mezartas') say(CARS.includes(k as never) ? 'araç ' + k : k, v[i]!, v[i + 2]!);
    let trees = 0; for (let i = 0; i < l.trees.length; i += 8) if (inHazire(l.trees[i + 1]!, l.trees[i + 3]!)) trees++;
    expect(bad).toEqual([]);
    expect(trees).toBe(HAZIRE_TREES.length);
  }, 300_000);
  it('taşlarda ve Teşvikiye Camii\'nde yazı yok', () => {
    const { builder } = built();
    for (const id of ['e102', 'w1323976116', 'w1323975366']) { const k = builder.prep.findIndex((p) => p.b.id === id); expect(k, id).toBeGreaterThan(-1); for (const lod of [0, 1, 2]) { const o = newOut(); builder.one(o, k, lod); expect(o.solid.raw().index.length).toBeGreaterThan(200); expect(o.text.raw().index.length, id).toBe(0); } }
  });
  it('Ulu Cami avlusu sokaktan yüksektir; basamaklardan çıkılır, duvardan çıkılmaz', () => {
    const y = uluFloor(h), q = reach([-305, -2], [-332, -8, -290, 30], 0.3);
    expect(y - h(-307, 3)).toBeGreaterThan(2.5); expect(y - h(-297, 21)).toBeGreaterThan(3.5);
    for (const [x, z] of [[-311, 1], [-318, 2], [-306.5, 9], [-303, 17.5]] as const) expect(q.has(x, z), `${x}, ${z}`).toBe(true);
    expect(floor(-306.6, 9)).toBeCloseTo(y, 1);
  }, 60_000);
  it('tesis düzdür: girişten çadıra, kafeteryaya ve sahaya yürünür; tribün katıdır', () => {
    const y = yardLevel(h), q = reach([-501.5, -213.5], [-590, -250, -496, -140], 0.3);
    for (const [x, z] of [[TENT.x, TENT.z], [-548, -216], [-540, -178], [-520, -200], [-563, -205]] as const) expect(q.has(x, z), `${x}, ${z}`).toBe(true);
    for (const { a, b } of STANDS) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (a[0] + b[0]) / 2 + ((b[1] - a[1]) / l) * 2.6, z = (a[1] + b[1]) / 2 - ((b[0] - a[0]) / l) * 2.6; expect(S.ground.collide(x, z, 0.3, floor(x, z)).hit).toBe(true); } // rows of seats, no stairs
    for (const [x, z] of [[-540, -225], [-520, -205], [-545, -200], [-530, -190]] as const) expect(Math.abs(floor(x, z) - y), `${x}, ${z}`).toBeLessThan(0.25);
    expect(PITCH.every(([x, z]) => Math.abs(h(x, z) - y) < 1)).toBe(true); expect(YARD.length).toBe(16);
  }, 120_000);
  it('yokuşlar ölçüldüğü kadar diktir (Google, merkez 1,1 m alçak)', () => {
    for (const [x, z, g] of [[-304, -2, 58], [-327, -78, 63], [-337, -119, 66], [-380, -142, 71], [-405, -31, 78], [-412, -72, 82], [-429, -51, 84], [-456, -128, 80], [-468, -12, 92], [-509, -196, 82], [-516, 14, 96], [-567, -104, 88]] as const) expect(Math.abs(h(x, z) - g + 1.1), `${x}, ${z}: ${h(x, z).toFixed(1)}`).toBeLessThan(1);
  });
  it('aramada bulunur', () => {
    const ix = indexOf(S.data); for (const [q, n] of [['sehitlik sosyal', 'Şehitlik Sosyal Tesisleri'], ['ulu cami', 'Ulu Camii'], ['tesvikiye', 'Teşvikiye Camii']] as const) expect(find(ix, q).slice(0, 3).map((r) => r.name), q).toContain(n);
  });
});
