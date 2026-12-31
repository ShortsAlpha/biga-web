import * as THREE from 'three';

/**
 * Changes to three's shared shader pieces, made once when this module is imported and before any material is compiled:
 *  - tone mapping: scene materials either write a compressed picture for the passes after them (so that 4x MSAA averages
 *    values as the eye sees them and 32 bits a pixel are enough), or, on `dusuk`, the finished picture straight to the screen;
 *  - fog: thin summer haze that thickens with distance, thins with height and glows towards the sun;
 *  - reflections: strength and colour of what paint and glass mirror, apart from the soft light of the surroundings.
 * Materials keep their own code; only the pieces behind `#include <...>` change.
 */

/**
 * One block of values that all materials read by reference:
 * [0] direction of the sun, haze per metre · [1] glow of the haze towards the sun, haze per metre of height
 * [2] white balance, night 0..1 · [3] reflection strength, height of the town's ground, colourfulness of the soft light, 1 = old picture
 * [5] snow, 0..1 (kar.ts) · 1 while the surroundings are photographed (probe.ts)
 * [4] colour of the haze: the horizon of the sky, a little greyer · how much of the plain distance fog stays
 */
export const VIEW = new Float32Array(24);
VIEW.set([0, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 1, 20, 1, 0, 0, 0, 0, 0]);
const uView = { value: VIEW };
const DECL = '#ifndef HAS_VIEW\n#define HAS_VIEW\nuniform vec4 uView[6];\n#endif\n';

/** Scene light (exposed) to screen colour, linear: soft shoulder, light toe, bright colours fade to white as on film. */
export const LOOK_GLSL = /* glsl */ `
vec3 lookCurve(vec3 x){ return clamp((x*(2.43*x+.06))/(x*(2.36*x+.62)+.14),0.,1.); }
vec3 bigaLook(vec3 c, vec3 wb, float night){
  c*=wb; float l=dot(c,vec3(.2126,.7152,.0722));
  // Lamps and signs keep their hue up to a point, then burn out
  c=mix(c,vec3(l),smoothstep(1.2,9.,l)*.55);
  vec3 a=lookCurve(c*.84); float m=lookCurve(vec3(l*.84)).x; vec3 b=c*(m/max(l,1e-4));
  c=mix(a,min(b,vec3(1.)),.35);
  float g=dot(c,vec3(.2126,.7152,.0722)); c=max(vec3(g)+(c-g)*mix(1.04,1.02,night),0.);
  // Shade a little cooler, light a little warmer; by night the dark turns blue
  vec3 lo=mix(vec3(.985,1.,1.02),vec3(.8,.96,1.32),night), hi=mix(vec3(1.02,1.,.965),vec3(1.01,1.,.97),night);
  return c*mix(lo,hi,smoothstep(0.,.42,g));
}
`;

let done = false;
export function install(): void {
  if (done) return; done = true;
  const C = THREE.ShaderChunk as Record<string, string>;
  const swap = (chunk: string, from: string, to: string) => {
    if (!C[chunk]!.includes(from)) { console.warn(`render: ${chunk} değişmiş, "${from.slice(0, 40)}" yok`); return; }
    C[chunk] = C[chunk]!.replace(from, to);
  };
  swap('tonemapping_pars_fragment', 'vec3 CustomToneMapping( vec3 color ) { return color; }', `${DECL}${LOOK_GLSL}
vec3 CustomToneMapping(vec3 c){
  if(uView[3].w>.5) return ACESFilmicToneMapping(c); // as before this folder, for comparisons
  c=min(max(c,vec3(0.)),vec3(400.))*abs(toneMappingExposure);
  if(toneMappingExposure<0.) return min(c,vec3(60.))/(1.+min(c,vec3(60.)));      // read back in the passes: x/(1-x)
  vec3 wb=uView[2].rgb; if(wb.g<=0.) wb=vec3(1.); return bigaLook(c,wb,uView[2].w);
}`);

  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogRay;\n#endif\n';
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogRay = mvPosition.xyz * mat3( viewMatrix );\n#endif\n';
  C.fog_pars_fragment = `#ifdef USE_FOG\n${DECL} uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogRay;
  #ifdef FOG_EXP2\n uniform float fogDensity;\n #else\n uniform float fogNear; uniform float fogFar;\n #endif
#endif\n`;
  C.fog_fragment = /* glsl */ `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  vec3 fogAir = fogColor;
  if ( uView[0].w > 0.0 ) {
    float hd = length( vFogRay ); vec3 hr = vFogRay / max( hd, 1e-3 );
    float hk = uView[1].w * vFogRay.y, he = abs( hk ) > 1e-3 ? ( 1.0 - exp( - hk ) ) / hk : 1.0;
    float haze = 1.0 - exp( - uView[0].w * hd * he * exp( - uView[1].w * max( cameraPosition.y - uView[3].y, 0.0 ) ) );
    // Far hills keep some of their own green and brown; what covers them is the colour of the sky just above them, not a blue of its own
    fogFactor = 1.0 - pow( 1.0 - fogFactor, uView[4].w ) * ( 1.0 - haze ); fogAir = uView[4].rgb;
    float hs = max( dot( hr, uView[0].xyz ), 0.0 ); hs *= hs; fogAir += uView[1].rgb * hs * hs * hs;
    // three lays the fog over the finished colour, so the air has to go through the same tone and colour steps first
    #ifdef TONE_MAPPING
      fogAir = toneMapping( fogAir );
    #endif
    fogAir = linearToOutputTexel( vec4( fogAir, 1.0 ) ).rgb;
  }
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogAir, fogFactor );
#endif\n`;

  // viewReflection(direction in the world, roughness): what a mirror there would show; for materials that mix their own glass
  C.envmap_physical_pars_fragment = `${DECL}${C.envmap_physical_pars_fragment!}
#define HAS_VIEW_REFLECTION
vec3 viewReflection( vec3 dir, float rough ) {
	#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
		vec3 c = textureLod( envMap, envMapRotation * dir, roughnessToMip( rough ) ).rgb * envMapIntensity;
		return c * max( uView[3].x, 1.0 );
	#else
		return vec3( 0.0 );
	#endif
}
`;
  // Mirrored light keeps its colours; the soft light of the sky is less blue than the sky itself, as the eye and a camera set for daylight see it
  swap('envmap_physical_pars_fragment', 'return PI * envMapColor.rgb * envMapIntensity;', 'if ( uView[3].z > 0.0 ) envMapColor.rgb = mix( vec3( dot( envMapColor.rgb, vec3( 0.25, 0.62, 0.13 ) ) ), envMapColor.rgb, uView[3].z );\n\t\t\treturn PI * envMapColor.rgb * envMapIntensity;');
  swap('envmap_physical_pars_fragment', 'return envMapColor.rgb * envMapIntensity;', 'return envMapColor.rgb * envMapIntensity * max( uView[3].x, 1.0 );');

  // Every stock material gets the values by reference (a typed array is not copied when three clones uniforms)
  for (const s of Object.values(THREE.ShaderLib)) (s.uniforms as Record<string, unknown>).uView = uView;
  (THREE.UniformsLib.fog as Record<string, unknown>).uView = uView;
}
/** Hand-written materials that use three's tone mapping or fog pieces get the values too. */
export function adopt(m: THREE.Material): boolean {
  const s = m as THREE.ShaderMaterial;
  if (!s.isShaderMaterial || s.uniforms.uView || !/tonemapping_fragment|fog_fragment/.test(s.fragmentShader)) return false;
  s.uniforms.uView = uView; s.needsUpdate = true; return true;
}
/** Like a second exposure on the same film: brightens, but never beyond white. For colours that are already multiplied by their alpha. */
function screen(m: THREE.Material): void {
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneMinusDstColorFactor; m.blendDst = THREE.OneFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
}
/**
 * Light that is painted onto the road (the headlight pools of other cars). Added up in the compressed picture it would run
 * into pure white with a hard rim; laid over it like a second exposure it stays below white, and its rim is faded.
 */
export function lightOnRoad(m: THREE.Material): boolean {
  const h = m as THREE.ShaderMaterial; if (h.isShaderMaterial && h.blending === THREE.AdditiveBlending && h.uniforms.uNight && h.uniforms.uH) { screen(h); return false; } // the glow around street lamps, for the same reason
  const b = m as THREE.MeshBasicMaterial; if (!b.isMeshBasicMaterial || b.blending !== THREE.AdditiveBlending || !b.map) return !!m.userData.lightOnRoad;
  b.userData.lightOnRoad = true; screen(b); b.premultipliedAlpha = true; b.color.setRGB(1, 0.66, 0.34); // deeper than it looks: the compressed picture washes it out to warm white
  b.onBeforeCompile = (s) => {
    // The pool is flat and the road is not: compared with the road as if it lay 30 cm higher, so that a rise does not cut it off
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    { vec3 e = mvPosition.xyz; float d = length( e ), down = abs( dot( e / d, viewMatrix[1].xyz ) ); vec4 q = projectionMatrix * vec4( e * max( 0.3, 1.0 - 0.3 / max( down, 0.07 ) / d ), 1.0 ); gl_Position.z = q.z / q.w * gl_Position.w; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n { vec2 e=abs(vMapUv*2.-1.); float f=(1.-smoothstep(.25,1.,e.x))*(1.-smoothstep(.45,1.,e.y)); diffuseColor.a*=f*f*(3.-2.*f); }');
  };
  b.customProgramCacheKey = () => 'isik-havuzu'; b.needsUpdate = true; return true;
}
install();
