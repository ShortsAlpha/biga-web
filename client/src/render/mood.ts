import * as THREE from 'three';

/**
 * The mood of the hour, laid over the light that sky.ts gives: a softer and warmer noon, gold late in the day, violet and
 * blue after sunset. The values are changed only while a picture is drawn and handed back afterwards, so nobody else
 * notices. Not for `dusuk`.
 */
const C = (h: number) => new THREE.Color(h), smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const EVE_ZEN = C(0x39366e), EVE_HOR = C(0xb4748e), EVE_SOFT = C(0x6d6a96), WARM = new THREE.Color(1, 0.86, 0.66);

export class Mood {
  /** 0..1: how much of the golden hour, of the evening and of the full day there is. */
  gold = 0; evening = 0; day = 0;
  /** 0..1: how high the sun stands; then the sky overhead is a clear blue. Not towards evening. */
  clear = 0;
  /** 0..1 around sunset and sunrise, when the sun is gone and the lamps are not everything yet. */
  dusk = 0;
  private readonly kept: [THREE.Color, THREE.Color][] = [];
  private back: (() => void)[] = [];
  private readonly grey = new THREE.Color();
  /** Darkness of the sky for the sun's height; the lamps have their own hour. */
  look(a: number): number { this.dusk = smooth(0.13, 0.02, a) * smooth(-0.17, -0.05, a); return smooth(0.02, -0.14, a); }
  /** Dims a lamp until `restore`. */
  hold(l: THREE.SpotLight, share: number): void { const power = l.intensity, edge = l.penumbra; l.intensity = power * share; l.penumbra = 1; this.keep(l.color); l.color.multiply(WARM); this.back.push(() => { l.intensity = power; l.penumbra = edge; }); }
  private keep(c: THREE.Color) { const i = this.kept.length; this.kept.push([c, c.clone()]); return i; }
  apply(dome: Record<string, THREE.IUniform> | null, sun: THREE.DirectionalLight | null, hemi: THREE.HemisphereLight | null, all = true, lift = true): void {
    this.restore(); if (hemi && lift) { const soft = hemi.intensity; hemi.intensity = soft * (1 + 0.65 * this.dusk); this.back.push(() => { hemi.intensity = soft; }); } // the sky lights the streets a little longer than the sun
    if (!dome || !sun || !all) { this.gold = this.evening = this.day = this.clear = 0; return; } const a = (dome.sun!.value as THREE.Vector3).y;
    const clear = (this.clear = smooth(0.2, 0.5, a)), day = (this.day = smooth(-0.02, 0.12, a)), gold = (this.gold = smooth(0.52, 0.14, a) * smooth(-0.06, 0.04, a)), eve = (this.evening = smooth(0.07, -0.04, a) * smooth(-0.3, -0.13, a));
    const zen = dome.zen!.value as THREE.Color, hor = dome.hor!.value as THREE.Color, disc = dome.sunCol!.value as THREE.Color; for (const c of [zen, hor, disc, sun.color]) this.keep(c); if (hemi) this.keep(hemi.color);
    const l = zen.r * 0.25 + zen.g * 0.6 + zen.b * 0.15; zen.lerp(this.grey.setRGB(l * 1.12, l * 1.14, l * 1.2), 0.19 * day * (1 - 0.75 * clear)).lerp(EVE_ZEN, 0.6 * eve);
    hor.multiply(this.grey.setRGB(1 + 0.05 * day, 1, 1 - 0.09 * day)).lerp(EVE_HOR, 0.55 * eve);
    const warm = this.grey.setRGB(1 + 0.03 * day + 0.04 * gold, 1 - 0.03 * gold, 1 - 0.09 * day - 0.13 * gold); disc.multiply(warm); sun.color.multiply(warm);
    const power = sun.intensity, soft = hemi?.intensity ?? 0, edge = sun.shadow.radius; sun.intensity = power * (1 - 0.09 * day); sun.shadow.radius = 2; if (hemi) { hemi.color.lerp(EVE_SOFT, 0.45 * eve); hemi.intensity = soft * (1 + 0.32 * day + 0.25 * eve); }
    this.back.push(() => { sun.intensity = power; sun.shadow.radius = edge; if (hemi) hemi.intensity = soft; });
  }
  /** Under snow clouds: a pale, even sky, little sun; by night the white ground gives back the light of the town. After `apply`. */
  kapali(dome: Record<string, THREE.IUniform> | null, sun: THREE.DirectionalLight | null, hemi: THREE.HemisphereLight | null, k: number, dark: number): void {
    if (dome) { const zen = dome.zen!.value as THREE.Color, hor = dome.hor!.value as THREE.Color, disc = dome.sunCol!.value as THREE.Color; for (const c of [zen, hor, disc]) this.keep(c); const l = (hor.r * 0.3 + hor.g * 0.59 + hor.b * 0.11) * 0.46; zen.lerp(this.grey.setRGB(l * 0.86, l * 0.95, l * 1.08), 0.97 * k); hor.lerp(this.grey.setRGB(l * 0.92, l * 0.99, l * 1.1), 0.97 * k); disc.multiplyScalar(1 - 0.985 * k); }
    if (sun) { const p = sun.intensity; sun.intensity = p * (1 - 0.72 * k); this.back.push(() => { sun.intensity = p; }); }
    if (hemi) { const p = hemi.intensity; hemi.intensity = p * (1 + (0.04 + 0.7 * dark) * k); this.back.push(() => { hemi.intensity = p; }); }
  }
  restore(): void { while (this.back.length) this.back.pop()!(); while (this.kept.length) { const [c, was] = this.kept.pop()!; c.copy(was); } /* last kept, first back: a colour may be kept twice */ }
}

/** Pollen, and now and then a leaf, drifting past: one cloud of points that travels with the camera and wraps around. */
export class Air {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(pollen = 190, leaves = 9) {
    const n = pollen + leaves, at = new Float32Array(n * 3), kind = new Float32Array(n * 2); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { at.set([r(), r(), r()], i * 3); kind.set([i < pollen ? 0 : 1, r()], i * 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('kind', new THREE.BufferAttribute(kind, 2));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uHigh: { value: 1 }, uLit: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: /* glsl */ `attribute vec2 kind; uniform float uT,uHigh; varying float vA,vK,vR;
        void main(){ vec3 box=kind.x>.5?vec3(30.,9.,30.):vec3(17.,7.,17.); float r=kind.y; vec3 w=vec3(.32,-.035,.18)*(kind.x>.5?2.1:1.)*(.6+r); if(kind.x>.5) w.y=-.33;
          vec3 p=position*box+w*uT+vec3(sin(uT*.7+r*40.),.5*sin(uT*.9+r*70.),cos(uT*.6+r*55.))*(kind.x>.5?.35:.14); vec3 q=mod(p-cameraPosition,box)-.5*box;
          vec3 e=abs(q)/(.5*box); vA=1.-smoothstep(.7,1.,max(e.x,max(e.y,e.z))); vK=kind.x; vR=r*6.28+uT*(1.2+r);
          vec4 v=viewMatrix*vec4(q+cameraPosition,1.); gl_Position=projectionMatrix*v; float z=max(-v.z,.01); vA*=smoothstep(.5,1.4,z);
          float s=(kind.x>.5?.052:.0085+.008*r)*projectionMatrix[1][1]*uHigh*.5/z; vA*=min(1.,s/1.6); gl_PointSize=clamp(s,1.6,26.); }`,
      fragmentShader: /* glsl */ `uniform vec3 uLit; varying float vA,vK,vR;
        void main(){ vec2 q=gl_PointCoord*2.-1.; float a; vec3 c=vec3(1.,.97,.88);
          if(vK>.5){ q=mat2(cos(vR),sin(vR),-sin(vR),cos(vR))*q; q.y/=.25+.4*abs(sin(vR*1.7)); a=1.-smoothstep(.75,1.,length(q)+.25*abs(q.x)); c=mix(vec3(.30,.24,.07),vec3(.17,.25,.06),fract(vR*.13)); }
          else a=(1.-smoothstep(.2,1.,length(q)))*.62;
          a*=vA; if(a<.01) discard; gl_FragColor=vec4(c*uLit,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.points.name = 'hava'; this.points.frustumCulled = false; this.points.renderOrder = 4;
  }
  update(dt: number, high: number, light: THREE.Color): void { const u = this.points.material.uniforms; u.uT!.value = ((u.uT!.value as number) + dt) % 3600; u.uHigh!.value = high; (u.uLit!.value as THREE.Color).copy(light); }
  dispose() { this.points.removeFromParent(); this.points.geometry.dispose(); this.points.material.dispose(); }
}
