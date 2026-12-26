import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { WorldData } from '@shared/world';
import { Bird, HIGH, LOW, curve, streetNear, type Pose } from '../client/src/game/bird';
import { Border } from '../client/src/game/border';
import type { World } from '../client/src/game/worldApi';

const hill = (x: number, z: number) => 30 + Math.sin(x / 300) * 6 + Math.cos(z / 200) * 5;
const setup = () => {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.12, 4000);
  const world = { groundAt: hill } as unknown as World;
  const bird = new Bird(camera, world, new Border([-2000, -2000, -2000, 2000, 2000, 2000, 2000, -2000]));
  const street: Pose = { x: 100, y: hill(100, 50) + 2.2, z: 53, yaw: 0.6, pitch: -0.12, fov: 60 };
  camera.position.set(street.x, street.y, street.z);
  camera.rotation.set(street.pitch, street.yaw, 0, 'YXZ');
  camera.fov = 60;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return { camera, bird, street };
};
const DT = 1 / 60;
const up = (s: ReturnType<typeof setup>) => {
  s.bird.rise({ x: 100, z: 50 });
  const path: { t: number; h: number; pitch: number }[] = [];
  for (let t = 0; s.bird.mode === 'kalkis' && t < 5; t += DT) (s.bird.update(DT, s.street)), path.push({ t: t + DT, h: s.camera.position.y - hill(s.camera.position.x, s.camera.position.z), pitch: s.camera.rotation.reorder('YXZ').x });
  return path;
};
/** Changes of speed from frame to frame, compared with the speed: a jerk shows as a large number. */
const jerk = (v: number[]) => Math.max(...v.slice(2).map((q, i) => Math.abs(q - 2 * v[i + 1]! + v[i]!)));

describe('up to the map', () => {
  it('takes a second and a half and has the rhythm of the recording', () => {
    const path = up(setup());
    expect(path.at(-1)!.t).toBeCloseTo(1.5, 1);
    const at = (t: number) => path.find((p) => p.t >= t)!;
    // Second floor, over the roofs with the horizon in the picture, high with the horizon, then the look tips over.
    expect(at(0.25).h).toBeGreaterThan(4);
    expect(at(0.25).h).toBeLessThan(12);
    expect(at(0.46).h).toBeGreaterThan(25);
    expect(at(0.46).h).toBeLessThan(75);
    expect(at(0.46).pitch).toBeGreaterThan(-0.3);
    expect(at(0.85).h).toBeGreaterThan(300);
    expect(at(0.85).pitch).toBeGreaterThan(-0.62);
    expect(at(1.35).pitch).toBeLessThan(-1);
    for (let i = 1; i < path.length; i++) expect(path[i]!.h).toBeGreaterThanOrEqual(path[i - 1]!.h - 1);
    expect(jerk(path.map((p) => p.pitch))).toBeLessThan(0.02);
    expect(jerk(path.map((p) => Math.log(Math.max(1, p.h))))).toBeLessThan(0.09);
  });
  it('does not skip a part of the way when a frame takes long', () => {
    const s = setup();
    s.bird.rise({ x: 100, z: 50 });
    s.bird.update(0.6, s.street);
    expect(s.camera.position.y).toBeLessThan(s.street.y + 3);
  });
});

describe('over the town', () => {
  it('keeps the grabbed place under the pointer and glides on when let go', () => {
    const s = setup();
    up(s);
    s.bird.grab(0.3, -0.2);
    const g = s.bird.under(0.3, -0.2);
    for (let i = 1; i <= 10; i++) (s.bird.drag(0.3 - i * 0.03, -0.2 + i * 0.02, DT)), s.bird.update(DT, s.street);
    const p = s.bird.under(0, 0);
    expect(Math.hypot(p.x - g.x, p.z - g.z)).toBeLessThan(6);
    const x = s.bird.x;
    s.bird.release();
    for (let i = 0; i < 90; i++) s.bird.update(DT, s.street);
    expect(Math.abs(s.bird.x - x)).toBeGreaterThan(20);
    const y = s.bird.x;
    for (let i = 0; i < 60; i++) s.bird.update(DT, s.street);
    expect(Math.abs(s.bird.x - y)).toBeLessThan(12);
  });
  it('comes closer to the place the wheel points at, within its limits', () => {
    const s = setup();
    up(s);
    const g = s.bird.under(0.5, 0.3);
    for (let i = 0; i < 4; i++) (s.bird.zoom(-1, 0.5, 0.3)), s.bird.update(DT, s.street);
    for (let i = 0; i < 90; i++) s.bird.update(DT, s.street);
    const p = s.bird.under(0.5, 0.3);
    expect(s.bird.h).toBeLessThan(450);
    expect(Math.hypot(p.x - g.x, p.z - g.z)).toBeLessThan(12);
    s.bird.zoom(-30);
    for (let i = 0; i < 200; i++) s.bird.update(DT, s.street);
    expect(s.bird.h).toBeCloseTo(LOW, 0);
    s.bird.zoom(60);
    for (let i = 0; i < 300; i++) s.bird.update(DT, s.street);
    expect(s.bird.h).toBeCloseTo(HIGH, -1);
  });
  it('stays inside the play area and turns round the middle', () => {
    const s = setup();
    up(s);
    for (let i = 0; i < 900; i++) (s.bird.pan(1, 0, DT)), s.bird.update(DT, s.street);
    expect(s.bird.x).toBeLessThanOrEqual(2001);
    const m = { x: s.bird.x, z: s.bird.z };
    s.bird.turn(1.2);
    for (let i = 0; i < 200; i++) s.bird.update(DT, s.street);
    expect(s.bird.yaw).toBeCloseTo(1.2, 2);
    expect(Math.hypot(s.bird.x - m.x, s.bird.z - m.z)).toBeLessThan(5);
  });
});

describe('down into a street', () => {
  const land = (ready: () => boolean, hold = () => false) => {
    const s = setup();
    up(s);
    const to: Pose = { x: 420, y: hill(420, -300) + 2.2, z: -297, yaw: 2.2, pitch: -0.12, fov: 60 };
    let went = 0;
    s.bird.land(420, -300, () => (went++, { x: 420, z: -300 }), ready, hold);
    const path: { t: number; h: number }[] = [];
    let t = 0;
    for (; s.bird.on && t < 20; t += DT) (s.bird.update(DT, went ? to : s.street)), path.push({ t, h: s.camera.position.y - hill(420, -300) });
    return { s, to, went, t, path };
  };
  it('ends exactly where the street camera is, within three and a half seconds', () => {
    const { s, to, went, t, path } = land(() => true);
    expect(went).toBe(1);
    expect(t).toBeLessThan(3.5);
    expect(s.camera.position.distanceTo(new THREE.Vector3(to.x, to.y, to.z))).toBeLessThan(0.05);
    expect(s.camera.near).toBe(0.12);
    expect(jerk(path.map((p) => Math.log(Math.max(1, p.h))))).toBeLessThan(0.09);
  });
  it('waits over the place for its houses, still sinking, but not for ever', () => {
    let late = 0;
    const { t, path } = land(() => late++ > 60);
    expect(t).toBeGreaterThan(3);
    for (let i = 1; i < path.length; i++) expect(path[i]!.h).toBeLessThanOrEqual(path[i - 1]!.h + 1.5);
    expect(land(() => false).t).toBeLessThan(5.4);
  });
  it('is taken back by a second click right after the first', () => {
    const s = setup();
    up(s);
    s.bird.land(300, 300, () => {}, () => true);
    for (let i = 0; i < 10; i++) s.bird.update(DT, s.street);
    expect(s.bird.stay()).toBe(true);
    expect(s.bird.mode).toBe('harita');
    s.bird.land(300, 300, () => {}, () => true);
    for (let i = 0; i < 30; i++) s.bird.update(DT, s.street);
    expect(s.bird.stay()).toBe(false);
  });
});

it('a curve passes its points without swinging over', () => {
  const f = curve([[0, 0], [0.2, 0.05], [0.5, 0.9], [1, 1]], 0, 0);
  let last = 0;
  for (let t = 0; t <= 1.001; t += 0.01) (expect(f(t)).toBeGreaterThanOrEqual(last - 1e-9)), (last = f(t));
  expect(f(0.5)).toBeCloseTo(0.9);
});

it('a click on a roof leads to the pavement beside the nearest street, looking the way one prefers', () => {
  const d = { roads: [{ name: 'A', car: true, w: 6, p: [0, 0, 100, 0] }, { car: false, w: 1, p: [0, 20, 100, 20] }] } as unknown as WorldData;
  const s = streetNear(d, 40, 22, -1.4)!;
  expect(s.x).toBeCloseTo(40);
  expect(Math.abs(s.z)).toBeCloseTo(3.8);
  expect(Math.cos(s.yaw + Math.PI / 2)).toBeCloseTo(1);
  // Eastwards the right hand is in the south.
  expect(s.z).toBeGreaterThan(0);
  expect(streetNear(d, 40, 200, 0)?.x).toBeCloseTo(40);
  expect(streetNear(d, 40, 400, 0)).toBeNull();
  // In a park one stands in the park.
  expect(streetNear({ ...d, areas: [{ kind: 'park', p: [0, 15, 100, 15, 100, 90, 0, 90] }] } as unknown as WorldData, 40, 50, 0)).toBeNull();
});
