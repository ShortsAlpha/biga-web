import { karli } from '../../render/kar';
import * as THREE from 'three';
import { LAMP_GLSL, U } from '../shared';
import { TEL } from '../../telefon/butce';
import type { Quality } from '../types';
import { openSheets } from './doku';
import { LIGHT, makeUniforms, WIND, type Uniforms } from './malzeme';
import { LAYER, rng } from './uret';

/** Grass blades, weeds and reeds around the camera. Cells are filled once and kept while they are near. */
export type Green = 'cim' | 'ot' | 'saz' | 'cali' | null;
const LEVEL = { dusuk: { reach: 11, near: 4, density: 0.45 }, orta: { reach: 18, near: 6, density: 0.75 }, yuksek: { reach: 26, near: 7, density: 1 } } as const;
const CELL = 2, FL = 8; /* phones shorten the reach while playing */ const near = (q: Quality) => { const l = LEVEL[q]; return { near: l.near, reach: l.reach * TEL.pay.uzak }; }; // instance: x, y, z, yaw | height, spread, seed, layer
interface Cell { x: number; z: number; y: number; near: Float32Array; far: Float32Array; card: Float32Array }
const NONE = new Float32Array(0), EMPTY: Cell = { x: 0, z: 0, y: 0, near: NONE, far: NONE, card: NONE };

/** A tuft of single blades; `parts` triangles strips per blade. Position: x, z = foot of the blade, y = height share; `dat`: side, lean, turn, phase. */
function blades(n: number, parts: number, wide: number) {
  const r = rng(5), pos: number[] = [], dat: number[] = [], idx: number[] = [];
  for (let i = 0; i < n; i++) { const a = r() * 6.283, q = Math.sqrt(r()), x = Math.cos(a) * q, z = Math.sin(a) * q, h = 0.55 + r() * 0.45, turn = r() * 6.283, lean = 0.15 + r() * 0.75, ph = r(), b = pos.length / 3; for (let k = 0; k < parts; k++) for (const g of [-1, 1]) { pos.push(x, (k / parts) * h, z); dat.push(g * wide * (1 - (k / parts) * 0.45), lean, turn, ph); } pos.push(x, h, z); dat.push(0, lean, turn, ph); for (let k = 0; k < parts - 1; k++) { const o = b + k * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } const o = b + (parts - 1) * 2; idx.push(o, o + 1, o + 2); }
  return make(pos, dat, idx);
}
/** Bent cards that carry a picture of a tuft. */
function cards() {
  const pos: number[] = [], dat: number[] = [], idx: number[] = []; for (let i = 0; i < 4; i++) { const a = i * 0.785 + 0.2, b = pos.length / 3; for (let k = 0; k <= 2; k++) for (const g of [-1, 1]) { pos.push(g * 0.5, k / 2, 0); dat.push(i % 2, 0.28 * (i < 2 ? 1 : -1), a, i / 4); } for (let k = 0; k < 2; k++) { const o = b + k * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } } return make(pos, dat, idx);
}
function make(pos: number[], dat: number[], idx: number[]) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('dat', new THREE.Float32BufferAttribute(dat, 4)); g.setIndex(idx); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return g; }

function material(u: Uniforms, reach: { value: number }, card: boolean) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, ...(card ? { alphaTest: 0.4, alphaToCoverage: true } : {}) });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uReach: reach, uNight: U.uNight, uLamp: U.uLamp, uLampBox: U.uLampBox, uLampColor: U.uLampColor });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 dat,iA,iB; uniform vec3 uCam; uniform float uReach; varying vec2 vT; varying float vUpT; varying vec3 vWp; flat varying vec4 vI; ${WIND}`).replace('#include <begin_vertex>', /* glsl */ `vec3 transformed; {
      float d=distance(uCam.xz,iA.xz), grow=1.-smoothstep(uReach*.72,uReach*.98,d), h=iB.x*grow, a=dat.z+iA.w, t=position.y; vec2 dir=vec2(cos(a),sin(a));
      ${card ? 'vec2 side=dir*position.x*iB.y; vec2 out2=vec2(-dir.y,dir.x)*dat.y*t*t*iB.y; transformed=iA.xyz+vec3(side.x+out2.x,t*h-.02,side.y+out2.y); vT=vec2((position.x+.5)*.496+.002+dat.x*.5,t*.99+.005);' : 'vec2 foot=mat2(cos(iA.w),sin(iA.w),-sin(iA.w),cos(iA.w))*position.xz*iB.y; vec2 bend=vec2(-dir.y,dir.x)*dat.y*t*t*h; float w=dat.x*(1.+d*.09); transformed=iA.xyz+vec3(foot.x+bend.x+dir.x*w,t*h-.01,foot.y+bend.y+dir.y*w); vT=vec2(0.);'}
      transformed+=windAt(iA.xyz,t*min(1.,h*${card ? '.6' : '2.2'}),t*.5,dat.w,1.); vUpT=t; vWp=transformed; vI=vec4(iB.w,fract(iB.z),dat.w,dot(iB,vec4(0.,0.,1.,0.))); }`);
    s.fragmentShader = karli(s.fragmentShader, 'room=.35+.5*vUpT;').replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uLeaf,uSlope; uniform vec3 uCam; varying vec2 vT; varying float vUpT; varying vec3 vWp; flat varying vec4 vI; ${LAMP_GLSL}`).replace('#include <lights_lambert_pars_fragment>', LIGHT)
      .replace('#include <map_fragment>', card ? 'vec3 tc=vec3(vT,vI.x); vec4 tx=texture(uLeaf,tc); { vec2 q=vT*512.; float l=max(0.,.5*log2(max(dot(dFdx(q),dFdx(q)),dot(dFdy(q),dFdy(q))))); tx.a*=1.+l*.3; } diffuseColor=vec4(tx.rgb*mix(vec3(.85,.9,.85),vec3(1.12,1.05,.95),vI.y),tx.a);'
        : 'vec3 gr=mix(vec3(.105,.165,.035),vec3(.19,.235,.062),vI.y); gr=mix(gr,vec3(.34,.29,.13),step(.93,fract(vI.z*9.7+vI.y))*.8); diffuseColor=vec4(gr*mix(.5,1.3,vUpT)*(.8+.4*vI.z),1.);')
      .replace('#include <normal_fragment_begin>', /* glsl */ `vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz), fc=normalize(cross(dFdx(-vViewPosition),dFdy(-vViewPosition))); gFace=fc; vec3 normal=normalize(mix(up,fc,.3)), nonPerturbedNormal=normal; gLeaf=1.; gThin=.7; gAo=mix(.3,1.,smoothstep(0.,.7,vUpT));`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*lampLight(vWp,1.1);').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=mix(.35,1.,gAo);');
  };
  return m;
}

/** Blades and cards; the same shaders `makeGrass` uses. */
export const grassMaterials = (u: Uniforms) => [false, true].map((card) => material(u, { value: 1 }, card));

export async function makeGrass(o: { renderer: THREE.WebGLRenderer; quality: Quality; heightAt: (x: number, z: number) => number; greenAt: (x: number, z: number) => Green }) {
  const sheets = await openSheets(o.renderer, o.quality), u = makeUniforms(sheets), reach = { value: LEVEL[o.quality].reach as number }, group = new THREE.Group(); group.name = 'otlar'; let q: Quality = o.quality;
  const kinds = [{ g: blades(26, 2, 0.0036), m: material(u, reach, false), cap: 0 }, { g: blades(14, 1, 0.006), m: material(u, reach, false), cap: 0 }, { g: cards(), m: material(u, reach, true), cap: 0 }] as unknown as { g: THREE.InstancedBufferGeometry; m: THREE.Material; cap: number; data: Float32Array; buf: THREE.InstancedInterleavedBuffer }[];
  const size = (k: (typeof kinds)[number], n: number) => { if (n <= k.cap) return; k.cap = Math.ceil(n * 1.5) + 64; k.data = new Float32Array(k.cap * FL); k.g.dispose(); k.buf = new THREE.InstancedInterleavedBuffer(k.data, FL, 1); k.buf.setUsage(THREE.DynamicDrawUsage); k.g.setAttribute('iA', new THREE.InterleavedBufferAttribute(k.buf, 4, 0)); k.g.setAttribute('iB', new THREE.InterleavedBufferAttribute(k.buf, 4, 4)); };
  for (const k of kinds) { size(k, 1); const m = new THREE.Mesh(k.g, k.m); m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = true; m.renderOrder = 1; group.add(m); }
  const cells = new Map<number, Cell>(), key = (i: number, j: number) => (i + 40000) * 80000 + j + 40000;
  const fill = (i: number, j: number): Cell => {
    const x0 = i * CELL, z0 = j * CELL, g = o.greenAt; if (!g(x0 + 1, z0 + 1) && !g(x0 + 0.1, z0 + 0.1) && !g(x0 + 1.9, z0 + 0.1) && !g(x0 + 0.1, z0 + 1.9) && !g(x0 + 1.9, z0 + 1.9)) return EMPTY;
    const r = rng(i * 7349 + j * 9151 + 77), near: number[] = [], card: number[] = [], D = LEVEL[q].density, n = Math.round(88 * D), patch = r(); let y = 0;
    for (let k = 0; k < n; k++) { const x = x0 + r() * CELL, z = z0 + r() * CELL, w = g(x, z), a = r() * 6.283, s = r(); if (!w) continue; y = o.heightAt(x, z);
      if (w === 'cim') { near.push(x, y, z, a, 0.05 + s * 0.04 + patch * 0.025, 0.17, r(), 0); if (r() < 0.006) card.push(x, y, z, a, 0.12 + s * 0.08, 0.13, r(), LAYER.ot); }
      else if (w === 'ot') { if (k % 2) near.push(x, y, z, a, 0.1 + s * 0.16, 0.2, r(), 0); if (r() < 0.1) card.push(x, y, z, a, 0.22 + s * s * 0.5, 0.24 + s * 0.2, r(), LAYER.ot); }
      else if (w === 'saz') { if (r() < 0.3) card.push(x, y, z, a, 1.6 + s * 1.1, 0.62 + s * 0.3, r(), LAYER.saz); }
      else if (r() < 0.1) card.push(x, y - 0.05, z, a, 0.5 + s * 0.6, 0.55 + s * 0.4, r(), r() < 0.7 ? LAYER.cali : LAYER.ot); }
    const N = new Float32Array(near); return { x: x0 + 1, z: z0 + 1, y, near: N, far: N.slice(0, Math.ceil(near.length / FL / 2) * FL), card: new Float32Array(card) };
  };
  const level = () => near(q); const at = new THREE.Vector3(1e9, 0, 0), eye = new THREE.Vector3(), look = new THREE.Vector3(), old = new THREE.Vector3(); let want: number[] = [], pending = 0, dirty = true;
  const pack = () => { // the buffers hold only cells that can be seen
    const L = level(), list: Cell[][] = [[], [], []]; const n = [0, 0, 0]; const c0 = Math.floor((eye.x - L.reach) / CELL), c1 = Math.floor((eye.x + L.reach) / CELL), d0 = Math.floor((eye.z - L.reach) / CELL), d1 = Math.floor((eye.z + L.reach) / CELL), hl = Math.hypot(look.x, look.z) || 1, steep = Math.abs(look.y) > 0.75;
    for (let i = c0; i <= c1; i++) for (let j = d0; j <= d1; j++) { const c = cells.get(key(i, j)); if (!c || c === EMPTY) continue; const dx = c.x - eye.x, dz = c.z - eye.z, d = Math.hypot(dx, dz); if (d > L.reach + 1.4) continue; if (!steep && d > 4 && (dx * look.x + dz * look.z) / (d * hl) < 0.42) continue; const t = d < L.near ? 0 : 1; if (c.near.length) { list[t]!.push(c); n[t]! += (t ? c.far : c.near).length / FL; } if (c.card.length) { list[2]!.push(c); n[2]! += c.card.length / FL; } }
    kinds.forEach((k, t) => { size(k, n[t]!); let o2 = 0; for (const c of list[t]!) { const a = t === 0 ? c.near : t === 1 ? c.far : c.card; k.data.set(a, o2); o2 += a.length; } k.g.instanceCount = n[t]!; if (o2) { k.buf.clearUpdateRanges(); k.buf.addUpdateRange(0, o2); k.buf.needsUpdate = true; } });
  };
  return {
    group,
    update(dt: number, camera: THREE.Camera, wind: number) {
      const L = level(); reach.value = L.reach; eye.setFromMatrixPosition(camera.matrixWorld); camera.getWorldDirection(look); u.uT.value += dt; u.uWind.value += (wind - u.uWind.value) * Math.min(1, dt); u.uCam.value.copy(eye); const low = eye.y - o.heightAt(eye.x, eye.z) < L.reach * 1.2; group.visible = low; if (!low) return;
      if (at.distanceToSquared(eye) > 1) { at.copy(eye); want = []; pending = 0; dirty = true; const R = Math.ceil(L.reach / CELL), ci = Math.floor(eye.x / CELL), cj = Math.floor(eye.z / CELL), todo: { i: number; j: number; d: number }[] = []; for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { const d = Math.hypot(a, b) * CELL; if (d < L.reach + 2 && !cells.has(key(ci + a, cj + b))) todo.push({ i: ci + a, j: cj + b, d }); } todo.sort((a, b) => a.d - b.d); for (const t of todo) want.push(t.i, t.j); if (cells.size > 3000) for (const [k] of cells) { const i = Math.floor(k / 80000) - 40000, j = (k % 80000) - 40000; if (Math.hypot(i - ci, j - cj) * CELL > L.reach * 1.6) cells.delete(k); } }
      if (pending < want.length) { const end = performance.now() + (cells.size ? 0.3 : 25); while (pending < want.length && performance.now() < end) { const i = want[pending++]!, j = want[pending++]!, c = fill(i, j); cells.set(key(i, j), c); if (c !== EMPTY) dirty = true; } }
      if (dirty || old.dot(look) < 0.985) { dirty = false; old.copy(look); pack(); }
    },
    setQuality(v: Quality) { if (v === q) return; q = v; reach.value = LEVEL[v].reach; cells.clear(); at.set(1e9, 0, 0); },
    dispose() { for (const k of kinds) { k.g.dispose(); k.m.dispose(); } sheets.close(); },
  };
}
