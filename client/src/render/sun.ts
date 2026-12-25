import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';

/**
 * Sunlight with two shadow maps side by side: a fine one for the street in front of the camera and a wide one for the rest.
 * The same number of texels as half of one 4096 map, but a texel near the camera is under 3 cm instead of 4.6.
 * Both move in whole texels, so edges stand still while the camera turns.
 */
interface Inner { _cameras: THREE.OrthographicCamera[]; _matrices: THREE.Matrix4[]; _frustums: THREE.Frustum[]; _viewports: THREE.Vector4[]; _cascadeData: THREE.Vector4[]; _updateMatrix(c: THREE.Camera, m: THREE.Matrix4, f: THREE.Frustum, v: THREE.Vector4): void; updateMatrices(l: THREE.Light, c: THREE.Camera): void }
export interface Sun { light: THREE.Light & { shadow: THREE.LightShadow }; aim(toSun: THREE.Vector3): void; reach(near: number, wide: number): void }

export function createSun(size = 2048): Sun {
  const light = new SunLight(0xffffff, 3) as unknown as Sun['light'], shadow = light.shadow, inner = shadow as unknown as Inner;
  light.castShadow = true; shadow.mapSize.set(size, size); shadow.bias = -0.0004; shadow.normalBias = 0.035; shadow.radius = 1.6;
  let half = [26, 105], edge = [20, 160];
  const basis = new THREE.Matrix4(), dir = new THREE.Vector3(), up = new THREE.Vector3(), c = new THREE.Vector3(), f = new THREE.Vector3(), o = new THREE.Vector3(), inv = new THREE.Matrix4();
  inner.updateMatrices = (l, view) => {
    if (!view) return; dir.setFromMatrixPosition(l.matrixWorld).normalize(); up.set(0, 1, 0); if (Math.abs(dir.y) > 0.99) up.set(0, 0, 1);
    basis.lookAt(dir, o.set(0, 0, 0), up); inv.copy(basis).transpose(); const e = view.matrixWorld.elements; f.set(-e[8]!, 0, -e[10]!); const k = f.length(); f.multiplyScalar(k > 1e-3 ? 1 / k : 0);
    for (let i = 0; i < 2; i++) {
      const h = half[i]!, inset = 3 / size, tx = (2 * h) / (size * (1 - 2 * inset)); inner._viewports[i]!.set(i + inset, inset, 1 - 2 * inset, 1 - 2 * inset);
      c.set(e[12]!, e[13]! - Math.min(60, Math.max(0, e[13]! - 60)), e[14]!).addScaledVector(f, h * (i ? 0.6 : 0.72)).applyMatrix4(inv); c.x = Math.round(c.x / tx) * tx; c.y = Math.round(c.y / tx) * tx; c.z += 240; c.applyMatrix4(basis);
      const q = inner._cameras[i]!; q.position.copy(c); q.quaternion.setFromRotationMatrix(basis); q.left = q.bottom = -h; q.right = q.top = h; q.near = 1; q.far = 480; q.updateProjectionMatrix(); q.updateMatrixWorld(); q.layers.mask = view.layers.mask;
      inner._cascadeData[i]!.set(i ? edge[0]! * 0.82 : -1e10, i ? 1e9 : edge[0]!, i ? 1e9 - 1 : edge[0]! * 0.82, 0); inner._updateMatrix(q, inner._matrices[i]!, inner._frustums[i]!, inner._viewports[i]!);
    }
  };
  return { light, aim(d) { light.position.copy(d); light.updateMatrixWorld(); }, reach(near, wide) { half = [near, wide]; edge = [near * 0.77, wide * 1.5]; } };
}
