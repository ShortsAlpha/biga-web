import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Building, WorldData } from '@shared/world';
import { arrange, type Scene } from '../client/src/game/npc/place';
import { Plan } from '../client/src/game/npc/ground';
import { Collision } from '../client/src/world/collision';
import { Builder } from '../client/src/world/buildings/builder';
import { newOut, type Out } from '../client/src/world/buildings/geo';
import { LAYER } from '../client/src/world/buildings/layers';
import { makeLook } from '../client/src/world/buildings/look';
import type { Prep } from '../client/src/world/buildings/prep';
import { landmarkFor } from '../client/src/world/buildings/registry';
import { ringArea } from '../client/src/world/buildings/skeleton';
import { buildLayout } from '../client/src/world/layout';
import { Surface } from '../client/src/world/surface';
import { real, town } from './laidout';

/** A front without a known workplace is the ground floor of a home (tools/steps/evler.mjs): place -2 in the bays, `homes` for edges without bays. */
const HOME = -2;
const middle = (b: Building, e: number) => { const n = b.p.length / 2, j = (e + 1) % n; return [(b.p[e * 2]! + b.p[j * 2]!) / 2, (b.p[e * 2 + 1]! + b.p[j * 2 + 1]!) / 2] as const; };
/** The same town with the mark taken off: every home front is a nameless shop again. */
const before = (w: WorldData): WorldData => ({ ...w, buildings: w.buildings.map(({ homes: _, ...b }) => (b.shops ? { ...b, shops: b.shops.map((s) => (s.place === HOME ? { ...s, place: -1 } : s)) } : b)) });
const builder = (w: WorldData) => {
  const B = w.meta.bounds, step = 5, cols = Math.ceil((B.maxX - B.minX) / step) + 2, rows = Math.ceil((B.maxZ - B.minZ) / step) + 2;
  return new Builder({ buildings: w.buildings, places: w.places, roads: w.roads, areas: w.areas, ground: new Float32Array(w.buildings.reduce((n, b) => n + b.p.length / 2, 0)), hm: { minX: B.minX, minZ: B.minZ, step, cols, rows, h: new Float32Array(cols * rows) }, photos: {}, cell: 64 });
};
/** Every layer the wall, the cut-outs and the writing of a building use. */
const layersOf = (o: Out): Set<number> => { const out = new Set<number>(); for (const g of [o.solid, o.cut, o.text]) { const { n, d } = g as unknown as { n: number; d: Uint8Array }; for (let i = 0; i < n; i++) out.add(d[i * 4]!); } return out; };
const prepOf = (b: Builder) => (b as unknown as { prep: Prep[] }).prep;

describe.skipIf(!real)('adsız dükkân mı, ev mi', () => {
  const nameless = (x: number, z: number, r: number) => town.buildings.flatMap((b) => (b.shops ?? []).filter((s) => { const [X, Z] = middle(b, s.edge); return s.place === -1 && Math.hypot(X - x, Z - z) < r; }).map(() => b.id));

  it('ev olduğu bilinen yerlerde adsız dükkân yok', () => {
    // 312. Sokak, two places a visitor called "only a home", homes at (-244, 353), Hüseyin Onan Caddesi, Şehitlik Mahallesi
    for (const [x, z, r] of [[615, 299, 40], [-175, 191, 14], [-181, 192, 14], [-244, 353, 30], [-14, 1218, 40], [-212, -270, 25], [-320, -410, 25]] as const) expect(nameless(x, z, r), `${x},${z}`).toEqual([]);
    expect(town.buildings.filter((b) => { const [x, z] = middle(b, 0); return x > -620 && x < -330 && z > -330 && z < 12 && b.shops?.some((s) => s.place === -1); }).map((b) => b.id)).toEqual([]);
  });
  it('çarşının içi ve korunan yerler olduğu gibi', () => {
    const touched = town.buildings.filter((b) => [...(b.shops ?? []).filter((s) => s.place === HOME).map((s) => s.edge), ...(b.homes ?? [])].some((e) => { const [x, z] = middle(b, e); return x > -112 && x < 92 && z > -126 && z < 345; }));
    expect(touched.map((b) => b.id)).toEqual([]);
    for (const id of ['w1323975194', 'w1323975168', 'e12', 'e15', 'e16']) expect(town.buildings.find((b) => b.id === id)!.homes, id).toBeUndefined();
    // Main roads and side streets with shops keep theirs.
    expect(town.buildings.reduce((n, b) => n + (b.shops?.filter((s) => s.place === -1).length ?? 0), 0)).toBeGreaterThan(900);
  });

  it('işaret yalnız zemin katı değiştirir: binalar, üst katlar ve insanlar yerinde', () => {
    const old = before(town), a = prepOf(builder(town)), b = prepOf(builder(old));
    const shape = (P: Prep) => { const { b: { shops: _, homes: _h, ...rest }, ...p } = P; return JSON.stringify([rest, p, makeLook(P.b, Math.abs(ringArea(P.p)), P.busy, P.type, P.site)]); };
    expect(a.filter((P, i) => shape(P) !== shape(b[i]!)).map((P) => P.b.id)).toEqual([]);
    const h = readFileSync('client/public/world/' + town.terrain.file);
    const s = new Surface(town, new Int16Array(h.buffer.slice(h.byteOffset, h.byteOffset + h.byteLength) as ArrayBuffer)), slots = buildLayout(s).slots, lots = Array.from({ length: slots.length / 3 }, (_, i) => ({ x: slots[i * 3]!, z: slots[i * 3 + 1]!, yaw: slots[i * 3 + 2]! }));
    const people = (w: WorldData) => { const out: Scene = { people: [], things: [] }, solid = new Collision(s); for (const q of w.buildings) { const y = s.h(q.p[0]!, q.p[1]!); solid.poly(q.p, y - 4, y + q.h); }
      for (const _ of arrange({ data: w, plan: new Plan(w, (x, z, r, y) => solid.collide(x, z, r, y), (x, z) => s.h(x, z)), slots: lots, fittings: [] }, out)) void _; expect(out.people.length).toBeGreaterThan(1000); return JSON.stringify(out); };
    expect(people(town) === people(old)).toBe(true);
  }, 300_000);

  it('evin yüzünde pencere var, tabela, vitrin ve tente yok', () => {
    const now = builder(town), then = builder(before(town)), list = prepOf(now), layers = new Set(Object.entries(LAYER).filter(([k]) => /^(S_|AWNING|SHUTTER)/.test(k)).map(([, v]) => v));
    let seen = 0, tris = 0, was = 0;
    list.forEach((P, k) => {
      if (landmarkFor(P) || !P.b.shops?.length || P.b.shops.some((s) => s.place !== HOME) || P.b.shops.length < 2 || P.type === 'atolye') return;
      const o = newOut(), q = newOut(); now.one(o, k, 0); then.one(q, k, 0); seen++; tris += o.solid.ni; was += q.solid.ni;
      const used = layersOf(o); expect([...used].filter((v) => layers.has(v)), P.b.id).toEqual([]);
    });
    expect(seen).toBeGreaterThan(300);
    expect(tris).toBeLessThan(was);
  }, 300_000);
});
