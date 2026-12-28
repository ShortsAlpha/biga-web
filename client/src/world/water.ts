import * as THREE from 'three';
import type { WorldData } from '@shared/world';
import { afloat, coursesOf, flowOf, PACE, rocksOf, roofsOf, spotAt, type Afloat, type Course, type Rock, type Roof, type Spot } from './akinti';
import { Kit, made } from './kit';
import { SLOTS, type GroundSet, type Slot } from './materials';
import { kitGeometry } from './models';
import { lampLit } from './shared';
import type { Pier, Structure } from './structures';
import type { Deck } from './surface';
import type { Quality } from './types';

/** Layers of the surface that travel with the current: metres of one tile along the water, share of the usual pace. */
const LAYER = { long: [5.2, 0.92], fine: [2.1, 1.08], slow: [2.7, 0.5], foam: [13, 1], lace: [7, 0.9] } as const, EDDY = 2.6 * 64, WAKE = 1.5 * 64;
const ROCKS = 4, ROOFS = 2, NONE = -1e6;
/** How far each layer has come, in tiles: only the part after the point, so nothing grows with the hours and nothing jumps. */
const W = {
  uRun: { value: new THREE.Vector4() }, uEddy: { value: new THREE.Vector3() }, uFine: { value: 1 }, uRip: { value: null as THREE.Texture | null },
  uRock: { value: Array.from({ length: ROCKS }, () => new THREE.Vector4(0, NONE, 0, NONE)) }, uRockR: { value: new Array<number>(ROCKS).fill(0.1) }, uRoof: { value: Array.from({ length: ROOFS }, () => new THREE.Vector4(NONE, NONE, 1, 0)) },
};

/** Ripples (r, g: slope), soft streaks of foam (b) and slow patches (a), tileable. */
export function ripplePicture(N = 256): Uint8Array {
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10); // no corners, or the threads would run in zigzags
  const wave = (fx: number, fy = fx) => { const v = Float32Array.from({ length: fx * fy }, r), o = new Float32Array(N * N), a0 = new Uint8Array(N), u0 = new Float32Array(N); for (let i = 0; i < N; i++) { const x = (i / N) * fx; a0[i] = Math.floor(x); u0[i] = ease(x - a0[i]!); }
    for (let j = 0; j < N; j++) { const y = (j / N) * fy, b = Math.floor(y), w = ease(y - b), r0 = b * fx, r1 = ((b + 1) % fy) * fx; for (let i = 0; i < N; i++) { const a = a0[i]!, u = u0[i]!, a1 = (a + 1) % fx; o[j * N + i] = (v[r0 + a]! * (1 - u) + v[r0 + a1]! * u) * (1 - w) + (v[r1 + a]! * (1 - u) + v[r1 + a1]! * u) * w - 0.5; } } return o; };
  const w4 = wave(4), w7 = wave(7), w13 = wave(13), w26 = wave(26), w5 = wave(5), s1 = wave(9, 4), s2 = wave(19, 7), s3 = wave(33, 12), h = new Float32Array(N * N), out = new Uint8Array(N * N * 4);
  for (let i = 0; i < h.length; i++) h[i] = w4[i]! * 0.5 + w7[i]! * 0.7 - Math.sqrt(w13[i]! ** 2 + 0.01) * 0.75 + w26[i]! * 0.16; // narrow crests, round troughs
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, dx = h[j * N + ((i + 1) % N)]! - h[j * N + ((i + N - 1) % N)]!, dy = h[((j + 1) % N) * N + i]! - h[((j + N - 1) % N) * N + i]!, o = k * 4;
    out[o] = byte(128 + dx * 900); out[o + 1] = byte(128 + dy * 900); out[o + 2] = byte(128 + (s1[k]! * 0.45 + s2[k]! * 0.75 + s3[k]! * 0.5) * 255); out[o + 3] = byte(128 + (w5[k]! * 0.8 + w4[k]! * 0.6) * 230);
  }
  return out;
}

/** Green, shallow water: ripples, threads of foam and small eddies that travel with the current over a dark bed. */
export function waterMaterial(set: GroundSet) {
  const S = (n: Slot) => set.index[SLOTS.indexOf(n)]!.toFixed(1), A = S('toprak'), B = S('beton');
  if (!W.uRip.value) { const t = new THREE.DataTexture(ripplePicture(), 256, 256); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; W.uRip.value = t; }
  const m = new THREE.MeshStandardMaterial({ color: 0x4b5648, roughness: 0.24, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    lampLit(s, 1); Object.assign(s.uniforms, W, { uOrh: { value: set.orh } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 flow; attribute vec2 dir; varying highp vec4 vFlow; varying vec2 vDir;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vFlow=flow; vDir=dir;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying highp vec4 vFlow; varying vec2 vDir; uniform vec4 uRun; uniform highp vec3 uEddy; uniform float uFine; uniform sampler2D uRip; uniform highp vec4 uRock[${ROCKS}]; uniform float uRockR[${ROCKS}]; uniform highp vec4 uRoof[${ROOFS}]; uniform highp sampler2DArray uOrh;
float wh(float n){ return fract(sin(n*12.9898)*43758.5453); }
float calm(float y){ y=1.-4.*y*y; return y*y*(3.-2.*y); } // an eddy ends before the next cell begins, or threads would be cut there
vec2 whirl(vec2 e,float a){ float c=cos(a),s=sin(a); return vec2(c*e.x-s*e.y,s*e.x+c*e.y)-e; }`)
      .replace('#include <map_fragment>', `
 float hw=max(vFlow.z,.3), ax=abs(vFlow.x)/hw, wd=length(vViewPosition), mid=1.-smoothstep(.45,1.,ax), steep=vFlow.w, wake=0., bow=0.; highp vec2 q=vFlow.xy;
 if(uFine>.5){
   float wx=0.,wr=.5;
   for(int i=0;i<${ROCKS};i++){ highp vec4 r=uRock[i]; float R=uRockR[i],u=clamp((vFlow.y-r.y)/max(r.w-r.y,.001),0.,1.),dx=vFlow.x-mix(r.x,r.z,u),dy=vFlow.y-clamp(vFlow.y,r.y,r.w),d=length(vec2(dx,dy))-R;
     bow=max(bow,(1.-smoothstep(.05,.5,d))*(dy<0.?1.:.6)); float w=R*1.1+.12*max(dy,0.),k=step(0.,dy)*(1.-smoothstep(w*.6,w*1.4,abs(dx)))*(1.-smoothstep(2.,11.,dy)); if(k>wake){ wake=k; wx=r.z; wr=R; } }
   highp float c=(vFlow.y-uEddy.x)/2.6; float n=mod(floor(c),64.),h=wh(n); vec2 e=vec2(vFlow.x-(h-.5)*1.5*hw,(fract(c)-.5)*2.6);
   vec2 turn=whirl(e,(h<.5?-.7:.7)*step(.45,wh(n+.5))*calm(fract(c)-.5)*exp(-dot(e,e)*2.4));
   c=(vFlow.y-uEddy.y)/1.5; float g=mod(floor(c),2.)*2.-1.; e=vec2(vFlow.x-wx-g*wr*.65,(fract(c)-.5)*1.5); turn+=whirl(e,g*1.4*wake*calm(fract(c)-.5)*exp(-dot(e,e)*3.)); q+=turn;
 }
 vec4 wa=texture2D(uRip,vec2(q.x/3.1,q.y/${LAYER.long[0].toFixed(1)}-uRun.x)), wb=texture2D(uRip,vec2(q.x/1.5+.37,q.y/${LAYER.fine[0].toFixed(1)}-uRun.y)), wf=texture2D(uRip,vec2(q.x/1.9+.13,q.y/${LAYER.foam[0].toFixed(1)}-uRun.w)), wc=wa, wl=wf; if(uFine>.5){ wl=texture2D(uRip,vec2(q.x/3.3+.4,q.y/${LAYER.lace[0].toFixed(1)}-uEddy.z)); wc=texture2D(uRip,vec2(q.x/1.9+.61,q.y/${LAYER.slow[0].toFixed(1)}-uRun.z)); }
 float fade=1.-smoothstep(20.,170.,wd), rush=.75+.5*steep+.9*wake+.6*bow;
 vec2 sl=mix((wc.xy-.5)*.75,(wa.xy-.5)*.75+(wb.xy-.5)*.7*fade,mid)*rush;
 vec2 bed=vec2(vFlow.x/hw*6.5,vFlow.y)+sl*.9; float m1=texture(uOrh,vec3(bed/vec2(17.,29.),${A})).b, m2=texture(uOrh,vec3(bed/vec2(6.,11.)+.3,${B})).b;
 float edge=smoothstep(3.,6.6,abs(bed.x)+(m2-.5)*5.); vec3 algae=vec3(.085,.115,.05), shoal=vec3(.2,.19,.145);
 diffuseColor.rgb=mix(diffuseColor.rgb*(.8+m1*.45),algae,edge*.75); diffuseColor.rgb=mix(diffuseColor.rgb,shoal,smoothstep(.56,.72,m1*.75+m2*.25)*.28);
 // Two layers of streaks at slightly different pace: where both are thick there is foam, so it thins out and dissolves on its way
 float lace=.6*wf.b+.4*wl.b+(wb.b-.5)*.2, froth=.74-.055*uFine-(.05*steep+.15*wake+.13*bow+.035*smoothstep(.72,1.,ax)+(wa.a-.45)*.16), foam=smoothstep(froth,froth+.3,lace)*(1.-smoothstep(70.,200.,wd))*(.55+.45*smoothstep(3.,16.,wd));
 diffuseColor.rgb*=1.+(wa.a-.45)*.4+(wl.a-.45)*.6*fade; /* streaks drawn out along the current */ diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5,.53,.48),foam*.5);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.12,.3,smoothstep(8.,140.,wd))+.16*uNight,.8,foam);')
      .replace('#include <normal_fragment_maps>', `vec2 wside=vec2(-vDir.y,vDir.x), wsl=(wside*sl.x+vDir*sl.y)*(.55-.33*smoothstep(25.,220.,wd))*(1.-.55*uNight); vec3 wN=normalize(vec3(-wsl.x,1.,-wsl.y)); normal=normalize((viewMatrix*vec4(wN,0.)).xyz);
 vec3 wV=normalize(cameraPosition-vWp), wR=reflect(-wV,wN); wR.y=max(wR.y,.05); float roof=0.;
 for(int i=0;i<${ROOFS};i++){ highp vec4 r=uRoof[i]; highp float a=vFlow.y+dot(wR.xz,vDir)*r.z/wR.y; roof=max(roof,smoothstep(r.x-.5,r.x+.5,a)*(1.-smoothstep(r.y-.5,r.y+.5,a))); }`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular*=vec3(.42,.48,.44)*(1.+.9*uNight)*(1.-.75*roof)*(1.-foam);')
      // Lamps seen in the water: where the mirrored look passes a lamp; they stand on the banks, some 12 m over the water. Only the
      // long waves bend these reflections, more towards the eye than sideways: a few long, broken bands instead of a thousand sparks
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 if(uNight>0.){ vec2 g=(wa.xy-.5)*.5*mid*(1.-.75*smoothstep(12.,90.,wd)), n2=(wside*g.x*.09+vDir*g.y*.4); vec3 lN=normalize(vec3(-n2.x,1.,-n2.y)), lR=reflect(-wV,lN); lR.y=max(lR.y,.05);
  vec2 at=(vWp.xz+lR.xz/lR.y*12.-uLampBox.xy)*uLampBox.zw; float l=smoothstep(.45,.95,texture2D(uLamp,at).r)*(.35+.65*smoothstep(.42,.62,.5*(wa.a+wb.a))), f=.02+.98*pow(1.-clamp(dot(lN,wV),0.,1.),5.); totalEmissiveRadiance+=uLampColor*uNight*l*l*f*3.6*(1.-roof)*(1.-foam); }`);
  };
  return m;
}

/** One of white shade in the kit takes the colour of its copy. */
const PALE = made(0xffffff, 'leaf');
/** A leaf of the planes on the bank, flat on the water, its rim a little raised; and a twig with two leaves left on it. */
function leaf() {
  const k = new Kit(), p: [number, number][] = [[0, -0.115], [0.03, -0.045], [0.1, -0.06], [0.07, 0], [0.115, 0.045], [0.05, 0.05], [0, 0.125], [-0.05, 0.05], [-0.115, 0.045], [-0.07, 0], [-0.1, -0.06], [-0.03, -0.045]];
  for (let i = 0; i < p.length; i++) { const a = p[i]!, b = p[(i + 1) % p.length]!, y = (q: [number, number]) => 0.006 + Math.hypot(...q) * 0.12; k.tri([0, 0.008, 0], [b[0], y(b), b[1]], [a[0], y(a), a[1]], PALE); } return kitGeometry(k.done());
}
function twig() {
  const k = new Kit(); k.tube([-0.3, 0.012, 0], [0.05, 0.02, 0.025], 0.011, 0.009, PALE, 4); k.tube([0.05, 0.02, 0.025], [0.34, 0.014, -0.03], 0.009, 0.004, PALE, 4); k.tube([0.02, 0.018, 0.02], [0.17, 0.035, 0.13], 0.006, 0.003, PALE, 4);
  for (const [x, z] of [[0.36, -0.05], [0.2, 0.16]] as const) { k.tri([x - 0.05, 0.02, z], [x, 0.03, z + 0.035], [x + 0.07, 0.02, z], PALE); k.tri([x - 0.05, 0.02, z], [x + 0.07, 0.02, z], [x, 0.03, z - 0.035], PALE); } return kitGeometry(k.done());
}
const TINTS = [[0.3, 0.2, 0.05], [0.24, 0.12, 0.04], [0.34, 0.27, 0.07], [0.13, 0.17, 0.04], [0.2, 0.15, 0.07]] as const;
const ROOM = [56, 20] as const;

/** All running water of the town, and what drifts on it. Runs by the server's clock, so that everybody sees the same leaf in the same place. */
export class Water {
  readonly group = new THREE.Group();
  /** Server clock in ms; the game sets it. */
  clock: () => number = Date.now;
  readonly courses: Course[]; readonly rocks: Rock[]; readonly roofs: Roof[];
  private readonly things: THREE.InstancedMesh[]; private readonly list: Afloat[] = []; private near: Spot | null = null; private look = 0; private share = 1;
  private readonly m4 = new THREE.Matrix4(); private readonly rot = new THREE.Quaternion(); private readonly at = new THREE.Vector3(); private readonly size = new THREE.Vector3(); private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(parts: Structure[], o: { water: WorldData['water']; decks: Deck[]; piers: Pier[]; surface: THREE.Material; props: THREE.Material }) {
    this.group.name = 'cay'; const { courses, of } = coursesOf(parts, o.water); this.courses = courses; this.rocks = rocksOf(courses, o.decks, o.piers); this.roofs = roofsOf(courses, o.decks);
    for (const [p, from] of of) { const q = new THREE.Mesh(waterGeometry(p, from), o.surface); q.position.set(p.x, 0, p.z); q.matrixAutoUpdate = false; q.updateMatrix(); q.receiveShadow = true; q.name = 'cay-su'; this.group.add(q); }
    this.things = [leaf(), twig()].map((g, k) => { const q = new THREE.InstancedMesh(g, o.props, ROOM[k]!); q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(ROOM[k]! * 3).fill(1), 3); q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); q.frustumCulled = false; q.receiveShadow = true; q.count = 0; q.name = 'cay-yaprak'; this.group.add(q); return q; });
  }
  setQuality(q: Quality) { W.uFine.value = q === 'dusuk' ? 0 : 1; this.share = q === 'dusuk' ? 0.5 : 1; }
  update(eye: THREE.Vector3) {
    const t = this.clock() / 1000, way = t * PACE, part = (l: readonly [number, number]) => { const v = (way * l[1]) / l[0]; return v - Math.floor(v); };
    W.uRun.value.set(part(LAYER.long), part(LAYER.fine), part(LAYER.slow), part(LAYER.foam)); W.uEddy.value.set((way * 0.9) % EDDY, (way * 0.7) % WAKE, part(LAYER.lace));
    if (this.look-- <= 0) { this.look = 8; this.near = spotAt(this.courses, eye.x, eye.z, 110); this.around(eye); }
    const n = [0, 0]; if (this.near && eye.y < 90) for (const q of afloat(this.near, 60, t, this.rocks, this.list, this.share)) {
      const m = this.things[q.kind]!, i = n[q.kind]!, d = Math.hypot(q.x - eye.x, q.z - eye.z); if (i >= ROOM[q.kind] || d > 75) continue; n[q.kind] = i + 1; const s = q.size * 0.75 * Math.min(1, (75 - d) / 12); // too small to be seen before it is gone
      m.setMatrixAt(i, this.m4.compose(this.at.set(q.x, q.y + 0.006, q.z), this.rot.setFromAxisAngle(this.up, q.yaw), this.size.set(s, s, s))); const c = q.kind ? TINTS[4] : TINTS[Math.floor(q.v * 4)]!, k = 0.8 + ((q.v * 37) % 1) * 0.5; m.instanceColor!.setXYZ(i, c[0] * k, c[1] * k, c[2] * k);
    }
    for (const [k, m] of this.things.entries()) { m.count = n[k]!; m.visible = n[k]! > 0; if (!m.visible) continue; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true; m.instanceColor!.clearUpdateRanges(); m.instanceColor!.addUpdateRange(0, m.count * 3); m.instanceColor!.needsUpdate = true; }
  }
  /** The piers and bridges nearest to the camera go to the shader. */
  private around(eye: THREE.Vector3) {
    const first = <T extends { x: number; z: number }>(l: T[], n: number) => l.map((q) => ({ q, d: (q.x - eye.x) ** 2 + (q.z - eye.z) ** 2 })).sort((a, b) => a.d - b.d).slice(0, n).map((e) => e.q);
    const r = first(this.rocks, ROCKS), b = first(this.roofs, ROOFS); for (let i = 0; i < ROCKS; i++) { const q = r[i]; if (q) W.uRock.value[i]!.set(q.a[0], q.a[1], q.b[0], q.b[1]); else W.uRock.value[i]!.set(0, NONE, 0, NONE); W.uRockR.value[i] = q?.r ?? 0.1; }
    for (let i = 0; i < ROOFS; i++) { const q = b[i]; if (q) W.uRoof.value[i]!.set(q.from, q.to, q.h, 0); else W.uRoof.value[i]!.set(NONE, NONE, 1, 0); }
  }
  dispose() { this.group.traverse((q) => (q as THREE.Mesh).geometry?.dispose()); for (const m of this.things) m.dispose(); W.uRip.value?.dispose(); W.uRip.value = null; }
}

function waterGeometry(p: Structure, from: { c: Course; from: number }) {
  const d = p.water!, { flow, dir } = flowOf(p, from), g = new THREE.BufferGeometry(), n = new Float32Array(d.pos.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('flow', new THREE.BufferAttribute(flow, 4)); g.setAttribute('dir', new THREE.BufferAttribute(dir, 2)); g.setIndex(new THREE.BufferAttribute(d.idx, 1)); g.computeBoundingSphere(); return g;
}
