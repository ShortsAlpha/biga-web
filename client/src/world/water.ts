import * as THREE from 'three';
import { SLOTS, type GroundSet, type Slot } from './materials';
import { U } from './shared';

/** Green, slow canal water: two drifting ripple layers over a dark body, sky reflection from the environment map. */
export function waterMaterial(set: GroundSet) {
  const S = (n: Slot) => set.index[SLOTS.indexOf(n)]!.toFixed(1), A = S('toprak'), B = S('beton');
  const m = new THREE.MeshStandardMaterial({ color: 0x4b5648, roughness: 0.24, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.uTime, uNrm: { value: set.normal }, uOrh: { value: set.orh } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 flow; varying vec2 vFlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vFlow=flow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlow; uniform float uTime; uniform highp sampler2DArray uNrm; uniform highp sampler2DArray uOrh;')
      .replace('#include <map_fragment>', `float m1=texture(uOrh,vec3(vFlow/vec2(17.,29.),${A})).b, m2=texture(uOrh,vec3(vFlow/vec2(6.,11.)+.3,${B})).b; float edge=smoothstep(3.,6.6,abs(vFlow.x)+(m2-.5)*5.); vec3 algae=vec3(.085,.115,.05), shoal=vec3(.2,.19,.145); diffuseColor.rgb=mix(diffuseColor.rgb*(.8+m1*.45),algae,edge*.75); diffuseColor.rgb=mix(diffuseColor.rgb,shoal,smoothstep(.56,.72,m1*.75+m2*.25)*.28);`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular*=vec3(.3,.36,.32);')
      .replace('#include <normal_fragment_maps>', `vec2 r=(texture(uNrm,vec3(vFlow/vec2(5.,7.)+vec2(uTime*.012,uTime*.05),${A})).xy-.5)+(texture(uNrm,vec3(vFlow/vec2(2.3,3.1)+vec2(-uTime*.02,uTime*.09),${B})).xy-.5);
        r*=.55*(1.-smoothstep(40.,260.,length(vViewPosition))*.8); normal=normalize((viewMatrix*vec4(normalize(vec3(r.x,1.,r.y)),0.)).xyz);`);
  };
  return m;
}
export function waterGeometry(d: { pos: Float32Array; idx: Uint32Array; uv: Float32Array }) {
  const g = new THREE.BufferGeometry(), n = new Float32Array(d.pos.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('flow', new THREE.BufferAttribute(d.uv, 2)); g.setIndex(new THREE.BufferAttribute(d.idx, 1)); g.computeBoundingSphere(); return g;
}
