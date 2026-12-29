import * as THREE from 'three';
import { clamp, lerp, smooth } from './geo';
import { CORNER, U } from './shared';
import type { Quality } from './types';

/** Sun, moon, sky dome, clouds, stars, fog and shadows for an hour of the day in Biga (UTC+3; late spring sun, as in the satellite picture). */
const LAT = (40.225 * Math.PI) / 180, DECL = (13 * Math.PI) / 180, NOON = 13.1;

export function sunAt(hour: number): THREE.Vector3 {
  const h = ((hour - NOON) * Math.PI) / 12; // z is south
  return new THREE.Vector3(-Math.cos(DECL) * Math.sin(h), Math.sin(LAT) * Math.sin(DECL) + Math.cos(LAT) * Math.cos(DECL) * Math.cos(h), -(Math.cos(LAT) * Math.sin(DECL) - Math.sin(LAT) * Math.cos(DECL) * Math.cos(h))).normalize();
}
const C = (h: number) => new THREE.Color(h);
// Altitude of the sun (sine) -> zenith, horizon, sunlight, sun strength, sky light strength
const KEYS: { a: number; zen: THREE.Color; hor: THREE.Color; sun: THREE.Color; si: number; hi: number; exp: number }[] = [
  { a: -0.3, zen: C(0x050914), hor: C(0x10182a), sun: C(0x8fa8d8), si: 0, hi: 0.2, exp: 1.12 },
  { a: -0.12, zen: C(0x0d1a38), hor: C(0x2b3452), sun: C(0xff8a4a), si: 0, hi: 0.32, exp: 1.12 },
  { a: -0.02, zen: C(0x23406e), hor: C(0xd08a62), sun: C(0xff8a4a), si: 0, hi: 0.75, exp: 1.06 },
  { a: 0.07, zen: C(0x3a6aa6), hor: C(0xf0c090), sun: C(0xffa865), si: 1.7, hi: 1.05, exp: 1 },
  { a: 0.22, zen: C(0x3b78c0), hor: C(0xd6dfe2), sun: C(0xffdcb0), si: 3.2, hi: 1.3, exp: 0.96 },
  { a: 0.55, zen: C(0x2f70c0), hor: C(0xc3d8e8), sun: C(0xfff1dd), si: 4, hi: 1.45, exp: 0.92 },
  { a: 1, zen: C(0x2a6abc), hor: C(0xbcd4e8), sun: C(0xfff6ea), si: 4.2, hi: 1.5, exp: 0.92 },
];

export class Sky {
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xbcd4e8, 0x6d6555, 1);
  readonly fog = new THREE.FogExp2(0xbcd4e8, 0.0004);
  readonly group = new THREE.Group();
  night = 0;
  private readonly dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly pmrem: THREE.PMREMGenerator; private env: THREE.WebGLRenderTarget | null = null; private envHour = -99;
  private readonly envScene = new THREE.Scene(); private half = 95; private base = 95; private wait = 0; private at = { x: 0, z: 0 }; private last = -99; private dir = new THREE.Vector3(0, 1, 0); private reflect = true;

  constructor(private readonly scene: THREE.Scene, private readonly renderer: THREE.WebGLRenderer) {
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { zen: { value: C(0) }, hor: { value: C(0) }, sunCol: { value: C(0) }, sun: { value: new THREE.Vector3() }, moon: { value: new THREE.Vector3() }, night: U.uNight, dark: { value: 0 }, uTime: U.uTime, glow: { value: 1 }, env: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.0); gl_Position=p.xyww; gl_Position.z=p.w*.999999; }',
      fragmentShader: /* glsl */ `varying vec3 d; uniform vec3 zen,hor,sunCol,sun,moon; uniform float dark,uTime,glow,env;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } ${CORNER}
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(k(i),k(i+vec2(1,0)),f.x),mix(k(i+vec2(0,1)),k(i+vec2(1,1)),f.x),f.y); }
        float fb(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=n(p)*a; p=p*2.03+17.; a*=.5; } return s; }
        void main(){ vec3 v=normalize(d); float y=max(v.y,0.); vec3 c=mix(hor,zen,pow(smoothstep(0.,.75,y),.55));
          float sd=max(dot(v,sun),0.); c+=sunCol*(pow(sd,6.)*.13+pow(sd,60.)*.22)*glow; c+=sunCol*smoothstep(.99965,.9998,sd)*14.*glow;
          float md=max(dot(v,moon),0.); c+=vec3(.75,.8,.9)*(smoothstep(.9998,.99988,md)*1.6+pow(md,300.)*.08)*dark;
          if(v.y>.015){ vec2 p=v.xz/(v.y+.12)*1.5+uTime*.0025; float k=fb(p),q=smoothstep(.5,.78,k)*smoothstep(.015,.2,v.y); float lit=clamp(.55+(k-fb(p+sun.xz*.16))*2.2,0.,1.); vec3 cl=mix(hor*.72,hor*.55+sunCol*.42*glow+.1*glow,lit); c=mix(c,cl,q*.82); 
            if(dark>.01){ vec3 s=floor(v*210.); float st=step(.9972,h(s.xy+s.z*3.7)); vec3 f=fract(v*210.)-.5; c+=st*smoothstep(.4,.0,length(f))*dark*(1.-q)*.8*h(s.yz); } }
          if(env>.5){ float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(c,vec3(l)*vec3(1.03,1.,.95),.72); vec3 soil=dot(hor,vec3(.3,.6,.1))*vec3(.62,.53,.42); c=mix(soil,c,smoothstep(-.12,.04,v.y)); } // reflected light is far less blue than the sky itself
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), m); this.dome.frustumCulled = false; this.dome.renderOrder = 1000; // last: only where nothing else was drawn
    this.group.add(this.dome, this.sun, this.sun.target, this.hemi); scene.fog = this.fog; this.pmrem = new THREE.PMREMGenerator(renderer);
    this.sun.shadow.bias = -0.0003; this.sun.shadow.normalBias = 0.05; this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 520;
  }
  /** Seen from high above: shadows of the whole quarter under the camera instead of those around it. `h`: height over the ground. */
  over: { x: number; y: number; z: number; h: number } | null = null;
  /** The next update draws everything anew, after a rehearsal. */
  renew() { this.last = this.envHour = -99; }
  setQuality(q: Quality) {
    const size = q === 'yuksek' ? 4096 : q === 'orta' ? 2048 : 0; this.sun.castShadow = size > 0; this.base = this.half = q === 'yuksek' ? 95 : 70; this.reflect = q !== 'dusuk';
    if (size && this.sun.shadow.mapSize.x !== size) { this.sun.shadow.mapSize.set(size, size); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    const c = this.sun.shadow.camera; c.left = c.bottom = -this.half; c.right = c.top = this.half; c.updateProjectionMatrix();
    this.fog.density = q === 'yuksek' ? 0.00042 : q === 'orta' ? 0.0006 : 0.0011; this.envHour = -99;
  }
  update(camera: THREE.Camera, hour: number) {
    hour = ((hour % 24) + 24) % 24; const p = camera.matrixWorld.elements, u = this.dome.material.uniforms;
    if (Math.abs(hour - this.last) > 0.004) {
      this.last = hour; const s = sunAt(hour), a = s.y; let i = 0; while (i < KEYS.length - 2 && a > KEYS[i + 1]!.a) i++;
      const A = KEYS[i]!, B = KEYS[i + 1]!, t = clamp((a - A.a) / (B.a - A.a), 0, 1), moon = sunAt(hour + 12.6); moon.y = Math.abs(moon.y) * 0.8 + 0.25; moon.normalize();
      (u.zen!.value as THREE.Color).copy(A.zen).lerp(B.zen, t); (u.hor!.value as THREE.Color).copy(A.hor).lerp(B.hor, t); (u.sunCol!.value as THREE.Color).copy(A.sun).lerp(B.sun, t); (u.sun!.value as THREE.Vector3).copy(s); (u.moon!.value as THREE.Vector3).copy(moon);
      u.dark!.value = smooth(-0.05, -0.22, a); u.glow!.value = smooth(-0.14, 0.04, a); this.night = smooth(0.15, -0.03, a); U.uNight.value = this.night;
      const day = a > -0.02; this.dir.copy(day ? s : moon); if (day) this.dir.y = Math.max(this.dir.y, 0.07); this.dir.normalize(); this.sun.color.copy(day ? (u.sunCol!.value as THREE.Color) : C(0x93aee0)); this.sun.intensity = day ? lerp(A.si, B.si, t) * smooth(-0.02, 0.05, a) : 0.32 * smooth(-0.04, -0.2, a);
      this.hemi.color.copy(u.zen!.value as THREE.Color).lerp(u.hor!.value as THREE.Color, 0.6); const grey = this.hemi.color.r * 0.3 + this.hemi.color.g * 0.55 + this.hemi.color.b * 0.15; this.hemi.color.lerp(new THREE.Color(grey * 1.02, grey, grey * 0.95), 0.75 * (1 - this.night)); this.hemi.groundColor.setRGB(grey * 0.62, grey * 0.52, grey * 0.4); this.hemi.intensity = lerp(A.hi, B.hi, t) * (this.reflect ? 0.75 : 1.15);
      U.uDay.value.copy(this.hemi.color).multiplyScalar(this.hemi.intensity * 0.16).add(new THREE.Color().copy(this.sun.color).multiplyScalar(day ? this.sun.intensity * 0.045 : 0)); this.fog.color.copy(u.hor!.value as THREE.Color).lerp(u.zen!.value as THREE.Color, 0.12); this.renderer.toneMappingExposure = lerp(A.exp, B.exp, t);
    }
    this.group.position.set(0, 0, 0);
    if (this.reflect && Math.abs(hour - this.envHour) > 0.12) {
      this.envHour = hour; const keep = this.dome.parent; u.env!.value = 1; this.envScene.add(this.dome); const n = this.pmrem.fromScene(this.envScene, 0, 0.1, 100); keep?.add(this.dome); u.env!.value = 0;
      this.env?.dispose(); this.env = n; this.scene.environment = n.texture; this.scene.environmentIntensity = 0.55;
    } else if (!this.reflect && this.scene.environment) this.scene.environment = null;
    // Shadows follow the camera in whole texels so that they stand still
    const o = this.over, S = this.sun.shadow, wide = o ? Math.max(this.base, 100 * 1.5 ** Math.ceil(Math.log((Math.min(o.h, 900) * 1.35) / 100) / Math.log(1.5))) : this.base, reach = o ? Math.max(260, wide * 1.7) : 260;
    if (wide !== this.half) { this.half = wide; const c = S.camera; c.left = c.bottom = -wide; c.right = c.top = wide; c.far = reach * 2; c.updateProjectionMatrix(); this.wait = 0; } S.normalBias = 0.05 * Math.max(1, wide / 190);
    // From above only houses count, and they stand still: a new picture of their shadows is needed now and then, not sixty times a second
    if (o) { S.autoUpdate = false; if (this.wait-- > 0 && Math.hypot(o.x - this.at.x, o.z - this.at.z) < wide * 0.18) return; this.wait = 50; this.at = { x: o.x, z: o.z }; S.needsUpdate = true; } else S.autoUpdate = true;
    const fx = -p[8]!, fz = -p[10]!, l = Math.hypot(fx, fz) || 1, ah = this.half * 0.55, cx = o ? o.x : p[12]! + (fx / l) * ah, cz = o ? o.z : p[14]! + (fz / l) * ah, tx = (2 * this.half) / (this.sun.shadow.mapSize.x || 1);
    const L = this.sun.shadow.camera, dir = this.dir, right = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), upv = dir.clone().cross(right), c = new THREE.Vector3(cx, o ? o.y : p[13]! - Math.min(60, Math.max(0, p[13]! - 40)), cz), a = Math.round(c.dot(right) / tx) * tx, b = Math.round(c.dot(upv) / tx) * tx, k = c.dot(dir);
    c.copy(right).multiplyScalar(a).addScaledVector(upv, b).addScaledVector(dir, k); this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(dir, reach); this.sun.target.updateMatrixWorld(); this.sun.updateMatrixWorld(); void L;
  }
  dispose() { this.env?.dispose(); this.pmrem.dispose(); this.dome.geometry.dispose(); this.dome.material.dispose(); this.sun.dispose(); this.scene.environment = null; this.scene.fog = null; }
}
