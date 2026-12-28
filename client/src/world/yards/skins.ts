import * as THREE from 'three';
import { rng } from '../geo';
import { loadPbr, PBR, pbrGlsl, pbrUniforms, type PbrSet } from '../pbr';
import { lampLit } from '../shared';
import { resimBirak } from '../../telefon/bellek';

/** Pictures for walls and fences, one layer each. Fences (from `tel` on) are see-through and always as high as the picture. */
export const SKIN = { siva: 0, briket: 1, tas: 2, tugla: 3, mazi: 4, sac: 5, panel: 6, beton: 7, cimcit: 8, tel: 9, demir: 10, demir2: 11, ahsap: 12, file: 13, demirkapi: 14, kafes: 15, pres: 16 } as const;
/** Metres one picture covers; for fences the width only. */
const TILE = [2.6, 0.8, 1.7, 0.8, 1.3, 0.9, 2, 2.2, 1.1, 2.5, 1.5, 1.5, 1.6, 3, 1.6, 1.9, 0.9];
const S = 256;
type G = CanvasRenderingContext2D;
const grey = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;

function paint(g: G, k: number) {
  const r = rng(700 + k), fill = (c: string) => { g.fillStyle = c; g.fillRect(0, 0, S, S); }, spots = (n: number, a: number, lo: number, hi: number, size: number) => { for (let i = 0; i < n; i++) { g.fillStyle = grey(lo + r() * (hi - lo), a); const q = 1 + r() * size; g.fillRect(r() * S, r() * S, q, q); } };
  const line = (x0: number, y0: number, x1: number, y1: number, w: number, c: string) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  const leaves = (n: number, dark: boolean) => { for (let i = 0; i < n; i++) { const x = r() * S, y = r() * S, v = 0.55 + r() * 0.6, a = r() * 6.3, l = dark ? 6 + r() * 6 : 5 + r() * 9; g.strokeStyle = dark ? `rgb(${46 * v},${86 * v},${34 * v})` : `rgb(${52 * v},${112 * v},${40 * v})`; g.lineWidth = dark ? 3 : 1.6; for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]] as const) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); } } };
  switch (k) {
    case 0: fill('#e9e7e2'); spots(900, 0.05, 90, 255, 9); for (let i = 0; i < 16; i++) { const x = r() * S, l = 40 + r() * 150; const q = g.createLinearGradient(0, 0, 0, l); q.addColorStop(0, 'rgba(70,62,50,.16)'); q.addColorStop(1, 'rgba(70,62,50,0)'); g.fillStyle = q; g.fillRect(x, 0, 2 + r() * 9, l); } break;
    case 1: fill('#8d8b86'); for (let y = 0; y < 4; y++) for (let x = -1; x < 2; x++) { const v = 138 + r() * 34; g.fillStyle = `rgb(${v},${v - 2},${v - 7})`; g.fillRect(x * 128 + (y % 2) * 64 + 2, y * 64 + 2, 124, 60); if (x === -1 && y % 2) { g.fillRect(S - 64 + 2, y * 64 + 2, 124, 60); } } spots(2600, 0.12, 40, 220, 2); break;
    case 2: fill('#8a8274'); for (let y = 0; y < 7; y++) { let x = -r() * 20; while (x < S) { const w = 26 + r() * 34, h = 30 + r() * 6, v = 130 + r() * 70; g.fillStyle = `rgb(${v},${v * 0.94},${v * 0.82})`; for (const o of [0, -S]) { g.beginPath(); g.roundRect(x + o + 2, y * 36.6 + 2, w - 3, h - 1, 9); g.fill(); } x += w; } } spots(1500, 0.09, 30, 240, 3); break;
    case 3: fill('#a9a196'); for (let y = 0; y < 4; y++) for (let x = -1; x < 3; x++) { const v = 0.85 + r() * 0.3, ox = x * 85.4 + (y % 2) * 42.7, w = 81; g.fillStyle = `rgb(${188 * v},${98 * v},${66 * v})`; g.fillRect(ox + 2, y * 64 + 3, w, 58); g.fillStyle = 'rgba(80,30,14,.28)'; for (let q = 1; q < 6; q++) g.fillRect(ox + 2, y * 64 + 3 + q * 9.6, w, 2.4); } spots(900, 0.1, 40, 230, 3); break;
    case 4: fill('#22371c'); leaves(2600, true); break;
    case 5: { for (let x = 0; x < S; x++) { const v = 176 + 58 * Math.sin((x / S) * Math.PI * 2 * 9); g.fillStyle = grey(v | 0); g.fillRect(x, 0, 1, S); } for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(120,62,28,${0.08 + r() * 0.16})`; g.fillRect(r() * S, r() * S * 0.5, 4 + r() * 16, 60 + r() * 140); } break; }
    case 6: fill('#b9b6ae'); for (let y = 0; y < 4; y++) { line(0, y * 64, S, y * 64, 3, 'rgba(60,58,52,.55)'); line(0, y * 64 + 3, S, y * 64 + 3, 1.5, 'rgba(255,255,255,.35)'); } g.fillStyle = '#a09d95'; g.fillRect(0, 0, 20, S); line(21, 0, 21, S, 2, 'rgba(50,48,42,.6)'); spots(1500, 0.07, 40, 240, 5); break;
    case 7: fill('#b4b1a9'); spots(2200, 0.08, 60, 235, 6); for (let i = 0; i < 3; i++) line(0, 40 + i * 85, S, 40 + i * 85, 1.4, 'rgba(70,68,62,.3)'); break;
    case 8: fill('#2c5a24'); leaves(3400, false); break;
case 15: { g.strokeStyle = '#fff'; g.lineWidth = 13; g.strokeRect(6, 6, S - 12, S - 16); g.lineWidth = 9; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = 38 + i * 60, y = 48 + j * 78; g.beginPath(); g.moveTo(x, y - 40); g.lineTo(x + 30, y); g.lineTo(x, y + 40); g.lineTo(x - 30, y); g.closePath(); g.stroke(); } g.fillStyle = '#fff'; g.fillRect(0, 0, 22, S); break; }
    case 16: fill('#b7aa9c'); for (let y = 0; y < 12; y++) for (let x = -1; x < 4; x++) { const v = 0.8 + r() * 0.4; g.fillStyle = `rgb(${158 * v},${78 * v},${58 * v})`; g.fillRect(x * 64 + (y % 2) * 32 + 1.5, y * 21.33 + 1.5, 61, 18.3); } spots(900, 0.08, 30, 230, 3); break;
    // see-through ones: the picture runs from the ground (bottom) to the top edge
    case 9: { const c = '#a9b0ae'; for (let i = -33; i < 33; i++) { line(i * 8, 14, i * 8 + S, S + 14, 1.05, c); line(i * 8, 14 + S, i * 8 + S, 14, 1.05, c); } g.clearRect(0, 0, S, 12); for (const y of [13, 130, S - 6]) line(0, y, S, y, 1.6, '#8f9694'); g.fillStyle = '#7f8684'; g.fillRect(0, 0, 6, S); break; }
    case 10: { g.fillStyle = '#fff'; for (const y of [22, S - 26]) g.fillRect(0, y, S, 9); for (let i = 0; i < 12; i++) { const x = i * 21.33 + 8; g.fillRect(x, 8, 6, S - 14); g.beginPath(); g.moveTo(x - 2, 10); g.lineTo(x + 3, 0); g.lineTo(x + 8, 10); g.fill(); } g.fillRect(0, 0, 9, S); break; }
    case 11: { g.fillStyle = '#fff'; for (const y of [8, 84, S - 24]) g.fillRect(0, y, S, 9); for (let i = 0; i < 9; i++) g.fillRect(i * 28.4 + 12, 8, 6, S - 26); g.strokeStyle = '#fff'; g.lineWidth = 5; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(i * 28.4 + 29, 50, 11, 0, 7); g.stroke(); } g.fillRect(0, 0, 11, S); break; }
    case 12: { for (let i = 0; i < 8; i++) { const v = 0.8 + r() * 0.35, x = i * 32 + 3, t = 6 + r() * 14; g.fillStyle = `rgb(${156 * v},${122 * v},${86 * v})`; g.beginPath(); g.moveTo(x, S); g.lineTo(x, t + 12); g.lineTo(x + 12, t); g.lineTo(x + 24, t + 12); g.lineTo(x + 24, S); g.fill(); } g.fillStyle = '#7d5f40'; g.fillRect(0, 70, S, 14); g.fillRect(0, 190, S, 14); break; }
    case 13: { const c = '#3d7a52'; for (let i = 0; i < 24; i++) { line(i * 10.7, 0, i * 10.7, S, 1.1, c); line(0, i * 10.7, S, i * 10.7, 1.1, c); } g.fillStyle = '#d9dcda'; g.fillRect(0, 0, 7, S); g.fillRect(0, 0, S, 4); g.fillRect(0, 128, S, 3); break; }
    case 14: { g.fillStyle = '#fff'; g.fillRect(0, 0, S, 12); g.fillRect(0, S - 30, S, 12); g.fillRect(0, 150, S, 10); g.fillRect(0, 0, 13, S - 18); g.fillRect(S - 13, 0, 13, S - 18); g.fillStyle = '#e6e6e6'; g.fillRect(13, 160, S - 26, S - 190); for (let i = 1; i < 9; i++) g.fillRect(i * 28.4 - 3, 12, 6, 140); break; }
  }
}
export function skins(): THREE.DataArrayTexture {
  const n = TILE.length, data = new Uint8Array(S * S * 4 * n), c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true })!;
  for (let k = 0; k < n; k++) { g.clearRect(0, 0, S, S); paint(g, k); const d = g.getImageData(0, 0, S, S).data; for (let y = 0; y < S; y++) data.set(d.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), (k * S + y) * S * 4); // first row = bottom
    // colour under clear pixels, so that small sizes do not get dark rims
    if (k >= 9 && k < 16) { let R = 0, G2 = 0, B = 0, m = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3]! > 200) { R += d[i]!; G2 += d[i + 1]!; B += d[i + 2]!; m++; } for (let i = k * S * S * 4, e = i + S * S * 4; i < e; i += 4) if (data[i + 3]! < 30) { data[i] = R / m; data[i + 1] = G2 / m; data[i + 2] = B / m; } } }
  const t = new THREE.DataArrayTexture(data, S, S, n); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return resimBirak(t);
}

const GLSL = /* glsl */ `attribute vec4 aX; varying vec3 vSkin; varying vec2 vWall;`;
/** aX: layer, length and height in metres, 1 = with a coping. The box is the unit box x 0..1, y 0..1, z -.5...5. */
const VERT = /* glsl */ `{ vec3 an=abs(normal); float T=length(instanceMatrix[2].xyz); bool thin=aX.x>8.5&&aX.x<15.5;
  vec2 q=an.x>.5?vec2(position.z*T,position.y*aX.z):an.y>.5?vec2(position.x*aX.y,position.z*T):vec2(position.x*aX.y,position.y*aX.z); float tile=uTile[int(aX.x+.5)];
  vSkin=vec3(thin?vec2(position.x*max(1.,floor(aX.y/tile+.5)),position.y):q/tile,aX.x); vWall=vec2(an.y>.5?-1.:position.y*aX.z,aX.w>.5&&!thin?aX.z:-9.); if(thin&&an.z<.5) vWall.x=-5.; }`;
/** Photo materials for the solid skins: the first name that exists is taken, the painted picture stays where there is none. */
const PHOTO: Partial<Record<keyof typeof SKIN, string[]>> = { siva: ['siva_eski', 'siva'], tas: ['moloz', 'kesme_tas'], tugla: ['tugla_delikli'], briket: ['briket'], pres: ['tugla'], beton: ['beton_ham', 'beton'], panel: ['beton_ham', 'beton'], sac: ['oluklu'] };
export function wallMaterial(map: THREE.DataArrayTexture) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, envMapIntensity: 0.7 }); m.alphaToCoverage = true; let set: PbrSet | null = null, asked = false, gone = false; const of = Array.from({ length: TILE.length }, () => -1);
  m.onBeforeCompile = (s) => {
    s.uniforms.uSkin = { value: map }; s.uniforms.uTile = { value: TILE }; lampLit(s, 1.1); const photo = set;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${GLSL} uniform float uTile[${TILE.length}]; varying vec2 vMet;`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT.replace('vSkin=', 'vMet=q; vSkin=')}`);
    if (photo) { Object.assign(s.uniforms, pbrUniforms(photo)); s.uniforms.uPhoto = { value: of }; }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSkin; varying vec2 vWall; varying vec2 vMet; uniform mediump sampler2DArray uSkin;${photo ? `uniform int uPhoto[${TILE.length}];\n${pbrGlsl(photo.layer)}` : ''}`).replace('#include <map_fragment>', /* glsl */ `
      if(vWall.x<-4.) discard; int kind=int(vSkin.z+.5); vec4 k=texture(uSkin,vec3(vSkin.xy,float(kind))); bool thin=vSkin.z>8.5&&vSkin.z<15.5; if(thin){ if(k.a<.07) discard; diffuseColor.a=min(1.,k.a*1.25); }
      ${photo ? `vec2 mx=dFdx(vMet), my=dFdy(vMet); int pl=uPhoto[kind]; Pbr ph; if(pl>=0){ ph=pbrAt(pl,vMet,mx,my); diffuseColor.rgb=(kind==${SKIN.siva}||kind==${SKIN.sac}?pbrTint(ph,pl,diffuseColor.rgb):ph.color*diffuseColor.rgb)*mix(.55,1.,ph.ao); if(vWall.x>=0.) { ph.color=diffuseColor.rgb; pbrWallDirt(ph,vMet,vWall.x-.35,vWall.y>0.?max(0.,vWall.y-vWall.x):.6,.8); diffuseColor.rgb=ph.color; } } else` : ''} diffuseColor.rgb*=k.rgb;
      if(!thin){ if(vWall.y>0.&&(vWall.x<0.||vWall.x>vWall.y-.07)) diffuseColor.rgb=mix(vec3(.5,.49,.46),diffuseColor.rgb,.25); if(vWall.x>=0.) diffuseColor.rgb*=mix(.7,1.,smoothstep(.25,.7,vWall.x)); }`);
    if (photo) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n if(pl>=0) roughnessFactor=ph.rough;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { vec3 nn=normal; if(pl>=0) nn=pbrView(ph,normal,-vViewPosition,vMet,1.1); normal=nn; }');
  };
  /** Fetches the photo materials once. While loading it is waited for: they need another shader, and changing it later would make the walls disappear until that one is translated. The pictures themselves follow. */
  const fetchPhotos = async (renderer: THREE.WebGLRenderer): Promise<void> => {
    if (asked) return; asked = true; await Promise.resolve(); const names: string[] = []; for (const [k, l] of Object.entries(PHOTO)) { const n = l.find((v) => PBR[v]); if (n) { names.push(n); of[SKIN[k as keyof typeof SKIN]] = [...new Set(names)].indexOf(n); } }
    if (names.length) await loadPbr(names, { res: 512, renderer }).then((v) => { if (gone) { v.dispose(); return; } set = v; m.customProgramCacheKey = () => 'mahalle-foto'; m.needsUpdate = true; }).catch((e: unknown) => console.warn('Bahçe duvarı dokuları yüklenemedi', e));
  };
  m.addEventListener('dispose', () => { gone = true; set?.dispose(); });
  return { material: m, fetchPhotos };
}
/** Shadows of the solid parts only; a wire fence hardly throws one. */
export function wallDepth() { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aX;').replace('#include <project_vertex>', '#include <project_vertex>\n if(aX.x>8.5&&aX.x<15.5) gl_Position=vec4(2.,2.,2.,1.);'); }; return m; }
export function unitBox() { const g = new THREE.InstancedBufferGeometry(), b = new THREE.BoxGeometry(1, 1, 1); b.translate(0.5, 0.5, 0); const idx = Array.from(b.index!.array); idx.splice(18, 6); g.setIndex(idx); g.setAttribute('position', b.getAttribute('position')); g.setAttribute('normal', b.getAttribute('normal')); return g; } // no underside
