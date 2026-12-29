import * as THREE from 'three';
import { TEL } from '../telefon/butce';

/**
 * GLSL: a number for the corner `p` of a noise cell. Four cells share a corner and reach it by different sums; `h` (fract(sin(x)*43758.)) turns
 * the last bit of difference into another number altogether, and on many phones the clouds had straight edges along the cells. So the
 * corner is rounded first; phones count in whole numbers, which leaves nothing to the graphics chip.
 */
export const CORNER = TEL.on ? 'float k(vec2 p){ uvec2 q=uvec2(ivec2(floor(p+.5)))*uvec2(1597334673u,3812015801u); return float((q.x^q.y)*1597334673u)*(1./4294967295.); }' : 'float k(vec2 p){ return h(floor(p+.5)); }';

/** Values every world material reads; one object, so one assignment per frame reaches all shaders. */
export const U = {
  uTime: { value: 0 },
  uDay: { value: new THREE.Color(0) },                     // sky light that passes through leaves
  uNoise: { value: null as THREE.Texture | null },         // tileable noise, see noisePicture
  uNight: { value: 0 },                                    // 0 day .. 1 night (lamps on)
  uLamp: { value: null as THREE.Texture | null },          // lamp light on the ground, from above
  uLampBox: { value: new THREE.Vector4(0, 0, 1, 1) },      // minX, minZ, 1/width, 1/depth
  uLampColor: { value: new THREE.Color(1, 0.72, 0.42) },
};
/** GLSL: light of the street lamps at a world position, fading above lamp height. */
export const LAMP_GLSL = /* glsl */ `
uniform float uNight; uniform sampler2D uLamp; uniform vec4 uLampBox; uniform vec3 uLampColor;
vec3 lampLight(vec3 p, float ground){ if(uNight<=0.0) return vec3(0.0); float l=texture2D(uLamp,(p.xz-uLampBox.xy)*uLampBox.zw).r; return uLampColor*l*uNight*ground; }
`;
type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
/** Adds street lamp light to a stock material (props, trees). */
export function lampLit(s: Shader, strength = 1.1) {
  Object.assign(s.uniforms, { uNight: U.uNight, uLamp: U.uLamp, uLampBox: U.uLampBox, uLampColor: U.uLampColor, uTime: U.uTime });
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', `#include <project_vertex>
    { vec4 q=vec4(transformed,1.0);
    #ifdef USE_INSTANCING
      q=instanceMatrix*q;
    #endif
      vWp=(modelMatrix*q).xyz; }`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;${LAMP_GLSL}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb*lampLight(vWp,${strength.toFixed(2)});`);
}
