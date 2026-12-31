import { karli } from '../../render/kar';
import { SAVING } from '../ufuk';
import * as THREE from 'three';
import { LAMP_GLSL, U } from '../shared';
import type { Sheets } from './doku';

/** Shaders of the trees: near meshes, far pictures and their shadows. All light, fog and shadow code stays three's own. */
type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
export interface Uniforms {
  uLeaf: { value: THREE.Texture }; uSlope: { value: THREE.Texture }; uInst: { value: THREE.Texture | null }; uT: { value: number }; uWind: { value: number }; uCam: { value: THREE.Vector3 };
  uLod: { value: THREE.Vector3 };                       // full mesh to, light mesh to, mesh shadow to
  uSun: { value: THREE.Vector3 }; uAtlas: { value: THREE.Texture | null }; uGrid: { value: THREE.Vector4 }; uMean: { value: THREE.Texture | null };
}
export const makeUniforms = (s: Sheets): Uniforms => ({ uLeaf: { value: s.leaf }, uSlope: { value: s.slope }, uInst: { value: null }, uT: { value: 0 }, uWind: { value: 0.35 }, uCam: { value: new THREE.Vector3() }, uLod: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uAtlas: { value: null }, uGrid: { value: new THREE.Vector4() }, uMean: { value: null } });

export const ELEV = [0.06, 0.6, 1.2], SIDES = 8, PAD = 0.03;
const NOISE = 'float dither(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }';
/** Sway of a point: the whole tree leans in gusts, limbs swing slowly, leaf tips tremble. `s` = freedom 0..1, `tip` = 0 at the foot of a leaf card. */
export const WIND = /* glsl */ `uniform float uT,uWind;
vec3 windAt(vec3 at,float s,float tip,float ph,float big){ float g=.55+.45*sin(uT*.37+at.x*.021+at.z*.017)*sin(uT*.23+at.x*.013-at.z*.019+1.3), a=uWind*g;
  float slow=sin(uT*.85+at.x*.35+at.z*.27), limb=sin(uT*1.9+ph*6.283+at.x*.5);
  vec3 o=vec3(.83,0.,.56)*(s*s*(.10+.09*slow)*big+s*limb*.055*big)*a; o.y+=s*sin(uT*1.55+ph*12.)*.035*big*a;
  float f=tip*tip*a*.05; o+=f*vec3(sin(uT*6.3+ph*43.),sin(uT*7.9+ph*71.),cos(uT*5.6+ph*57.)); return o; }`;

const TINT = 'vec3 leafTint(float seed,float ph){ float a=fract(seed*7.31), b=fract(seed*13.7); vec3 t=mix(vec3(.88,.9,.92),vec3(1.1,.99,.98),a)*(.88+.24*b); return t*mix(vec3(.9,.94,.95),vec3(1.1,1.06,.96),ph); }';
/** Leaves: soft light over the cluster, and light that comes through from behind. */
export const LIGHT = /* glsl */ `varying vec3 vViewPosition; float gLeaf=0., gThin=0., gAo=1., gFloor=.5, gWax=1.; vec3 gFace=vec3(0.,0.,1.);
struct LambertMaterial { vec3 diffuseColor; float specularStrength; };
void RE_Direct_Lambert(const in IncidentLight directLight,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in LambertMaterial material,inout ReflectedLight reflectedLight){
  float nl=dot(geometryNormal,directLight.direction), deep=mix(.4,1.,smoothstep(.05,.55,gAo));
  if(gLeaf<.5){ reflectedLight.directDiffuse+=saturate(nl)*deep*directLight.color*BRDF_Lambert(material.diffuseColor); return; }
  float fl=dot(gFace,directLight.direction), front=mix(saturate(fl),saturate((nl+.25)/1.25),.55), back=saturate(-fl*.7+.12), fw=saturate(dot(-geometryViewDir,directLight.direction)); fw*=fw; fw*=fw;
  vec3 through=pow(material.diffuseColor,vec3(.86))*vec3(1.12,1.08,.58);
  reflectedLight.directDiffuse+=deep*directLight.color*(front*BRDF_Lambert(material.diffuseColor)+gThin*(back*.62+fw*.75)*RECIPROCAL_PI*through);
  vec3 h=normalize(directLight.direction+geometryViewDir); float sp=saturate(dot(gFace,h)); sp*=sp; sp*=sp; sp*=sp; sp*=sp; reflectedLight.directDiffuse+=deep*sp*step(0.,fl)*.035*gWax*directLight.color; }
void RE_IndirectDiffuse_Lambert(const in vec3 irradiance,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in LambertMaterial material,inout ReflectedLight reflectedLight){ reflectedLight.indirectDiffuse+=irradiance*BRDF_Lambert(material.diffuseColor); }
#define RE_Direct RE_Direct_Lambert
#define RE_IndirectDiffuse RE_IndirectDiffuse_Lambert
`;
/** Light from the sky inside the crown; dark needles and bark get more of it, or cedars and pines turn black in the shade. */
const AO = '{ float dk=1.-smoothstep(.03,.16,dot(diffuseColor.rgb,vec3(.3,.6,.1))), o=mix(gLeaf>.5?gFloor:.4,1.,gAo)*(1.+.75*dk*smoothstep(0.,.5,gFloor)); reflectedLight.indirectDiffuse*=o*(gLeaf>.5?vec3(1.24,1.2,1.02):vec3(1.)); }';
const LAMP = 'totalEmissiveRadiance+=diffuseColor.rgb*lampLight(vWp,.8)*exp(-max(0.,vWp.y-uCam.y-3.)*.3);';
const lamps = () => ({ uNight: U.uNight, uLamp: U.uLamp, uLampBox: U.uLampBox, uLampColor: U.uLampColor });

// ---------------------------------------------------------------- meshes
const MESH_PARS = /* glsl */ `attribute vec4 dat; uniform highp sampler2D uInst; uniform vec3 uCam,uLod; varying vec2 vT; varying float vAo,vLime; varying vec3 vWp; flat varying vec4 vI; ${WIND}`;
const mesh = (shadow: boolean) => /* glsl */ `vec3 transformed=position; {
  int id=int(getIndirectIndex(gl_DrawID)); ivec2 at=ivec2((id%64)*2,id/64); vec4 A=texelFetch(uInst,at,0), B=texelFetch(uInst,at+ivec2(1,0),0);
  float light=step(31.5,dat.w), layer=dat.w-32.*light, leaf=step(layer,18.5), ph=dat.z/255.; vT=uv; vAo=dat.x/255.;
  float d=distance(uCam,A.xyz+vec3(0.,4.*A.w,0.))/A.w, fx=uLod.x${SAVING ? '/max(1.,A.w*.85)' : ''}, t0=clamp((fx-d)/(fx*.2),0.,1.), t1=clamp((uLod.y-d)/(uLod.y*.14),0.,1.), n=leaf*(.004+.99*fract(ph*37.7+B.x*3.1)); // twig by twig, the wood last
  bool on=${shadow ? 'n<(uLod.z-d)/(uLod.z*.2)' : 'light<.5?n<t0:n>=t0&&n<t1'};
  float c=cos(B.w), s=sin(B.w); vec3 w=windAt(A.xyz+position*.3,dat.y/255.,leaf*uv.y,ph,min(2.5,B.z*7.)); transformed+=vec3(c*w.x-s*w.z,w.y,s*w.x+c*w.z); if(!on) transformed=vec3(0.,-1e5,0.);
  vI=vec4(layer,B.x,ph,0.); vLime=B.y>.5&&leaf<.5?position.y*B.z:9.; vWp=(batchingMatrix*vec4(transformed,1.)).xyz; }`;
const MESH_FRAG_PARS = /* glsl */ `precision highp sampler2DArray; uniform sampler2DArray uLeaf,uSlope; varying vec2 vT; varying float vAo,vLime; varying vec3 vWp; flat varying vec4 vI;
vec4 sheet(out vec3 tc,out bool leaf){ leaf=vI.x<18.5; tc=vec3(vT,floor(vI.x+.5)); vec4 t=texture(uLeaf,tc); if(!leaf) t.a=1.; else { vec2 q=vT*float(textureSize(uLeaf,0).x); float l=max(0.,.5*log2(max(dot(dFdx(q),dFdx(q)),dot(dFdy(q),dFdy(q))))); t.a*=vI.x>8.5&&vI.x<9.5?1.-min(l,4.)*.03:vI.x>9.5&&vI.x<10.5?1.+min(l,3.)*.03:1.+l*(vI.x>8.5&&vI.x<13.5?.12:.22); } return t; }`;

/** Leaves ask for shade a little outside their own cluster, so that the skin of the crown is lit and its inside is not. */
const SOFT = '#ifdef USE_SHADOWMAP\n if(vI.x<18.5) worldPosition.xyz+=transformNormalByInverseViewMatrix(normalize(transformedNormal),viewMatrix)*.45;\n#endif\n#include <shadowmap_vertex>';
export function meshMaterial(u: Uniforms): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true });
  m.onBeforeCompile = (s: Shader) => {
    Object.assign(s.uniforms, u, lamps());
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + MESH_PARS.replace(WIND, '') + WIND).replace('#include <begin_vertex>', mesh(false)).replace('#include <shadowmap_vertex>', SOFT);
    s.fragmentShader = karli(s.fragmentShader, 'room=.72;').replace('#include <common>', `#include <common>\n${MESH_FRAG_PARS}\nuniform vec3 uCam; ${TINT}${LAMP_GLSL}`).replace('#include <lights_lambert_pars_fragment>', LIGHT)
      .replace('#include <map_fragment>', /* glsl */ `vec3 tc; bool leaf; vec4 tx=sheet(tc,leaf); if(leaf){ tx.rgb=mix(vec3(dot(tx.rgb,vec3(.3,.6,.1))),tx.rgb,.86)*leafTint(vI.y,vI.z); } else { tx.rgb*=.85+.3*fract(vI.y*5.3); float k=1.-smoothstep(1.24,1.27,vLime+.035*sin(vT.x*6.283*2.+vI.y*40.)+(tx.g-.3)*.05); tx.rgb=mix(tx.rgb,vec3(.8,.79,.75)*(.75+.5*tx.g),k*.93); } diffuseColor=vec4(tx.rgb,tx.a);`)
      .replace('#include <normal_fragment_begin>', /* glsl */ `vec3 dpx=dFdx(-vViewPosition), dpy=dFdy(-vViewPosition), C=normalize(vNormal), G=leaf?normalize(cross(dpx,dpy)):C; vec2 dux=dFdx(vT), duy=dFdy(vT); vec3 sl=texture(uSlope,tc).rgb; sl.xy=sl.xy*2.-1.;
        vec3 q2=cross(dpy,G), q1=cross(G,dpx), Tn=q2*dux.x+q1*duy.x, Bn=q2*dux.y+q1*duy.y; float im=inversesqrt(max(max(dot(Tn,Tn),dot(Bn,Bn)),1e-12));
        gFace=normalize(G+(Tn*sl.x+Bn*sl.y)*im*(leaf?1.:1.15)); bool umbel=abs(vI.x-9.)<.5; vec3 normal=leaf?normalize(mix(gFace,C,umbel?.8:.6)):gFace, nonPerturbedNormal=normal; gLeaf=leaf?1.:0.; gThin=sl.z; gAo=vAo; if(vI.x>8.5&&vI.x<13.5) gWax=.15; if(umbel){ gThin*=.6; gFloor=.38; gFace=normal; }`)
      .replace('#include <emissivemap_fragment>', LAMP).replace('#include <aomap_fragment>', AO);
  };
  return m;
}
export function meshDepth(u: Uniforms): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: 0.42 });
  m.onBeforeCompile = (s: Shader) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + MESH_PARS.replace(WIND, '') + WIND).replace('#include <begin_vertex>', mesh(true)); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + MESH_FRAG_PARS).replace('#include <map_fragment>', 'vec3 tc; bool leaf; diffuseColor.a=sheet(tc,leaf).a;'); };
  return m;
}

// ---------------------------------------------------------------- far pictures
const FAR_PARS = /* glsl */ `attribute vec4 iA,iB,iC; uniform vec3 uCam,uLod,uSun; uniform vec4 uGrid; uniform highp sampler2D uMean; varying vec2 vQ; varying vec3 vWp; flat varying vec4 vCell; flat varying vec3 vBlend; flat varying vec4 vLeafC; flat varying vec3 vBarkC,vR,vUp,vV; flat varying vec4 vJ;`;
/** A shadow picture stands just behind the foot of the trunk as seen from the sun, so that no tree shades its own trunk. */
const far = (shadow: boolean) => /* glsl */ `vec3 transformed; {
  vec3 c=iA.xyz+vec3(0.,iC.z,0.); float d=distance(uCam,iA.xyz+vec3(0.,4.*iB.y,0.))/iB.y; vec3 e=${shadow ? 'uSun' : 'uCam-c'}; vec3 V=normalize(e), R=normalize(vec3(V.z,0.,-V.x)+vec3(1e-5,0.,0.)), Up=cross(V,R);
  ${shadow ? 'float lo=clamp((uLod.z-d)/(uLod.z*.2),0.,1.); bool off=lo>=1.||distance(uCam,c)>230.; c-=V*(iC.z*max(V.y,0.)+.12); ' : 'float lo=clamp((uLod.y-d)/(uLod.y*.14),0.,1.); bool off=lo>=1.;'}
  transformed=off?vec3(0.,-9999.,0.):c+R*position.x*iC.x+Up*position.y*iC.y; vQ=position.xy; vWp=transformed; vR=R; vUp=Up; vV=V;
  float az=(atan(V.x,V.z)-iA.w)*${(SIDES / (Math.PI * 2)).toFixed(6)}, a0=floor(az), w=az-a0, el=asin(clamp(V.y,-1.,1.)), r=clamp(el<${ELEV[1]}?(el-${ELEV[0]})/${(ELEV[1]! - ELEV[0]!).toFixed(3)}:1.+(el-${ELEV[1]})/${(ELEV[2]! - ELEV[1]!).toFixed(3)},0.,2.), r0=min(floor(r),1.);
  float mi=iB.w, mc=mod(mi,uGrid.x), mr=floor(mi/uGrid.x); vCell=vec4(mc*${SIDES}.,mr*3.,mod(a0,${SIDES}.),mod(a0+1.,${SIDES}.)); vBlend=vec3(smoothstep(.3,.7,w),r0,smoothstep(.3,.7,r-r0));
  vLeafC=texelFetch(uMean,ivec2(int(mi),0),0); vBarkC=texelFetch(uMean,ivec2(int(mi),1),0).rgb; vJ=vec4(iB.x,lo,iB.z>.5?iC.z-1.25:1e6,iC.y); }`;
const FAR_FRAG = /* glsl */ `uniform sampler2D uAtlas; uniform vec4 uGrid; varying vec2 vQ; varying vec3 vWp; flat varying vec4 vCell; flat varying vec3 vBlend; flat varying vec4 vLeafC; flat varying vec3 vBarkC,vR,vUp,vV; flat varying vec4 vJ; ${NOISE}
vec4 view1(float col,float row,vec2 q,float lod){ vec2 g=vec2(uGrid.x*${SIDES}.,uGrid.y*3.); return textureLod(uAtlas,(vCell.xy+vec2(col,row)+q)/g,lod); }
float clump(vec2 p){ p=floor(p)+vJ.x*17.; return fract(sin(dot(p,vec2(12.99,78.23)))*4375.85); }
vec4 picture(){ if(vJ.y>0.&&clump(vQ*11.+sin(vQ.yx*9.)*.4)<vJ.y) discard; float n=dither(gl_FragCoord.xy); vec2 q=.5+vQ*${(0.5 - PAD).toFixed(3)}, p=q*uGrid.z; float lod=clamp(.5*log2(max(dot(dFdx(p),dFdx(p)),dot(dFdy(p),dFdy(p))))-.25,0.,4.5);
  float row=vBlend.y+step(n,vBlend.z-1e-4); vec4 a=view1(vCell.z,row,q,lod), b=view1(vCell.w,row,q,lod), t=mix(a,b,vBlend.x); if(t.a<.02) discard; t.rgb/=t.a; t.a*=1.+lod*.2; return t; }`;
export function farMaterial(u: Uniforms): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ alphaTest: 0.4, alphaToCoverage: true, shadowSide: THREE.DoubleSide });
  m.onBeforeCompile = (s: Shader) => {
    Object.assign(s.uniforms, u, lamps());
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + FAR_PARS).replace('#include <begin_vertex>', far(false));
    s.fragmentShader = karli(s.fragmentShader, 'room=.72;').replace('#include <common>', `#include <common>\n${FAR_FRAG}\nuniform vec3 uCam; ${TINT}${LAMP_GLSL}`).replace('#include <lights_lambert_pars_fragment>', LIGHT)
      .replace('#include <map_fragment>', /* glsl */ `vec4 tx=picture(); float leafy=smoothstep(.47,.53,tx.r), tone=abs(tx.r-.5)*4.; vec3 bark=vBarkC*tone; if(vQ.y*vJ.w<-vJ.z) bark=mix(bark,vec3(.8,.79,.75)*min(1.,tone),.9); diffuseColor=vec4(mix(bark,mix(vec3(dot(vLeafC.rgb,vec3(.3,.6,.1))),vLeafC.rgb,.86)*leafTint(vJ.x,.5)*tone,leafy),tx.a);`)
      .replace('#include <normal_fragment_begin>', /* glsl */ `vec2 nq=tx.gb*2.-1.; vec3 nw=normalize(vR*nq.x+vUp*nq.y+vV*sqrt(max(.04,1.-dot(nq,nq)))), normal=normalize((viewMatrix*vec4(nw,0.)).xyz), nonPerturbedNormal=normal; gFace=normal; gLeaf=leafy; gThin=vLeafC.a; gAo=.55; if(vLeafC.a<.7) gWax=.15; if(vLeafC.a<.4) gFloor=.42;`)
      .replace('#include <emissivemap_fragment>', LAMP).replace('#include <aomap_fragment>', AO);
  };
  return m;
}
export function farDepth(u: Uniforms): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: 0.4 });
  m.onBeforeCompile = (s: Shader) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + FAR_PARS).replace('#include <begin_vertex>', far(true)); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FAR_FRAG).replace('#include <map_fragment>', 'diffuseColor.a=picture().a;'); };
  return m;
}

/** Draws one tree into its 8 x 3 pictures in a single instanced call. Red: brightness, below 0.5 bark and above leaf; green and blue: slope of the surface as seen; everything times coverage. */
export function bakeMaterial(u: Uniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, blending: THREE.NoBlending, uniforms: { uLeaf: u.uLeaf, uSlope: u.uSlope, box: { value: new THREE.Vector3() }, lum: { value: new THREE.Vector2(1, 1) } },
    vertexShader: /* glsl */ `attribute vec4 dat; uniform vec3 box; varying vec2 vT; varying vec3 vN,vP; varying float vAo; flat varying float vL;
      void main(){ int f=gl_InstanceID; float col=float(f%${SIDES}), row=float(f/${SIDES}), el=f<${SIDES}?${ELEV[0]}:f<${SIDES * 2}?${ELEV[1]}:${ELEV[2]}, az=col*${((Math.PI * 2) / SIDES).toFixed(6)}; vec3 V=vec3(sin(az)*cos(el),sin(el),cos(az)*cos(el)), R=vec3(cos(az),0.,-sin(az)), Up=cross(V,R), p=position-vec3(0.,box.z,0.);
        vP=vec3(dot(p,R),dot(p,Up),dot(p,V)); vN=vec3(dot(normal,R),dot(normal,Up),dot(normal,V)); vT=uv; vAo=dat.x/255.; vL=mod(dat.w,32.); vec2 q=vP.xy/box.xy*${(0.5 - PAD).toFixed(3)}+.5; if(position.y<-.06) q.y=max(q.y,.0);
        gl_Position=vec4((vec2(col,row)+q)/vec2(${SIDES}.,3.)*2.-1.,-vP.z/60.,1.); }`,
    fragmentShader: /* glsl */ `precision highp sampler2DArray; uniform sampler2DArray uLeaf,uSlope; uniform vec2 lum; varying vec2 vT; varying vec3 vN,vP; varying float vAo; flat varying float vL;
      void main(){ bool leaf=vL<18.5; vec3 tc=vec3(vT,floor(vL+.5)); vec4 t=texture(uLeaf,tc); if(leaf&&t.a<.35) discard; bool umbel=abs(vL-9.)<.5; vec3 px=dFdx(vP), py=dFdy(vP), C=normalize(vN), G=leaf?normalize(cross(px,py)):C; vec2 ux=dFdx(vT), uy=dFdy(vT), sl=texture(uSlope,tc).xy*2.-1.; vec3 a=cross(py,G), b=cross(G,px), T=a*ux.x+b*uy.x, B=a*ux.y+b*uy.y; vec3 n=normalize(G+(T*sl.x+B*sl.y)*inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12))*.8); if(leaf) n=normalize(mix(n,C,umbel?.8:.6));
        float l=dot(t.rgb,vec3(.25,.65,.1))/(leaf?lum.x:lum.y)*mix(umbel?.22:.4,1.12,smoothstep(.05,.75,vAo)); l=clamp(l*.5,.02,1.); gl_FragColor=vec4(leaf?.5+.5*l:.5-.5*l,n.xy*.5+.5,1.); }`,
  });
}
