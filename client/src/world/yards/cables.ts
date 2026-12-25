import * as THREE from 'three';

/** Hanging cables: one flat strip that always faces the camera and never gets thinner than a pixel; thinner ones fade instead. */
export const STEPS = 10;
export function cableMesh(): { mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; size: { value: number } } {
  const g = new THREE.InstancedBufferGeometry(), pos: number[] = [], idx: number[] = []; for (let i = 0; i <= STEPS; i++) for (const s of [-1, 1]) pos.push(i / STEPS, s, 0); for (let i = 0; i < STEPS; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.instanceCount = 0;
  const size = { value: 1 / 700 }, m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uPx = size;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aA; attribute vec4 aB; uniform float uPx; varying float vFade; varying float vTone;').replace('#include <project_vertex>', /* glsl */ `
      float t=position.x, k=4.*t*(1.-t); vec3 P=mix(aA.xyz,aB.xyz,t); P.y-=aB.w*k; vec3 D=aB.xyz-aA.xyz; D.y-=aB.w*4.*(1.-2.*t);
      vec4 mvPosition=viewMatrix*vec4(P,1.); vec3 d=normalize((viewMatrix*vec4(D,0.)).xyz), e=cross(d,normalize(mvPosition.xyz)); float l=length(e); e=l>1e-4?e/l:vec3(0.,1.,0.);
      float r=abs(aA.w), px=-mvPosition.z*uPx*.75, w=max(r,px); mvPosition.xyz+=e*w*position.y; vFade=clamp(r/w,.0,1.); vFade=max(vFade,.25*smoothstep(260.,120.,-mvPosition.z))*smoothstep(380.,240.,-mvPosition.z+(aA.w<0.?-600.:0.)); vTone=aA.w<0.?.22:r>.016?.018:.05; gl_Position=projectionMatrix*mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade; varying float vTone;').replace('#include <map_fragment>', 'diffuseColor=vec4(vec3(vTone),vFade);');
  };
  return { mesh: new THREE.Mesh(g, m), size };
}
