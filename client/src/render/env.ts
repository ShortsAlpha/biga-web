import * as THREE from 'three';

/**
 * What paint, glass, marble and wet ground reflect: the real sky of the hour above a street of plaster houses.
 * The sky comes from the dome that sky.ts draws; the street is a ring of simple fronts, sunlit on one side, with lit
 * windows and shops at night. Redrawn only when the hour has moved.
 */
const D = Math.PI / 180;
const rand = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const WALLS = [0xd8c7a2, 0xc9a98a, 0xd9d2c4, 0xb9a07e, 0xcdbfa6, 0xa8584a, 0xe2dccd, 0xb0aa9c];

type Dome = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

export class StreetLight {
  private readonly scene = new THREE.Scene();
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly mat: THREE.ShaderMaterial;
  private readonly street: THREE.Mesh;
  private dome: Dome | null = null;
  private map: THREE.WebGLRenderTarget | null = null;
  private hour = -99; private at = -1e9;
  constructor(renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    const pos: number[] = [], nor: number[] = [], col: number[] = [], kind: number[] = [], c = new THREE.Color();
    const quad = (p: number[][], n: number[], hex: number, k: number) => { c.setHex(hex); for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]!); nor.push(...n); col.push(c.r, c.g, c.b); kind.push(k); } };
    // Fronts around the viewer: close on two sides, far at both ends of the street
    let a = 0, i = 0;
    while (a < 360) {
      const w = 9 + rand(i) * 9, far = 11 + 26 * Math.pow(Math.abs(Math.cos(a * D)), 6), step = Math.min(w, (360 - a) * 2 + 0.01), b = Math.min(360, a + step), h = (i % 7 === 3 ? 4 : 7.5) + rand(i + 50) * 6;
      const x0 = Math.sin(a * D) * far, z0 = Math.cos(a * D) * far, x1 = Math.sin(b * D) * far, z1 = Math.cos(b * D) * far, m = ((a + b) / 2) * D, n = [-Math.sin(m), 0, -Math.cos(m)], hex = WALLS[Math.floor(rand(i + 9) * WALLS.length)]!;
      const at = (u: number, y: number, s = 1) => [(x0 + (x1 - x0) * u) * s, y, (z0 + (z1 - z0) * u) * s];
      quad([at(0, -1.5), at(1, -1.5), at(1, h), at(0, h)], n, hex, 0);
      quad([at(0.08, -1.1, 0.995), at(0.92, -1.1, 0.995), at(0.92, 1.3, 0.995), at(0.08, 1.3, 0.995)], n, 0x2a2d30, 2 + rand(i + 3)); // shop window
      quad([at(0.05, 1.45, 0.99), at(0.95, 1.45, 0.99), at(0.95, 2.15, 0.99), at(0.05, 2.15, 0.99)], n, [0xb02020, 0x1f4f9a, 0xe8e4da, 0x1d6a3c, 0xd8a020][i % 5]!, 1.5); // sign
      for (let y = 3.1; y < h - 1.2; y += 3) for (const u of [0.2, 0.6]) quad([at(u, y, 0.995), at(u + 0.2, y, 0.995), at(u + 0.2, y + 1.4, 0.995), at(u, y + 1.4, 0.995)], n, 0x33393f, rand(i * 7 + y + u) > 0.62 ? 3 : 0);
      a = b; i++;
    }
    quad([[-60, -1.5, 60], [60, -1.5, 60], [60, -1.5, -60], [-60, -1.5, -60]], [0, 1, 0], 0x8f8c86, 4);
    for (const s of [-1, 1]) for (const z of [-14, 2, 17]) { const x = s * 6.5, r = 0.45, y = 3.6; quad([[x - r, y - r, z], [x + r, y - r, z], [x + r, y + r, z], [x - r, y + r, z]], [0, 0, 1], 0xffffff, 5); quad([[x, y - r, z - r], [x, y - r, z + r], [x, y + r, z + r], [x, y + r, z - r]], [1, 0, 0], 0xffffff, 5); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 1));
    this.mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { sun: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, sky: { value: new THREE.Color() }, night: { value: 0 } },
      vertexShader: 'attribute vec3 color; attribute float kind; varying vec3 vC,vN,vP; flat varying float vK; void main(){ vC=color; vN=normal; vK=kind; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */ `varying vec3 vC,vN,vP; flat varying float vK; uniform vec3 sun,sunCol,sky; uniform float night;
        void main(){
          if(vK>4.5){ if(night<.02) discard; gl_FragColor=vec4(vec3(1.,.74,.45)*14.*night,1.); return; }
          float up=clamp((vP.y+1.5)/7.,0.,1.), sh=vK>3.5?smoothstep(-3.,4.,dot(vP.xz,vec2(.6,.8))):smoothstep(0.,2.5,vP.y+sun.y*5.-1.); // one side of the road and the foot of the walls lie in shade
          vec3 e=sky*(.35+.65*up)+sunCol*max(dot(vN,sun),0.)*sh; vec3 c=vC*e;
          if(vK>3.5) c+=vC*vec3(1.,.72,.42)*night*.10;
          else { c+=vC*vec3(1.,.72,.42)*night*.12*(1.-up);
            if(vK>2.95) c+=vec3(1.,.78,.5)*night*.55; else if(vK>1.9) c+=vec3(1.,.93,.8)*night*(vK-1.7)*1.3; else if(vK>1.) c+=vC*night*1.2; }
          gl_FragColor=vec4(c,1.); }`,
    });
    this.street = new THREE.Mesh(g, this.mat); this.scene.add(this.street);
  }
  private find(scene: THREE.Scene): Dome | null {
    if (!this.dome?.parent) { this.dome = null; scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined; if (m?.isShaderMaterial && m.uniforms.zen && m.uniforms.hor && m.uniforms.sunCol) this.dome = o as Dome; }); }
    return this.dome;
  }
  /** Values of the sky dome, or null while there is none of the expected kind. */
  sky(scene: THREE.Scene): Record<string, THREE.IUniform> | null { return this.find(scene)?.material.uniforms ?? null; }
  /** Draws the surroundings anew at the next chance. */
  renew() { this.hour = -99; }
  /** Colour of the sky just above the horizon and of its glow around the sun, as the dome draws them. */
  horizon(scene: THREE.Scene, air: THREE.Color, glow: THREE.Color): boolean {
    const u = this.find(scene)?.material.uniforms; if (!u) return false;
    air.copy(u.hor!.value as THREE.Color).lerp(u.zen!.value as THREE.Color, 0.05); glow.copy(u.sunCol!.value as THREE.Color).multiplyScalar(0.13 * Number(u.glow?.value ?? 1)); return true;
  }
  /** Programs that can be translated ahead of their first use. */
  get material() { return this.mat; }
  /** The surroundings for this hour, or null while the scene has no sky of the expected kind. */
  update(scene: THREE.Scene, hour: number, night: number, sun: THREE.DirectionalLight | null): THREE.Texture | null {
    const d = this.find(scene); if (!d) return null;
    const now = performance.now(), off = Math.abs(hour - this.hour);
    if (this.map && (Math.min(off, 24 - off) < 0.09 || now - this.at < 160)) return this.map.texture;
    this.hour = hour; this.at = now;
    const u = d.material.uniforms, s = this.mat.uniforms, hor = u.hor!.value as THREE.Color, zen = u.zen!.value as THREE.Color;
    if (sun) { (s.sun!.value as THREE.Vector3).copy(sun.position).sub(sun.target.position).normalize(); (s.sunCol!.value as THREE.Color).copy(sun.color).multiplyScalar(sun.intensity * 0.3183); }
    const sky = s.sky!.value as THREE.Color; sky.copy(zen).lerp(hor, 0.6); const g = sky.r * 0.25 + sky.g * 0.6 + sky.b * 0.15; sky.lerp(new THREE.Color(g, g, g), 0.65 * (1 - night)).multiplyScalar(0.8); s.night!.value = night;
    const parent = d.parent; this.scene.add(d);
    const old = this.map; this.map = this.pmrem.fromScene(this.scene, 0, 0.1, 150); old?.dispose();
    parent!.add(d);
    return this.map.texture;
  }
  dispose() { this.map?.dispose(); this.pmrem.dispose(); this.street.geometry.dispose(); this.mat.dispose(); }
}
