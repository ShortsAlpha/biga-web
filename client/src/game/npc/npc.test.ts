import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import type { WorldData } from '@shared/world';
import { describe, expect, it } from 'vitest';
import { Collision } from '../../world/collision';
import { buildLayout, CARS, STRIDE, TREE_STRIDE } from '../../world/layout';
import { Surface } from '../../world/surface';
import { landmarkFor } from '../../world/buildings/registry';
import { createNpcs, type Fitting } from './index';
import { FISH_LANE, frontOf } from './doors';
import { Plan } from './ground';
import { share, type Curve } from './hours';
import { arrange, whereAt, type Kind, type Person, type Scene } from './place';

const dir = fileURLToPath(new URL('../../../public/world/', import.meta.url));
const run = (data: WorldData, plan: Plan, slots: { x: number; z: number; yaw: number }[], fittings: Fitting[]): Scene => {
  const s: Scene = { people: [], things: [] };
  for (const _ of arrange({ data, plan, slots, fittings }, s)) void _;
  return s;
};

describe('saatler', () => {
  const at = (c: Curve, h: number) => share(c, h);
  it('dükkân sabah açılır, kahve akşam dolar, gece sokak boşalır', () => {
    expect(at('dukkan', 6)).toBe(0);
    expect(at('dukkan', 11)).toBeGreaterThan(0.8);
    expect(at('dukkan', 23)).toBe(0);
    expect(at('kahve', 20)).toBeGreaterThan(at('kahve', 11) * 1.8);
    expect(at('kahve', 3)).toBe(0);
    expect(at('kahve', 23.99)).toBeCloseTo(at('kahve', 24.01), 1);
    expect(at('taksi', 3)).toBeGreaterThan(0);
  });
});

describe.runIf(existsSync(dir + 'world.json'))('Biga', { timeout: 150_000 }, () => {
  const data = JSON.parse(readFileSync(dir + 'world.json', 'utf8')) as WorldData;
  const buf = readFileSync(dir + data.terrain.file);
  const surface = new Surface(data, new Int16Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)));
  const layout = buildLayout(surface);
  const ground = (x: number, z: number, y?: number) => surface.groundAt(x, z, y);
  // The same solids as world/index.ts puts up, as far as people could stand in them.
  const solid = new Collision(surface);
  for (const [k, it] of Object.entries(layout.items))
    for (let i = 0; i < it.length; i += STRIDE) {
      const [x, y, z, yaw] = [it[i]!, it[i + 1]!, it[i + 2]!, it[i + 3]!];
      if (k === 'midibus' || k === 'minibus') solid.box(x, z, yaw, 1.05, k === 'midibus' ? 3.6 : 2.9, y - 0.5, y + 2.6);
      else if ((CARS as string[]).includes(k)) solid.box(x, z, yaw, 0.9, 2.2, y - 0.5, y + 1.45);
      else if (k === 'bank') solid.box(x, z, yaw, 0.85, 0.28, y - 0.5, y + 0.85);
      else if (k === 'taksi') solid.post(x, z, 1.4, y - 1, y + 3);
      else if (k === 'saksi' || k === 'moto') solid.post(x, z, 0.5, y - 0.5, y + 1);
      else if (/baba|cop|lamba|direk|pano|levha/.test(k)) solid.post(x, z, 0.15, y - 0.5, y + 3);
    }
  for (let i = 0; i < layout.trees.length; i += TREE_STRIDE) solid.post(layout.trees[i + 1]!, layout.trees[i + 3]!, 0.25, layout.trees[i + 2]! - 1, layout.trees[i + 2]! + 3);
  for (const b of data.buildings) { const y = surface.h(b.p[0]!, b.p[1]!); solid.poly(b.p, y - 4, y + b.h); }
  const collide = (x: number, z: number, r: number, y: number) => solid.collide(x, z, r, y);
  const slots = Array.from({ length: layout.slots.length / 3 }, (_, i) => ({ x: layout.slots[i * 3]!, z: layout.slots[i * 3 + 1]!, yaw: layout.slots[i * 3 + 2]! }));
  const fittings: Fitting[] = (['bank', 'durak', 'taksi', 'minibus'] as const).flatMap((kind) => { const a = layout.items[kind === 'minibus' ? 'duraklevha' : kind] ?? new Float32Array(); return Array.from({ length: a.length / STRIDE }, (_, i) => ({ kind, x: a[i * STRIDE]!, z: a[i * STRIDE + 2]!, yaw: a[i * STRIDE + 3]! })); });
  const plan = () => new Plan(data, collide, ground);
  const t0 = performance.now();
  const scene = run(data, plan(), slots, fittings);
  const took = performance.now() - t0;
  const count = scene.people.reduce<Partial<Record<Kind, number>>>((a, p) => ((a[p.kind] = (a[p.kind] ?? 0) + 1), a), {});
  const pieces = scene.things.reduce<Record<string, number>>((a, p) => ((a[p.piece] = (a[p.piece] ?? 0) + 1), a), {});
  console.info(`${scene.people.length} kişi, ${Math.round(took)} ms`, JSON.stringify(count), JSON.stringify(pieces));

  it('her türden insan var', () => {
    for (const k of ['esnaf', 'misafir', 'cayci', 'cayevi', 'kafe', 'muavin', 'yolcu', 'taksici', 'simitci', 'sergici', 'boyaci', 'bank', 'durak', 'minibus', 'atm', 'balikci'] as Kind[]) expect(count[k] ?? 0, k).toBeGreaterThan(0);
    expect(count.esnaf).toBeGreaterThan(250);
    const lane = scene.people.filter((p) => p.curve === 'balik');
    expect(lane.length).toBeGreaterThan(18);
    expect(lane.filter((p) => share('balik', 20) > p.rank).length).toBeGreaterThan(lane.filter((p) => share('balik', 11) > p.rank).length * 1.5);
    expect(count.minibus).toBeGreaterThan(25);
    console.info('minibüs:', scene.people.filter((p: Person) => p.kind === 'minibus').map((p) => `${p.x.toFixed(0)},${p.z.toFixed(0)}`).join(' '));
  });
  it('aynı tohum aynı insanları verir', () => {
    expect(JSON.stringify(run(data, plan(), slots, fittings))).toBe(JSON.stringify(scene));
  });
  it('kimse taşıt yolunda durmaz, yürürken de yola inmez', () => {
    const w = { x: 0, z: 0, yaw: 0, clip: 'dur' as const, walk: false, away: false };
    const bad: string[] = [];
    for (const p of scene.people) {
      if (surface.near(p.x, p.z).c < 0.2) bad.push(`${p.kind} ${p.x.toFixed(1)} ${p.z.toFixed(1)} ${surface.near(p.x, p.z).c.toFixed(2)}`);
      for (let t = 0; p.stops && t < 700; t += 0.7) {
        whereAt(p, t, w);
        if (!w.away && surface.near(w.x, w.z).c < 0.05) { bad.push(`${p.kind} yürürken ${w.x.toFixed(1)} ${w.z.toFixed(1)}`); break; }
      }
    }
    expect(bad).toEqual([]);
  });
  it('masa ve tezgâhlar yolda ve yürüme bandında değil', () => {
    const q = plan();
    expect(scene.things.filter((t) => surface.near(t.x, t.z).c < 0.4 || q.lane(t.x, t.z) < 0.2).map((t) => `${t.piece} ${t.x.toFixed(1)} ${t.z.toFixed(1)}`)).toEqual([]);
  });
  it('kapı önleri boş', () => {
    const doors: { x: number; z: number; tx: number; tz: number }[] = [];
    let seatsAtLandmarks = 0;
    for (const b of data.buildings) for (const s of b.shops ?? []) {
      const place = data.places[s.place];
      if (!place || b.id === FISH_LANE.building) continue;
      const n = b.p.length / 2, a = s.edge * 2, c = ((s.edge + 1) % n) * 2, l = Math.hypot(b.p[c]! - b.p[a]!, b.p[c + 1]! - b.p[a + 1]!), f = frontOf(b, s, l, place, 9, 9);
      if (f?.tables.length && landmarkFor({ b } as never)) seatsAtLandmarks++;
      if (!f) continue;
      const [tx, tz] = [(b.p[c]! - b.p[a]!) / l, (b.p[c + 1]! - b.p[a + 1]!) / l], u = f.door + f.doorWidth / 2;
      doors.push({ x: b.p[a]! + tx * u, z: b.p[a + 1]! + tz * u, tx, tz });
    }
    doors.sort((a, b) => a.x - b.x);
    const close = (x: number) => { let [lo, hi] = [0, doors.length]; while (lo < hi) { const m = (lo + hi) >> 1; if (doors[m]!.x < x - 3) lo = m + 1; else hi = m; } let end = lo; while (end < doors.length && doors[end]!.x < x + 3) end++; return doors.slice(lo, end); };
    const bad = scene.people.filter((p) => close(p.x).some((d) => { const [x, z] = [p.x - d.x, p.z - d.z]; return Math.abs(x) < 3 && Math.abs(z) < 3 && Math.abs(x * d.tx + z * d.tz) < 0.4 && Math.abs(-x * d.tz + z * d.tx) < 1; }));
    expect(bad.map((p) => `${p.kind} ${p.x.toFixed(1)} ${p.z.toFixed(1)}`)).toEqual([]);
    expect(seatsAtLandmarks).toBe(0);
    for (const [x, z] of [[-22.6, 54.2], [-24.5, 58.3], [-29.8, 58.3]] as const) expect(scene.people.filter((p) => Math.hypot(p.x - x, p.z - z) < 1.3)).toEqual([]);
  });
  it('kimse bir başkasının ya da duvarın içinde değil', () => {
    const bad: string[] = [];
    const map = plan();
    const row = [...scene.people].sort((a, b) => a.x - b.x);
    row.forEach((p, i) => {
      for (let k = i + 1, q; (q = row[k]) && q.x - p.x < 0.4; k++) if (Math.hypot(p.x - q.x, p.z - q.z) < 0.36) bad.push(`${p.kind}+${q.kind} ${p.x.toFixed(1)} ${p.z.toFixed(1)}`);
      if (p.kind !== 'esnaf' && map.wall(p.x, p.z) < 0) bad.push(`${p.kind} içeride ${p.x.toFixed(1)} ${p.z.toFixed(1)}`);
    });
    expect(bad).toEqual([]);
  });
  it('saatlere göre kalabalık', () => {
    const here = (h: number, k?: Kind) => scene.people.filter((p) => (!k || p.kind === k) && share(p.curve, h) > p.rank).length;
    console.info('saat:', [3, 6, 8, 11, 14, 18, 20, 22, 23.5].map((h) => `${h}→${here(h)} (esnaf ${here(h, 'esnaf')}, kahve ${here(h, 'cayevi')}, otobüs ${here(h, 'yolcu')})`).join('  '));
    expect(here(11, 'esnaf')).toBeGreaterThan(here(8, 'esnaf') * 1.4);
    expect(here(20, 'cayevi')).toBeGreaterThan(here(11, 'cayevi') * 1.6);
    expect(here(3)).toBeLessThan(here(11) * 0.03);
    expect(here(23.5)).toBeLessThan(here(20) * 0.35);
  });
  it('konuşanı bulur, araçtan kaçar, bütçede kalır', () => {
    const n = createNpcs({ data, groundAt: ground, quality: 'yuksek', collide, slots, fittings });
    const cam = new THREE.PerspectiveCamera(60, 1.8, 0.1, 500);
    const p = scene.people.find((q) => q.kind === 'esnaf' && q.stops && q.tur && q.rank < 0.4)!;
    const now = Date.UTC(2026, 5, 1, 8);
    cam.position.set(p.x + 4, ground(p.x, p.z) + 1.7, p.z);
    cam.lookAt(p.x, ground(p.x, p.z) + 1.2, p.z);
    for (let i = 0; i < 4000 && !n.ready; i++) n.update(0.016, now, 11, cam, []);
    expect(n.ready).toBe(true);
    let t = now;
    let me;
    for (let i = 0; i < 900 && !me; i++) n.update(0.5, (t += 1000), 11, cam, [], []), (me = n.near(p.x, p.z, 0.3).find((q) => q.id === p.id));
    expect(me).toMatchObject({ konu: p.konu, kadin: p.kadin });
    console.info('üçgen', n.group.children.map((c) => (c as THREE.InstancedMesh).geometry.getAttribute('position').count / 3).join(' '));
    n.talking(p.id, 3);
    const v = { x: me!.x - 6, z: me!.z, speed: 8, vx: 8, vz: 0 };
    for (let i = 0; i < 40; i++) (v.x += 8 / 60), n.update(1 / 60, t, 11, cam, [v], []);
    const moved = n.near(p.x, p.z, 5).find((q) => q.id === p.id)!;
    expect(Math.hypot(moved.x - me!.x, moved.z - me!.z)).toBeGreaterThan(0.15);
    expect(n.stats().triangles).toBeLessThan(60_000);
    expect(n.stats().calls).toBeLessThanOrEqual(10);
    n.dispose();
  });
});
