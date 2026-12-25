import * as THREE from 'three';
import { pbrGlsl, pbrUniforms, type PbrSet } from '../pbr';
import type { BakeInput } from './bake';
import { L, LAYERS, type Buf, type Kit } from './kit';
import { sideOf, type Shell } from './solids';

/** Lamps per room, and how many rooms can light people at the same time (the ones nearest to the camera). */
export const LAMPS = 8, SLOTS = 2;
type V4 = THREE.Vector4;
/** Light of a room, read by its own meshes and by everybody who stands in it. */
export interface RoomLight { lamps: V4[]; wins: V4[]; winN: V4[]; box: V4; tall: THREE.Vector2; amb: THREE.Color; lamp: THREE.Color; win: THREE.Color }
export function roomLight(s: Shell): RoomLight {
  const lamps = Array.from({ length: LAMPS }, (_, i) => { const l = s.room.lamps[i]; return l ? new THREE.Vector4(l.x, s.near(l.x, l.z) + l.y, l.z, l.k) : new THREE.Vector4(0, -99, 0, 0); });
  const w = openings(s), wins = [0, 1].map((i) => w[i]?.c ?? new THREE.Vector4(0, -99, 0, 0)), winN = [0, 1].map((i) => w[i]?.n ?? new THREE.Vector4(0, 1, 0, 0));
  return { lamps, wins, winN, box: new THREE.Vector4(...s.box), tall: new THREE.Vector2(s.y - 1, s.ceil), amb: new THREE.Color(), lamp: new THREE.Color(), win: new THREE.Color() };
}
/** Every front as one bright area: middle (w = area), direction into the room. */
function openings(s: Shell) {
  return s.room.fronts.map((f) => { const side = sideOf(s.building.p, f.edge, 1), open = f.bays.filter((b) => b.kind !== 'ayak'), a = Math.min(...open.map((b) => b.s0)), b = Math.max(...open.map((q) => q.s1)), [x, z] = side.at((a + b) / 2, -0.1), [ix, iz] = side.at((a + b) / 2, -1.1), y = s.near(ix, iz), area = open.reduce((t, q) => t + (q.s1 - q.s0) * (f.head - (q.sill ?? 0)), 0); return { c: new THREE.Vector4(x, y + f.head * 0.55, z, area), n: new THREE.Vector4(ix - x, 0, iz - z, 0), side, bays: open, head: f.head, y }; });
}

/** Everything the light needs to be worked out elsewhere (bake.worker.ts). */
export function bakeInput(kit: Kit, s: Shell): BakeInput {
  const lights: BakeInput['lights'] = []; for (const o of openings(s)) for (const b of o.bays) for (const v of [0.3, 0.75]) { const [x, z] = o.side.at((b.s0 + b.s1) / 2, -0.12), lo = b.sill ?? 0; lights.push({ x, y: o.y + lo + (o.head - lo) * v, z, nx: o.n.x, nz: o.n.z, a: ((b.s1 - b.s0) * (o.head - lo)) / 2 }); }
  return { p: s.room.p, zones: s.zones, y: s.y, ceil: s.ceil, blocks: kit.blocks, items: new Float32Array(kit.items), lamps: s.room.lamps.map((l) => [l.x, s.near(l.x, l.z) + l.y, l.z, l.k, l.tube ?? 0]), lights, meshes: [kit.solid, kit.clear].map((b) => ({ pos: new Float32Array(b.pos), nor: new Float32Array(b.nor), item: new Int32Array(b.item) })) };
}

export function geometry(b: Buf, baked?: Uint8Array): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), n = b.pos.length / 3, nor = new Int8Array(n * 4), c = new Uint8Array(n * 4), lay = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { nor[i * 4 + k] = Math.round(b.nor[i * 3 + k]! * 127); c[i * 4 + k] = Math.round(255 * Math.sqrt(b.col[i * 3 + k]!)); } lay[i * 4] = b.lay[i * 3]!; lay[i * 4 + 1] = Math.round(255 * b.lay[i * 3 + 1]!); lay[i * 4 + 2] = Math.round(255 * b.lay[i * 3 + 2]!); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b.uv), 2)); g.setAttribute('aCol', new THREE.BufferAttribute(c, 4, true)); g.setAttribute('aLay', new THREE.BufferAttribute(lay, 4));
  if (baked) g.setAttribute('aBake', new THREE.BufferAttribute(baked, 4, true)); g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(b.idx), 1) : new THREE.BufferAttribute(new Uint16Array(b.idx), 1)); g.computeBoundingSphere(); return g;
}

/** What a surface is made of: colour, roughness, metal and bump from the layer number. `P` is the place in the world. */
const SURFACE = /* glsl */ `
uniform sampler2D uPics; varying vec3 vCol, vW, vN; varying vec2 vU; flat varying vec3 vLay;
struct Surf { vec3 c; vec3 n; float r, m, e, a, ao; };
float hash1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float soft1(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash1(i),hash1(i+vec2(1,0)),f.x),mix(hash1(i+vec2(0,1)),hash1(i+vec2(1,1)),f.x),f.y); }
Surf surface(vec3 viewPos){
  // Derivatives and the photo material are taken once, before any branch: Direct3D translates that much faster
  int l=int(vLay.x+.5); vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; Surf s=Surf(vCol,N,vLay.y,0.,vLay.z,1.,1.); vec2 dx=dFdx(vU),dy=dFdy(vU),wide=abs(dx)+abs(dy);
  bool photo=l<${LAYERS.length}, tiles=l==${L.fayans}; int k=photo?l:${L.mermer}; vec2 cell=floor(vU/.45), at=tiles?vU+cell*3.7:vU; Pbr p=pbrAt(k,at,dx,dy); vec3 bent=normalize(inverseTransformDirection(pbrView(p,normalize((viewMatrix*vec4(N,0.)).xyz),viewPos,vU,.9),viewMatrix)); vec4 pic=textureGrad(uPics,vU,dx,dy);
  if(photo){ s.c=pbrTint(p,k,vCol); s.r=clamp(p.rough+(vLay.y-.6),.42,1.); s.ao=p.ao; s.n=bent; }
  else if(l==${L.resim}){ s.c=pic.rgb*vCol; s.a=pic.a; }
  else if(l==${L.tane}){ vec2 q=vU*150.; float a=hash1(floor(q)),b=soft1(vU*42.),fine=smoothstep(.9,.25,length(wide)*150.); s.c*=mix(1.,.62+.66*a,fine*.8)*(.85+.3*b); s.n=normalize(N+(vec3(hash1(floor(q)+3.),0.,hash1(floor(q)+7.))-vec3(.5,0.,.5))*.7*fine); s.r=.95; }
  else if(l==${L.maden}) s.m=1.;
  else if(tiles){ vec2 f=abs(fract(vU/.45)-.5),w=wide/.45; float line=max(smoothstep(.492-w.x,.496,f.x),smoothstep(.492-w.y,.496,f.y)),d=soft1(vU*1.7)*.6+soft1(vU*6.)*.4; s.c=mix(mix(vCol,pbrTint(p,k,vCol),.45)*(.95+.1*hash1(cell)),vCol*.55,line*.8)*(.9+.14*d); s.r=mix(.24+.2*d,.9,line); }
  else if(l==${L.mozaik}){ vec2 g=vU/.2,c=floor(g),q=abs(fract(g)-.5),w=wide/.2; float line=max(smoothstep(.48-w.x,.49,q.x),smoothstep(.48-w.y,.49,q.y)),star=step(q.x+q.y,.36)-step(q.x+q.y,.2),ring=smoothstep(.03,.0,abs(length(q-.5)-.3)); s.c=mix(vCol,mod(c.x+c.y,2.)<.5?vec3(.09,.035,.025):vec3(.32,.12,.06),clamp(star+ring,0.,1.)*smoothstep(.6,.1,max(w.x,w.y))); s.c=mix(s.c,vCol*.4,line*.7)*(.88+.2*soft1(vU*5.)); s.r=.42; }
  else if(l==${L.duz}) s.c*=.94+.1*soft1(vU*23.);
  return s;
}`;
const VERT = /* glsl */ `attribute vec4 aCol, aLay, aBake; varying vec3 vCol, vW, vN, vB, vP; varying vec2 vU; flat varying vec3 vLay;
void main(){ vCol=aCol.rgb*aCol.rgb; vLay=vec3(aLay.x,aLay.yz/255.); vB=aBake.rgb*aBake.rgb*vec3(1.,2.,2.); vU=uv; vN=normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mvPosition=viewMatrix*w; vP=-mvPosition.xyz; gl_Position=projectionMatrix*mvPosition; }`;

/** For the shops' own meshes. `thin`: bags, jars and panes, drawn see-through. */
export function insideMaterial(set: PbrSet, pics: THREE.Texture, light: RoomLight, lite: boolean, thin: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: thin ? 'ic-ince' : 'ic', transparent: thin, depthWrite: !thin, side: thin ? THREE.DoubleSide : THREE.FrontSide, defines: { ...(lite ? { PBR_LITE: 1 } : {}), ...(thin ? { THIN: 1 } : {}) },
    uniforms: { ...pbrUniforms(set), uPics: { value: pics }, uLamps: { value: light.lamps }, uAmb: { value: light.amb }, uLampC: { value: light.lamp }, uWinC: { value: light.win }, uWin: { value: light.wins }, uWinN: { value: light.winN } },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `#include <common>\n${pbrGlsl(set.layer)}\nvarying vec3 vB, vP; uniform vec4 uLamps[${LAMPS}], uWin[2], uWinN[2]; uniform vec3 uAmb, uLampC, uWinC;\n${SURFACE}
    void main(){
      Surf s=surface(-vP); if(s.a<.5) discard; vec3 V=normalize(cameraPosition-vW), G=normalize(vN); if(!gl_FrontFacing) G=-G;
      // Light worked out beforehand; bumps and shine follow the lamps
      vec3 dir=vec3(0.),spec=vec3(0.),F=mix(vec3(.045),s.c,s.m); float g=mix(220.,6.,sqrt(clamp(s.r,0.,1.)));
      for(int i=0;i<${LAMPS};i++){ vec3 d=uLamps[i].xyz-vW; float q=dot(d,d); if(uLamps[i].w<=0.||q>40.) continue; vec3 u=d*inversesqrt(q); float k=uLamps[i].w/(q+.35); dir+=u*k; spec+=uLampC*k*pow(max(dot(s.n,normalize(u+V)),0.),g)*(g+8.)*.05*max(dot(G,u),0.); }
      for(int i=0;i<2;i++){ vec3 d=uWin[i].xyz-vW; float q=dot(d,d); dir+=d*inversesqrt(q)*uWin[i].w*.2/(q+.5); }
      dir=normalize(dir+vec3(0.,.05,0.)); float bump=clamp((.4+.6*dot(s.n,dir))/(.4+.6*max(dot(G,dir),0.)),.45,1.7);
      vec3 E=(uAmb*vB.x+uLampC*vB.y*bump+uWinC*vB.z*mix(1.,bump,.6))*s.ao; vec3 c=s.c*(1.-s.m)*E;
      vec3 R=reflect(-V,s.n); float fres=pow(1.-max(dot(s.n,V),0.),5.)*(1.-s.r)*(1.-s.r); vec3 room=(uAmb*1.2+uLampC*.12)*mix(.35,1.5,smoothstep(-.5,.9,R.y));
      for(int i=0;i<2;i++){ vec3 d=uWin[i].xyz-vW; float t=dot(R,uWinN[i].xyz); if(t>=-.05) continue; vec3 h=R*(dot(d,uWinN[i].xyz)/t)-d; room+=uWinC*1.6*smoothstep(1.,.4,abs(h.y)*.8)*smoothstep(1.,.5,dot(h,h)*.25/max(uWin[i].w,.1)*4.); }
      c+=(spec*(1.-s.r*.6)+room*vB.x*(1.-s.r*.75))*(F+fres*.7); c+=s.c*s.e*4.;
      float a=1.;
      #ifdef THIN
        int l=int(vLay.x+.5); float rim=1.-abs(dot(G,V));
        if(l==${L.naylon}){ float f=soft1(vU*vec2(9.,3.))+.5*soft1(vU*vec2(31.,9.)); a=clamp(.16+.5*rim*rim+.3*smoothstep(.75,1.25,f),0.,.85); c=vCol*E*(.75+.5*f)+spec*2.*smoothstep(.6,1.3,f); }
        else { a=clamp(.1+.55*pow(rim,3.),0.,.8); c=vCol*E*.5+spec*3.+room*.6*(.05+rim*rim*rim); }
      #endif
      gl_FragColor=vec4(c,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
}

/** Shared by everybody who may walk in: position decides whether the room or the sky lights them. */
const shared = { uRB: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4()) }, uRT: { value: Array.from({ length: SLOTS }, () => new THREE.Vector2()) }, uRL: { value: Array.from({ length: SLOTS * LAMPS }, () => new THREE.Vector4()) }, uRW: { value: Array.from({ length: SLOTS * 2 }, () => new THREE.Vector4()) }, uRA: { value: Array.from({ length: SLOTS }, () => new THREE.Color()) }, uRC: { value: Array.from({ length: SLOTS }, () => new THREE.Color()) }, uRD: { value: Array.from({ length: SLOTS }, () => new THREE.Color()) } };
export function setSlots(list: readonly RoomLight[]): void {
  for (let i = 0; i < SLOTS; i++) { const r = list[i], u = shared; if (!r) { u.uRT.value[i]!.set(0, -1); continue; } u.uRB.value[i]!.copy(r.box); u.uRT.value[i]!.copy(r.tall); u.uRA.value[i]!.copy(r.amb); u.uRC.value[i]!.copy(r.lamp); u.uRD.value[i]!.copy(r.win); for (let k = 0; k < LAMPS; k++) u.uRL.value[i * LAMPS + k]!.copy(r.lamps[k]!); for (let k = 0; k < 2; k++) u.uRW.value[i * 2 + k]!.copy(r.wins[k]!); }
}
/** Makes a stock material (figures, held things) take the light of the room it is in. Call it after other changes to `onBeforeCompile`. */
export function litInside(m: THREE.Material): void {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoomP;').replace('#include <project_vertex>', '#include <project_vertex>\nvRoomP=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRoomP; uniform vec4 uRB[${SLOTS}], uRL[${SLOTS * LAMPS}], uRW[${SLOTS * 2}]; uniform vec2 uRT[${SLOTS}]; uniform vec3 uRA[${SLOTS}], uRC[${SLOTS}], uRD[${SLOTS}];
      bool inRoom(vec3 p, vec3 n, vec3 v, float rough, out vec3 E, out vec3 S){ for(int i=0;i<${SLOTS};i++){ if(p.y<uRT[i].x||p.y>uRT[i].y||p.x<uRB[i].x||p.z<uRB[i].y||p.x>uRB[i].z||p.z>uRB[i].w) continue;
        E=uRA[i]*(.62+.3*n.y); S=vec3(0.); float g=mix(120.,6.,sqrt(rough)); for(int k=0;k<${LAMPS};k++){ vec4 l=uRL[i*${LAMPS}+k]; if(l.w<=0.) continue; vec3 d=l.xyz-p; float q=dot(d,d); vec3 u=d*inversesqrt(q); float a=l.w/(q+.35); E+=uRC[i]*a*max(0.,.25+.75*dot(n,u)); S+=uRC[i]*a*pow(max(dot(n,normalize(u+v)),0.),g)*(g+8.)*.0022; }
        for(int k=0;k<2;k++){ vec4 l=uRW[i*2+k]; if(l.w<=0.) continue; vec3 d=l.xyz-p; float q=dot(d,d); E+=uRD[i]*l.w*max(0.,.3+.7*dot(n,d*inversesqrt(q)))*.2/(q+.9); } return true; } return false; }`)
      .replace('#include <opaque_fragment>', `{ vec3 E,S,n=inverseTransformDirection(normal,viewMatrix); if(inRoom(vRoomP,n,normalize(cameraPosition-vRoomP),roughnessFactor,E,S)) outgoingLight=diffuseColor.rgb*E+S; }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `${key}|oda`; m.needsUpdate = true;
}

/** Fronts, signs, giant pictures and goods on the pavement: ordinary daylight material with the same surfaces. */
export function outsideMaterial(set: PbrSet, pics: THREE.Texture, night: { value: number }, lite: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.7 }); if (lite) m.defines = { ...m.defines, PBR_LITE: 1 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, pbrUniforms(set), { uPics: { value: pics }, uLit: night });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCol, aLay; varying vec3 vCol, vW, vN; varying vec2 vU; flat varying vec3 vLay;').replace('#include <project_vertex>', '#include <project_vertex>\nvCol=aCol.rgb*aCol.rgb; vLay=vec3(aLay.x,aLay.yz/255.); vU=uv; vN=normal; vW=(modelMatrix*vec4(transformed,1.)).xyz;').replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${pbrGlsl(set.layer)}\nuniform float uLit;\n${SURFACE}`).replace('#include <map_fragment>', 'Surf sf=surface(-vViewPosition); if(sf.a<.5) discard; diffuseColor.rgb=sf.c;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=sf.r;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=sf.m*.9;').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(sf.n,0.)).xyz);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=sf.c*sf.e*uLit;');
  };
  m.customProgramCacheKey = () => `dukkan-dis${lite}`; m.name = 'dis'; return m;
}
/** Shop windows. `uFar` closes them when the room behind is not drawn. */
export function glassMaterial(far: { value: number }, glow: { value: THREE.Color }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0, roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide }); m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uFar: far, uGlow: glow }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDoor;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDoor=step(1.5,uv.x);'); // uv.x = 2: an open doorway, there only from afar
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFar; uniform vec3 uGlow; varying float vDoor;')
      .replace('#include <opaque_fragment>', `float veil=mix(vDoor>.5?0.:.05,1.,uFar); outgoingLight*=(gl_FrontFacing?1.:.25)*(vDoor>.5?uFar*.2:1.); outgoingLight+=uGlow*uFar; gl_FragColor=vec4(outgoingLight,veil);`)
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  m.customProgramCacheKey = () => 'dukkan-cam'; m.name = 'cam'; return m;
}
