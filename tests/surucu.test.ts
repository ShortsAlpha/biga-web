import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Kind } from '@shared/protocol';
import { atWheel, driverLook, seated } from '../client/src/game/drivers';
import { buildCar } from '../client/src/game/models/carbody';
import { applyPose, newPose, poseOf, skeleton } from '../client/src/game/models/human';
import { SPECS } from '../client/src/game/specs';
import { fields, zones } from '../client/src/game/quarter';
import { inPoly } from '../client/src/world/geo';
import { laidOut, real, town } from './laidout';

/** What drives in the town, and the big ones that would if somebody put them into the traffic. */
const MOVING: Kind[] = ['hatchback', 'sedan', 'suv', 'ticari', 'minibus', 'taksi', 'eski', 'pikap', 'motor', 'belediye', 'ikikapili', 'golf8', 'otobus', 'temsa', 'otokar'];
const from = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

describe('nobody drives without a driver', () => {
  it.skipIf(!real)('there is no tractor in the traffic, and every kind there is one of these', async () => {
    const { loops, lines } = await laidOut();
    const kinds = new Set([...loops, ...lines.loops].map((l) => l.kind));
    console.log([...kinds].join(' '));
    expect(kinds.has('traktor')).toBe(false);
    for (const k of kinds) expect(MOVING).toContain(k);
    expect(loops.length + lines.loops.length).toBeGreaterThanOrEqual(355);
  }, 600_000);

  it.each(MOVING)('%s: where one can look in, somebody sits there', (kind) => {
    const { rider, seats } = SPECS[kind];
    if (rider) {
      expect(atWheel(kind, false)).toBe('binek');
      return;
    }
    const [x, y, z] = seats[0]!;
    /** Rays from the pavement on his side to where his head is; how many the body lets through. */
    const open = (level: 0 | 1 | 2 | 3) => {
      const mesh = new THREE.Mesh(buildCar(kind, level).body, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      const to = new THREE.Vector3(x, y + 0.62, z - 0.06);
      let n = 0;
      for (const dz of [-1.6, -1, -0.5, 0, 0.5]) {
        const eye = new THREE.Vector3(-4, 1.7, z + dz);
        const d = to.clone().sub(eye);
        const far = d.length() - 0.18;
        if (!new THREE.Raycaster(eye, d.normalize(), 0, far).intersectObject(mesh).length) n++;
      }
      return n;
    };
    // The same question the game asks: does this model have clear panes? Then he is drawn.
    for (const level of [0, 1, 2, 3] as const) {
      const through = !!buildCar(kind, level).glass;
      expect(through, `${level}`).toBe(level > 1);
      if (through) expect(open(level), `${level}`).toBeGreaterThan(0);
      else expect(open(level), `${level}`).toBe(0);
      expect(atWheel(kind, through)).toBe(through ? 'sur' : null);
    }
  });

  it.each(MOVING)('%s: he sits inside, his head under the roof, the same man every time', (kind) => {
    const clip = atWheel(kind, true)!;
    const { bones } = skeleton();
    applyPose(bones, poseOf(clip, 0, newPose()));
    bones[0]!.updateMatrixWorld(true);
    for (const id of ['t1', 't2', 't3', 't17', 't9001', 't240']) {
      const l = driverLook(kind, id);
      expect(driverLook(kind, id)).toEqual(l);
      const at = seated(kind, from, l.size);
      const spec = SPECS[kind];
      expect(Math.abs(at.x)).toBeLessThan(spec.width / 2);
      const top = Math.max(...bones.map((b) => b.getWorldPosition(new THREE.Vector3()).y)) * l.size + at.y;
      // The topmost joint is that of the head; the crown is a good hand above it.
      if (!spec.rider) expect(top + 0.2 * l.size, `${id}`).toBeLessThan(spec.height);
    }
    const [one, turned] = [seated(kind, from, 1), seated(kind, { ...from, yaw: Math.PI / 2 }, 1)];
    // Turned to the west, what was behind lies in the east, and his left in the south.
    expect(turned.x).toBeCloseTo(one.z);
    expect(turned.z).toBeCloseTo(-one.x);
  });
});

describe.skipIf(!real)('tractors stand where there is work for them', () => {
  const field = fields(town);
  const zone = zones(town);
  it('not in the shopping streets, on the squares or beside a main road', () => {
    for (const s of town.spawns) if (zone(s.x, s.z) !== 'dis') expect(field(s.x, s.z), s.label).toBe(false);
    for (const [x, z] of [[-20, 60], [70, 20], [66, 100], [330, 110], [165, -190]] as const) expect(field(x, z)).toBe(false);
  });
  it('those in the yards belong to the workshops', () => {
    const file = 'client/public/world/yards.json';
    if (!existsSync(file)) return;
    const y = JSON.parse(readFileSync(file, 'utf8')) as { esya: string[]; nesne: number[] };
    const works = town.buildings.filter((b) => b.kind === 'industrial');
    const grounds = town.areas.filter((a) => a.kind === 'industrial');
    let n = 0;
    for (let i = 0; i < y.nesne.length; i += 6) {
      if (y.esya[y.nesne[i]!] !== 'traktor') continue;
      n++;
      const [x, z] = [y.nesne[i + 1]! / 10, y.nesne[i + 2]! / 10];
      expect(grounds.some((a) => inPoly(x, z, a.p)) || works.some((b) => b.p.some((v, k) => k % 2 === 0 && Math.hypot(v - x, b.p[k + 1]! - z) < 45)), `${x}, ${z}`).toBe(true);
    }
    console.log(`${n} traktör avlularda`);
  });
});
