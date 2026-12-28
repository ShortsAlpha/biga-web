import { existsSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { solids } from '../../../../tests/sokak';
import { kerbLine } from '../../world/kerbline';
import { createNpcs } from './index';
import { Plan } from './ground';
import { share } from './hours';
import { STRIDE } from '../../world/layout';
import { arrange, whereAt, type Fitting, type Person, type Scene, type Where } from './place';

/** The people of the streets in the real town, among everything that is solid in the game: goods before the shops, posts, parked cars. */
describe.runIf(existsSync('client/public/world/world.json'))('siviller', { timeout: 300_000 }, () => {
  let T: ReturnType<typeof make>;
  const make = () => {
    const { data, surface, ground, layout } = solids();
    // As world/index.ts lists them.
    const fittings = (['bank', 'durak', 'taksi', 'minibus'] as const).flatMap((kind): Fitting[] => { const v = layout.items[kind === 'minibus' ? 'duraklevha' : kind] ?? new Float32Array(0); return Array.from({ length: v.length / STRIDE }, (_, i) => ({ kind, x: v[i * STRIDE]!, z: v[i * STRIDE + 2]!, yaw: v[i * STRIDE + 3]! })); });
    const shelters = layout.items.camdurak ?? new Float32Array(0);
    for (let i = 0; i < shelters.length; i += STRIDE) fittings.push({ kind: 'durak', x: shelters[i]!, z: shelters[i + 2]!, yaw: shelters[i + 3]! + Math.PI });
    const kerb = kerbLine(surface);
    const floor = (x: number, z: number) => ground.groundAt(x, z);
    const scene: Scene = { people: [], things: [] };
    // Processor time, because the clock says more about what else the computer is doing.
    const cost = (road?: typeof kerb, out: Scene = { people: [], things: [] }) => {
      const t0 = process.cpuUsage();
      for (const _ of arrange({ data, plan: new Plan(data, ground.collide, floor), slots: [], fittings, ...(road ? { road } : {}) }, out)) void _;
      return Math.round(process.cpuUsage(t0).user / 1000);
    };
    cost();
    console.info(`yerleştirme, işlemci: ${cost()} ms, sivillerle ${cost(kerb, scene)} ms`);
    return { data, collide: ground.collide, kerb, floor, scene, fittings };
  };
  let all: Person[];
  const w: Where = { x: 0, z: 0, yaw: 0, clip: 'dur', walk: false, away: false };
  const NOON = 1_766_800_000;
  beforeAll(() => { T = make(); all = T.scene.people.filter((p) => p.kind === 'sivil'); }, 300_000);
  const there = (h: number, keep: (p: Person) => boolean = () => true) => all.filter((p) => keep(p) && share(p.curve, h) > p.rank).length;
  const around = (x: number, z: number, r: number, h: number, walk = false) => T.scene.people.filter((p) => (!walk || p.walk) && share(p.curve, h) > p.rank).filter((p) => { whereAt(p, NOON, w); return !w.away && Math.hypot(w.x - x, w.z - z) < r; }).length;

  it('her çeşit var, yarısı kadarı yolda', () => {
    const n: Record<string, number> = {};
    for (const p of all) n[p.tur!] = (n[p.tur!] ?? 0) + 1;
    console.info(`${all.length} sivil, ${all.filter((p) => p.walk).length} yürüyen`, JSON.stringify(n));
    for (const k of ['taksi', 'misir', 'anne', 'cocuk', 'okul', 'cami', 'sohbet', 'supurge', 'telefon', 'vitrin', 'pazar', 'isci', 'puset', 'yolda']) expect(n[k] ?? 0, k).toBeGreaterThan(0);
    expect(all.filter((p) => p.walk).length).toBeGreaterThan(200);
    // The long stop at the beginning of İnönü Caddesi and the taxi drivers across the street
    const stop = T.scene.people.filter((p) => p.x > 76 && p.x < 84 && p.z > 0 && p.z < 32 && !p.walk);
    console.info('İnönü durağı', stop.length, 'taksiciler', T.scene.people.filter((p) => p.konu === 'taksi' && Math.hypot(p.x - 60, p.z - 20) < 14).length);
    expect(stop.length).toBeGreaterThan(8);
    expect(T.scene.people.filter((p) => p.konu === 'taksi' && Math.hypot(p.x - 60, p.z - 20) < 14).length).toBeGreaterThan(2);
  });
  it('gündüz kalabalık, gece boş; okul, cami ve temizlik kendi saatinde', () => {
    expect(there(17)).toBeGreaterThan(there(8.2) * 1.3);
    expect(there(2)).toBeLessThan(there(17) * 0.03);
    expect(there(22.5)).toBeLessThan(there(17) * 0.3);
    const at = (tur: string, h: number) => there(h, (p) => p.tur === tur && (tur !== 'okul' || p.curve === 'okul'));
    expect(at('okul', 8.2)).toBeGreaterThan(at('okul', 10.5) * 5);
    expect(at('cami', 13.2)).toBeGreaterThan(at('cami', 15) * 3);
    expect(at('supurge', 6)).toBeGreaterThan(0);
    expect(at('supurge', 21)).toBe(0);
  });
  it('işlek sokaklar dolu, yan sokaklar değil', () => {
    const places = [[-30, 60], [0, 10], [-28, 140], [-58, 160], [15, 115], [48, 82], [45, -12], [70, 25]];
    const busy = places.map(([x, z]) => [around(x!, z!, 50, 17), around(x!, z!, 50, 17, true)]);
    console.info('50 m çevrede 17.00 (yürüyen):', busy.map(([a, b]) => `${a} (${b})`).join(' '));
    for (const [n, walking] of busy) (expect(n).toBeGreaterThan(80), expect(walking).toBeGreaterThan(11));
    expect(around(1500, -900, 50, 17)).toBeLessThan(20);
  });
  it('kimse yolda, duvarda ya da bir başkasının içinde yürümez', () => {
    let [seen, wall, road, into] = [0, 0, 0, 0];
    const who: string[] = [];
    for (let t = 0; t < 600; t += 24) {
      const at = T.scene.people.map((p) => { whereAt(p, NOON + t, w); return { x: w.x, z: w.z, p, away: w.away }; }).filter((q) => !q.away).sort((a, b) => a.x - b.x);
      at.forEach((q, i) => {
        if (q.p.walk) { seen++; if (T.kerb(q.x, q.z) < 0.05) road++; if (T.collide(q.x, q.z, 0.15, T.floor(q.x, q.z)).hit) wall++; }
        for (let k = i + 1; k < at.length && at[k]!.x - q.x < 0.3; k++) if ((q.p.walk || at[k]!.p.walk) && Math.hypot(at[k]!.x - q.x, at[k]!.z - q.z) < 0.28) into++, who.push(`${q.p.tur}+${at[k]!.p.tur} ${q.x.toFixed(0)},${q.z.toFixed(0)}${q.p.walk && q.p.walk?.r === at[k]!.p.walk?.r ? (Math.abs(q.p.walk.at - at[k]!.p.walk!.at) < 2 ? ' öbek' : '') : ' ayrı'}`);
      });
    }
    console.info(`${seen} bakış: yolda ${road}, duvarda ${wall}, iç içe ${into}`, who.slice(0, 14).join(' | '));
    expect(road).toBe(0);
    expect(wall).toBeLessThan(seen * 0.002);
    expect(into).toBeLessThan(seen * 0.004);
  });
  it('kimse yolda, duvarda, eşyada durmaz', () => {
    const bad = all.filter((p) => !p.walk && (T.kerb(p.x, p.z) < 0.3 || T.collide(p.x, p.z, 0.15, T.floor(p.x, p.z)).hit)).map((p) => `${p.tur} ${p.x.toFixed(1)} ${p.z.toFixed(1)}`);
    expect(bad).toEqual([]);
  });
  it('sıçramadan yürür, saatle aynı yere varır', () => {
    const v: Where = { ...w };
    for (const p of all.filter((q) => q.walk).slice(0, 160)) {
      whereAt(p, NOON, w);
      let [x, z, yaw] = [w.x, w.z, w.yaw];
      for (let t = 1; t < 1200; t++) {
        whereAt(p, NOON + t * 0.1, v);
        expect(Math.hypot(v.x - x, v.z - z), `${p.tur} ${x.toFixed(1)} ${z.toFixed(1)}`).toBeLessThan(0.36);
        // On the screen turns are eased besides (npc/index.ts).
        const turn = Math.abs(Math.atan2(Math.sin(v.yaw - yaw), Math.cos(v.yaw - yaw)));
        expect(turn, `${p.tur} ${x.toFixed(1)} ${z.toFixed(1)}`).toBeLessThan(1);
        [x, z, yaw] = [v.x, v.z, v.yaw];
      }
      whereAt(p, NOON, v);
      expect([v.x, v.z]).toEqual([w.x, w.z]);
    }
  });
  it('bütçede kalır', () => {
    const n = createNpcs({ data: T.data, groundAt: T.floor, quality: 'yuksek', collide: T.collide, fittings: T.fittings, kerb: T.kerb, streets: true });
    const cam = new THREE.PerspectiveCamera(60, 1.8, 0.1, 500);
    for (let i = 0; i < 6000 && !n.ready; i++) n.update(0.016, NOON * 1000, 17, cam, []);
    expect(n.ready).toBe(true);
    for (const [name, x, z, yaw] of [['İstiklal', 0, 5, 0.2], ['Kasaplar', 25, -22, -1.9], ['Çan', -28, 125, 0]] as const) {
      cam.position.set(x, T.floor(x, z) + 2.6, z);
      cam.rotation.set(0, yaw, 0);
      const t0 = performance.now();
      for (let i = 0; i < 120; i++) n.update(1 / 60, NOON * 1000 + i * 16.7, 17, cam, [], []);
      const s = n.stats();
      console.info(name, `${s.shown} kişi, ${Math.round(s.triangles / 1000)} bin üçgen, ${s.calls} çağrı, kare başına ${((performance.now() - t0) / 120).toFixed(2)} ms`);
      expect(s.triangles).toBeLessThan(175_000);
      expect(s.calls).toBeLessThanOrEqual(6);
      expect(s.shown).toBeGreaterThan(30);
    }
    n.dispose();
  });
});
