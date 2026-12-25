import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Road, WorldData } from '@shared/world';
import { describe, expect, it } from 'vitest';
import { ChunkBuilder } from './chunk';
import { Collision } from './collision';
import { inPoly } from './geo';
import { FRAG, FRAG_HEAD } from './groundShader';
import { pack, squeeze, swell, unpack, type TileFile } from './pack';
import { buildLayout, CARS, STRIDE } from './layout';
import { buildDeck } from './structures';
import { CHUNK, KERB, Surface } from './surface';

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
  it('raises sidewalks by a kerb', () => { expect(s.groundAt(150, 4.8) - s.groundAt(150, 2)).toBeCloseTo(KERB, 1); });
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
  it('keeps the riverside aisle level enough to drive under the bridge', () => { const r = data.roads.filter((q) => q.cls === 'service').flatMap((q) => q.p.map((v, i) => (i % 2 ? null : [v, q.p[i + 1]!] as const)).filter((v) => v !== null)).filter(([x, z]) => x > 84 && x < 97 && z > 35 && z < 80); expect(r.length).toBeGreaterThan(1); for (const [x, z] of r) { const g = s.groundAt(x, z, 24.5), top = s.groundAt(x, z); expect(g).toBeLessThan(25.6); if (top > g + 0.5) expect(top - 0.9 - g).toBeGreaterThan(2.2); } });
  it('builds a ground tile without gaps: the triangles cover the whole square', () => {
    const g = s.grid, b = new ChunkBuilder(s), ox = g.minX + Math.floor((-150 - g.minX) / CHUNK) * CHUNK, oz = g.minZ + Math.floor((-150 - g.minZ) / CHUNK) * CHUNK, m = b.build(ox, oz).ground; let a = 0;
    for (let i = 0; i < m.idx.length; i += 3) { const [p, q, r] = [m.idx[i]! * 3, m.idx[i + 1]! * 3, m.idx[i + 2]! * 3] as [number, number, number]; a += Math.abs((m.pos[q]! - m.pos[p]!) * (m.pos[r + 2]! - m.pos[p + 2]!) - (m.pos[r]! - m.pos[p]!) * (m.pos[q + 2]! - m.pos[p + 2]!)) / 2; }
    let water = 0; for (let x = 1; x < CHUNK; x += 2) for (let z = 1; z < CHUNK; z += 2) if (s.near(ox + x, oz + z).c > 0 && s.inChannel(ox + x, oz + z)) water += 4; expect(Math.abs(a + water - CHUNK * CHUNK)).toBeLessThan(CHUNK * CHUNK * 0.002);
  });
  const l = buildLayout(s);
  it('keeps every object off the carriageways', () => { const bad: string[] = []; for (const [k, v] of Object.entries(l.items)) for (let i = 0; i < v.length; i += STRIDE) { const x = v[i]!, z = v[i + 2]!; if (s.decks.some((d) => s.onDeck(d, x, z)) || k === 'saz') continue; if (s.near(x, z).c < 0) bad.push(`${k} ${x.toFixed(1)},${z.toFixed(1)}`); } expect(bad).toEqual([]); });
  it('leaves room for at least six drivable buses', () => { expect(l.slots.length / 3).toBeGreaterThanOrEqual(6); for (let i = 0; i < l.slots.length; i += 3) for (const k of [...CARS, 'midibus', 'minibus'] as const) { const v = l.items[k] ?? []; for (let j = 0; j < v.length; j += STRIDE) expect(Math.hypot(v[j]! - l.slots[i]!, v[j + 2]! - l.slots[i + 1]!)).toBeGreaterThan(3); } });
  it('builds every bridge', () => { expect(s.decks.length).toBeGreaterThan(10); for (const d of s.decks) { const r = buildDeck(s, d); expect(r.part.ground.pos.every(Number.isFinite)).toBe(true); expect(r.walls.length).toBeGreaterThan(0); } });
});
