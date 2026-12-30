import { inPocket } from './carsi';
import { inHead, WALL, WALLED_FROM } from './kibris';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Road, WorldData } from '@shared/world';
import { describe, expect, it } from 'vitest';
import { ChunkBuilder } from './chunk';
import { Collision } from './collision';
import { inPoly, lineAt, lineLen, segDist } from './geo';
import { kerbRow } from './parksira';
import { HASTANE } from './kavsak';
import { signalsOf } from '../game/signals';
import { FRAG, FRAG_HEAD } from './groundShader';
import { KERB_LOW, RAMP } from './kerbs';
import { L } from './layers';
import { PLACED, ROUNDABOUTS } from './places';
import { pack, squeeze, swell, unpack, type TileFile } from './pack';
import { buildLayout, CARS, STRIDE, TREE_STRIDE } from './layout';
import { buildDeck } from './structures';
import { CHUNK, Surface } from './surface';

/** A valley running north, 6 m deep, with a bridge from bank to bank, a stream bed and one street with sidewalks. */
function valley(): Surface {
  const cell = 10, cols = 61, rows = 61, raw = new Int16Array(cols * rows); for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const x = Math.abs(-300 + i * cell); raw[j * cols + i] = 100 * (20 + 6 * Math.min(1, Math.max(0, (x - 30) / 30))); }
  const road = (o: Partial<Road>): Road => ({ id: 'r', p: [], w: 7, cls: 'tertiary', oneway: 0, lanes: 2, sidewalk: 2, surface: 'asphalt', car: true, ...o });
  const data = {
    meta: { bounds: { minX: -300, maxX: 300, minZ: -300, maxZ: 300 }, generated: '', attribution: [] }, terrain: { file: '', cols, rows, cell, minX: -300, minZ: -300 }, sat: [],
    buildings: [{ id: 'b', p: [100, -60, 100, -40, 120, -40, 120, -60], f: 3, h: 10, kind: 'apt', roof: 'flat', rc: '#aa5544', wc: '#eeeeee', zone: 'carsi', front: [0] }],
    roads: [road({ name: 'Köprü', p: [-70, 0, 70, 0], bridge: true, sidewalk: 1.5 }), road({ name: 'Batı Yolu', p: [-200, 0, -70, 0] }), road({ name: 'Doğu Yolu', p: [70, 0, 200, 0] })],
    areas: [], water: [{ p: [0, -280, 0, 280], w: 15 }], trees: [], places: [], graph: { nodes: [], edges: [] }, spawns: [],
  } as unknown as WorldData;
  return new Surface(data, raw);
}

describe('groundAt', () => {
  const s = valley();
  it('gives the deck to someone on the bridge and the ground to someone below it', () => {
    const top = s.groundAt(35, 0), under = s.groundAt(35, 0, 20.5);
    expect(top).toBeGreaterThan(25.5); expect(top).toBeLessThan(27); expect(under).toBeLessThan(21.5); expect(s.groundAt(35, 0, top + 0.4)).toBeCloseTo(top); expect(top - 0.9 - under).toBeGreaterThan(2.5);
  });
  it('meets the street at both bridge ends without a step', () => { for (const x of [-70, 70]) expect(Math.abs(s.groundAt(x - 0.2, 0, 27) - s.groundAt(x + 0.2, 0, 27))).toBeLessThan(0.08); });
  it('raises sidewalks by a kerb', () => { expect(s.groundAt(150, 4.8) - s.groundAt(150, 2)).toBeCloseTo(0.19, 2); });
  it('puts the river bed below its banks', () => { expect(s.groundAt(0, 100)).toBeLessThan(s.groundAt(25, 100) - 1.5); });
});

describe('collide', () => {
  const s = valley(), c = new Collision(s); c.poly(s.data.buildings[0]!.p, 20, 36); c.post(0, 60, 0.3, 19, 24); c.wall(-70, -5, 70, -5, 25, 27.5);
  it('leaves free ground alone', () => { expect(c.collide(150, 50, 0.4, 26)).toEqual({ x: 150, z: 50, hit: false, nx: 0, nz: 0 }); });
  it('pushes out of a wall along its normal', () => { const r = c.collide(99.8, -50, 0.5, 26); expect(r.hit).toBe(true); expect(r.x).toBeCloseTo(99.5); expect(r.nx).toBeCloseTo(-1); });
  it('brings someone inside a building back out', () => { const r = c.collide(101, -50, 0.5, 26); expect(inPoly(r.x, r.z, s.data.buildings[0]!.p)).toBe(false); });
  it('stops at a tree trunk', () => { const r = c.collide(0.2, 60, 0.4, 20); expect(Math.hypot(r.x, r.z - 60)).toBeCloseTo(0.7); });
  it('a railing holds on the bridge and lets people pass below', () => { expect(c.collide(35, -4.9, 0.4, 26).hit).toBe(true); expect(c.collide(35, -4.9, 0.4, 20).hit).toBe(false); });
});

describe('clearance', () => {
  const s = valley(), c = new Collision(s); c.poly(s.data.buildings[0]!.p, 20, 36);
  it('is 1 in the open', () => { expect(c.clearance({ x: 150, y: 28, z: 60 }, { x: 156, y: 29, z: 60 })).toBe(1); });
  it('stops in front of a wall and passes above the roof', () => { const t = c.clearance({ x: 95, y: 28, z: -50 }, { x: 105, y: 28, z: -50 }); expect(t).toBeGreaterThan(0.4); expect(t).toBeLessThan(0.5); expect(c.clearance({ x: 95, y: 40, z: -50 }, { x: 105, y: 40, z: -50 })).toBe(1); });
  it('does not go through a bridge deck or the ground', () => { expect(c.clearance({ x: 35, y: 21.5, z: 0 }, { x: 35, y: 30, z: 0 })).toBeLessThan(0.6); expect(c.clearance({ x: 250, y: 27.7, z: 60 }, { x: 256, y: 24, z: 60 })).toBeLessThan(0.7); });
});

describe('prepared files', () => {
  it('give a tile back within 4 mm, paint over the edge included', () => {
    const m = { pos: new Float32Array([-1.5, 20.123, 0, 250, 24.5, 5, 125.004, 22.001, 251.2]), nrm: new Int8Array(12), lay: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), run: new Float32Array([0, 12.34, 1999.99]), idx: new Uint32Array([0, 1, 2]) }, p = pack({ t: squeeze(m), name: 'ğ' });
    const back = unpack<{ t: TileFile; name: string }>(p.buffer.slice(p.byteOffset, p.byteOffset + p.byteLength) as ArrayBuffer), r = swell(back.t); expect(back.name).toBe('ğ'); m.pos.forEach((v, i) => expect(Math.abs(r.pos[i]! - v)).toBeLessThan(0.004)); expect([...r.lay]).toEqual([...m.lay]); expect([...r.idx]).toEqual([0, 1, 2]); expect(Math.abs(r.run[2]! - 1999.99)).toBeLessThan(0.006);
  });
});

describe('ground shader', () => {
  it('has no line comment that hides code after it', () => { for (const line of (FRAG_HEAD + FRAG).split('\n')) { const c = line.indexOf('//'); if (c >= 0) expect(line.slice(c), line.slice(0, 90)).not.toMatch(/[;{}]/); } });
  it('has balanced brackets once comments are gone', () => { for (const src of [FRAG_HEAD, FRAG]) { const s = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''), n = (c: string) => s.split(c).length - 1; expect(n('{')).toBe(n('}')); expect(n('(')).toBe(n(')')); expect(s).not.toMatch(/undefined|NaN|\[object/); } });
});

const dir = fileURLToPath(new URL('../../public/world/', import.meta.url));
describe.runIf(existsSync(dir + 'world.json'))('Biga', () => {
  const data = JSON.parse(readFileSync(dir + 'world.json', 'utf8')) as WorldData, buf = readFileSync(dir + data.terrain.file), s = new Surface(data, new Int16Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)));
  it('lets cars pass under the main bridge', () => { const d = s.decks.find((q) => q.car && q.lanes.length > 1 && q.p.some((v, i) => i % 2 === 0 && Math.hypot(v - 137, q.p[i + 1]! - 64) < 12))!; expect(d).toBeTruthy(); const x = 108, z = 58, top = s.groundAt(x, z), low = s.groundAt(x, z, 24.5); expect(top - d.thick - low).toBeGreaterThan(2.5); });
  it('lets a car go in, round the hospital junction and out again by every arm, on asphalt and without a step', () => {
    const J = HASTANE, P = (deg: number, R: number): [number, number] => [J.x + Math.cos((deg * Math.PI) / 180) * R, J.z + Math.sin((deg * Math.PI) / 180) * R], off: string[] = [], hub = (r: { p: number[] }, e: number) => Math.abs(Math.hypot(r.p[e]! - J.x, r.p[e + 1]! - J.z) - 15.3) < 0.4;
    expect(data.roads.filter((r) => r.round && hub(r, 0)).length).toBe(4);
    for (const R of [11.2, 13.5, 15.3, 17.5, 19.8]) for (let a = 0; a < 360; a += 3) { const n = s.near(...P(a, R)).c; if (n > -0.25) off.push(`halka ${R} ${a}: ${n.toFixed(2)}`); }
    let step = 0, at = ''; const probe = (p: [number, number][]) => { for (let i = 2; i < p.length; i++) { const h = [2, 1, 0].map((k) => s.groundAt(...p[i - k]!)), v = Math.abs(h[0]! - 2 * h[1]! + h[2]!); if (v > step) { step = v; at = p[i]!.map((q) => q.toFixed(0)).join(); } } };
    for (const R of [11.5, 15.3, 19]) probe(Array.from({ length: 100 }, (_, i) => P(i * 3.6, R)));
    const arms = data.roads.filter((r) => r.car && r.oneway && !r.round && !r.bridge && (hub(r, 0) || hub(r, r.p.length - 2))); expect(arms.length).toBe(8);
    for (const r of arms) { const L = lineLen(r.p), end = hub(r, 0) ? 0 : L; for (const o of [-1.8, 0, 1.8]) { const p: [number, number][] = []; for (let t = 0; t < Math.min(L, 90); t += 1) { const [x, z, dx, dz] = lineAt(r.p, Math.abs(end - t)), q: [number, number] = [x - dz * o, z + dx * o], n = s.near(...q).c; p.push(q); if (n > -0.3) off.push(`${r.id} ${t} ${o}: ${n.toFixed(2)} @${q.map((v) => v.toFixed(0))}`); } probe(p); } }
    expect(off).toEqual([]); expect(step, at).toBeLessThan(0.06);
    for (const a of J.arms) for (const o of [-a.w / 2 + 0.6, 0, a.w / 2 - 0.6]) expect(s.near(a.x - a.dz * o, a.z + a.dx * o).c, a.id).toBeLessThan(0);
  }, 60000);
  /** Height over the street, half a metre behind the kerb beside the middle of a road. */
  const beside = (name: string, at: (x: number, z: number) => boolean) => data.roads.filter((r) => r.car && !r.bridge && r.name === name && r.sidewalk > 1).flatMap((r) => { const o: number[] = []; for (let t = 5; t < lineLen(r.p) - 5; t += 5) for (const g of [-1, 1]) { const [x, z, dx, dz] = lineAt(r.p, t), px = x - dz * g * (r.w / 2 + 0.5), pz = z + dx * g * (r.w / 2 + 0.5), n = s.near(px, pz); if (at(px, pz) && n.c > 0.3 && n.s < 0 && n.pl > 3 && !s.medianH(px, pz) && !s.decksAt(px, pz).length) o.push(s.groundAt(px, pz) - s.h(px, pz)); } return o.sort((a, b) => a - b); });
  it('has sidewalks as high as real ones: 18-20 cm on avenues, 15-18 on streets, hardly any in the industrial estate', () => {
    for (const n of ['İstiklal Caddesi', 'İnönü Caddesi', 'Kıbrıs Şehitleri Caddesi']) { const h = beside(n, () => true); expect(h.length, n).toBeGreaterThan(50); expect(h[h.length >> 1], n).toBeGreaterThan(0.18); expect(h.at(-1), n).toBeLessThan(0.201); }
    const streets = data.roads.filter((r) => r.cls === 'residential' && r.name && !s.coreAt(r.p[0]!, r.p[1]!)).flatMap((r) => beside(r.name!, (x, z) => !s.coreAt(x, z) && s.near(x, z).k > 0.1)).sort((a, b) => a - b); expect(streets[streets.length >> 1]).toBeGreaterThan(0.15); expect(streets[streets.length >> 1]).toBeLessThan(0.181);
    const estate = data.areas.find((a) => a.name === 'Sanayi Bölgesi')!.p, low = data.roads.filter((r) => r.car && r.sidewalk > 0.8 && !r.bridge && [0.2, 0.5, 0.8].every((t) => { const m = lineAt(r.p, lineLen(r.p) * t); return inPoly(m[0], m[1], estate); })); expect(low.length).toBeGreaterThan(10); for (const r of low) { const [x, z] = lineAt(r.p, lineLen(r.p) / 2); expect(s.near(x, z).k).toBeLessThan(0.12); }
  });
  it('lowers the kerb at zebras, lit crossings, gates and garages', () => {
    const low = (x: number, z: number, m: number) => { for (let i = 0; i < s.ramps.length; i += RAMP) if (Math.hypot(s.ramps[i]! - x, s.ramps[i + 1]! - z) < m) return true; return false; };
    for (let i = 0; i < s.ramps.length; i += RAMP) { const x = s.ramps[i]! + s.ramps[i + 2]! * 0.05, z = s.ramps[i + 1]! + s.ramps[i + 3]! * 0.05; expect(s.top(x, z), `${x.toFixed(0)},${z.toFixed(0)}`).toBeLessThan(KERB_LOW + 0.03); }
    const Z = s.crossings.zebras.filter((z) => s.crossings.drawn(z)), ends = Z.flatMap((z) => [-1, 1].map((g) => [z.x - z.dz * g * (z.w / 2 + 0.2), z.z + z.dx * g * (z.w / 2 + 0.2)] as const)).filter(([x, z]) => { const n = s.near(x, z); return n.c > 0.1 && n.s < -0.3 && !s.medianH(x, z); }); expect(ends.length).toBeGreaterThan(150); expect(ends.filter(([x, z]) => low(x, z, 1.6)).length / ends.length).toBeGreaterThan(0.85);
    // entrances.ts still belongs to these yards and signals; if not: node client/src/world/tools/girisler.mjs
    const Y = JSON.parse(readFileSync(dir + 'yards.json', 'utf8')) as { kapi: number[] }; let gates = 0, fit = 0; for (let i = 0; i < Y.kapi.length; i += 7) { const [x, z, a, w] = [Y.kapi[i]! / 10, Y.kapi[i + 1]! / 10, Y.kapi[i + 2]! / 100, Y.kapi[i + 3]! / 10]; if (w < 2.4) continue; let walk = false; for (let t = 0; t < 5.5; t += 0.1) { const px = x + Math.cos(a) * t, pz = z + Math.sin(a) * t, n = s.near(px, pz); if (n.s < -0.5 && n.c > 0) walk = true; if (n.c <= 0) { if (walk && n.pl > 2) { gates++; if (low(px, pz, 4.2)) fit++; } break; } } } expect(gates).toBeGreaterThan(500); expect(fit / gates).toBeGreaterThan(0.85);
    const bad: string[] = []; let all = 0; for (const j of signalsOf(data)) for (const w of j.walks) for (const g of [-1, 1]) for (let t = w.len / 2 - 1; t < w.len / 2 + 5; t += 0.1) { const x = w.x + w.dx * t * g, z = w.z + w.dz * t * g, n = s.near(x, z); if (n.c < 0.12) continue; if (n.s < -0.4 && !s.medianH(x, z)) { all++; if (!low(x, z, 2.5)) bad.push(`${j.id} ${x.toFixed(0)},${z.toFixed(0)}`); } break; } expect(all).toBeGreaterThan(15); expect(bad.length, bad.join(' ')).toBeLessThan(6); // these few lie beside slip roads
  });
  it('raises medians and islands: 45 cm of concrete at the hospital, 20-25 cm elsewhere', () => {
    const up = (x: number, z: number) => s.groundAt(x, z) - s.h(x, z);
    expect(up(1290, -712)).toBeCloseTo(0.45, 2); expect(up(1375, -788)).toBeCloseTo(0.45, 2); expect(up(HASTANE.x, HASTANE.z)).toBeCloseTo(0.25, 2); for (const q of ROUNDABOUTS) expect(up(q.x, q.z)).toBeCloseTo(0.25, 2);
    let n = 0; for (const m of s.medians) for (let i = 1; i < m.w.length - 1; i++) { const x = m.p[i * 2]!, z = m.p[i * 2 + 1]!, c = s.near(x, z); if (c.c < 0.3 || c.pl < 0.3 || s.decksAt(x, z).length) continue; n++; const h = up(x, z); expect(h, `${m.road?.name} ${x.toFixed(0)},${z.toFixed(0)}`).toBeGreaterThan(0.19); expect(h).toBeLessThan(0.451); const wall = x > WALLED_FROM + 6 && inHead(x, z, m.road?.name) && inHead(x + 8, z, m.road?.name); if (wall) expect(h).toBeCloseTo(WALL, 2); else if (x > WALLED_FROM - 6 && inHead(x - 8, z, m.road?.name)) expect(h).toBeLessThan(WALL + 0.01); else if (Math.hypot(x - HASTANE.x, z - HASTANE.z) > 170) expect(h).toBeLessThan(0.251); } expect(n).toBeGreaterThan(1000);
  });
  it('draws sidewalks, medians and streets exactly where one walks', () => {
    const g = s.grid, b = new ChunkBuilder(s), far: string[] = []; let n = 0;
    for (const [x, z] of [[60, -60], [1336, -752], [560, -70]] as const) {
      const ox = g.minX + Math.floor((x - g.minX) / CHUNK) * CHUNK, oz = g.minZ + Math.floor((z - g.minZ) / CHUNK) * CHUNK, m = b.build(ox, oz).ground;
      for (let i = 0; i < m.idx.length; i += 3) { const v = [0, 1, 2].map((k) => m.idx[i + k]! * 3), lay = m.lay[(v[0]! / 3) * 4]!; if (!([L.sidewalk, L.grass, L.paving, L.asphalt] as number[]).includes(lay)) continue; const P = (k: number) => (m.pos[v[0]! + k]! + m.pos[v[1]! + k]! + m.pos[v[2]! + k]!) / 3, X = ox + P(0), Z = oz + P(2), Y = P(1), q = s.near(X, Z); if (Math.abs(q.c) < 0.26 || Math.abs(q.pl) < 0.26 || (lay === L.grass && !s.medianH(X, Z))) continue; /* garden lawns slope down like the bare ground */ n++; const e = Y - s.groundAt(X, Z, Y + 0.3); if (Math.abs(e) > 0.03) far.push(`${lay} ${X.toFixed(1)},${Z.toFixed(1)}: ${e.toFixed(2)}`); }
    }
    expect(n).toBeGreaterThan(10000); expect(far.length, far.slice(0, 5).join(' | ')).toBeLessThan(10);
  });
  it('has nothing across a street: no footbridge at knee height, no railing at the mouth of a side street, no bank in the lane', () => {
    const bad: string[] = []; for (const r of data.roads) { if (!r.car || r.bridge || /^(service|track)$/.test(r.cls)) continue; for (let t = 1, y = NaN, was = NaN; t < lineLen(r.p) - 1; t += 0.5) { const [x, z, dx, dz] = lineAt(r.p, t), g = Number.isNaN(y) ? s.groundAt(x, z) : s.groundAt(x, z, y + 0.6), up = g - y; if (s.medianH(x, z, 1.1)) { y = was = NaN; continue; } if (Math.abs(up - was) > 0.2) bad.push(`${r.name ?? r.id} ${x.toFixed(0)},${z.toFixed(0)}: ${(up - was).toFixed(2)}`); was = up; y = g; const e = [-1, 1].map((o) => s.groundAt(x - dz * o, z + dx * o, y + 0.6) - y); if (Math.abs(e[0]! + e[1]!) > 0.35) bad.push(`${r.name ?? r.id} ${x.toFixed(0)},${z.toFixed(0)} yana ${(e[0]! + e[1]!).toFixed(2)}`); } } // kinks, not slopes
    expect(bad).toEqual([]);
    const rails = s.decks.flatMap((d) => buildDeck(s, d).walls), mouth = data.roads.filter((r) => r.name === 'Kevser Özengil Caddesi' && !r.bridge).flatMap((r) => [2, 4, 6].flatMap((t) => [lineAt(r.p, t), lineAt(r.p, lineLen(r.p) - t)])); expect(mouth.length).toBeGreaterThan(5);
    for (const [x, z] of mouth) { const g = s.groundAt(x, z, s.h(x, z) + 0.6); for (const w of rails) { const l = Math.hypot(w.bx - w.ax, w.bz - w.az) || 1, u = Math.max(0, Math.min(1, ((x - w.ax) * (w.bx - w.ax) + (z - w.az) * (w.bz - w.az)) / (l * l))); if (w.y0 < g + 1 && w.y1 > g + 0.4) expect(Math.hypot(x - w.ax - (w.bx - w.ax) * u, z - w.az - (w.bz - w.az) * u), `${x.toFixed(0)},${z.toFixed(0)}`).toBeGreaterThan(1.5); } }
  }, 60000);
  it('keeps the riverside aisle level enough to drive under the bridge', () => { const r = data.roads.filter((q) => q.cls === 'service').flatMap((q) => q.p.map((v, i) => (i % 2 ? null : [v, q.p[i + 1]!] as const)).filter((v) => v !== null)).filter(([x, z]) => x > 84 && x < 97 && z > 35 && z < 80); expect(r.length).toBeGreaterThan(1); for (const [x, z] of r) { const g = s.groundAt(x, z, 24.5), top = s.groundAt(x, z); expect(g).toBeLessThan(25.6); if (top > g + 0.5) expect(top - 0.9 - g).toBeGreaterThan(2.2); } });
  it('builds a ground tile without gaps: the triangles cover the whole square', () => {
    const g = s.grid, b = new ChunkBuilder(s), ox = g.minX + Math.floor((-150 - g.minX) / CHUNK) * CHUNK, oz = g.minZ + Math.floor((-150 - g.minZ) / CHUNK) * CHUNK, m = b.build(ox, oz).ground; let a = 0;
    for (let i = 0; i < m.idx.length; i += 3) { const [p, q, r] = [m.idx[i]! * 3, m.idx[i + 1]! * 3, m.idx[i + 2]! * 3] as [number, number, number]; a += Math.abs((m.pos[q]! - m.pos[p]!) * (m.pos[r + 2]! - m.pos[p + 2]!) - (m.pos[r]! - m.pos[p]!) * (m.pos[q + 2]! - m.pos[p + 2]!)) / 2; }
    let water = 0; for (let x = 1; x < CHUNK; x += 2) for (let z = 1; z < CHUNK; z += 2) if (s.near(ox + x, oz + z).c > 0 && s.inChannel(ox + x, oz + z)) water += 4; expect(Math.abs(a + water - CHUNK * CHUNK)).toBeLessThan(CHUNK * CHUNK * 0.002);
  });
  const l = buildLayout(s);
  it('climbs from Tekel Meydanı to the school as the town does', () => { // tools/arazi-yamac.mjs: heights of the street pictures, two sources agree within 1.3 m
    const SEEN = [[-106, 290, 32.1], [-121, 308, 32.1], [-119, 336, 33.1], [-125, 354, 35.1], [-132, 372, 37.1], [-143, 400, 39.1], [-150, 418, 41.1], [-160, 445, 43.1], [-164, 454, 44.1]] as const;
    for (const [x, z, y] of SEEN) expect(Math.abs(s.h(x, z) - y), `${x}, ${z}: ${s.h(x, z).toFixed(1)}`).toBeLessThan(1.4);
    // up without a step or a trough
    for (let i = 3; i < SEEN.length; i++) { const [a, b] = [SEEN[i - 1]!, SEEN[i]!], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 0; t + 6 < l; t += 3) { const at = (q: number) => s.h(a[0] + ((b[0] - a[0]) * q) / l, a[1] + ((b[1] - a[1]) * q) / l), g = (at(t + 6) - at(t)) / 6; expect(g).toBeGreaterThan(0.02); expect(g).toBeLessThan(0.16); } }
    // both school yards are one level terrace beside it
    for (const [x, z] of [[-128, 405], [-125, 420], [-133, 440]] as const) expect(Math.abs(s.h(x, z) - 39.2)).toBeLessThan(0.6);
  });
  it('keeps the junction of İstiklal, Bayram, Çan and Park one open space', () => {
    // every way through it, two and a half metres wide: no kerb, no step, nothing standing there
    const ways = [[-31.5, 91, -35, 103, -41.6, 116, -46, 130], [-31.5, 91, -34, 103, -31, 114, -30.4, 128], [-15, 109.8, -26, 107.4, -36, 107.5, -41.6, 116, -46, 130], [-15, 109.8, -26, 107.4, -30.2, 109.2, -31, 114.5, -30.4, 128]];
    const bad: string[] = [], stands: [string, number, number][] = [];
    for (const [k, v] of Object.entries(l.items)) for (let i = 0; i < v.length; i += STRIDE) stands.push([k, v[i]!, v[i + 2]!]);
    for (const p of ways) for (let t = 0, L = lineLen(p); t < L; t += 0.5) { const [x, z, dx, dz] = lineAt(p, t); for (const o of [-1.25, 0, 1.25]) { const a = x - dz * o, b = z + dx * o; if (s.near(a, b).c > -0.15) bad.push(`kerb ${a.toFixed(1)}, ${b.toFixed(1)}`); if (Math.abs(s.lift(a, b)) > 0.01) bad.push(`step ${a.toFixed(1)}, ${b.toFixed(1)}`); } for (const q of stands) if (Math.hypot(q[1] - x, q[2] - z) < 1.3) bad.push(`${q[0]} ${q[1].toFixed(1)}, ${q[2].toFixed(1)}`); }
    expect([...new Set(bad)]).toEqual([]);
    expect(s.crossings.zebras.filter((q) => Math.hypot(q.x + 35.6, q.z - 105) < 17)).toEqual([]);
    // the tip with the pool is sidewalk again, and it is round: the kerb turns by less than 50° within a metre
    expect(s.near(-35.8, 114).c).toBeGreaterThan(0.5);
    for (const f of s.mouths.fills) for (let i = 4; i + 5 < f.p.length - 6; i += 2) { const [ax, az, bx, bz, cx, cz] = f.p.slice(i, i + 6) as [number, number, number, number, number, number], turn = Math.abs(Math.atan2((bx - ax) * (cz - bz) - (bz - az) * (cx - bx), (bx - ax) * (cx - bx) + (bz - az) * (cz - bz))); if (f.p.length < 40) expect(turn).toBeLessThan(0.9); }
  });
  it('keeps the plain of the çarşı level', () => { // the height tiles contain the roofs: without tools/arazi-duzeltme.json the centre is a dome
    const steep: string[] = [], grade = (r: (typeof data.roads)[number], t: number) => { const a = lineAt(r.p, t), b = lineAt(r.p, t + 10); return { x: a[0], z: a[1], g: Math.abs(s.groundAt(a[0], a[1]) - s.groundAt(b[0], b[1])) * 10 }; };
    for (const r of data.roads) if (r.car && !r.bridge) for (let t = 0, L = lineLen(r.p); t + 10 <= L; t += 5) { const q = grade(r, t); if (q.x > -60 && q.x < 66 && q.z > -60 && q.z < 440 && q.g > 6) steep.push(`${r.name ?? r.id} ${q.x.toFixed(0)},${q.z.toFixed(0)} %${q.g.toFixed(1)}`); }
    expect(steep).toEqual([]);
    const road = [20, 30, 40, 50, 60, 70, 76].map((x) => s.groundAt(x, 50.5 + (x - 20) * 0.075)); for (let i = 1; i < road.length; i++) expect(Math.abs(road[i]! - road[i - 1]!), `Kıbrıs Şehitleri ${i}`).toBeLessThan(0.4); // the approach of the main bridge: under 4 %
    for (const [x, z] of [[65.7, 95], [60, 163], [56, 193], [51, 235], [50, 270]] as const) { const up = s.groundAt(x, z) - 24.15; expect(up, `Muammer Aksoy ${z}`).toBeGreaterThan(1.8); expect(up, `Muammer Aksoy ${z}`).toBeLessThan(3.4); } // above the car park
  });
  it('keeps every object off the carriageways', () => { const bad: string[] = [], rows = data.roads.filter((r) => kerbRow(r)), rowed = (x: number, z: number) => rows.some((r) => r.p.some((_, i) => i > 1 && i % 2 === 0 && segDist(x, z, r.p[i - 2]!, r.p[i - 1]!, r.p[i]!, r.p[i + 1]!) < r.w / 2)); expect(rows.length).toBeGreaterThan(5); for (const [k, v] of Object.entries(l.items)) for (let i = 0; i < v.length; i += STRIDE) { const x = v[i]!, z = v[i + 2]!; if (s.decks.some((d) => s.onDeck(d, x, z)) || k === 'saz' || (k === 'moto' && PLACED.some((q) => q.kind === 'moto' && Math.hypot(q.x - x, q.z - z) < 0.05))) continue; /* the motorcycles by Altınbaş do stand on the street, along its kerb */ if (k === 'duba' || k === 'raf' || k === 'ayrac' || (inPocket(x, z) && (k === 'moto' || k === 'trafikkoni' || k === 'sarma' || CARS.includes(k as never))) || (inHead(x, z) && CARS.includes(k as never) && s.near(x, z).c > -1.3)) continue; /* so do small posts and the row of parked cars on the avenue */ if ((k === 'moto' || CARS.includes(k as never)) && rowed(x, z) && s.near(x, z).c > -1.9) continue; if (s.near(x, z).c < 0) bad.push(`${k} ${x.toFixed(1)},${z.toFixed(1)}`); } expect(bad).toEqual([]); });
  it('keeps crossings, gates and garages clear of posts, lamps, benches and trees', () => { const at: string[] = []; for (const k of ['baba', 'bank', 'cop', 'saksi', 'direk', 'kivrik'] as const) { const v = l.items[k] ?? []; for (let i = 0; i < v.length; i += STRIDE) if (s.passage(v[i]!, v[i + 2]!, 0) && s.near(v[i]!, v[i + 2]!).c > 0) at.push(`${k} ${v[i]!.toFixed(0)},${v[i + 2]!.toFixed(0)}`); } for (let i = 0; i < l.trees.length; i += TREE_STRIDE) if (s.passage(l.trees[i + 1]!, l.trees[i + 3]!, 0)) at.push(`ağaç ${l.trees[i + 1]!.toFixed(0)},${l.trees[i + 3]!.toFixed(0)}`); expect(at.length, at.slice(0, 12).join(' | ')).toBeLessThan(12); });
  it('leaves room for at least six drivable buses', () => { expect(l.slots.length / 3).toBeGreaterThanOrEqual(6); for (let i = 0; i < l.slots.length; i += 3) for (const k of [...CARS, 'midibus', 'minibus'] as const) { const v = l.items[k] ?? []; for (let j = 0; j < v.length; j += STRIDE) expect(Math.hypot(v[j]! - l.slots[i]!, v[j + 2]! - l.slots[i + 1]!)).toBeGreaterThan(3); } });
  it('builds every bridge', () => { expect(s.decks.length).toBeGreaterThan(10); for (const d of s.decks) { const r = buildDeck(s, d); expect(r.part.ground.pos.every(Number.isFinite)).toBe(true); expect(r.walls.length).toBeGreaterThan(0); } });
});
