import { KAR_ZEMIN, karli } from '../render/kar';
import * as THREE from 'three';
import type { WorldData } from '@shared/world';
import { L, type MeshData } from './layers';
import { SQUARE } from './places';
import { CORNER, LAMP_GLSL, U } from './shared';
import { FRAG, FRAG_FAR, FRAG_HEAD, VERT_HEAD } from './groundShader';
import type { GroundSet } from './materials';
import { programsOf } from '../render/programs';
import { noisePicture } from './textures';
import { CELL, CHUNK, type Surface } from './surface';
import { TEL } from '../telefon/butce';
import { resimBirak } from '../telefon/bellek';

/** Ground material: satellite colour far away, generated materials close up. One program for terrain, streets, bridges and walls. */

/** What draws the satellite pictures and reads them back; asked for before the big shaders, or it would wait behind them. */
export function orderPainters(renderer: THREE.WebGLRenderer): Promise<void> {
  const rt = new THREE.WebGLRenderTarget(1, 1), map = new THREE.Texture(), scene = new THREE.Scene(), g = new THREE.PlaneGeometry(2, 2); for (const m of [new THREE.MeshBasicMaterial({ map, toneMapped: false, depthTest: false, side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ map, toneMapped: false })]) scene.add(new THREE.Mesh(g, m));
  return programsOf(renderer).order(() => { const old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(scene, new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1)); renderer.setRenderTarget(old); });
}

/** Draws satellite pictures of one resolution into a single texture whose first row is the north edge (v grows with z). */
export async function satellite(renderer: THREE.WebGLRenderer, data: WorldData, base: string, res: 'low' | 'high', maxSize: number) {
  let list = data.sat.filter((s) => s.res === res); if (!list.length) return null;
  const box = [Math.min(...list.map((s) => s.minX)), Math.min(...list.map((s) => s.minZ)), Math.max(...list.map((s) => s.maxX)), Math.max(...list.map((s) => s.maxZ))] as const, w = box[2] - box[0], h = box[3] - box[1];
  const load = async (file: string, tries = 4) => { // a picture that will not load or decode is asked for again, then left out
    for (let k = 0; k < tries; k++) { try { const r = await fetch(base + file, k ? { cache: 'reload' } : {}); if (!r.ok) throw new Error(String(r.status)); return await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none' }); } catch (e) { if (k === tries - 1) console.warn('Uydu karosu atlandı', file, e); else await new Promise((n) => setTimeout(n, 250 * 2 ** k)); } }
    return null;
  };
  // Phones: one small picture instead of up to 89, which unpacked at the same time would take 400 MB (tools/telefon.mjs). Without it the coarse one has to do
  const small = TEL.on ? await load(`sat/telefon-${res}.webp`, 1) : null; if (TEL.on && !small && res === 'high') return null;
  if (small) list = [{ file: '', res, minX: box[0], minZ: box[1], maxX: box[2], maxZ: box[3] }];
  const got = (await Promise.all(list.map(async (s) => ({ s, pic: small ?? (await load(s.file)) })))).filter((q): q is { s: (typeof list)[number]; pic: ImageBitmap } => !!q.pic); if (!got.length) return null;
  const pics = got.map((q) => q.pic); list = got.map((q) => q.s);
  const m = Math.min(...list.map((s, i) => (s.maxX - s.minX) / pics[i]!.width)), size = Math.min(maxSize, renderer.capabilities.maxTextureSize), k = Math.min(1 / m, size / w, size / h);
  const rt = new THREE.WebGLRenderTarget(Math.round(w * k), Math.round(h * k), { colorSpace: THREE.SRGBColorSpace, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 });
  const cam = new THREE.OrthographicCamera(box[0], box[2], -box[3], -box[1], -1, 1), scene = new THREE.Scene(), junk: { dispose(): void }[] = [];
  list.forEach((s, i) => { const t = new THREE.Texture(pics[i]); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; const g = new THREE.PlaneGeometry(s.maxX - s.minX + 0.5, s.maxZ - s.minZ + 0.5), mt = new THREE.MeshBasicMaterial({ map: t, toneMapped: false, depthTest: false, side: THREE.DoubleSide, ...(small && res === 'high' ? { transparent: true, blending: THREE.NoBlending } : {}) /* the one small picture has holes: they must stay empty, not black */ }), q = new THREE.Mesh(g, mt); q.position.set((s.minX + s.maxX) / 2, -(s.minZ + s.maxZ) / 2, 0); scene.add(q); junk.push(t, g, mt); });
  const put = () => { // where no picture lies the target stays empty (alpha 0) and the coarse picture shows
    const old = renderer.getRenderTarget(), tint = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    renderer.setClearColor(0, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(old); renderer.setClearColor(tint, alpha);
  };
  await programsOf(renderer).order(put); put();
  junk.forEach((j) => j.dispose()); pics.forEach((p) => p.close());
  return { rt, box: new THREE.Vector4(box[0], box[1], 1 / w, 1 / h) };
}

/** The municipality square drawn from above: pale concrete, brick-red bands and patches, thin dark lines fanning out from the door. */
export function squareTexture(): THREE.Texture {
  const S = TEL.on && TEL.kademe < 2 ? 768 : 1536, c = document.createElement('canvas'); c.width = S; c.height = Math.round((S * SQUARE.h) / SQUARE.w); const g = c.getContext('2d')!, k = S / SQUARE.w;
  g.setTransform(k, 0, 0, k, -SQUARE.x * k, -SQUARE.z * k);
  const poly = (p: number[], f: string) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.closePath(); g.fillStyle = f; g.fill(); }, line = (p: number[], w: number, f: string) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.lineWidth = w; g.strokeStyle = f; g.stroke(); };
  const PALE = '#c9c2b4', RED = '#a2715c', DARK = '#4a4744', LIGHT = '#d9d4c8';
  g.fillStyle = PALE; g.fillRect(SQUARE.x, SQUARE.z, SQUARE.w, SQUARE.h);
  poly([284, 125, 312, 128.5, 330, 124.5, 346, 124.5, 356, 131, 392, 134, 392, 172, 284, 172], RED); // band along the building
  g.fillStyle = PALE; g.beginPath(); g.ellipse(338, 133.5, 12, 7.5, 0, 0, 7); g.fill(); g.lineWidth = 0.5; g.strokeStyle = LIGHT; g.stroke();
  poly([290, 131, 296, 127.4, 312, 127.6, 318, 134, 312, 137, 292, 137], LIGHT);
  poly([356, 119, 378, 112, 378, 116, 357, 124], RED); poly([327, 93, 329.4, 93, 329.4, 124, 327, 124], RED); poly([286, 108, 327, 111, 327, 113.4, 286, 110.6], RED);
  for (const [x, z] of [[316, 118], [308, 116], [300, 118.5], [293, 115], [318, 101], [306, 102], [294, 101]] as const) poly([x - 1.9, z - 1.5, x + 1.9, z - 1.5, x + 1.9, z + 1.5, x - 1.9, z + 1.5], '#ab7a60');
  for (const [x, z] of [[327.5, 92], [346, 92], [366, 91.4], [378, 104], [286, 100], [286, 118]] as const) line([338 + (x - 338) * 0.18, 134 + (z - 134) * 0.18, x, z], 0.28, DARK);
  line([286, 97, 326, 93, 366, 91.5, 375, 95, 378, 118.5], 0.7, LIGHT); line([353, 131.5, 389, 121.5], 1.2, LIGHT);
  g.lineWidth = 0.05; g.strokeStyle = 'rgba(60,55,50,.35)'; for (let x = 282; x < 394; x += 1.2) line([x, 86, x, 170], 0.04, 'rgba(70,64,58,.28)'); for (let z = 86; z < 170; z += 1.2) line([282, z, 394, z], 0.04, 'rgba(70,64,58,.28)');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; return resimBirak(t);
}

/** Noise for wear and variation, read from a picture: cheaper to run and far quicker to compile than computing it. */
export function noiseTexture() { const t = new THREE.DataTexture(noisePicture(), 256, 256); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }
export interface GroundTextures { set: GroundSet; noise: THREE.Texture; low: THREE.Texture | null; lowBox: THREE.Vector4; high: THREE.Texture | null; highBox: THREE.Vector4; square: THREE.Texture }
/** `far`: the coarse mesh that shows wherever no detailed tile is ready. */
export function groundMaterial(t: GroundTextures, o: { paint?: boolean; far?: { mask: THREE.Texture | null } } = {}) {
  // Phones: no surroundings to mirror anyway, and far fewer steps per pixel
  const m = TEL.on ? (new THREE.MeshLambertMaterial() as unknown as THREE.MeshStandardMaterial) : new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.5 }); if (TEL.on) m.defines = { ...m.defines, GROUND_LITE: '' };
  if (o.paint) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; } else if (o.far) { m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 2; }
  const uniforms = { ...U, uNoise: { value: t.noise }, uCol: { value: t.set.color }, uNrm: { value: t.set.normal }, uOrh: { value: t.set.orh }, uIdx: { value: t.set.index }, uM: { value: t.set.metres }, uAvg: { value: t.set.avg }, uSatLow: { get value() { return t.low; } }, uSatHigh: { get value() { return t.high ?? t.low; } }, uLowBox: { get value() { return t.lowBox; } }, uHighBox: { get value() { return t.highBox; } }, uHasHigh: { get value() { return t.high ? 1 : 0; } }, uSquare: { value: t.square }, uPhoto: { value: t.set.photo ? 1 : 0 }, uMask: { get value() { return o.far?.mask ?? null; } } }; // read when drawn: the satellite picture and the mask come later than the shader
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT_HEAD}${o.far ? 'uniform sampler2D uMask; attribute vec2 tile;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vLay=lay.x; vUse=lay.yzw; vRun=run; vWn=normal; vWp=(modelMatrix*vec4(transformed,1.0)).xyz;${o.far ? ' if(tile.x>=0.0&&texelFetch(uMask,ivec2(tile+.5),0).r>.5) transformed=vec3(0.0,-9999.0,0.0);' : ''}`);
    s.fragmentShader = karli(s.fragmentShader, o.far ? 'room=.8;' : KAR_ZEMIN).replace('#include <common>', `#include <common>\nfloat gLamp=1.;\n${FRAG_HEAD}${LAMP_GLSL}`).replace('#include <map_fragment>', o.far ? FRAG_FAR : FRAG)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
      .replace('#include <normal_fragment_maps>', 'if(dot(gSlope.xy,gSlope.xy)>1e-5){ vec3 wn=normalize(vWn),px=gPx,py=gPy; float det=gDx.x*gDy.y-gDy.x*gDx.y; if(abs(det)>1e-11){ vec3 T=(px*gDy.y-py*gDx.y)/det,B=(py*gDx.x-px*gDy.x)/det; T/=max(1.,length(T)); B/=max(1.,length(B)); normal=normalize((viewMatrix*vec4(normalize(wn+T*gSlope.x+B*gSlope.y),0.)).xyz); } }')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=gAo; reflectedLight.indirectSpecular*=gAo*gAo; reflectedLight.directDiffuse*=mix(1.,gAo,.35);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*lampLight(vWp,.8*gLamp);');
  };
  m.customProgramCacheKey = () => 'zemin' + (o.far ? 'uzak' : ''); return m;
}

/** Oil and water marks: they darken what lies below. */
export function stainMesh(d: { pos: Float32Array; uv: Float32Array }) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2)); g.computeBoundingSphere();
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, toneMapped: false,
    vertexShader: 'varying vec2 u; varying float d; void main(){ u=uv; vec4 p=modelViewMatrix*vec4(position,1.); d=-p.z; gl_Position=projectionMatrix*p; }',
    fragmentShader: `varying vec2 u; varying float d; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } ${CORNER} float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(k(i),k(i+vec2(1,0)),f.x),mix(k(i+vec2(0,1)),k(i+vec2(1,1)),f.x),f.y); }
      void main(){ float id=floor((u.x+2.)/4.); vec2 p=vec2(u.x-id*4.,u.y); vec2 q=p*2.3+id*7.7; float e=length(p)+(n(q)-.5)*.75+(n(q*3.1)-.5)*.3; float a=smoothstep(.85,.25,e)*(.55+.45*h(vec2(id,2.)))*(1.-smoothstep(35.,70.,d)); float drops=step(.87,n(p*9.+id))*smoothstep(1.,.5,length(p)); a=max(a,drops*.5*(1.-smoothstep(20.,40.,d))); gl_FragColor=vec4(mix(vec3(1.),vec3(.36,.35,.35),clamp(a,0.,1.)*.8),1.); }` });
  const q = new THREE.Mesh(g, m); q.renderOrder = 5; return q;
}

export function meshGeometry(d: MeshData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.nrm, 4, true)); g.setAttribute('lay', new THREE.BufferAttribute(d.lay, 4)); g.setAttribute('run', new THREE.BufferAttribute(d.run, 1)); g.setIndex(new THREE.BufferAttribute(d.idx, 1)); g.computeBoundingSphere(); return g;
}

/** Whole world in 25 m cells, in sectors that can be left out when they are not in view, plus a ring of made-up hills outside so that the edge is never seen. */
export async function farGeometry(s: Surface, tick: () => Promise<void>): Promise<THREE.BufferGeometry[]> {
  const g = s.grid, C = (g.cols - 1) * CELL, R = (g.rows - 1) * CELL, nx = Math.round(C / CHUNK), nz = Math.round(R / CHUNK), sectors = new Map<string, { pos: number[]; nrm: number[]; lay: number[]; tile: number[]; idx: number[] }>(), step = 25, q = CHUNK / step;
  const maxX = g.minX + C, maxZ = g.minZ + R;
  const out = (x: number, z: number) => { const cx = Math.min(maxX, Math.max(g.minX, x)), cz = Math.min(maxZ, Math.max(g.minZ, z)), d = Math.hypot(x - cx, z - cz), k = Math.min(1, d / 1800); return s.h(cx, cz) + k * k * (70 + 60 * Math.sin(x * 0.0011 + z * 0.0007) + 45 * Math.sin(z * 0.0019 - x * 0.0008) + 18 * Math.sin(x * 0.0051) * Math.cos(z * 0.0043)); };
  const block = (x0: number, z0: number, n: number, st: number, ti: number, tj: number, h: (x: number, z: number) => number) => {
    const key = Math.floor(x0 / 1500) + ',' + Math.floor(z0 / 1500); let k = sectors.get(key); if (!k) sectors.set(key, (k = { pos: [], nrm: [], lay: [], tile: [], idx: [] })); const { pos, nrm, lay, tile, idx } = k;
    const b = pos.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = x0 + i * st, z = z0 + j * st, e = st * 0.7, ax = h(x - e, z) - h(x + e, z), az = h(x, z - e) - h(x, z + e), l = Math.hypot(ax, 2 * e, az); pos.push(x, h(x, z) - (ti < 0 ? 0 : 0.05), z); nrm.push(ax / l, (2 * e) / l, az / l); lay.push(L.terrain, 255, 0, 0); tile.push(ti, tj); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = b + j * (n + 1) + i, c = a + n + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
  };
  for (let j = 0; j < nz; j++) { await tick(); for (let i = 0; i < nx; i++) block(g.minX + i * CHUNK, g.minZ + j * CHUNK, q, step, i, j, (x, z) => s.h(x, z)); }
  const B = CHUNK * 4, ring = 5; for (let j = -ring; j < Math.ceil(nz / 4) + ring; j++, await tick()) for (let i = -ring; i < Math.ceil(nx / 4) + ring; i++) { // clipped to the outside
    const x0 = g.minX + i * B, z0 = g.minZ + j * B; for (let v = 0; v < 2; v++) for (let u = 0; u < 2; u++) { const x = x0 + (u * B) / 2, z = z0 + (v * B) / 2; if (x >= g.minX && x + B / 2 <= maxX && z >= g.minZ && z + B / 2 <= maxZ) continue; const inside = x + B / 2 > g.minX && x < maxX && z + B / 2 > g.minZ && z < maxZ; if (!inside) block(x, z, 5, 100, -1, -1, out); else for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) { const xx = x + a * CHUNK, zz = z + b * CHUNK; if (xx < maxX && zz < maxZ && xx >= g.minX && zz >= g.minZ) continue; block(xx, zz, 5, 50, -1, -1, out); } }
  }
  return [...sectors.values()].map(({ pos, nrm, lay, tile, idx }) => { const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); o.setAttribute('lay', new THREE.Uint8BufferAttribute(lay, 4)); o.setAttribute('run', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1)); o.setAttribute('tile', new THREE.Float32BufferAttribute(tile, 2)); o.setIndex(idx); o.computeBoundingSphere(); return o; });
}
