import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { programsOf } from '../client/src/render/programs';
import { Street, type Heard } from '../client/src/game/audio/vehicle';
import type { Desk } from '../client/src/game/audio/nodes';
import { SPECS } from '../client/src/game/specs';
import { TEL } from '../client/src/telefon/butce';

/** Stands in for three: notes what reaches it. */
function table() {
  const got: { m: THREE.Material; side: THREE.Side; version: number }[] = [], r = { info: { programs: [] }, renderBufferDirect: (_c: unknown, _s: unknown, _g: unknown, m: THREE.Material) => { got.push({ m, side: m.side, version: m.version }); } } as unknown as THREE.WebGLRenderer;
  programsOf(r); const draw = (o: THREE.Mesh, m = o.material as THREE.Material) => r.renderBufferDirect(null as never, null as never, o.geometry, m, o, null as never);
  /** As three does it for see-through things with two sides (WebGLRenderer.renderObject). */
  const both = (o: THREE.Mesh) => { const m = o.material as THREE.Material; for (const s of [THREE.BackSide, THREE.FrontSide] as const) { m.side = s; m.needsUpdate = true; draw(o); } m.side = THREE.DoubleSide; };
  return { got, draw, both };
}
const box = () => new THREE.BoxGeometry();

describe('drawing', () => {
  it('leaves out what has no copies, but not the first time', () => {
    const { got, draw } = table(), o = new THREE.InstancedMesh(box(), new THREE.MeshBasicMaterial(), 4); o.count = 0;
    draw(o); draw(o); draw(o); expect(got.length).toBe(1);
    o.count = 2; draw(o); expect(got.length).toBe(2);
    o.count = 0; draw(o, new THREE.MeshBasicMaterial()); expect(got.length).toBe(3); // another material has not been made ready yet
  });
  it('leaves out an empty range and always draws a full thing', () => {
    const { got, draw } = table(), a = new THREE.Mesh(box(), new THREE.MeshBasicMaterial()), b = new THREE.Mesh(box(), new THREE.MeshBasicMaterial()); a.geometry.setDrawRange(0, 0);
    for (let i = 0; i < 3; i++) (draw(a), draw(b)); expect(got.length).toBe(4);
  });
  it('gives each side of a glass a material that stays as it is, far side first', () => {
    const { got, both } = table(), m = new THREE.MeshStandardMaterial({ transparent: true, side: THREE.DoubleSide, opacity: 0.4 }), o = new THREE.Mesh(box(), m), p = new THREE.Mesh(box(), m);
    for (let i = 0; i < 4; i++) (both(o), both(p));
    expect(got.map((g) => g.side)).toEqual(got.map((_, i) => (i % 2 ? THREE.FrontSide : THREE.BackSide)));
    const late = got.slice(4), far = late[0]!.m, near = late[1]!.m; expect(far).not.toBe(near); expect(far.id).not.toBe(near.id);
    expect(late.every((g, i) => g.m === (i % 2 ? near : far) && g.version === 0)).toBe(true);
    m.opacity = 0.9; expect(far.opacity).toBe(0.9); // everything else is that of the material
    m.needsUpdate = true; both(o); expect(got.at(-1)!.version).toBe(1); expect(got.at(-2)!.version).toBe(1); // a real change still arrives
    both(o); expect(got.at(-1)!.version).toBe(1);
    let gone = 0; far.addEventListener('dispose', () => gone++); m.dispose(); expect(gone).toBe(1);
  });
  it('leaves other see-through materials alone', () => {
    const { got, draw } = table(), m = new THREE.MeshBasicMaterial({ transparent: true }), o = new THREE.Mesh(box(), m); for (let i = 0; i < 3; i++) draw(o);
    m.needsUpdate = true; draw(o); draw(o); expect(got.every((g) => g.m === m)).toBe(true);
  });
});

describe('voices of the street', () => {
  /** An audio context that only counts; every voice makes exactly one panner. */
  const desk = () => {
    let voices = 0; const param = () => ({ value: 0, setTargetAtTime() {}, cancelScheduledValues() {} });
    const node = () => ({ connect() {}, disconnect() {}, start() {}, stop() {}, gain: param(), frequency: param(), Q: param(), detune: param(), pan: param(), playbackRate: param() });
    const ctx = { currentTime: 0, createGain: node, createBiquadFilter: node, createBufferSource: node, createStereoPanner: () => { voices++; return node(); } }, buffer = { duration: 2 };
    return { d: { ctx, bank: { get: () => buffer, any: (n: string) => n, list: {} }, ear: { x: 0, z: 0, yaw: 0 } } as unknown as Desk, voices: () => voices };
  };
  const cars = (t: number, n: number): Heard[] => Array.from({ length: n }, (_, i) => ({ who: who[i]!, x: 10 + i * 8, z: t * 14, speed: 14, spec: SPECS.golf8, horn: false, skid: false })), who = Array.from({ length: 8 }, () => ({}));
  it('a car keeps its voice when a picture took a second', () => {
    const { d, voices } = desk(), s = new Street(d, 8, () => 'asfalt'); s.update(0.05, cars(0, 6)); expect(voices()).toBe(6);
    s.update(0.05, cars(0.05, 6)); s.update(0.25, cars(1.3, 6)); expect(voices()).toBe(6); expect(s.count).toBe(6);
  });
  it('phones give one new voice at a time', () => {
    const { d, voices } = desk(), s = new Street(d, 8, () => 'asfalt'), was = TEL.sesAz; TEL.sesAz = true;
    try { for (let i = 1; i <= 7; i++) { s.update(0.05, cars(i * 0.05, 5)); expect(voices()).toBe(Math.min(i, 5)); expect(s.count).toBe(Math.min(i, 5)); } } finally { TEL.sesAz = was; }
  });
});
