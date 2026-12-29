import * as THREE from 'three';
import type { CarSpec } from '../../specs';

/** The dark under a car: what the shadow of the sun does not give, and all there is on a grey day and at night. One draw call. */
export class Shade {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private readonly m = new THREE.Matrix4();
  private readonly s = new THREE.Vector3();
  private readonly size: THREE.InstancedBufferAttribute;
  constructor(private readonly max: number) {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.size = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
    this.size.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aSize', this.size);
    const mat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSize; varying vec2 vAt; varying vec2 vSize;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt=position.xz*(aSize+.9); vSize=aSize;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt; varying vec2 vSize;').replace('#include <opaque_fragment>', `
        vec2 q=abs(vAt)-vSize*.5+.32; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.32;
        diffuseColor.a=.72*(1.-smoothstep(-.42,.4,d));
        #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'golge1';
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = this.mesh.matrixAutoUpdate = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = -1;
  }
  put(base: THREE.Matrix4, spec: CarSpec): void {
    if (this.n >= this.max) return;
    const [w, l] = [spec.width - 0.1, spec.length - 0.15];
    this.mesh.setMatrixAt(this.n, this.m.makeTranslation(0, 0.02, 0).scale(this.s.set(w + 0.9, 1, l + 0.9)).premultiply(base));
    this.size.setXY(this.n++, w, l);
  }
  flush(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n)
      for (const a of [this.mesh.instanceMatrix, this.size]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, this.n * a.itemSize);
        a.needsUpdate = true;
      }
    this.n = 0;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
