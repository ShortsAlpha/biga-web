import * as THREE from 'three';

/**
 * Seconds that a traffic light still shows what it shows, in an eye of its own above the lamps, green or red as they are
 * (data/ref/carsi-sokaklar/yagiz-istiklal-kasaplar-isiklar.webp). All digits of the town are one mesh; what they show is one number per arm.
 */

/** Strokes of 0..9 as bits: top, right above, right below, bottom, left below, left above, middle. */
export const STROKES = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111] as const;
/** Middle of each stroke in a digit two high and one wide, and whether it lies. */
const PLACE = [[0, 1, 1], [0.5, 0.5, 0], [0.5, -0.5, 0], [0, -1, 1], [-0.5, -0.5, 0], [-0.5, 0.5, 0], [0, 0, 1]] as const;
type Point = [number, number, number];

export class Counters {
  readonly mesh: THREE.Mesh;
  private readonly pos: number[] = [];
  /** Arm, digit (0 tens, 1 ones), stroke. */
  private readonly what: number[] = [];
  private readonly material: THREE.ShaderMaterial;
  private readonly now: Float32Array;

  constructor(arms: number) {
    this.now = new Float32Array(Math.max(1, arms)).fill(-1);
    this.material = new THREE.ShaderMaterial({
      uniforms: { uCount: { value: this.now } },
      vertexShader: `attribute vec3 what; uniform float uCount[${this.now.length}]; varying vec3 c;
const int S[10] = int[10](${STROKES.join(', ')});
void main() {
  // Below zero nothing; from 100 on it is red and the rest is the number.
  float q = uCount[int(what.x + .5)]; bool red = q >= 100.; int n = int((red ? q - 100. : q) + .5);
  int d = what.y < .5 ? n / 10 : n - (n / 10) * 10;
  bool on = q >= 0. && !(what.y < .5 && n < 10) && ((S[d] >> int(what.z + .5)) & 1) == 1;
  c = red ? vec3(2.6, .12, .06) : vec3(.12, 2.6, .8);
  gl_Position = on ? projectionMatrix * modelViewMatrix * vec4(position, 1.) : vec4(0., 0., 9., 1.);
}`,
      fragmentShader: 'varying vec3 c; void main() { gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.mesh.frustumCulled = false;
  }
  /** Two digits. `at(u, v)`: a place `u` to the right and `v` above their middle, as the driver sees it. */
  add(arm: number, at: (u: number, v: number) => Point): void {
    const [W, H, T] = [0.062, 0.058, 0.0085];
    for (const digit of [0, 1])
      PLACE.forEach(([x, y, flat], stroke) => {
        const [mx, my] = [(digit ? 0.047 : -0.047) + x * W, y * H];
        const [a, b] = flat ? [W / 2 - 0.004, T] : [T, H / 2 - 0.004];
        for (const [u, v] of [[-a, -b], [a, -b], [a, b], [-a, -b], [a, b], [-a, b]] as const) {
          this.pos.push(...at(mx + u, my + v));
          this.what.push(arm, digit, stroke);
        }
      });
  }
  done(): THREE.Mesh {
    this.mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    this.mesh.geometry.setAttribute('what', new THREE.Float32BufferAttribute(this.what, 3));
    this.mesh.visible = this.pos.length > 0;
    return this.mesh;
  }
  /** `red`: seconds until it may go; otherwise until it has to stop. */
  set(arm: number, seconds: number, red: boolean): void {
    this.now[arm] = seconds < 0 ? -1 : Math.min(99, seconds) + (red ? 100 : 0);
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
