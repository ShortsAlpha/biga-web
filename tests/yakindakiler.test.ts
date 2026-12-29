import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ParkedCars } from '../client/src/game/models/vehicles/parked';
import { Instances } from '../client/src/world/instances';
import { STRIDE } from '../client/src/world/layout';

/** Only the cells around the camera are asked; the choice has to be the one that asking all of them gives. */
describe('street furniture', () => {
  const n = 4000, items = new Float32Array(n * STRIDE); let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) items.set([r() * 1600 - 800, r() * 4, r() * 1600 - 800, r() * 6, 1, 0xffffff], i * STRIDE);
  const make = () => new Instances(items, [{ geometry: new THREE.BoxGeometry(), material: new THREE.MeshBasicMaterial(), to: 40 }, { geometry: new THREE.BoxGeometry(), material: new THREE.MeshBasicMaterial(), to: 160 }], 1);
  const out = (i: Instances) => i.meshes.map((m) => [m.count, ...(m.instanceMatrix.array as Float32Array).slice(0, m.count * 16)]);
  it('is the same on a walk, a drive, a jump and with another reach', () => {
    const walked = make(), cam = new THREE.PerspectiveCamera(70, 0.5, 0.1, 3000), view = new THREE.Frustum(); let seen = 0;
    for (let k = 0; k < 160; k++) {
      const reach = k > 100 ? 0.55 : 1; if (k === 70) cam.position.set(600, 3, -500); cam.position.x += k < 70 ? 0.5 : 6; cam.position.z += k < 70 ? 1.3 : -4; cam.rotation.y += 0.11; cam.updateMatrixWorld(); view.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const all = make(); walked.update(cam.position, view, reach, 12); all.update(cam.position, view, reach, 12); expect(out(walked)).toEqual(out(all)); seen += walked.meshes[1]!.count;
    }
    expect(seen).toBeGreaterThan(2000);
  });
});

describe('parked cars', () => {
  // Their plates are painted on a canvas; what it shows does not matter here.
  const brush: unknown = new Proxy(() => undefined, { get: (_, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'width' ? 1 : brush), apply: () => brush, set: () => true });
  beforeAll(() => { vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => brush }) }); for (const n of ['Path2D', 'DOMMatrix']) vi.stubGlobal(n, class { addPath() {} }); vi.stubGlobal('window', { setTimeout: () => 1 }); });
  afterAll(() => void vi.unstubAllGlobals());
  it('are the same ones as when all of the town are asked', () => {
    let seed = 11; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, row = (n: number) => Float32Array.from(Array.from({ length: n }, () => [r() * 1400 - 700, r() * 3, r() * 1400 - 700, r() * 6, 1, 0x8d949b]).flat()), items = { sedan: row(700), hatch: row(500), suv: row(200) };
    type Inside = { update: ParkedCars['update']; far: number; near: unknown[]; all: { seen: boolean; level: number; body: number }[]; bodies: THREE.BatchedMesh & { swaps: { id: number; seen: number; shade: number }[] } };
    const make = () => new ParkedCars(items) as unknown as Inside, quick = make(), full = make();
    const state = (p: Inside) => ({ cars: p.all.map((o) => [o.seen, o.seen && o.level, p.bodies.getVisibleAt(o.body), p.bodies.getVisibleAt(o.body) && p.bodies.getGeometryIdAt(o.body)]), swaps: p.bodies.swaps });
    const cam = new THREE.PerspectiveCamera(70, 0.5, 0.1, 3000), view = new THREE.Frustum(); let seen = 0, kept = 0;
    for (let k = 0; k < 220; k++) {
      const reach = k > 150 ? 0.42 : 1; if (k === 90) cam.position.set(400, 3, -300); cam.position.x += k < 90 ? 0.5 : 5; cam.position.z += k < 90 ? 1.3 : -3; cam.rotation.y += 0.09; cam.updateMatrixWorld(); view.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const near = quick.near; quick.update(cam.position, view, reach, 12); if (quick.near === near) kept++;
      full.far = -1; full.update(cam.position, view, reach, 12); const now = state(quick); expect(now).toEqual(state(full)); seen += now.cars.filter((c) => c[0]).length;
    }
    expect(seen).toBeGreaterThan(3000); expect(kept).toBeGreaterThan(120); expect(quick.near.length).toBeLessThan(quick.all.length / 2);
  });
  it('made in small steps are the same ones', async () => {
    const items = { sedan: Float32Array.from(Array.from({ length: 90 }, (_, i) => [i * 3, 0, i % 7, i, 1, 0x8d949b]).flat()), moto: Float32Array.from([5, 0, 5, 1, 1, 0xffffff]) };
    type Inside = { bodies: THREE.BatchedMesh; ids: Map<string, number>; all: { kind: string; x: number; body: number }[]; grow: ParkedCars['grow'] };
    const one = new ParkedCars(items) as unknown as Inside, slow = new ParkedCars(items, true) as unknown as Inside; let steps = 0; expect(slow.all.length).toBe(0);
    await slow.grow(() => void steps++); expect(steps).toBeGreaterThan(8); expect([...slow.ids]).toEqual([...one.ids]); expect(slow.all.map((o) => [o.kind, o.x, o.body])).toEqual(one.all.map((o) => [o.kind, o.x, o.body]));
    expect(slow.bodies.geometry.getAttribute('position').array).toEqual(one.bodies.geometry.getAttribute('position').array);
  });
});
