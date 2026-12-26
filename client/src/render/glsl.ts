import { LOOK_GLSL } from './patch';

/** Full-screen passes. The scene arrives as sRGB(x / (1 + x)), 10 bits; `scene()` gives back exposed linear light. */
export const QUAD = /* glsl */ `out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const HEAD = /* glsl */ `precision highp float; precision highp sampler2D; in vec2 vUv;`;
export const DECODE = /* glsl */ `
vec3 unpack(vec3 s){ s=mix(s/12.92,pow((s+.055)/1.055,vec3(2.4)),step(.04045,s)); return s/max(1.-s,vec3(.016)); }`;

/** Half-size distance along the view axis: every second pixel, unchanged. */
export const LINEAR = /* glsl */ `${HEAD} uniform highp sampler2D tDepth; uniform vec2 uClip; out float o;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); ivec2 q=min(p*2,textureSize(tDepth,0)-1);
  float d=texelFetch(tDepth,q,0).r; o=d>=1.?1e5:uClip.x*uClip.y/(uClip.y-d*(uClip.y-uClip.x)); }`;

/**
 * Horizon-based ambient occlusion (after Jimenez et al. 2016 and Intel's XeGTAO, both freely described), half size.
 * Steps crowd near the point, so one pass serves the kerb (centimetres) and the awning (metres).
 */
export const AO = /* glsl */ `${HEAD} uniform highp sampler2D tZ; uniform vec4 uRay; uniform vec2 uPix; uniform vec4 uAo; out vec4 o;
#define PI 3.14159265
float Z(ivec2 p){ return texelFetch(tZ,p,0).r; }
vec3 at(vec2 q,float z){ return vec3(((q*2.-.5)*uRay.zw*2.-1.)*uRay.xy*z,-z); } // q: place in the half-size picture; its pixel p was read at 2p
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy), top=textureSize(tZ,0)-1; vec2 c0=gl_FragCoord.xy; float z=Z(p);
  if(z>uAo.y){ o=vec4(1.); return; }
  vec3 P=at(c0,z*.9995), V=normalize(-P);
  float l=Z(max(p-ivec2(1,0),ivec2(0))),r=Z(min(p+ivec2(1,0),top)),d=Z(max(p-ivec2(0,1),ivec2(0))),u=Z(min(p+ivec2(0,1),top));
  float l2=Z(max(p-ivec2(2,0),ivec2(0))),r2=Z(min(p+ivec2(2,0),top)),d2=Z(max(p-ivec2(0,2),ivec2(0))),u2=Z(min(p+ivec2(0,2),top));
  // The side whose slope continues belongs to the same surface
  float el=abs(2.*l-l2-z),er=abs(2.*r-r2-z),ed=abs(2.*d-d2-z),eu=abs(2.*u-u2-z); bool L=el<er, D=ed<eu;
  float rough=smoothstep(.01+z*.004,.05+z*.012,min(el,er)+min(ed,eu)); // leaves, wires, railings: no surface to speak of, so little to darken
  vec3 dx=L?P-at(c0-vec2(1,0),l):at(c0+vec2(1,0),r)-P, dy=D?P-at(c0-vec2(0,1),d):at(c0+vec2(0,1),u)-P;
  vec3 N=normalize(cross(dx,dy));
  float R=uAo.x, reach=min(R*uPix.x/z,uPix.y); if(reach<1.5){ o=vec4(1.); return; }
  int k=(p.x&3)+((p.y&3)<<2); float n1=float((k*7+((p.y&3)*3))&15)/16., n2=float((k*11+5)&15)/16.; // 4x4 pattern, taken out again by the blur
  float sum=0.;
  for(int s=0;s<SLICES;s++){
    float a=PI*(float(s)+n1)/float(SLICES); vec2 w=vec2(cos(a),sin(a)); vec3 dir=vec3(w,0.), ort=dir-dot(dir,V)*V, ax=normalize(cross(ort,V)), pn=N-ax*dot(N,ax);
    float pl=length(pn), cn=clamp(dot(pn,V)/max(pl,1e-4),0.,1.), n=sign(dot(ort,pn))*acos(cn), lo0=cos(n+PI*.5), lo1=cos(n-PI*.5), h0=lo0, h1=lo1;
    for(int j=0;j<STEPS;j++){
      float t=(float(j)+n2)/float(STEPS); t=t*t*t*.55+t*.45; vec2 off=w*(1.3+t*reach); off=vec2(ivec2(round(off)));
      for(int g=0;g<2;g++){ vec2 q=gl_FragCoord.xy+(g==0?off:-off); q=clamp(q,vec2(.5),vec2(top)+.5);
        vec3 e=at(q,Z(ivec2(q)))-P; float m=length(e), c=dot(e/max(m,1e-4),V), f=clamp(1.-(m-R*.2)/(R*.8),0.,1.);
        if(g==0) h0=max(h0,mix(lo0,c,f)); else h1=max(h1,mix(lo1,c,f)); }
    }
    float b0=-acos(clamp(h1,-1.,1.)), b1=acos(clamp(h0,-1.,1.));
    sum+=pl*(cn+2.*b0*sin(n)-cos(2.*b0-n)+cn+2.*b1*sin(n)-cos(2.*b1-n))*.25;
  }
  float v=clamp(sum/float(SLICES),0.02,1.); o=vec4(mix(v,1.,max(smoothstep(uAo.y*.45,uAo.y,z),rough*.7)));
}`;
/** Averages the 4x4 pattern along one axis without crossing an edge in depth. */
export const BLUR = /* glsl */ `${HEAD} uniform highp sampler2D tZ; uniform sampler2D tAo; uniform ivec2 uDir; out vec4 o;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy), top=textureSize(tZ,0)-1; float z=texelFetch(tZ,p,0).r, s=texelFetch(tAo,p,0).r, w=1.;
  float a=texelFetch(tZ,max(p-uDir,ivec2(0)),0).r,b=texelFetch(tZ,min(p+uDir,top),0).r, g=abs(z-a)<abs(b-z)?z-a:b-z; g=clamp(g,-z*.05,z*.05); // slope, so that floors seen flat still blur
  for(int i=-2;i<=2;i++){ if(i==0) continue; ivec2 q=clamp(p+uDir*i,ivec2(0),top); float k=(abs(i)==2?.5:1.)*max(0.,1.-abs(texelFetch(tZ,q,0).r-z-g*float(i))/(.02+z*.012)); s+=texelFetch(tAo,q,0).r*k; w+=k; }
  o=vec4(s/w); }`;

/** First step of the glow chain, quarter size: keeps single hot pixels from flickering. */
export const DOWN0 = /* glsl */ `${HEAD} uniform sampler2D tMap; uniform float uHot; out vec4 o; ${DECODE}
void main(){ vec2 t=1./vec2(textureSize(tMap,0)); vec3 s=vec3(0.); float w=0.;
  for(int i=0;i<4;i++){ vec2 d=vec2(i&1,i>>1)*2.-1.; vec3 c=unpack(texture(tMap,vUv+d*t).rgb); float l=dot(c,vec3(.2126,.7152,.0722)), k=1./(1.+l*.35); s+=c*(1.+uHot*smoothstep(1.1,3.2,max(c.r,max(c.g,c.b))))*k; w+=k; }
  o=vec4(s/w,1.); }`;
export const DOWN = /* glsl */ `${HEAD} uniform sampler2D tMap; out vec4 o;
void main(){ vec2 t=1./vec2(textureSize(tMap,0)); vec3 s=texture(tMap,vUv).rgb*4.;
  s+=texture(tMap,vUv+t*vec2(1,1)).rgb+texture(tMap,vUv+t*vec2(-1,1)).rgb+texture(tMap,vUv+t*vec2(1,-1)).rgb+texture(tMap,vUv-t).rgb; o=vec4(s/8.,1.); }`;
export const UP = /* glsl */ `${HEAD} uniform sampler2D tMap; uniform float uMix; out vec4 o;
void main(){ vec2 t=1./vec2(textureSize(tMap,0)); vec3 s=vec3(0.);
  s+=texture(tMap,vUv+t*vec2(-1,0)*2.).rgb+texture(tMap,vUv+t*vec2(1,0)*2.).rgb+texture(tMap,vUv+t*vec2(0,1)*2.).rgb+texture(tMap,vUv+t*vec2(0,-1)*2.).rgb;
  s+=2.*(texture(tMap,vUv+t).rgb+texture(tMap,vUv-t).rgb+texture(tMap,vUv+t*vec2(1,-1)).rgb+texture(tMap,vUv+t*vec2(-1,1)).rgb); o=vec4(s/12.,uMix); }`;

/** One pixel: brightness the eye has settled on. The middle of the picture counts more, the sky at the top less. */
export const ADAPT = /* glsl */ `${HEAD} uniform sampler2D tMap,tOld; uniform float uRate; out vec4 o;
void main(){ float s=0.,w=0.; for(int y=0;y<6;y++) for(int x=0;x<10;x++){ vec2 u=(vec2(x,y)+.5)/vec2(10,6); float l=dot(textureLod(tMap,u,0.).rgb,vec3(.2126,.7152,.0722)), k=exp(-dot((u-vec2(.5,.42))*vec2(1.6,2.4),(u-vec2(.5,.42))*vec2(1.6,2.4))); s+=log2(max(l,.002))*k; w+=k; }
  float n=s/w, p=texelFetch(tOld,ivec2(0),0).r; o=vec4(uRate>=1.||isnan(p)||isinf(p)?n:mix(p,n,uRate)); }`;

/** Everything together: occlusion, glow, exposure, look, grain below what the screen can show. */
export const FINAL = /* glsl */ `${HEAD} uniform sampler2D tMap,tAo,tGlow,tEye; uniform highp sampler2D tZ,tDepth; uniform vec2 uClip; uniform vec4 uSet; uniform vec3 uWb; uniform vec4 uEye; uniform float uSeed; uniform int uShow; uniform vec4 uMood; uniform vec4 uRay; uniform mat4 uMove; out vec4 o; ${DECODE} ${LOOK_GLSL}
// Mood over the finished picture: measured colours, blacks that are not black, cream in the light. Strong colours (shop signs) stay what they are.
// sky: 1 for the open sky by day, which keeps more of its blue and white clouds; so the light on the ground need not be bluer.
vec3 mood(vec3 c,float sky){
  float g=dot(c,vec3(.2126,.7152,.0722)), hi=max(c.r,max(c.g,c.b)), s=(hi-min(c.r,min(c.g,c.b)))/max(hi,1e-3), calm=1.-smoothstep(.5,.85,s);
  calm*=1.-.7*sky; c=mix(vec3(g),c,1.-.24*calm*(1.-.8*uSet.w));
  c*=mix(vec3(1.),mix(vec3(1.012,1.,.975),vec3(1.05,1.,.9),uMood.x),smoothstep(.08,.6,g)*(.35+.65*calm)*(1.-.6*sky));
  vec3 lift=mix(vec3(.0062,.0082,.0105),vec3(.0085,.0065,.0145),uMood.y); lift=mix(lift,vec3(.0022,.0036,.0098),uSet.w); return lift+c*(1.-lift)*(1.-.035*smoothstep(.5,1.,g));
}
// Very light streaks at speed, in the outer part of the picture only: the own car in the middle and the road ahead stay sharp
vec3 rush(vec3 c){
  vec2 r=(vUv-vec2(.5,.45))*vec2(1.,.8); float k=uMood.w*smoothstep(.16,.46,length(r)); if(k<.02) return c;
  float d=texelFetch(tDepth,ivec2(gl_FragCoord.xy),0).r, z=uClip.x*uClip.y/(uClip.y-d*(uClip.y-uClip.x)); k*=smoothstep(1.6,3.2,z);
  vec4 q=uMove*vec4((vUv*2.-1.)*uRay.xy*z,-z,1.); if(q.w<=0.) return c; vec2 v=(vUv-(q.xy/q.w*.5+.5))*k; float l=length(v); if(l<4e-4) return c; v*=min(1.,.008/l);
  vec3 s=c; for(int i=1;i<7;i++) s+=unpack(textureLod(tMap,vUv+v*(float(i)/6.-.5),0.).rgb); return s/7.;
}
float occ(){
  float d=texelFetch(tDepth,ivec2(gl_FragCoord.xy),0).r; if(d>=1.) return 1.; float z=uClip.x*uClip.y/(uClip.y-d*(uClip.y-uClip.x));
  ivec2 top=textureSize(tZ,0)-1; vec2 q=(gl_FragCoord.xy-.5)*.5; ivec2 b=ivec2(floor(q)); vec2 f=q-vec2(b); float s=0.,w=0.;
  for(int i=0;i<4;i++){ ivec2 e=ivec2(i&1,i>>1), t=clamp(b+e,ivec2(0),top); vec2 g=mix(1.-f,f,vec2(e)); float k=(g.x*g.y+.02)/(1e-3+abs(texelFetch(tZ,t,0).r-z)/z); s+=texelFetch(tAo,t,0).r*k; w+=k; } return s/w; }
void main(){
  if(uShow==3){ o=vec4(texelFetch(tMap,ivec2(gl_FragCoord.xy),0).rgb,1.); return; } // raw parts, for tuning the look outside the browser
  if(uShow==4){ vec3 g=texture(tGlow,vUv).rgb; g/=1.+g; o=vec4(mix(g*12.92,1.055*pow(max(g,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,g)),1.); return; }
  if(uShow==5){ o=vec4(vec3((texelFetch(tEye,ivec2(0),0).r+9.)/12.),1.); return; }
  vec3 c=unpack(texelFetch(tMap,ivec2(gl_FragCoord.xy),0).rgb); if(uMood.w>0.) c=rush(c); float a=1.;
  #ifdef WITH_AO
    a=occ(); a=mix(1.,a,uSet.x); float l=dot(c,vec3(.2126,.7152,.0722));
    // Occlusion takes away sky light, not sun or lamp light: bright surfaces keep most of theirs
    float k=mix(a,1.,smoothstep(uSet.z,uSet.z*3.2,l)*.62); vec3 t=clamp(c/(l+.25),0.,1.); c*=mix(vec3(k),vec3(k)/(k+(1.-k)*(1.-t*.45)),.5);
  #endif
  c=mix(c,texture(tGlow,vUv).rgb,uSet.y);
  float eye=exp2(clamp((uEye.x-texelFetch(tEye,ivec2(0),0).r)*uEye.w,uEye.y,uEye.z)); c*=eye;
  vec2 v=vUv-.5; c*=1.-dot(v,v)*.22;
  c=bigaLook(c,uWb,uSet.w); if(uMood.z>0.) c=mood(c,texelFetch(tDepth,ivec2(gl_FragCoord.xy),0).r>=1.?uMood.z-1.:0.);
  if(uShow==1) c=vec3(a*a); if(uShow==2) c=vec3(eye*.5);
  c=mix(c*12.92,1.055*pow(max(c,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,c));
  float g=fract(52.9829189*fract(dot(gl_FragCoord.xy+uSeed,vec2(.06711056,.00583715)))); o=vec4(c+(g-.5)/255.,1.);
}`;
