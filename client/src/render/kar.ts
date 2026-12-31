import * as THREE from 'three';
import { TEL } from '../telefon/butce';
import { L } from '../world/layers';

/**
 * Snow for one night and one day: New Year's Eve 2026, eight in the evening, until eight in the evening of the first of January (Biga is UTC+3).
 * It comes and goes by the clock of the server, nobody has to switch it. `?kar=1` shows it at any time, `?kar=0` never.
 */
const BAS = Date.UTC(2026, 11, 31, 17), SON = Date.UTC(2027, 0, 1, 17), GELIR = 6 * 60e3, ERIR = 25 * 60e3;
const elle = /[?&]kar=([\d.]+)/.exec(globalThis.location?.search ?? '')?.[1];
/** How much snow lies and falls, 0..1. */
export function karMiktari(simdi: number): number {
  if (elle !== undefined) return Math.min(1, Number(elle) || 0);
  return Math.max(0, Math.min(1, (simdi - BAS) / GELIR, (SON - simdi) / ERIR));
}

const PARS = /* glsl */ `
float karH(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float karN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(karH(i),karH(i+vec2(1.,0.)),f.x),mix(karH(i+vec2(0.,1.)),karH(i+1.),f.x),f.y); }
/** Cover: only what faces the sky; thin where little may lie. n: what the wind left, for the tone. */
float karOrt(vec3 p,float up,float room,float far,out float n){ n=.5; if(up<.3||room<.01) return 0.; n=.5+(karN(p.xz*.21)-.5)*.6+(karN(p.xz*1.3)-.5)*.5*far+(karN(p.xz*6.1)-.5)*.35*far*far; return smoothstep(.36,.74,up)*clamp((uView[5].x*room*1.5-n*.75)*3.,0.,1.); }
`;
/** Room for snow on the ground: cars keep the lanes half open and the wheel tracks bare, feet the paving. */
export const KAR_ZEMIN = /* glsl */ `{ int lk=int(vLay+.5); if(lk==${L.asphalt}||lk==${L.paving}||lk==${L.paint}||lk==${L.gutter}){ float hk=vUse.y/16.,la=abs(vUse.x/16.-8.); bool st=lk!=${L.paint}&&hk>.5&&la<hk+.05; float mid=lk==${L.paving}?.5:.4; room=st?mix(mid,1.,smoothstep(1.1,.1,hk-la))-.3*(1.-smoothstep(.16,.5,abs(abs(la-hk*.5)-.74))):lk==${L.paint}?.3:mid; } else if(lk==${L.sidewalk}) room=.78; else if(lk==${L.parking}) room=.7; }`;
/** Lays snow on a stock material. `room`: GLSL that may lower `room` (0..1) or change `kp`, the place the drifts are counted from. */
export function karli(frag: string, room = ''): string {
  return frag.replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n#ifdef USE_FOG\n${PARS}\n#endif`).replace('#include <emissivemap_fragment>', /* glsl */ `
#ifdef USE_FOG
  if(uView[5].x>.001){ float room=1.,kn; vec3 kp=cameraPosition+vFogRay; ${room}
    float kk=karOrt(kp,inverseTransformDirection(normal,viewMatrix).y,room,1.-smoothstep(18.,90.,vFogDepth),kn);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.71,.78)*(1.06-.16*kn)*(1.-.62*uView[5].y),kk);
    #ifdef STANDARD
      roughnessFactor=mix(roughnessFactor,.92,kk); metalnessFactor*=1.-kk;
    #endif
  }
#endif
#include <emissivemap_fragment>`);
}

/** The flakes: a box of points that travels with the camera and wraps around, large ones near, small ones farther off. */
export class Kar {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(n = TEL.on ? 1100 : 5200) {
    const at = new Float32Array(n * 3), kind = new Float32Array(n * 2); let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { at.set([r(), r(), r()], i * 3); kind.set([i % 5 < 3 ? 0 : 1, r()], i * 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('kind', new THREE.BufferAttribute(kind, 2));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uHigh: { value: 1 }, uLit: { value: new THREE.Color(1, 1, 1) }, uK: { value: 0 } },
      vertexShader: /* glsl */ `attribute vec2 kind; uniform float uT,uHigh,uK; varying float vA;
        void main(){ vec3 box=kind.x>.5?vec3(46.,20.,46.):vec3(20.,11.,20.); float r=kind.y; vec3 w=vec3(.55+.35*sin(uT*.13),-1.05-.7*r,.3);
          vec3 p=position*box+w*uT+vec3(sin(uT*(.8+r)+r*40.),0.,cos(uT*(.7+r)+r*55.))*.28; vec3 q=mod(p-cameraPosition,box)-.5*box;
          vec3 e=abs(q)/(.5*box); vA=(1.-smoothstep(.72,1.,max(e.x,max(e.y,e.z))))*step(r,uK);
          vec4 v=viewMatrix*vec4(q+cameraPosition,1.); gl_Position=projectionMatrix*v; float z=max(-v.z,.01); vA*=smoothstep(.9,2.6,z);
          float s=(.034+.046*r)*projectionMatrix[1][1]*uHigh*.5/z; vA*=min(1.,s/1.5); gl_PointSize=clamp(s,1.5,26.); }`,
      fragmentShader: /* glsl */ `uniform vec3 uLit; varying float vA;
        void main(){ float a=(1.-smoothstep(.25,1.,length(gl_PointCoord*2.-1.)))*.86*vA; if(a<.01) discard; gl_FragColor=vec4(uLit,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.points.name = 'kar'; this.points.frustumCulled = false; this.points.renderOrder = 4; this.points.visible = false;
  }
  update(dt: number, high: number, light: THREE.Color, k: number): void { const u = this.points.material.uniforms; u.uT!.value = ((u.uT!.value as number) + dt) % 3600; u.uHigh!.value = high; u.uK!.value = k; (u.uLit!.value as THREE.Color).copy(light); }
  dispose() { this.points.removeFromParent(); this.points.geometry.dispose(); this.points.material.dispose(); }
}
