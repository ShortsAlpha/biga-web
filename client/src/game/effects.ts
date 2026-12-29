import * as THREE from 'three';

/** Tyre marks: one ribbon buffer that writes over its oldest part. */
export class Marks {
  readonly mesh: THREE.Mesh;
  private readonly pos: THREE.BufferAttribute;
  private readonly col: THREE.BufferAttribute;
  private next = 0;
  private readonly last = new Map<string, { x: number; y: number; z: number; ax: number; az: number; bx: number; bz: number }>();
  constructor(private readonly max = 1400) {
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 12), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(new Float32Array(max * 16), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('color', this.col);
    const idx = new Uint32Array(max * 6);
    for (let i = 0; i < max; i++) idx.set([0, 1, 2, 2, 1, 3].map((k) => i * 4 + k), i * 6);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }
  /** Continues the mark of one wheel; strength 0 lifts it. */
  put(wheel: string, x: number, y: number, z: number, strength: number): void {
    const l = this.last.get(wheel);
    if (strength < 0.12) {
      if (l) this.last.delete(wheel);
      return;
    }
    if (!l) {
      this.last.set(wheel, { x, y, z, ax: NaN, az: 0, bx: 0, bz: 0 });
      return;
    }
    const dx = x - l.x;
    const dz = z - l.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.25) return;
    if (d > 4) {
      this.last.delete(wheel);
      return;
    }
    const nx = (-dz / d) * 0.1;
    const nz = (dx / d) * 0.1;
    if (Number.isNaN(l.ax)) (l.ax = l.x + nx), (l.az = l.z + nz), (l.bx = l.x - nx), (l.bz = l.z - nz);
    const i = this.next;
    this.next = (i + 1) % this.max;
    // Only as much as was ever written; before the first mark nothing.
    const range = this.mesh.geometry.drawRange;
    range.count = Math.max(range.count, (i + 1) * 6);
    const h = 0.025;
    this.pos.array.set([l.ax, l.y + h, l.az, l.bx, l.y + h, l.bz, x + nx, y + h, z + nz, x - nx, y + h, z - nz], i * 12);
    const a = strength * 0.42;
    this.col.array.set([0.02, 0.02, 0.02, a, 0.02, 0.02, 0.02, a, 0.02, 0.02, 0.02, a, 0.02, 0.02, 0.02, a], i * 16);
    this.pos.addUpdateRange(i * 12, 12);
    this.col.addUpdateRange(i * 16, 16);
    this.pos.needsUpdate = this.col.needsUpdate = true;
    this.last.set(wheel, { x, y, z, ax: x + nx, az: z + nz, bx: x - nx, bz: z - nz });
  }
}

/** Tyre smoke and dust, soft discs that grow and fade. */
export class Smoke {
  readonly mesh: THREE.Points;
  private readonly pos: THREE.BufferAttribute;
  private readonly age: THREE.BufferAttribute;
  private readonly v: Float32Array;
  private next = 0;
  private alive = 0;
  constructor(private readonly max = 160) {
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.age = new THREE.BufferAttribute(new Float32Array(max).fill(1), 1).setUsage(THREE.DynamicDrawUsage);
    this.v = new Float32Array(max * 3);
    g.setAttribute('position', this.pos);
    g.setAttribute('aAge', this.age);
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uLight: { value: 1 }, uHigh: { value: 700 } },
      vertexShader: `attribute float aAge; varying float vAge; uniform float uHigh;
        void main() { vAge = aAge; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p;
          gl_PointSize = aAge >= 1.0 ? 0.0 : min(260.0, (0.5 + aAge * 2.2) * uHigh / -p.z); }`,
      fragmentShader: `varying float vAge; uniform float uLight;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.1, d) * (1.0 - vAge) * 0.2;
          if (a < 0.004) discard; gl_FragColor = vec4(vec3(0.64, 0.62, 0.59) * uLight, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }
  puff(x: number, y: number, z: number, vx: number, vz: number): void {
    const i = this.next;
    this.next = (i + 1) % this.max;
    this.pos.setXYZ(i, x, y + 0.15, z);
    this.age.setX(i, 0);
    this.v.set([vx + (Math.random() - 0.5) * 0.8, 0.5 + Math.random() * 0.5, vz + (Math.random() - 0.5) * 0.8], i * 3);
    this.alive = this.max;
  }
  update(dt: number, light: number, high: number): void {
    this.mesh.visible = this.alive > 0;
    if (!this.alive) return;
    const u = (this.mesh.material as THREE.ShaderMaterial).uniforms;
    u.uLight!.value = light;
    u.uHigh!.value = high;
    this.alive = 0;
    for (let i = 0; i < this.max; i++) {
      const a = this.age.getX(i);
      if (a >= 1) continue;
      this.alive++;
      this.age.setX(i, Math.min(1, a + dt / 1.1));
      const k = Math.exp(-1.6 * dt);
      this.pos.setXYZ(i, this.pos.getX(i) + this.v[i * 3]! * dt, this.pos.getY(i) + this.v[i * 3 + 1]! * dt, this.pos.getZ(i) + this.v[i * 3 + 2]! * dt);
      this.v[i * 3]! *= k;
      this.v[i * 3 + 2]! *= k;
    }
    this.pos.needsUpdate = this.age.needsUpdate = true;
  }
}

/**
 * The dark spot right under a pair of feet. The shadow of the sun starts a little beside its body, which makes people seem
 * to float; this one ties them to the ground, at noon and in the shade.
 */
export class Footing {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private readonly m = new THREE.Matrix4();
  constructor(private readonly max = 90) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    r.addColorStop(0, 'rgba(0,0,0,0.62)');
    r.addColorStop(0.45, 'rgba(0,0,0,0.34)');
    r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
  }
  /** `lift`: how high the feet are above the ground; the spot fades by growing. `size`: against that of a person. */
  add(x: number, y: number, z: number, yaw: number, lift = 0, size = 1): void {
    if (this.n >= this.max || lift > 1) return;
    const s = (1 - lift * 0.7) * size;
    this.m.makeRotationY(yaw).scale(new THREE.Vector3(0.62 * s, 1, 0.74 * s)).setPosition(x, y + 0.012, z);
    this.mesh.setMatrixAt(this.n++, this.m);
  }
  flush(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) this.mesh.instanceMatrix.needsUpdate = true;
    this.n = 0;
  }
}
