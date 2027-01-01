import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import type { WorldData } from '@shared/world';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { surfaceOf, unpack, type Baked } from '../client/src/world/bake';
import { Builder } from '../client/src/world/buildings/builder';
import { newOut } from '../client/src/world/buildings/geo';
import { CELL, frameOf } from '../client/src/world/buildings/hazir';
import { inPoly } from '../client/src/world/geo';
import { createInteriors } from '../client/src/world/interiors';
import { outerAtlas } from '../client/src/world/interiors/atlas';
import { L } from '../client/src/world/interiors/kit';
import { OPEN, shopsAs } from '../client/src/world/interiors/open';
import { OPEN_STANDS } from '../client/src/world/stadyum';
/** Playgrounds (buildings/parklar.ts): the footprint is only the anchor of the model, no house stands on it. The two with a tea house, e251 and e252, are still looked at. */
const PARKS = ['e250', 'e253', 'e254', 'e255', 'e258', 'e259'];
import { KADEME, TEL } from '../client/src/telefon/butce';

// Neither pictures nor people matter here, only whether something stands there.
vi.mock('../client/src/world/pbr', async (old) => ({ ...(await old<object>()), loadPbr: async () => ({ layer: {}, tex: {}, dispose() {} }) }));
vi.mock('../client/src/world/interiors/people', async (old) => ({ ...(await old<object>()), PEOPLE: [] }));

/** Petrol station on the D200: a roof on posts. */
const D200 = 'm88b9fd6520';
const MAP = 'client/public/world/', BAKED = 'client/public/zemin/zemin.bin', real = existsSync(MAP + 'world.json') && existsSync(BAKED);
/** Does a triangle of the list lie in the way from `a` towards `d`, nearer than `far`? */
class Wall {
  private readonly cells = new Map<number, number[]>();
  private readonly t: number[] = [];
  add(p: ArrayLike<number>, idx: ArrayLike<number>) {
    for (let i = 0; i < idx.length; i += 3) {
      const at = this.t.length, q = [0, 1, 2].flatMap((k) => [p[idx[i + k]! * 3]!, p[idx[i + k]! * 3 + 1]!, p[idx[i + k]! * 3 + 2]!]); this.t.push(...q);
      for (let x = Math.floor(Math.min(q[0]!, q[3]!, q[6]!)); x <= Math.max(q[0]!, q[3]!, q[6]!); x++) for (let z = Math.floor(Math.min(q[2]!, q[5]!, q[8]!)); z <= Math.max(q[2]!, q[5]!, q[8]!); z++) { const k = x * 65537 + z, l = this.cells.get(k); if (l) l.push(at); else this.cells.set(k, [at]); }
    }
  }
  hit(x: number, y: number, z: number, dx: number, dz: number, far: number): boolean {
    const seen = new Set<number>(), t = this.t;
    for (let s = 0; s <= far + 0.5; s += 0.5) for (const at of this.cells.get(Math.floor(x + dx * Math.min(s, far)) * 65537 + Math.floor(z + dz * Math.min(s, far))) ?? []) {
      if (seen.has(at)) continue; seen.add(at);
      const [ax, ay, az] = [t[at]!, t[at + 1]!, t[at + 2]!], [ux, uy, uz] = [t[at + 3]! - ax, t[at + 4]! - ay, t[at + 5]! - az], [vx, vy, vz] = [t[at + 6]! - ax, t[at + 7]! - ay, t[at + 8]! - az];
      const [px, py, pz] = [-dz * vy, dz * vx - dx * vz, dx * vy], det = ux * px + uy * py + uz * pz; if (Math.abs(det) < 1e-9) continue;
      const [wx, wy, wz] = [x - ax, y - ay, z - az], a = (wx * px + wy * py + wz * pz) / det; if (a < -1e-6 || a > 1 + 1e-6) continue;
      const [qx, qy, qz] = [wy * uz - wz * uy, wz * ux - wx * uz, wx * uy - wy * ux], b = (dx * qx + dz * qz) / det; if (b < -1e-6 || a + b > 1 + 1e-6) continue;
      const far_ = (vx * qx + vy * qy + vz * qz) / det; if (far_ > 0 && far_ < far) return true;
    }
    return false;
  }
}
/** Side `e` of an outline: a place `u` metres along and `d` metres out of the house, and the way in. */
function side(p: readonly number[], e: number) {
  const n = p.length / 2, j = (e + 1) % n, [ax, az, bx, bz] = [p[e * 2]!, p[e * 2 + 1]!, p[j * 2]!, p[j * 2 + 1]!], len = Math.hypot(bx - ax, bz - az) || 1, [ux, uz] = [(bx - ax) / len, (bz - az) / len], m = [(ax + bx) / 2, (az + bz) / 2] as const;
  const s = inPoly(m[0] - uz * 0.05, m[1] + ux * 0.05, p) ? 1 : -1, [ix, iz] = [-uz * s, ux * s]; return { len, ix, iz, at: (u: number, d: number) => [ax + ux * u - ix * d, az + uz * u - iz * d] as const };
}

describe.skipIf(!real)('nobody looks through a house', () => {
  let data: WorldData, high: (x: number, z: number) => number;
  const brush: unknown = new Proxy(() => undefined, { get: (_, k) => (k === Symbol.toPrimitive ? () => 1 : brush), apply: () => brush, set: () => true });
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => brush }) });
    const json = readFileSync(MAP + 'world.json', 'utf8'), b = gunzipSync(readFileSync(BAKED)), surface = surfaceOf(json, unpack<Baked>(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer));
    data = JSON.parse(json) as WorldData; high = (x, z) => surface.groundAt(x, z, surface.h(x, z) + 0.4);
  }, 300_000);
  afterAll(() => void vi.unstubAllGlobals());

  it('every phone level and the computer have somebody who draws the shops', () => {
    expect(shopsAs(TEL)).toBe('oda'); for (const [k, l] of Object.entries(KADEME)) expect(shopsAs({ on: true, ic: l.ic }), `kademe ${k}`).toBe(l.ic ? 'oda' : 'cephe');
  });
  for (const lean of [true, false]) it(`${lean ? 'the lean fronts' : 'the rooms'} close the ground storey, with the sign of the shop`, async () => {
    const q = await createInteriors({ data, renderer: { capabilities: { getMaxAnisotropy: () => 1 } } as unknown as THREE.WebGLRenderer, quality: 'dusuk', heightAt: high, lean }), wall = new Wall(), front = q.group.children.find((m) => m.name === 'cephe') as THREE.Mesh;
    for (const name of ['cephe', 'cam']) { const m = q.group.children.find((o) => o.name === name) as THREE.Mesh; expect(m, name).toBeTruthy(); wall.add(m.geometry.getAttribute('position').array, m.geometry.index!.array); }
    const cells = outerAtlas(1).cells, uv = front.geometry.getAttribute('uv'), lay = front.geometry.getAttribute('aLay'), pos = front.geometry.getAttribute('position');
    for (const [id, o] of Object.entries(OPEN)) {
      const b = data.buildings.find((h) => h.id === id)!; expect(b, id).toBeTruthy(); const f = side(b.p, b.front[0] ?? o.ground[0]!), top = (high(...f.at(0, 0)) + high(...f.at(f.len, 0))) / 2 + o.top; // as solids.ts has it
      for (const e of o.ground) {
        const s = side(b.p, e); let [open, all] = [0, 0]; const holes: string[] = [];
        for (let u = 0.15; u < s.len - 0.1; u += 0.2) for (let y = 0.3, g = high(...s.at(u, 0.3)); g + y < top - 0.15; y += 0.25) { const [x, z] = s.at(u, 1.6); all++; if (!wall.hit(x, g + y, z, s.ix, s.iz, 2.4)) open++, holes.push(`${u.toFixed(1)}/${y.toFixed(1)}`); }
        expect(all).toBeGreaterThan(100); expect(open / all, `${id} yüz ${e}: ${holes.slice(0, 12).join(' ')}`).toBeLessThan(0.02);
        // Its sign: a picture from the cell with a name in it, on this side, above the heads.
        let signed = false; for (const [name, c] of Object.entries(cells)) if (name.startsWith('tabela')) for (let i = 0; i < pos.count && !signed; i++) { if (Math.round(lay.getX(i)) !== L.resim) continue; const [cu, cv] = [uv.getX(i), uv.getY(i)]; if (cu < c[0] - 1e-3 || cu > c[2] + 1e-3 || cv < c[1] - 1e-3 || cv > c[3] + 1e-3) continue; const [mx, mz] = s.at(s.len / 2, 0); if (Math.hypot(pos.getX(i) - mx, pos.getZ(i) - mz) < s.len / 2 + 0.6 && pos.getY(i) > high(mx, mz) + 2.2) signed = true; }
        expect(signed, `${id} yüz ${e}: tabela`).toBe(true);
      }
    }
    q.dispose();
  }, 120_000);

  it('no other house of the town has an open ground storey towards a street', () => {
    const frame = frameOf(data.meta.bounds), h = new Float32Array(frame.cols * frame.rows); for (let j = 0; j < frame.rows; j++) for (let i = 0; i < frame.cols; i++) h[j * frame.cols + i] = high(frame.minX + i * frame.step, frame.minZ + j * frame.step);
    const ground = Float32Array.from(data.buildings.flatMap((b) => Array.from({ length: b.p.length / 2 }, (_, i) => high(b.p[i * 2]!, b.p[i * 2 + 1]!)))), builder = new Builder({ buildings: data.buildings, places: data.places, roads: data.roads, areas: data.areas, ground, hm: { ...frame, h }, photos: {}, cell: CELL });
    const bad: string[] = []; let sides = 0;
    data.buildings.forEach((b, k) => {
      if (b.open || b.id === D200 || OPEN_STANDS.includes(b.id) || PARKS.includes(b.id)) return; // canopies and sheds without walls
      for (const lod of b.shops?.length ? [0, 1, 2] : [1]) {
        const o = newOut(); try { builder.one(o, k, lod); } catch { return; } // builder.test.ts tells about it
        const wall = new Wall(); for (const g of [o.solid.raw(), o.cut.raw()]) wall.add(g.position, g.index);
        for (const e of b.front) {
          if (lod < 2 && OPEN[b.id]?.ground.includes(e)) continue; const s = side(b.p, e); if (s.len < 1.5) continue; sides++; let open = 0, all = 0;
          for (let u = 0.4; u < s.len - 0.3; u += Math.max(0.5, s.len / 12)) for (const y of [0.9, 1.5, 2.1]) { const [x, z] = s.at(u, 2.2); all++; if (!wall.hit(x, high(...s.at(u, 0.2)) + y, z, s.ix, s.iz, 60)) open++; }
          if (all && open / all > 0.5) bad.push(`${b.id} yüz ${e} düzey ${lod}: ${open}/${all} (${b.p[0]!.toFixed(0)}, ${b.p[1]!.toFixed(0)}) ${b.name ?? ''}`);
        }
      }
    });
    console.info(`${sides} sokak yüzü bakıldı, açık ${bad.length}`); expect(sides).toBeGreaterThan(3000); expect(bad.slice(0, 40)).toEqual([]);
  }, 900_000);
});
