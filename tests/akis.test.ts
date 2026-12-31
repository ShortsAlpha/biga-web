import { beforeAll, describe, expect, it } from 'vitest';
import { FLOW, runOf } from '../client/src/world/carsi';
import { buildLayout, STRIDE } from '../client/src/world/layout';
import { Border, playArea } from '../client/src/game/border';
import { signalsOf } from '../client/src/game/signals';
import { network, PERIOD, place, type Loop, type Net, type Spot } from '../client/src/game/traffic';
import { shapeOf } from '../client/src/game/car';
import { minibusHome, SHOP } from '../client/src/game/lines';
import { SPECS } from '../client/src/game/specs';
import { laidOut, real, town } from './laidout';
import { town as whole } from './tarama';

/**
 * How traffic flows in the middle of the town, as the owner drew it (data/ref/trafik-akisi-carsi.webp, 28 December). Written out here once
 * more on purpose: whoever turns a street round has to do it in both places, and only after asking him.
 */
const DRAWN = [
  ['İstiklal Caddesi', 14.7, -27.9, -13.7, 47], ['İstiklal Caddesi', -13.7, 47, -35.6, 105],
  ['Kıbrıs Şehitleri Caddesi', -13.7, 47, 67.3, 54.2], ['Kıbrıs Şehitleri Caddesi', 67.3, 54.2, 170.7, 73.6], ['Kıbrıs Şehitleri Caddesi', 171.6, 64.9, 67.3, 54.2],
  ['İnönü Caddesi', 67.3, 54.2, 73.2, -3.5], ['Kasaplar Sokak', 73.2, -3.5, 14.7, -27.9],
  ['Muammer Aksoy Caddesi', 49.7, 282, 65.9, 126], ['Muammer Aksoy Caddesi', 65.9, 126, 67.3, 54.2],
  ['Park Sokak', 65.9, 126, -35.6, 105], ['Bayram Sokak', -35.6, 105, -81.8, 221.4],
  ['Hasan Özden Sokak', -81.8, 221.4, -27, 248.7], ['Hasan Özden Sokak', -27, 248.7, 49.7, 282], ['Çan Caddesi', -35.6, 105, -27, 248.7],
] as const;
/** The junctions whose load moves, and how long anybody may stand within fifty metres of them, seconds: a light takes one, a stop another. */
const JUNCTIONS = [['Kasaplar/İstiklal', 14.7, -27.9], ['Kasaplar/İnönü', 73.2, -3.5], ['köprü başı', 67.3, 54.2], ['Park/Muammer', 65.9, 126], ['İstiklal/Park/Bayram/Çan', -35.6, 105], ['Çan/Hasan Özden', -27, 248.7]] as const;

describe.skipIf(!real)('the drawn flow of traffic', () => {
  const { nodes, edges } = real ? town.graph : { nodes: [], edges: [] };
  const node = (x: number, z: number) => {
    let best = 0;
    for (let i = 0; i < nodes.length / 2; i++) if (Math.hypot(nodes[i * 2]! - x, nodes[i * 2 + 1]! - z) < Math.hypot(nodes[best * 2]! - x, nodes[best * 2 + 1]! - z)) best = i;
    return best;
  };
  let net: Net;
  let all: Loop[];
  beforeAll(async () => {
    const border = new Border(playArea(town));
    net = network(town, (x, z) => border.contains(x, z, 3));
    const t = await laidOut();
    all = [...t.lines.loops, ...t.loops];
  }, 600_000);

  /** Nodes that can be reached from one without leaving streets of this name. */
  const along = (name: string, from: number, box: number[]) => {
    const seen = new Set([from]);
    // No further than the drawn piece: beyond the bridge the avenue comes back by the roundabout.
    const inside = (n: number) => nodes[n * 2]! > box[0]! && nodes[n * 2 + 1]! > box[1]! && nodes[n * 2]! < box[2]! && nodes[n * 2 + 1]! < box[3]!;
    for (const n of seen) for (const w of net.next[n]!.map((i) => net.ways[i]!)) if (town.roads[w.edge.road]!.name === name && inside(w.to)) seen.add(w.to);
    return seen;
  };

  it('the loop below Hasan Özden runs as he drew it on 31 December: down Çan, up Muammer Aksoy, over Kavaklık back to Çan', () => {
    const near = (x: number, z: number) => { const n = node(x, z); expect(Math.hypot(nodes[n * 2]! - x, nodes[n * 2 + 1]! - z), `${x} ${z}`).toBeLessThan(3); return n; };
    const [top, fork, bend, corner, out] = [near(-27, 248.7), near(-25.5, 408.5), near(-25, 510), near(19.5, 455.5), near(49.7, 282)], box = [-60, 240, 70, 520];
    for (const [name, a, b] of [['Çan Caddesi', top, fork], ['Çan Caddesi', fork, bend], ['Muammer Aksoy Caddesi', bend, corner], ['Muammer Aksoy Caddesi', corner, out], ['Kavaklık Caddesi', corner, fork]] as const) {
      expect(along(name, a, box).has(b), `${name} ${a}-${b}`).toBe(true);
      expect(along(name, b, box).has(a), `${name} ${b}-${a}`).toBe(false);
    }
  });

  it('İnönü meets the D200 as he drew it: both ways as far as Çayır, every turn open, no road beside the highway', () => {
    const near = (x: number, z: number) => { const n = node(x, z); expect(Math.hypot(nodes[n * 2]! - x, nodes[n * 2 + 1]! - z), `${x} ${z}`).toBeLessThan(3); return n; };
    const [cayir, south, north] = [near(-481.1, -1041.8), near(-493.8, -1119.1), near(-493.7, -1133.8)];
    const box = [-520, -1140, -460, -1035];
    expect(along('İnönü Caddesi', cayir, box).has(south)).toBe(true);
    expect(along('İnönü Caddesi', south, box).has(cayir)).toBe(true);
    expect(along('İnönü Caddesi', cayir, box).has(north)).toBe(true);
    expect(along('İnönü Caddesi', north, box).has(cayir)).toBe(true);
    // Below Çayır it only climbs out of the town
    expect(along('İnönü Caddesi', cayir, [-520, -1045, -430, -900]).size).toBe(1);
    // Nothing drives between the highway and the houses, and Raşit Usumi Sokak ends before it
    for (const r of town.roads) if (r.car && !/Yolu$/.test(r.name ?? '') && r.name !== 'İnönü Caddesi') for (let i = 2; i < r.p.length; i += 2) for (let t = 0; t <= 1; t += 0.1) {
      const x = r.p[i - 2]! + (r.p[i]! - r.p[i - 2]!) * t, z = r.p[i - 1]! + (r.p[i + 1]! - r.p[i - 1]!) * t;
      expect(x > -578 && x < -400 && z < -1085 && z > -1125, `${r.id} ${x} ${z}`).toBe(false);
    }
    const lights = signalsOf(town).find((j) => j.id === 'inonu')!;
    expect(lights.lines.some((l) => l.z > -1116 && l.dz < -0.9), 'light at the mouth of İnönü').toBe(true);
  });

  it.each(DRAWN)('%s, (%s, %s) to (%s, %s): that way and no other', (name, ax, az, bx, bz) => {
    const [a, b] = [node(ax, az), node(bx, bz)];
    expect(Math.hypot(nodes[a * 2]! - ax, nodes[a * 2 + 1]! - az)).toBeLessThan(2);
    expect(Math.hypot(nodes[b * 2]! - bx, nodes[b * 2 + 1]! - bz)).toBeLessThan(2);
    const box = [Math.min(ax, bx) - 15, Math.min(az, bz) - 15, Math.max(ax, bx) + 15, Math.max(az, bz) + 15];
    expect(along(name, a, box).has(b)).toBe(true);
    expect(along(name, b, box).has(a)).toBe(false);
  });

  it('what is painted and put up follows the same drawing', () => {
    expect(FLOW.map((q) => [q.name, ...q.from, ...q.to])).toEqual(DRAWN.map((q) => [...q]));
  });

  it('the arrows in the paving point the way the cars go', () => {
    for (const e of edges) {
      const name = town.roads[e.road]!.name ?? '';
      if (!e.oneway || !/^(İstiklal Caddesi|Kasaplar Sokak|Park Sokak|Bayram Sokak|Hasan Özden Sokak|Çan Caddesi|Muammer Aksoy Caddesi)$/.test(name)) continue;
      for (let i = 0; i + 3 < e.p.length; i += 2) {
        const [ax, az, bx, bz] = [e.p[i]!, e.p[i + 1]!, e.p[i + 2]!, e.p[i + 3]!];
        const at = (t: number) => runOf(name, ax + (bx - ax) * t, az + (bz - az) * t);
        const [r0, r1] = [at(0.3), at(0.7)];
        // Pieces of a street beyond the shopping district have none.
        if (r0 === undefined || r1 === undefined || Math.hypot(bx - ax, bz - az) < 4) continue;
        expect((r1 - r0) * e.oneway, `${name} ${ax},${az}`).toBeGreaterThan(0);
      }
    }
  });

  it('from Bayram one may go into Hasan Özden or straight on', () => {
    const names = net.next[node(-81.8, 221.4)]!.map((i) => town.roads[net.ways[i]!.edge.road]!.name);
    expect(names).toContain('Hasan Özden Sokak');
    expect(names).toContain('Bayram Sokak'); // it keeps its name as far as Tekel Meydanı, as the street sign says
  });

  it('nobody comes up Çan from the south; who comes down it may go on or turn into Hasan Özden', () => {
    const from = net.ways.filter((w) => w.to === node(-27, 248.7) && town.roads[w.edge.road]!.name === 'Çan Caddesi' && w.p[1]! > 249);
    expect(from).toHaveLength(0);
    const down = net.ways.find((w) => w.to === node(-27, 248.7) && town.roads[w.edge.road]!.name === 'Çan Caddesi')!;
    const on = net.next[down.to]!.map((i) => net.ways[i]!).filter((w) => w.edge !== down.edge);
    expect(on.map((w) => town.roads[w.edge.road]!.name).sort()).toEqual(['Hasan Özden Sokak', 'Çan Caddesi'].sort());
  });

  it('from everywhere in the middle one gets out, and in again', () => {
    const inside = (x: number, z: number) => x > -150 && x < 100 && z > -130 && z < 350;
    const reach = (start: number, back: boolean) => {
      const seen = new Set([start]);
      const legal = net.next.flatMap((list) => list.map((i) => net.ways[i]!));
      const on = new Map<number, number[]>();
      for (const w of legal) { const [a, b] = back ? [w.to, w.from] : [w.from, w.to]; (on.get(a) ?? on.set(a, []).get(a)!).push(b); }
      for (const n of seen) for (const m of on.get(n) ?? []) seen.add(m);
      return seen;
    };
    // The ring road in the north-west, the hospital, the road to Çan, the bus terminal.
    const out = [[-494, -1127], [1336, -752], [880, 156], [-1405, -1857]].map(([x, z]) => node(x!, z!));
    const [to, from] = [out.map((o) => reach(o, true)), out.map((o) => reach(o, false))];
    let n = 0;
    net.ways.forEach((w, i) => {
      if (!inside(w.p[0]!, w.p[1]!) || !inside(w.p.at(-2)!, w.p.at(-1)!)) return;
      n++;
      expect(net.next[w.from], `${town.roads[w.edge.road]!.name} ${w.p[0]},${w.p[1]}`).toContain(i);
      for (const s of [...to, ...from]) expect(s.has(w.from) && s.has(w.to), `${town.roads[w.edge.road]!.name} ${w.p[0]},${w.p[1]}`).toBe(true);
    });
    console.log(`${n} sokak parçasından dört uca ve geri`);
    expect(n).toBeGreaterThan(60);
  }, 120_000);

  it('nobody drives against a one-way street in ten minutes, anywhere in the town', () => {
    const grid = new Map<string, [number, number, number, number, number, number, number, string][]>();
    for (const r of town.roads) {
      if (!r.car) continue;
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const [ax, az, bx, bz] = [r.p[i]!, r.p[i + 1]!, r.p[i + 2]!, r.p[i + 3]!];
        const l = Math.hypot(bx - ax, bz - az);
        if (l < 0.01) continue;
        const m = r.w / 2 + 1;
        for (let a = Math.floor((Math.min(ax, bx) - m) / 24); a <= (Math.max(ax, bx) + m) / 24; a++) for (let b = Math.floor((Math.min(az, bz) - m) / 24); b <= (Math.max(az, bz) + m) / 24; b++) {
          const k = `${a},${b}`;
          (grid.get(k) ?? grid.set(k, []).get(k)!).push([ax, az, (bx - ax) / l, (bz - az) / l, l, r.w, r.oneway, r.name ?? r.id]);
        }
      }
    }
    const p: Spot = { x: 0, z: 0, yaw: 0, v: 0, bridge: false };
    const wrong = new Map<string, number>();
    let moments = 0;
    for (const l of all) for (let t = 7200; t < 7800; t += 0.5) {
      place(l, t, p);
      const [fx, fz] = [-Math.sin(p.yaw), -Math.cos(p.yaw)];
      let [against, fine] = ['', false];
      for (const [ax, az, ux, uz, len, w, way, name] of grid.get(`${Math.floor(p.x / 24)},${Math.floor(p.z / 24)}`) ?? []) {
        const s = (p.x - ax) * ux + (p.z - az) * uz;
        if (s < 0 || s > len || Math.abs((p.x - ax) * -uz + (p.z - az) * ux) > w / 2) continue;
        const c = (fx * ux + fz * uz) * way;
        // On a crossing it may well stand across one street while it follows the other.
        if (!way || c > 0.3) fine = true;
        else if (c < -0.7) against = name;
      }
      moments++;
      if (against && !fine) wrong.set(`${l.id} ${against}`, (wrong.get(`${l.id} ${against}`) ?? 0) + 1);
    }
    console.log(`${all.length} araç, ${moments} bakış, ters yönde ${wrong.size}`);
    expect([...wrong]).toEqual([]);
  }, 120_000);

  it('nobody stands for long at the junctions whose load has moved, and every drawn street is driven', () => {
    const p: Spot = { x: 0, z: 0, yaw: 0, v: 0, bridge: false };
    const seen = JUNCTIONS.map(() => ({ pass: 0, stand: 0, worst: 0 }));
    const used = DRAWN.map(() => 0);
    for (const l of all) {
      const inn = JUNCTIONS.map(() => false);
      const still = JUNCTIONS.map(() => 0);
      const on = DRAWN.map(() => false);
      for (let t = 0; t < PERIOD; t += 0.5) {
        place(l, 7200 + t, p);
        DRAWN.forEach(([, ax, az, bx, bz], i) => {
          const here = Math.hypot(p.x - (ax + bx) / 2, p.z - (az + bz) / 2) < 14;
          if (here && !on[i]) used[i]!++;
          on[i] = here;
        });
        JUNCTIONS.forEach(([, x, z], i) => {
          const d = Math.hypot(p.x - x, p.z - z);
          const s = seen[i]!;
          // The minibuses rest at the long stop; that is no jam.
          still[i] = d < 50 && p.v < 0.4 && l.line === undefined && !l.fixed ? still[i]! + 0.5 : 0;
          if (still[i]) s.stand += 0.5;
          s.worst = Math.max(s.worst, still[i]!);
          if (d < 9 && !inn[i]) (inn[i] = true), s.pass++;
          else if (d > 25) inn[i] = false;
        });
      }
    }
    console.log(JUNCTIONS.map(([n], i) => `${n}: ${seen[i]!.pass} geçiş, araç başına ${(seen[i]!.stand / seen[i]!.pass).toFixed(1)} sn, en uzun ${seen[i]!.worst} sn`).join('\n'));
    console.log(DRAWN.map(([n], i) => `${n} ${used[i]}`).join(', '));
    seen.forEach((s, i) => {
      expect(s.pass, JUNCTIONS[i]![0]).toBeGreaterThan(20);
      expect(s.worst, JUNCTIONS[i]![0]).toBeLessThan(50);
      expect(s.stand / s.pass, JUNCTIONS[i]![0]).toBeLessThan(12);
    });
    used.forEach((n, i) => expect(n, DRAWN[i]![0]).toBeGreaterThan(3));
  }, 60_000);

  it('the vans of the shop still stop at its door, the minibuses on the right-hand side', async () => {
    const { lines } = await laidOut();
    const p: Spot = { x: 0, z: 0, yaw: 0, v: 0, bridge: false };
    const vans = lines.loops.filter((l) => l.kind === 'ikikapili');
    expect(vans.length).toBeGreaterThan(2);
    for (const l of vans) expect(Array.from({ length: l.period * 2 }, (_, i) => place(l, i / 2, p) && p.v < 0.2 && Math.hypot(p.x - SHOP.x, p.z - SHOP.z) < 25).some(Boolean)).toBe(true);
    expect(lines.lines).toHaveLength(3);
    for (const line of lines.lines) for (const s of line.stops) {
      // From the nearest piece of the line's own path the post lies to the right.
      let best = [Infinity, 0];
      for (let i = 0; i + 3 < line.path.length; i += 2) {
        const [ax, az, bx, bz] = line.path.slice(i, i + 4) as [number, number, number, number];
        const l = Math.hypot(bx - ax, bz - az);
        if (l < 0.5) continue;
        const u = Math.max(0, Math.min(l, ((s.x - ax) * (bx - ax) + (s.z - az) * (bz - az)) / l));
        const d = Math.hypot(ax + ((bx - ax) * u) / l - s.x, az + ((bz - az) * u) / l - s.z);
        if (d < best[0]!) best = [d, ((s.z - az) * (bx - ax) - (s.x - ax) * (bz - az)) / l];
      }
      expect(best[1], `${line.name}: ${s.name}`).toBeGreaterThan(0);
    }
  });

  it('no bus and no town minibus turns from Park into Çan, and leaving the long stop they keep clear of the one that is parked there', () => {
    const p: Spot = { x: 0, z: 0, yaw: 0, v: 0, bridge: false };
    const big = all.filter((l) => ['belediye', 'otobus', 'temsa', 'otokar'].includes(l.kind));
    expect(big.length).toBeGreaterThan(4);
    const home = minibusHome();
    const { at, r } = shapeOf(SPECS.belediye);
    const parked = at.map((f) => ({ x: home.x - Math.sin(home.yaw) * f, z: home.z - Math.cos(home.yaw) * f }));
    let least = Infinity;
    for (const l of big) {
      let park = -Infinity;
      for (let t = 0; t < l.period + 60; t += 0.25) {
        place(l, t, p);
        if (Math.hypot(p.x + 22, p.z - 108.1) < 4) park = t;
        // Çan, clear of Bayram beside it.
        if (Math.hypot(p.x + 30.1, p.z - 127.6) < 4) expect(t - park, `${l.id} ${l.kind}`).toBeGreaterThan(60);
        for (const q of parked) least = Math.min(least, Math.hypot(q.x - p.x, q.z - p.z) - r - SPECS[l.kind].width / 2);
      }
    }
    console.log(`belediye minibüsüne en az ${least.toFixed(2)} m`);
    expect(least).toBeGreaterThan(0.5);
  });

  it('signs stand at both ends, and nothing divides the lanes of Muammer Aksoy any more', () => {
    const { data, surface } = whole();
    const { items } = buildLayout(surface);
    const list = (k: keyof typeof items) => { const v = items[k] ?? new Float32Array(0); return Array.from({ length: v.length / STRIDE }, (_, i) => ({ x: v[i * STRIDE]!, z: v[i * STRIDE + 2]!, yaw: v[i * STRIDE + 3]! })); };
    expect(list('ayrac')).toEqual([]);
    const [entry, closed] = [list('tekyon'), list('girilmez')];
    console.log(`tek yön ${entry.length}, girilmez ${closed.length}`);
    for (const q of FLOW) if (q.sign) {
      const s = entry.find((o) => Math.hypot(o.x - q.from[0], o.z - q.from[1]) < 20);
      expect(s, `${q.name}, başı`).toBeDefined();
    }
    // Wherever somebody may arrive at the wrong end: Kasaplar, Kıbrıs Şehitleri, Muammer Aksoy, Park, İstiklal, Hasan Özden twice, Çan.
    for (const [x, z] of [[14.7, -27.9], [67.3, 54.2], [-35.6, 105], [-27, 248.7], [49.7, 282]] as const) expect(closed.some((o) => Math.hypot(o.x - x, o.z - z) < 20), `${x}, ${z}`).toBe(true);
    // Cars at the kerb of these streets look the way the traffic goes.
    for (const k of ['sedan', 'hatch', 'suv', 'kamyonet'] as const) for (const c of list(k)) for (const e of data.graph.edges) {
      const r = data.roads[e.road]!;
      if (!e.oneway || !DRAWN.some((q) => q[0] === r.name) || Math.abs(c.x) > 110 || c.z < -40 || c.z > 300) continue;
      for (let i = 0; i + 3 < e.p.length; i += 2) {
        const [ax, az, bx, bz] = [e.p[i]!, e.p[i + 1]!, e.p[i + 2]!, e.p[i + 3]!];
        const l = Math.hypot(bx - ax, bz - az);
        const [u, v] = [((c.x - ax) * (bx - ax) + (c.z - az) * (bz - az)) / l, Math.abs((c.x - ax) * (bz - az) - (c.z - az) * (bx - ax)) / l];
        if (u < 0 || u > l || v > r.w / 2 + 1.6) continue;
        const way = ((-Math.sin(c.yaw) * (bx - ax) - Math.cos(c.yaw) * (bz - az)) / l) * e.oneway;
        expect(way, `${r.name} ${c.x.toFixed(1)},${c.z.toFixed(1)}`).toBeGreaterThan(-0.5);
      }
    }
  }, 120_000);
});
