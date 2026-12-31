import { VIEW } from './patch';
import * as THREE from 'three';
import { programsOf } from './programs';

/**
 * The real street around the camera as a small cube picture: what car paint, shop windows and mirror glass reflect, and
 * the soft light that a lane or an open square gets from its walls and sky. One of six sides is drawn in a frame, and
 * only while the camera has moved on or the hour has changed; the finished picture is blended in over a few frames.
 */
const SIDE = 256;
const QUIET = 3; // frames between two sides
export class Probe {
  private readonly cubes: THREE.WebGLCubeRenderTarget[];
  private readonly rig: THREE.CubeCamera;
  private readonly sky = new THREE.Scene();
  private readonly mat: THREE.ShaderMaterial;
  private readonly pmrem: THREE.PMREMGenerator;
  private map: THREE.WebGLRenderTarget | null = null;
  private side = -1; private wait = 0; private mixing = 1; private filled = false;
  private readonly seen = new THREE.Vector3(1e9, 0, 0); private hour = -99; private at = 0;
  /** Things that belong to the viewer (own car, own figure): they do not mirror themselves. */
  skip: THREE.Object3D[] = [];
  constructor(private readonly renderer: THREE.WebGLRenderer) {
    // Same programs as the main picture (see index.ts): values arrive as sRGB(x / (1 + x))
    this.cubes = [0, 1].map(() => { const t = new THREE.WebGLCubeRenderTarget(SIDE, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, internalFormat: 'RGB10_A2' as THREE.PixelFormatGPU, type: 'UNSIGNED_INT_2_10_10_10_REV' as unknown as THREE.TextureDataType }); (t as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true; return t; });
    this.rig = new THREE.CubeCamera(0.4, 1400, this.cubes[0]!); this.rig.coordinateSystem = renderer.coordinateSystem; this.rig.updateCoordinateSystem();
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { a: { value: null }, b: { value: null }, k: { value: 1 } },
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */ `varying vec3 d; uniform samplerCube a,b; uniform float k;
        vec3 un(vec3 s){ s=mix(s/12.92,pow((s+.055)/1.055,vec3(2.4)),step(.04045,s)); return min(s/max(1.-s,vec3(.016)),vec3(24.)); }
        void main(){ vec3 v=d; gl_FragColor=vec4(mix(un(textureCube(b,v).rgb),un(textureCube(a,v).rgb),k),1.); }`,
    });
    this.sky.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), this.mat)); this.pmrem = new THREE.PMREMGenerator(renderer);
  }
  /** Null until the first picture is whole. */
  update(scene: THREE.Scene, eye: THREE.Vector3, hour: number, first: THREE.Texture | null): THREE.Texture | null {
    const now = performance.now(), off = Math.abs(hour - this.hour), jump = this.seen.distanceTo(eye) > 60;
    if (this.side < 0 && this.mixing >= 1 && (this.seen.distanceTo(eye) > this.stride || Math.min(off, 24 - off) > 0.08 || now - this.at > 45_000)) { this.side = 0; this.seen.copy(eye); this.hour = hour; this.at = now; this.rig.position.set(eye.x, eye.y + 0.5, eye.z); this.rig.updateMatrixWorld(); this.cubes.reverse(); if (jump) this.filled = false; }
    if (this.side >= 0 && this.wait-- <= 0) {
      this.wait = this.filled ? QUIET : 0; const r = this.renderer, auto = r.shadowMap.autoUpdate, old = r.toneMappingExposure, hidden = this.skip.filter((o) => o.visible);
      r.shadowMap.autoUpdate = false; r.toneMappingExposure = -1; for (const o of hidden) o.visible = false; if (!this.filled && first) scene.environment = first;
      const programs = programsOf(r), missing = programs.missing;
      r.setRenderTarget(this.cubes[0]!, this.side); programs.gate = true; VIEW[21] = 1; /* snow counts as dark here: lit by its own picture it would grow brighter with every one */ try { r.render(scene, this.rig.children[this.side] as THREE.PerspectiveCamera); } finally { programs.gate = false; VIEW[21] = 0; }
      if (programs.missing > missing) this.hour = -99; // something had no program yet: the next picture follows at once
      r.shadowMap.autoUpdate = auto; r.toneMappingExposure = old; for (const o of hidden) o.visible = true;
      if (++this.side > 5) { this.side = -1; this.mixing = this.filled ? 0 : 0.999; }
    } else if (this.mixing < 1) {
      this.mixing = Math.min(1, this.mixing + 0.2); const u = this.mat.uniforms, one = !this.filled; u.a!.value = this.cubes[0]!.texture; u.b!.value = one ? this.cubes[0]!.texture : this.cubes[1]!.texture; u.k!.value = this.mixing;
      const last = this.map; this.map = this.pmrem.fromScene(this.sky, 0, 0.1, 10); last?.dispose(); this.filled = true;
    }
    return this.filled || this.map ? (this.map?.texture ?? null) : null;
  }
  /** The next picture follows at once. */
  renew() { this.hour = -99; }
  /** Metres the camera may travel before the street is looked at again; longer while driving, so that it costs less. */
  stride = 9;
  get material() { return this.mat; }
  dispose() { for (const c of this.cubes) c.dispose(); this.map?.dispose(); this.pmrem.dispose(); this.mat.dispose(); }
}
