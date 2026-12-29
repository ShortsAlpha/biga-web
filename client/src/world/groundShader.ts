import { L } from './layers';
import { SLOTS, type Slot } from './materials';
import { SQUARE } from './places';

/** GLSL of the ground. Every material gives colour, slope, occlusion, roughness and height; colours are set by a target tone so that any texture set fits. */
const S = Object.fromEntries(SLOTS.map((n, i) => [n, i])) as Record<Slot, number>, N = SLOTS.length;
export const VERT_HEAD = /* glsl */ `attribute vec4 lay; attribute float run; flat varying float vLay; varying vec3 vUse; varying vec3 vWp; varying vec3 vWn; varying float vRun;`;
export const FRAG_HEAD = /* glsl */ `
#ifdef GROUND_LITE
#define FAR_MIX 60.
#define NEAR_SET false
#define FINE 16.
#else
#define FAR_MIX 220.
#define NEAR_SET gCd<85.
#define FINE 45.
#endif
flat varying float vLay; varying vec3 vUse; varying vec3 vWp; varying vec3 vWn; varying float vRun;
uniform highp sampler2DArray uCol; uniform highp sampler2DArray uNrm; uniform highp sampler2DArray uOrh; uniform float uIdx[${N}]; uniform float uM[${N}]; uniform vec3 uAvg[${N}];
uniform sampler2D uNoise; uniform sampler2D uSatLow; uniform sampler2D uSatHigh; uniform vec4 uLowBox; uniform vec4 uHighBox; uniform sampler2D uSquare; uniform float uHasHigh; uniform float uPhoto;
vec2 gUv,gDx,gDy; vec3 gPx,gPy; float gCd; vec3 gSlope; float gRough,gAo; int gFace;
struct Mat { vec3 c; vec2 n; float ao,r,h; };
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ return vec2(h21(p),h21(p+37.7)); }
float gFw; // metres per pixel
/** Noise from a picture (r: four octaves, g: one octave), 16 units a tile. m = metres per unit, for the right sharpness. */
vec4 nz(vec2 p,float m){ return textureLod(uNoise,p/16.,max(0.,log2(gFw*16./m))); }
float fbm(vec2 p,float m){ return nz(p,m).r; }
float vn(vec2 p,float m){ return nz(p,m).g; }
/** Material k at m metres per tile, toned to t. organic: two shifted copies mixed by noise, so that no repeat shows. */
Mat take(int k,float m,vec3 t,bool organic){
  vec2 u=gUv/m,dx=gDx/m,dy=gDy/m,sh=vec2(0.); float ix=uIdx[k],w=0.; Mat o; o.n=vec2(0.); o.ao=1.; o.r=.9; o.h=.5; vec2 sb=sh;
  if(organic&&gCd<FAR_MIX){ float s=nz(gUv/(m*1.7),m*1.7).g*8.,i=floor(s); sh=sin(vec2(3.1,7.3)*i); sb=sin(vec2(3.1,7.3)*(i+1.)); w=smoothstep(.25,.75,s-i); }
  vec3 c=textureGrad(uCol,vec3(u+sh,ix),dx,dy).rgb; bool close=NEAR_SET; if(close){ o.n=textureGrad(uNrm,vec3(u+sh,ix),dx,dy).xy*2.-1.; vec3 q=textureGrad(uOrh,vec3(u+sh,ix),dx,dy).rgb; o.ao=q.r; o.r=q.g; o.h=q.b; }
  if(w>0.){ c=mix(c,textureGrad(uCol,vec3(u+sb,ix),dx,dy).rgb,w); if(close){ o.n=mix(o.n,textureGrad(uNrm,vec3(u+sb,ix),dx,dy).xy*2.-1.,w); vec3 q=mix(vec3(o.ao,o.r,o.h),textureGrad(uOrh,vec3(u+sb,ix),dx,dy).rgb,w); o.ao=q.r; o.r=q.g; o.h=q.b; } }
  o.c=c/max(uAvg[k],vec3(.01))*t; return o; }
/** Mix by height: the higher grains of one stay visible in the other. */
Mat over(Mat a,Mat b,float t){ if(t<=0.) return a; if(t>=1.) return b; float x=a.h+1.-t,y=b.h+t,m=max(x,y)-.22; x=max(x-m,0.); y=max(y-m,0.); float w=y/(x+y); a.c=mix(a.c,b.c,w); a.n=mix(a.n,b.n,w); a.ao=mix(a.ao,b.ao,w); a.r=mix(a.r,b.r,w); a.h=mix(a.h,b.h,w); return a; }
vec3 satAt(vec2 p,float bias){ vec2 a=(p-uLowBox.xy)*uLowBox.zw; a=1.-abs(1.-mod(a,2.)); vec3 c=texture2D(uSatLow,a,bias).rgb; vec2 b=(p-uHighBox.xy)*uHighBox.zw; if(uHasHigh>.5&&b.x>.001&&b.y>.001&&b.x<.999&&b.y<.999){ vec4 hi=texture2D(uSatHigh,b,bias+1.); c=mix(c,hi.rgb/max(hi.a,.01),smoothstep(.5,1.,hi.a)); } return c; }
/** Joints of square slabs of size s, w wide; they fade with distance before they flicker. */
float joints(vec2 p,vec2 s,float w){ vec2 f=(.5-abs(fract(p/s)-.5))*s; float d=min(f.x,f.y); return (1.-smoothstep(w,w+gFw*1.8,d))*(1.-smoothstep(.03,.11,gFw)); }
float band(float v,float a,float b){ return smoothstep(a-gFw,a+gFw,v)*(1.-smoothstep(b-gFw,b+gFw,v)); }
/** Two colours of a chequerboard, mixed to their mean where a square is smaller than a pixel. */
float chequer(vec2 p,float s){ vec2 q=abs(fract(p/s*.5)-.5)-.25,e=clamp(q*s*2./max(gFw*1.4,.003),-1.,1.); return mix(.5+.5*e.x*e.y,.5,smoothstep(.25,.8,gFw/s)); }
/** Fallen leaves and small litter: returns colour and cover. */
vec4 litter(vec2 p,float dens){ vec4 o=vec4(0.); { vec2 g=p*6.,i=floor(g); vec2 r=h22(i); float a=h21(i+5.1); if(a<=dens){ vec2 q=g-i-.5-(r-.5)*.55; float an=r.x*6.28; q=mat2(cos(an),-sin(an),sin(an),cos(an))*q; float d=length(q*vec2(1.,2.1))-.2*(.7+r.y*.5); float w=1.-smoothstep(0.,gCd*.006+.03,d); vec3 c=r.y<.5?vec3(.25,.15,.05):r.y<.75?vec3(.34,.25,.07):r.y<.988?vec3(.13,.1,.05):vec3(.55,.54,.5); o=vec4(c*(.75+.5*r.x)*(1.-.4*smoothstep(-.1,0.,-abs(q.y))),w); } } return o; }
/** Thin branching cracks: distance to the borders of warped cells. */
float cracks(vec2 p){ p+=nz(p*1.7,1.5).gb*.7; vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 d=g+h22(i+g)-f; float l=dot(d,d); if(l<a){ b=a; a=l; } else if(l<b) b=l; } return sqrt(b)-sqrt(a); }
`;

const v3 = (h: number) => { const l = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return `vec3(${[16, 8, 0].map((s) => l(((h >> s) & 255) / 255).toFixed(4)).join(',')})`; };
/** The coarse world beyond the detailed tiles shows the satellite picture only. */
export const FRAG_FAR = 'gFace=0; gSlope=vec3(0.); gRough=.95; gAo=1.; diffuseColor.rgb=satAt(vWp.xz,0.)*1.12;';
/** First each surface says which up to three materials it mixes, then they are read once for all surfaces: that keeps the program small enough to compile quickly. */
export const FRAG = /* glsl */ `
{ int Lr=int(vLay+.5); gCd=length(vViewPosition); vec3 N0=normalize(cross(dFdx(vWp),dFdy(vWp))); bool flatUp=abs(N0.y)>.5; gFace=flatUp?0:abs(N0.x)>abs(N0.z)?1:2; gUv=flatUp?vWp.xz:(gFace==1?vWp.zy:vWp.xy); // the plane of the triangle, not the rounded normal
  vec2 P=vWp.xz; vec2 pX=dFdx(P),pY=dFdy(P); float sideM=Lr==${L.sidewalk}?vUse.x/32.:vUse.x/16.-8.,dt=pX.x*pY.y-pX.y*pY.x; dt=abs(dt)<1e-12?1e-12:dt; vec2 dR=vec2(dFdx(vRun),dFdy(vRun)),dS=vec2(dFdx(sideM),dFdy(sideM));
  vec2 gR=vec2(pY.y*dR.x-pX.y*dR.y,-pY.x*dR.x+pX.x*dR.y)/dt,gS=vec2(pY.y*dS.x-pX.y*dS.y,-pY.x*dS.x+pX.x*dS.y)/dt; float gr=length(gR); // the street's own coordinates are true only where they grow by one metre per metre, at right angles
  bool along=abs(gr-1.)<.09&&abs(length(gS)-1.)<.12&&abs(dot(gR,gS))<.12;
  if(along){ if(Lr==${L.sidewalk}) gUv=vec2(vRun,vUse.x/32.); else if(Lr==${L.paving}&&vUse.y>8.&&abs(vUse.x/16.-8.)<vUse.y/16.) gUv=vec2(vRun,vUse.x/16.-8.); } bool kr=vRun!=0.&&length(dR)<1.15*max(length(vec4(dFdx(vWp),length(dFdy(vWp)))),1e-5); if(Lr==${L.kerb}&&kr) gUv=vec2(vRun,flatUp?(P.x+P.y)*.7:vWp.y); // slabs and blocks lie along the street
  gDx=dFdx(gUv); gDy=dFdy(gUv); if(max(length(gDx),length(gDy))>length(vec4(dFdx(vWp.xz),dFdy(vWp.xz)))*2.+.02){ gDx=vec2(length(dFdx(vWp)),0.); gDy=vec2(0.,length(dFdy(vWp))); } float near1=1.-smoothstep(40.,85.,gCd),fw=length(gDx)+length(gDy); gFw=fw*.6;
  float big=fbm(P/31.,31.),mid=fbm(P/7.3+4.,7.3),macro=big*.6+mid*.4,spot=fbm(P/2.3+17.,2.3);
  float even=along?1.:0.,wdk=fwidth(vUse.x/32.)+.008; gPx=dFdx(vWp); gPy=dFdy(vWp); // every derivative is taken here: inside branches it would force both sides to run
  int kA=${S.beton},kB=0,kC=0; vec3 tA=mix(${v3(0x97938a)},${v3(0xaca69a)},macro),tB=vec3(.3),tC=vec3(.3); bool oA=true,oB=true,oC=true; float wB=0.,wC=0.,mA=1.,away=0.; vec3 sfar=vec3(0.);
  float leaves=0.,crack=0.,crackScale=.42,weeds=0.,hw=0.,lat=0.,ed=9.,dk=0.,dout=0.,wd=0.,rim=0.; vec2 q=vec2(vRun,0.); bool street=false; float kd=0.;
  if(Lr==${L.terrain}){
    sfar=satAt(P,0.); float urb=vUse.y/255.; away=vUse.x>200.?1.:smoothstep(mix(45.,160.,urb),mix(210.,480.,urb),gCd);
    vec3 sb=satAt(P,3.5); float g1=smoothstep(.02,.22,(sb.g-max(sb.r,sb.b))/(sb.g+.015)),g2=smoothstep(-.02,.16,(sfar.g-max(sfar.r,sfar.b))/(sfar.g+.015)),grn=mix(g1,g2,.5); bool lawn=vUse.x>50.&&vUse.x<200.; if(lawn) grn=max(grn,.93); float steep=1.-smoothstep(.9,.965,normalize(vWn).y); grn=max(grn,steep*.72);
    float ls=clamp(lum(sb),.03,.42); vec3 hue=sb/max(lum(sb),.02); grn=clamp(grn+(mid-.5)*.5*(1.-abs(grn*2.-1.)),0.,1.); bool dry=!lawn&&big*.5+mid*.5>.55;
    vec3 gt=lawn?mix(${v3(0x57722f)},${v3(0x6d7c3a)},mid):mix(${v3(0x5f7436)},${v3(0x938c52)},smoothstep(.42,.68,big*.5+mid*.5));
    kA=${S.toprak}; tA=mix(${v3(0x75674f)},${v3(0x887a63)},mid)*mix(vec3(1.),hue,.25)*(.66+ls); kB=dry?${S.kuru_ot}:${S.cim}; tB=gt*mix(vec3(1.),hue,.25)*(.72+ls*1.5); wB=grn;
    if(grn<.45){ float hay=smoothstep(.38,.6,mid)*.62; if(hay>grn){ kB=${S.kuru_ot}; tB=mix(${v3(0x8c8455)},${v3(0x9c9064)},big)*(.7+ls); wB=hay; } } // bare plots carry dry grass
    if(urb>.02&&steep<.99){ float pk=fbm(P/23.+40.,23.); bool core=vUse.z>128.; if(core?pk>.62:pk>.5){ kC=core?${S.beton}:${S.parke_duz}; oC=core; } else if(!core&&pk<.41) kC=${S.asfalt}; else { kC=core?${S.parke}:${S.beton}; oC=!core; }
      tC=kC==${S.asfalt}?${v3(0x6d6c69)}:kC==${S.beton}?mix(${v3(0x8f8b83)},${v3(0xa39d92)},mid):mix(${v3(0x827f79)},${v3(0x9a948b)},mid); wC=core?smoothstep(.12,.4,urb+(mid-.5)*.2)*(1.-grn*.6*(1.-smoothstep(.3,.5,urb))):smoothstep(.2,.62,urb+(mid-.5)*.4)*(1.-grn*.95); /* tree crowns in the satellite picture are no lawn */ crack=wC*smoothstep(.45,.65,mid)*(oC?1.:0.); weeds=wC*smoothstep(.55,.75,mid); wC*=1.-steep; }
    leaves=.05+.12*grn*smoothstep(.5,.7,mid);
  } else if(Lr==${L.asphalt}||Lr==${L.parking}||Lr==${L.shoulder}){
    bool st=Lr==${L.asphalt}; kA=${S.asfalt}; kB=${S.asfalt_catlak}; tA=st?mix(${v3(0x676764)},${v3(0x7a7873)},macro):mix(${v3(0x77756f)},${v3(0x8c887f)},macro); tB=tA*.95; wB=smoothstep(.52,.7,mid)*near1; hw=vUse.y/16.; lat=vUse.x/16.-8.; street=st&&along&&hw>.5&&abs(lat)<hw+.05; crack=smoothstep(.5,.68,mid); crackScale=.33; if(vUse.z>40.&&vUse.z<60.){ crack*=.3; wB*=.4; tA*=vec3(1.2,1.18,1.14); } if(st&&vUse.z>100.&&vUse.z<140.){ crack*=.2; wB*=.25; tA=mix(${v3(0x8d8b87)},${v3(0xa3a19b)},macro); }  leaves=.03+.1*smoothstep(.6,.75,mid);
    if(street&&gCd<120.){ q.y=lat; ed=hw-abs(lat); vec2 cell=vec2(floor(q.x/13.),floor(vWp.x/400.)); float h1=h21(cell),h2=h21(cell+7.3),h3=h21(cell+3.1); vec2 e=abs(q-vec2((cell.x+.3+h1*.4)*13.,(h2-.5)*hw*1.3)+(vn(q*5.,.2)-.5)*.06)-vec2(.5+h3*1.7,.35+h1*.8); float pd=max(e.x,e.y),w=.012+fw*.7,fade=1.-smoothstep(70.,120.,gCd);
      float sc=floor(q.x/41.),s1=h21(vec2(sc,5.7)),sd=s1>.45?abs(lat-(s1-.72)*hw*2.2+(vn(q*3.,.33)-.5)*.05)-.34:9.; if(h2<=.6) pd=9.; kC=${S.asfalt_yama}; tC=sd<pd?tA*.74:h3>.5?${v3(0x4c4c4b)}:${v3(0x86847f)}; pd=min(pd,sd); wC=(1.-smoothstep(-w,w,pd))*fade; rim=(1.-smoothstep(.015,.045+w,abs(pd)))*.33*fade; }
  } else if(Lr==${L.paving}){ kA=${S.parke}; oA=false; mA=.8; tA=mix(${v3(0x7d7b77)},${v3(0x98938b)},macro); hw=vUse.y/16.; lat=vUse.x/16.-8.; street=along&&hw>.5&&abs(lat)<hw+.05; if(street) ed=hw-abs(lat); if(street&&vUse.z>50.&&vUse.z<150.){ kB=${S.plaka_kirmizi}; oB=false; tB=mix(${v3(0x93584a)},${v3(0xa56a57)},mid); float hb=vUse.z>120.?.16:.34; if(vUse.z>120.) tB=mix(${v3(0x92796f)},${v3(0x9f877c)},mid); wB=1.-smoothstep(hb,hb+fw,vUse.z>140.?abs(abs(lat)-hw*.58):abs(lat)); } else if(vUse.z>150.&&vUse.z<200.){ kA=${S.moloz}; tA=mix(${v3(0x9b978f)},${v3(0xb3ada2)},macro); mA=.6;  if(vUse.z>180.){ tA=mix(${v3(0x434448)},${v3(0x5b5c60)},macro)*(1.-(street?.18*exp(-pow(abs(abs(lat)-.8),2.)*7.):0.)); if(street) tA*=mix(.6,1.,smoothstep(.2,.3+fw,ed)); } } /* squares are the same layer but no street: straight blocks, and a flush stone border where cars drive across */
    if(vUse.z>205.&&vUse.z<240.){ float tw=exp(-pow(abs(abs(lat)-.78),2.)*9.); tA=mix(${v3(0x4e4f52)},${v3(0x66676a)},macro)*(.92+.16*mid)*(street&&vUse.z<238.3?1.-.2*tw:1.)*(1.+.5*(1.-smoothstep(222.5,225.,vUse.z))); if(street&&vUse.z<238.3) tA*=mix(.5,1.,smoothstep(.2,.3+fw,ed)); } /* worn blocks: darker in the wheel tracks and in the gutter line along both kerbs */
    if(street&&vUse.z>205.&&vUse.z<240.){ float pr=vUse.z>220.?8.:4.4,sl=vUse.z>220.?.95:.7,hf=vUse.z>220.?.36:.44,z=mix(vRun,floor(vRun/.2)*.2,1.-smoothstep(12.,30.,gCd))-(hw-abs(lat))*sl,bd=abs(fract(z/pr)-.5)*pr; tA=mix(tA,mix(${v3(0x9d9a92)},${v3(0xb4b0a6)},mid),(1.-smoothstep(hf-fw,hf+fw,bd))*even*smoothstep(.28,.42,hw-abs(lat))*(1.-smoothstep(230.,234.,vUse.z))); } /* pale arrows along the lane (carsi.ts) */
    if((hw<.5||abs(lat)>hw+.02)&&!(vUse.z>180.&&vUse.z<200.)&&!(vUse.z>205.&&vUse.z<240.)){ kA=${S.parke_duz}; mA=1.; tA=mix(${v3(0x98928a)},${v3(0xaea79b)},macro); float bd=abs(lat)-hw; if(along&&hw>.5&&abs(lat)<7.6){ kC=${S.bordur}; oC=false; tC=${v3(0xb5b0a6)}; wC=1.-smoothstep(.26,.27+fw,bd); } }
    leaves=.02; weeds=smoothstep(.55,.72,mid)*.5; }
  else if(Lr==${L.sidewalk}){ dk=vUse.x/32.; dout=vUse.y/32.; wd=dk+dout; ed=min(dk,dout)+.25; kA=${S.plaka_gri}; oA=false; tA=mix(${v3(0x8d8a84)},${v3(0xa19c93)},macro); if(vUse.z>50.&&vUse.z<150.){ kA=${S.parke_duz}; tA=mix(${v3(0x938b81)},${v3(0xa59d92)},macro); kB=${S.parke_duz}; oB=false; tB=mix(${v3(0x8a6a60)},${v3(0x9a7a6e)},mid); wB=wd>.6?(1.-smoothstep(.24,.24+wdk,abs(dk-.55))):0.; } leaves=.02+.2*(wd>.4?1.-smoothstep(.0,.35,min(dk,dout)):0.)*smoothstep(.4,.7,mid);
    if(vUse.z>150.&&vUse.z<170.&&wd>.6){ float w=wdk,h=h21(floor(vec2(vRun,dk)/.4)); tA=mix(tA,${v3(0x5d5c5b)},step(.93,h)*(1.-smoothstep(30.,70.,gCd))); kB=${S.plaka_gri}; oB=false; tB=mix(${v3(0xa07f72)},${v3(0xb29384)},macro)*(.93+.14*h); wB=smoothstep(min(.95,wd*.55)-w,min(.95,wd*.55)+w,dk); if(wd>1.1){ kC=${S.plaka_sari}; oC=false; tC=mix(${v3(0xab8d4c)},${v3(0xbf9f5a)},mid)*(1.-.25*smoothstep(.55,.8,spot)); wC=1.-smoothstep(.17,.17+w,abs(dk-min(.78,wd*.45))); } } /* Park Sokak: grey slabs, yellow strip, pinkish slabs */
    else if(vUse.z>172.&&vUse.z<196.&&wd>.5){ /* shopping streets: a dark band of slabs every 4,6 m, a yellow strip, brick slabs along the houses; above 190 (Tekel Meydanı) pale slabs without the yellow strip */
      float w=wdk,yl=min(1.15,wd*.46),pk=min(.62,wd*.26),far=1.-smoothstep(60.,150.,gCd),r=vRun,u=mod(r,4.6),h=h21(floor(vec2(r,dk)/.45)); tA=vUse.z>190.?mix(${v3(0xaaa69b)},${v3(0xc0bcb0)},macro)*(.93+.1*h):mix(${v3(0x777774)},${v3(0x8f8d88)},macro)*(.94+.1*h);
      float bd=max(smoothstep(.0,w,u)*(1.-smoothstep(.55,.55+w,u)),(dk<yl&&vUse.z<190.?1.:0.)*smoothstep(2.4,2.4+w,u)*(1.-smoothstep(3.3,3.3+w,u))*step(.45,h21(vec2(floor(r/4.6),7.)))); kB=${S.plaka_koyu}; oB=false; tB=mix(${v3(0x424346)},${v3(0x515255)},mid); wB=bd*far*step(pk,dout)*even;
      kC=${S.plaka_kirmizi}; oC=false; tC=mix(${v3(0xa0604a)},${v3(0xb37560)},mid)*(.94+.12*h); wC=1.-smoothstep(pk-w,pk+w,dout); float yy=vUse.z>190.?0.:1.-smoothstep(.19,.19+w,abs(dk-yl)); if(yy>wC){ kC=${S.plaka_sari}; tC=mix(${v3(0xa98a46)},${v3(0xbd9d55)},mid)*(1.-.28*smoothstep(.55,.8,spot)); wC=yy; } }
    else if(vUse.z>208.&&vUse.z<222.&&wd>.5){ /* Bayram: dark slabs, a cream band across every 4,6 m */
      float w=wdk,u=mod(vRun+1.,4.6),h=h21(floor(vec2(vRun,dk)/.45)); tA=mix(${v3(0x66676a)},${v3(0x7b7b7c)},macro)*(.92+.14*h); kB=${S.plaka_gri}; oB=false; tB=mix(${v3(0xc0bbab)},${v3(0xd2cdbd)},mid); wB=smoothstep(.0,w,u)*(1.-smoothstep(.75,.75+w,u))*(1.-smoothstep(80.,190.,gCd)*.6)*even; }
    else if(vUse.z>228.&&vUse.z<241.&&wd>.5){ /* Muammer Aksoy, river side: pale pink and grey fields, slanting dark bands, a double yellow strip */
      float w=wdk,r=vRun+dk*.5,u=mod(r,8.),h=h21(floor(vec2(vRun,dk)/.45)); tA=(u<4.5&&even>.5?mix(${v3(0x8f8d8a)},${v3(0xa5a29d)},macro):mix(${v3(0x9d8784)},${v3(0xb09a95)},macro))*(.95+.09*h); kB=${S.plaka_koyu}; oB=false; tB=mix(${v3(0x595d64)},${v3(0x696d73)},mid); wB=smoothstep(.0,w,u)*(1.-smoothstep(1.,1.+w,u))*even; kC=${S.plaka_sari}; oC=false; tC=mix(${v3(0xa98a46)},${v3(0xbd9d55)},mid)*(1.-.2*smoothstep(.55,.8,spot)); wC=1.-smoothstep(.3,.3+w,abs(dk-1.05)); }
    else if(vUse.z>241.&&vUse.z<252.&&wd>.5){ /* and the shops' side: pinkish blocks; above 249 (Okul Sokak) without the yellow strip */
      float w=wdk; kA=${S.parke_duz}; tA=mix(${v3(0x98756a)},${v3(0xab897d)},macro); kB=${S.plaka_gri}; oB=false; tB=mix(${v3(0x95928c)},${v3(0xa8a59e)},macro); wB=1.-smoothstep(.75-w,.75+w,dk); kC=${S.plaka_sari}; oC=false; tC=mix(${v3(0xa98a46)},${v3(0xbd9d55)},mid); wC=vUse.z>249.?0.:1.-smoothstep(.19,.19+w,abs(dk-1.)); }
    else if(vUse.z>128.&&wd>.6){ float w=wdk; kB=${S.plaka_koyu}; oB=false; tB=tA*(vUse.z<230.?.36:.6); wB=even*smoothstep(.48,.52,abs(fract(vRun/5.6)-.5)*2.)*(1.-smoothstep(90.,200.,gCd)*.5); float tt=wd>1.25?(1.-smoothstep(min(.2,wd*.09),min(.2,wd*.09)+w,abs(dk-wd*.52)))*even:0.; if(tt>.5){ kC=${S.plaka_sari}; oC=false; tC=mix(${v3(0xb98f1e)},${v3(0xd0a62e)},mid)*(1.-.3*smoothstep(.55,.8,spot)); wC=1.; } else if(wd>1.15){ kC=${S.plaka_kirmizi}; oC=false; tC=mix(${v3(0x9a5a48)},${v3(0xab6c58)},mid); wC=1.-smoothstep(min(.5,wd*.22)-w,min(.5,wd*.22)+w,dout); } } }
  else if(Lr==${L.kerb}){ kA=${S.bordur}; tA=mix(${v3(0x918e88)},${v3(0xa8a49b)},mid); }
  else if(Lr==${L.gutter}){ mA=.6; tA=mix(${v3(0x7c7a75)},${v3(0x908c84)},mid); tA=mix(tA,${v3(0x4f493f)},smoothstep(.4,.75,mid)*.45); leaves=.06+.4*smoothstep(.45,.7,mid); }
  else if(Lr==${L.dirt}){ kA=${S.toprak}; tA=mix(${v3(0x8f7d62)},${v3(0xa39378)},macro); kB=${S.cakil}; tB=${v3(0x979080)}; wB=smoothstep(.4,.66,mid)*near1; if(vUse.x>100.){ tA*=.92; tB*=.95; wB=max(wB,.55*near1); } else { sfar=satAt(P,0.); away=smoothstep(80.,300.,gCd)*.5; } }
  else if(Lr==${L.stone}&&vUse.y>180.){ kA=${S.beton}; mA=.8; tA=mix(${v3(0xb49d80)},${v3(0xc7b297)},macro); if(vUse.y<220.) tA*=.5; }
  else if(Lr==${L.stone}){ kA=${S.moloz}; oA=false; tA=mix(${v3(0x8a8175)},${v3(0xa3988a)},macro); }
  else if(Lr==${L.paint}){ if(vUse.x>60.&&vUse.x<210.){ kA=${S.parke}; oA=false; tA=${v3(0x5b5a58)}; } else { kA=${S.asfalt}; tA=mix(${v3(0x676764)},${v3(0x7a7873)},macro); } }
  else if(Lr==${L.path}){ kA=${S.parke_duz}; oA=false; tA=mix(${v3(0x9b9082)},${v3(0xaea290)},macro); leaves=.08; }
  else if(Lr==${L.square}) tA=texture2D(uSquare,(P-vec2(${SQUARE.x.toFixed(1)},${SQUARE.z.toFixed(1)}))/vec2(${SQUARE.w.toFixed(1)},${SQUARE.h.toFixed(1)})).rgb*(.86+macro*.24);
  else if(Lr==${L.grass}){ kA=${S.cim}; tA=mix(mix(${v3(0x4b6829)},${v3(0x70823a)},smoothstep(.32,.68,mid*.7+macro*.3)),${v3(0x8c8b49)},smoothstep(.48,.72,big)*.5); kB=${S.kuru_ot}; tB=mix(${v3(0x8b8750)},${v3(0xa59c68)},macro); wB=smoothstep(.54,.72,mid*.62+big*.38)*.62; kC=${S.toprak}; tC=${v3(0x87765c)}; wC=smoothstep(.62,.76,spot*.55+mid*.45)*.6*near1; leaves=.1; } // lawn in summer: paler and dry patches, a few bare spots
  else if(Lr==${L.rubber}&&vUse.x>19.5){ /* floors of the walk along the road to Çan and of Doğankent, tones in dogankent.ts */
    if(vUse.x>39.5){ float ac=floor(vUse.x+.5); bool ap=ac>45.5&&ac<51.5; oA=!ap; mA=ap?.8:.35; /* Adapark: rubber of the playgrounds, slabs of the plazas, paths, courts, mown lawn (adapark.ts) */
      if(ap) kA=${S.parke_duz}; else kA=${S.asfalt};
      tA=ac<40.5?${v3(0x567f8f)}:ac<41.5?${v3(0xb27a5e)}:ac<42.5?${v3(0x8ba393)}:ac<43.5?${v3(0xcdb78f)}:ac<44.5?${v3(0x8f5145)}:ac<45.5?${v3(0x2d3654)}:ac<46.5?${v3(0xc48e84)}:ac<47.5?${v3(0xd3cdbf)}:ac<48.5?${v3(0xa09a8f)}:ac<49.5?${v3(0x6f6d69)}:ac<50.5?${v3(0xc4c0b6)}:ac<51.5?${v3(0x8f7f70)}:ac<52.5?${v3(0x4c3f70)}:ac<53.5?${v3(0xd2a63e)}:ac<54.5?${v3(0x68829a)}:${v3(0x8a968a)}; tA*=.93+.14*mid; leaves=.02;
      if(ac>55.5){ kA=${S.cim}; oA=true; mA=.5; tA=mix(${v3(0x4d6b2b)},${v3(0x6c8438)},macro*.7+mid*.3); kB=${S.kuru_ot}; tB=mix(${v3(0x7f8a45)},${v3(0x8f8a52)},mid); wB=smoothstep(.62,.8,big*.5+mid*.5)*.35; if(ac>56.5){ tA=mix(${v3(0x4c6f33)},${v3(0x587c3a)},mid)*(ac>57.5?.84:1.); wB=0.; } } }
    else if(vUse.x>34.5){ kA=${S.toprak}; tA=mix(${v3(0x6d523c)},${v3(0x86684d)},macro*.6+mid*.4); kB=${S.kuru_ot}; tB=mix(${v3(0x847048)},${v3(0x958156)},mid); wB=smoothstep(.5,.72,mid*.5+big*.5)*.5; leaves=.2; } /* under old pines: needles, brown earth, a little dry grass (sehitlik.ts) */
    else if(vUse.x<20.5){ kA=${S.asfalt}; mA=.7; tA=mix(${v3(0x4a4a4b)},${v3(0x595957)},macro); leaves=.1; }
    else if(vUse.x<21.5){ kA=${S.parke}; oA=false; mA=.8; tA=mix(${v3(0x85827c)},${v3(0x9b968d)},macro); leaves=.05; }
    else if(vUse.x<22.5){ kA=${S.parke_duz}; oA=false; float col=step(1286.6+(P.y+1416.)*-.03,P.x); tA=mix(${v3(0xaaa49b)},${v3(0x96665c)},mod(floor(P.y/2.62)+col,2.)); }
    else if(vUse.x<23.5){ kA=${S.parke_duz}; oA=false; tA=mix(${v3(0xa27468)},${v3(0xb18a7d)},mid); leaves=.08; }
    else if(vUse.x>33.5){ kA=${S.parke}; oA=false; mA=.8; tA=mix(${v3(0x6f6c67)},${v3(0x827e78)},macro)*(.93+.14*mid); float ya=abs(P.x-39.4+(P.y+1.)*.02),yx=mod(ya,3.1)-1.55,yf=(P.y+.75*sqrt(max(0.,1.-yx*yx/2.2)))/.82,yl=abs(fract(yf)-.5)*.82; tA=mix(tA,mix(${v3(0xa7a39a)},${v3(0xb9b5ab)},mid),(1.-smoothstep(.03,.05+fw,yl))*step(.14,ya)*.75); tA*=1.-.3*(1.-smoothstep(.11,.14+fw,ya)); leaves=.05; } /* yard of the coffee house: small setts, thin light arcs like scales, a darker strip down the middle */
    else if(vUse.x>31.5){ kA=${S.parke}; oA=false; mA=.8; tA=mix(mix(${v3(0x5b5a58)},${v3(0x6a6966)},mid),mix(${v3(0xa09b92)},${v3(0xb0aba1)},mid),step(.5,fract(vRun/1.1))); }
    else if(vUse.x>30.5){ kA=${S.plaka_gri}; oA=false; vec2 tq=floor(P/.8); float th=h21(tq); tA=th<.3?mix(${v3(0x7a4a46)},${v3(0x8a5751)},mid):th<.45?mix(${v3(0x6f6c69)},${v3(0x7d7a76)},mid):mix(${v3(0x9c9891)},${v3(0xaeaaa2)},mid); }
    else if(vUse.x>29.5){ kA=${S.beton}; tA=mix(${v3(0xa9a69e)},${v3(0xbdbab1)},macro); kB=${S.toprak}; tB=${v3(0x9b8d76)}; wB=smoothstep(.62,.8,spot*.5+mid*.5)*.45*near1; }
    else if(vUse.x>28.5){ kA=${S.plaka_sari}; oA=false; tA=mix(${v3(0xb98f1e)},${v3(0xd0a62e)},mid); }
    else if(vUse.x>27.5){ kA=${S.parke_duz}; oA=false; float zd=vUse.y/32.,zu=fract(vRun/1.62)*1.62,za=abs(zd-.98-.7*abs(fract(vRun/3.24)*2.-1.)); vec3 dg=mix(${v3(0x585757)},${v3(0x686665)},mid),wh=mix(${v3(0xc9c6be)},${v3(0xd7d4cb)},mid),br=mix(${v3(0x7b6258)},${v3(0x8a7064)},mid); tA=abs(zd-.32)<.13?wh:za<.18&&zd>.45?mix(${v3(0xc09a4a)},${v3(0xcfab5c)},mid):zu<.44?wh:mod(floor(vRun/1.62),2.)<1.?br:dg; leaves=.04; }
    else if(vUse.x>26.5){ kA=${S.parke_duz}; oA=false; mA=.7; tA=mix(${v3(0xa9a08c)},${v3(0xbab19c)},macro); leaves=.03; }
    else if(vUse.x>25.5){ kA=${S.kuru_ot}; tA=mix(${v3(0xa2935f)},${v3(0xb9a877)},macro); kB=${S.cim}; tB=mix(${v3(0x66753a)},${v3(0x7f8748)},mid); wB=smoothstep(.5,.72,mid*.6+big*.4)*.7; kC=${S.toprak}; tC=${v3(0x9c8662)}; wC=smoothstep(.62,.78,spot*.5+mid*.5)*.7*near1; }
    else if(vUse.x>24.5){ kA=${S.parke}; oA=false; mA=.8; tA=mix(${v3(0x4d4d50)},${v3(0x5e5e60)},macro); }
    else { kA=${S.toprak}; tA=mix(${v3(0xa08c6c)},${v3(0xb5a283)},macro); kB=${S.cakil}; tB=${v3(0xa39a86)}; wB=smoothstep(.45,.7,mid)*near1; } }
  else if(Lr==${L.rubber}&&vUse.x>4.5){ float c=floor(vUse.x+.5); if(c<6.5||c>8.5&&c<9.5) gLamp=2.4; /* floodlights */ vec2 st=P-vec2(1112.8,-449.8); float sv=dot(st,vec2(-.5015,.8652)); /* stadium: track, turf, concrete, earth, lawn, sand, court (stadyum.ts) */
    if(c<5.5){ kA=${S.asfalt}; mA=.35; tA=mix(${v3(0x9a4a40)},${v3(0xb0604f)},smoothstep(.3,.7,macro*.6+mid*.4)); tA=mix(tA,${v3(0x8a5a4c)},smoothstep(.62,.8,big)*.4); }
    else if(c<6.5){ kA=${S.cim}; mA=.45; tA=mix(${v3(0x445427)},${v3(0x495b2a)},smoothstep(.46,.54,abs(fract(sv/10.4+.02)-.5)*2.))*(.84+.32*macro); }
    else if(c<7.5){ kA=${S.beton}; tA=mix(${v3(0xa9a59b)},${v3(0xc2beb3)},macro); tA=mix(tA,${v3(0x8d8778)},smoothstep(.6,.78,big)*.45); weeds=smoothstep(.62,.74,mid)*.3; crack=max(crack,.4); }
    else if(c<8.5||c>9.5&&c<10.5){ kA=${S.toprak}; tA=c>9.?${v3(0xc4ac7e)}:mix(${v3(0x9a8664)},${v3(0xb3a07c)},macro); if(c<9.){ kB=${S.kuru_ot}; tB=mix(${v3(0x8b8750)},${v3(0xa59c68)},macro); wB=smoothstep(.52,.68,mid*.55+big*.45)*.7; } }
    else if(c<9.5){ kA=${S.cim}; tA=mix(${v3(0x4a5f2e)},${v3(0x66733a)},macro); kB=${S.kuru_ot}; tB=mix(${v3(0x857c4e)},${v3(0x94805e)},mid); wB=smoothstep(.5,.72,big*.5+mid*.5)*.5; }
    else { kA=${S.asfalt}; mA=.4; tA=mix(${v3(0x4b6a74)},${v3(0x567a80)},macro); } }
  else if(Lr==${L.rubber}){ if(vUse.x>1.5&&vUse.x<3.5){ kA=${S.parke_duz}; oA=false; tA=vUse.x<2.5?${v3(0xc9c1b2)}:${v3(0xb79a8c)}; } else { kA=${S.asfalt}; mA=.4; } tA=vUse.x>3.5?${v3(0xcaa53a)}:vUse.x>1.5?tA:vUse.x>.5?${v3(0xa4553f)}:mix(${v3(0x3d679b)},${v3(0xcbb25a)},smoothstep(.5,.53,fbm(P/5.1,5.1))); }
  else if(Lr==${L.apron}){ tA=mix(${v3(0x86837b)},${v3(0x9e998e)},big); kB=${S.dere_beton}; tB=mix(${v3(0x5c5f45)},${v3(0x74745a)},mid); wB=clamp(vUse.x/255.*(.5+smoothstep(.45,.62,mid)),0.,1.); leaves=.1*smoothstep(.45,.62,mid); }
  else if(Lr==${L.meydan}){ kd=floor(vUse.x/10.+.5); vec2 b=P-vec2(10.4,56.),bf=vec2(dot(b,vec2(.985,.172)),dot(b,vec2(-.172,.985))),r=P-vec2(-13.7,46.8),rf=vec2(dot(r,vec2(.9958,.0911)),dot(r,vec2(-.0911,.9958))); leaves=.012; /* floors around Kapalı Çarşı: bf along its walls, rf along Kıbrıs Şehitleri */
    if(kd<1.5){ vec2 t=floor(bf/.8); tA=mix(${v3(0xb1aea7)},${v3(0xcac7bf)},.25+.5*h21(t)*(1.-smoothstep(.2,.6,gFw))+.35*macro); dk=joints(bf,vec2(.8),.005); }
    else if(kd<2.5){ float k=62.3+(P.y-95.)*.004*step(P.y,95.)-P.x,v=(P.y-60.)/2.4,u=fract(v)*2.4,i=mod(floor(v),2.); vec3 c=mix(${v3(0x4c535d)},${v3(0x6f5654)},i)*(.86+.28*macro); vec3 w=mix(${v3(0xa9a599)},${v3(0xc2beb2)},mid)*(.9+.2*vn(P*9.,.11)); tA=mix(c,w,max(band(u,.0,.62),1.-smoothstep(.72-gFw,.72+gFw,k))); float y=band(k,1.75,2.15); tA=mix(tA,mix(${v3(0xa8843c)},${v3(0xc09a52)},mid)*(1.-.2*smoothstep(.3,.45,abs(fract(k/.1)-.5))*near1),y); dk=joints(vec2(k,u+.18),vec2(.4),.004); }
    else if(kd<3.5||(kd>3.5&&kd<4.5)){ bool red=kd>3.5; float s=red?.6:.5; tA=mix(red?${v3(0x7d4743)}:${v3(0x6f6e6d)},red?${v3(0xb7b2a5)}:${v3(0xb4b1aa)},chequer(bf,s))*(.88+.24*macro); dk=joints(bf,vec2(s),.004); }
    else if(kd<5.5||(kd>8.5&&kd<9.5)){ kA=${S.parke}; oA=false; mA=.8; vec2 q2=kd<5.5?rf:vec2(bf.y,bf.x+4.2); float w=kd<5.5?4.5:3.,l=floor(q2.y/.2)*.2,z=q2.x+abs(fract(l/w)-.5)*w*(kd<5.5?.75:.9),bd=abs(fract(z/(kd<5.5?7.5:5.))-.5)*(kd<5.5?7.5:5.); tA=mix(${v3(0x525356)},${v3(0x6b6c6f)},macro); tA=mix(tA,mix(${v3(0xa7a298)},${v3(0xb5b0a4)},mid),1.-smoothstep(.55-gFw,.55+gFw,bd)); if(kd<5.5) tA=mix(tA,${v3(0xc8a02c)},band(rf.y,1.84,1.97)*band(rf.x,41.,69.)*(.55+.45*smoothstep(.35,.5,spot))); weeds=smoothstep(.6,.72,mid)*.3; leaves=.03; }
    else if(kd<6.5){ vec2 g=vec2(bf.x,bf.y+.4*mod(floor(bf.x/.4),2.)); tA=mix(${v3(0xb79d78)},${v3(0xd2b990)},.3*macro+.7*h21(floor(g/vec2(.4,.8)))*(1.-smoothstep(.15,.5,gFw))+.1*spot); dk=joints(g,vec2(.4,.8),.003); }
    else if(kd<7.5||kd>9.5){ float n=h21(floor(rf/.8)),ns=kd>9.5?1.:0.; /* grey slabs, some dark, some pale; the north side pink with a pale guide strip */ vec3 w=mix(mix(${v3(0x8a8782)},${v3(0xa19d95)},macro),mix(${v3(0x96786c)},${v3(0xa88a7c)},macro),ns*step(.42,n)); w=mix(w,${v3(0x636262)},step(n,.13)); w=mix(w,${v3(0xb4b0a4)},step(.87,n)*(1.-ns)); float gd=abs(rf.y+(ns>.5?5.6:-5.2)); w=mix(w,mix(${v3(0xb49a68)},${v3(0xc4ac7c)},mid),1.-smoothstep(.2-gFw,.2+gFw,gd)); tA=w*(.92+.16*mid); dk=joints(rf,vec2(.4),.004); }
    else { kA=${S.parke}; oA=false; mA=.8; tA=mix(${v3(0x7a7874)},${v3(0x928e87)},macro); weeds=smoothstep(.55,.7,mid)*.5; leaves=.05; } }
  else tA*=1.-vUse.x/255.*.55;

  Mat o; int layers=wC>.003?3:wB>.003?2:1; for(int i=0;i<layers;i++){ int k=i==0?kA:i==1?kB:kC; float wt=i==0?1.:i==1?wB:wC; if(wt<=.003) continue; Mat m=take(k,uM[k]*(i==0?mA:k==${S.parke}?.8:1.),i==0?tA:i==1?tB:tC,i==0?oA:i==1?oB:oC); if(i==0) o=m; else o=over(o,m,wt); } /* a real loop: the reading code is translated once */ o.c*=1.-rim; if(kA==${S.asfalt}&&wC<.5) o.c=mix(o.c,tA,.32); // the photo's grains are coarser than Biga's asphalt

  // wear and dirt
  if(gCd<FINE&&crack>.01){ float cr=cracks((street?q:P)*crackScale); o.c*=1.-(1.-smoothstep(.0,.014+fw*.5,cr))*crack*.55; o.c=mix(o.c,${v3(0x5d6b33)},weeds*(1.-smoothstep(.015,.07,cr))*.55); }
  if(street){ float lane=abs(abs(lat)-hw*.5),trk=exp(-pow(abs(lane-.75),2.)*22.); o.c*=1.-.12*exp(-lane*lane*9.)*(.6+mid)-.05*trk; o.r-=.1*trk;
    if(gCd<45.){ float dust=(1.-smoothstep(.0,.55,ed)); o.c=mix(o.c,${v3(0x5a5348)},dust*(.3+.4*mid)); o.c=mix(o.c,${v3(0x56652f)},(1.-smoothstep(.0,.05,ed))*smoothstep(.55,.7,vn(vec2(vRun*1.3,2.),.8))*.8); leaves=.02+.5*(1.-smoothstep(.0,.7,ed))*smoothstep(.35,.7,fbm(vec2(vRun*.25,3.),4.)); } }
  if(Lr==${L.paving}&&vUse.z>150.&&vUse.z<200.){ vec2 fq=gUv/vec2(1.24,.62); fq.x+=.5*mod(floor(fq.y),2.); vec2 fr=vec2(fract(fq.x)-.5,fract(fq.y)); float fd=length(fr*vec2(1.,.5)),ar=fract(fd*10.5),fa=atan(fr.x,fr.y*.5+.02),st=fract(fa*(2.+floor(fd*10.5))*1.35); float jo=max(1.-smoothstep(.06,.2,min(ar,1.-ar)),1.-smoothstep(.07,.2,min(st,1.-st)))*(1.-smoothstep(14.,38.,gCd)); o.c=mix(vec3(dot(o.c,vec3(.33))),o.c,.45); o.c*=1.-jo*.42; o.ao*=1.-jo*.35; o.c*=.9+.22*h21(vec2(floor(fd*10.5)+floor(fq.x)*7.,floor(fa*(2.+floor(fd*10.5))*1.35)+floor(fq.y)*13.)); }
  if(Lr==${L.paving}){ float stn=smoothstep(.6,.72,spot); o.c*=(1.-stn*.17)*(.9+big*.2); o.r-=stn*.1; o.c=mix(o.c,${v3(0x4d5a2e)},(1.-smoothstep(.1,.3,o.h))*weeds*near1); }
  else if(Lr==${L.sidewalk}){ if(uPhoto<.5&&vUse.z>128.&&wd>1.25){ float w=wdk,tc=abs(dk-wd*.52),tw=min(.19,wd*.09),t=(1.-smoothstep(tw,tw+w,tc))*even; vec2 tq=vec2(vRun,dk-wd*.52); float bar=smoothstep(.32,.5,abs(fract(tq.y/.095)-.5))*near1,joint=1.-smoothstep(.0,.012+fw,abs(fract(tq.x/.4)-.5)*.4); vec3 yc=mix(${v3(0xb98f1e)},${v3(0xd0a62e)},mid)*(.78+.3*o.h)*(1.-joint*.35)*(1.-.3*smoothstep(.55,.8,spot)); o.c=mix(o.c,yc*(1.-bar*.22),t); o.n*=1.-t*.6; o.ao=mix(o.ao,1.-bar*.35,t); }
    if(gCd<40.){ vec2 gq=P*1.9,gi=floor(gq),gh=h22(gi); float gum=gh.x>.72?1.-smoothstep(.02,.045,length(gq-gi-.2-gh.yx*.6)/1.9):0.; o.c*=1.-gum*.45; o.c*=1.-smoothstep(.58,.72,spot)*.17; o.c=mix(o.c,${v3(0x55612f)},(wd>.4?1.-smoothstep(.0,.035,dout):0.)*smoothstep(.55,.7,vn(P*1.1,.9))*.8); } }
  else if(Lr==${L.kerb}){ float al=!kr?(flatUp?(P.x+P.y)*.7:gUv.x):vRun,id=floor(al),jd=abs(fract(al)-.5),j=1.-smoothstep(.006,.016+fw*.5,.5-jd); o.c*=.86+.28*h21(vec2(id,3.));
    if(vUse.y>128.){ float on=1.-smoothstep(.56,.74,fbm(P*3.1+vWp.y*9.,.32)*.7+o.h*.3); o.c=mix(o.c,mix(${v3(0xd6d4cb)},${v3(0xd2a01c)},step(.5,fract(al*.5)))*(.72+.4*o.h),on*.92); o.r=mix(o.r,.62,on*.7); }
    else if(vUse.y>20.&&vUse.y<50.){ float on=1.-smoothstep(.6,.84,fbm(P*2.6+vWp.y*9.,.38)*.75+o.h*.3); o.c=mix(o.c,mix(${v3(0xd8d5cd)},${v3(0xa3372c)},step(.5,fract(al*.5)))*(.74+.4*o.h),on*.92); }
    else if(vUse.y>50.){ float on=1.-smoothstep(.58,.82,fbm(P*2.6+vWp.y*9.,.38)*.75+o.h*.3); o.c=mix(o.c,mix(${v3(0xdad8d0)},${v3(0x2f62ad)},step(.5,fract(al*.5)))*(.74+.4*o.h),on*.93); o.r=mix(o.r,.6,on*.7); } // blue and white, worn
    o.c*=1.-j*.62; o.ao*=1.-j*.5; o.c*=mix(1.,.8,vUse.x/255.*3.); if(!flatUp) o.c*=1.-smoothstep(.55,.75,fbm(vec2(al*.7,1.),1.4))*.35; }
  else if(Lr==${L.stone}&&vUse.y>180.){ if(vUse.y>220.&&!flatUp){ float rw=floor(gUv.y/.2),bx=gUv.x/.52+.5*mod(rw,2.)+h21(vec2(rw,3.))*.4,cj=abs(fract(gUv.y/.2)-.5)*.2,vj=abs(fract(bx)-.5)*.52,sh=1.-smoothstep(18.,55.,gCd); float jt=max(smoothstep(.085,.096,cj),smoothstep(.245,.256,vj)); o.c*=1.+(h21(vec2(floor(bx),rw))-.5)*.26*sh; o.c*=1.-jt*.42*sh; o.ao*=1.-jt*.3*sh; } o.c*=1.-smoothstep(.6,.8,fbm(vec2(gUv.x*.9,gUv.y*.1),1.1))*.16; }
  else if(Lr==${L.stone}||(!flatUp&&Lr==${L.concrete})){ float dr=smoothstep(.55,.75,fbm(vec2(gUv.x*1.1,gUv.y*.12),.9)); o.c*=1.-dr*.28; o.c=mix(o.c,${v3(0x4d5733)},smoothstep(.55,.8,fbm(gUv*.9+3.,1.1))*(Lr==${L.stone}?.35:.12)); }
  else if(Lr==${L.paint}){ if(vUse.x>210.){ vec2 e=vec2(vRun,vUse.y/255.)*2.-1.; o.n=vec2(0.); o.r=.53; if(vUse.x>230.){ float r=length(e); if(r>1.) discard; vec2 g=abs(fract(e*3.4)-.5); o.c=mix(${v3(0x4a4743)},${v3(0x5e5a54)},step(.3,max(g.x,g.y)))*(.8+.4*mid); o.c=mix(o.c,${v3(0x8d8a84)},smoothstep(.86,.89,r)); o.c*=1.-(1.-smoothstep(.0,.05,abs(r-.86)))*.7; } else { vec2 b=1.-abs(e); o.c=mix(vec3(.004),${v3(0x57524b)},max(smoothstep(.22,.3,abs(fract(e.x*3.5)-.5)),1.-smoothstep(.05,.09,min(b.x,b.y)))); } }
    else if(vUse.x<60.){ float on=1.-smoothstep(.62,.82,o.h*.35+fbm(P*2.3,.43)*.85); o.c=mix(o.c,${v3(0xd9d8d0)}*(.8+.3*o.h),on); o.r=mix(o.r,.68,on); } }
  else if(Lr==${L.dirt}&&vUse.x>100.){ float pu=smoothstep(.57,.64,fbm(P/4.1+3.,4.1)-o.h*.05); o.c*=1.-pu*.45; o.r=mix(o.r,.3,pu); o.n*=1.-pu*.6; o.c=mix(o.c,${v3(0x5f6e36)},smoothstep(.6,.72,spot)*smoothstep(.5,.6,mid)*.6); } // damp hollows and tufts
  else if(Lr==${L.meydan}){ float stn=smoothstep(.56,.74,spot); o.c*=(1.-stn*.12)*(1.-dk*.34); if(kd<4.5||(kd>5.5&&kd<7.5)||kd>9.5){ o.n*=.25; o.r=kd<1.5?mix(.3,.5,mid)+stn*.12:kd>5.5&&kd<6.5?.2+stn*.12:.62; } else o.c=mix(o.c,${v3(0x4d5a2e)},(1.-smoothstep(.1,.3,o.h))*weeds*near1); }
  else if(Lr==${L.square}) o.c*=1.-smoothstep(.6,.74,spot)*.12;
  if(gCd<FINE-3.&&leaves>.01){ vec4 lt=litter(P,leaves); o.c=mix(o.c,lt.rgb,lt.a*.92); }
  if(away>0.){ o.c=mix(o.c,sfar*1.12,away); o.n*=1.-away; }
  gSlope=vec3(o.n*near1,0.); gRough=clamp(o.r,.05,1.); gAo=mix(1.,o.ao,near1); diffuseColor.rgb=max(o.c,vec3(0.)); }
`;
