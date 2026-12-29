import * as THREE from 'three';
import { files } from '../../files';
import { take } from '../../yukle';
import { programsOf } from '../../render/programs';
import { TEL } from '../../telefon/butce';
import type { Quality } from '../types';

/** Leaf and bark sheets as two array textures (one layer per twig or bark). Shared by trees and greens. */
export interface Sheets { leaf: THREE.Texture; slope: THREE.Texture }
const URL_ = files('tex') + 'bitki/', GRID = 5, COUNT = 25;
const open = new WeakMap<THREE.WebGLRenderer, { p: Promise<Sheets & { rt: THREE.WebGLRenderTarget[] }>; users: number }>();

/** One triangle that covers the target. */
export class Blit {
  private readonly scene = new THREE.Scene(); private readonly cam = new THREE.Camera(); private readonly g = new THREE.BufferGeometry(); readonly mesh: THREE.Mesh;
  constructor(readonly material: THREE.ShaderMaterial) { this.g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.mesh = new THREE.Mesh(this.g, material); this.mesh.frustumCulled = false; this.scene.add(this.mesh); }
  draw(r: THREE.WebGLRenderer) { r.render(this.scene, this.cam); }
  dispose() { this.g.dispose(); this.material.dispose(); }
}
/** Runs GPU work without disturbing the caller's renderer state. */
export function aside(r: THREE.WebGLRenderer, f: () => void) {
  const rt = r.getRenderTarget(), face = r.getActiveCubeFace(), level = r.getActiveMipmapLevel(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), auto = r.autoClear, sh = r.shadowMap.autoUpdate, tm = r.toneMapping; r.shadowMap.autoUpdate = false; r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.setClearColor(0, 0);
  try { f(); } finally { r.setRenderTarget(rt, face, level); r.setClearColor(cc, ca); r.autoClear = auto; r.shadowMap.autoUpdate = sh; r.toneMapping = tm; }
}

/** Copies one cell of the picture into one layer. */
const cellMaterial = (src: THREE.Texture | null, size: number) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { t: { value: src }, cell: { value: new THREE.Vector2() }, n: { value: size } }, vertexShader: 'void main(){ gl_Position=vec4(position,1.); }', fragmentShader: `uniform sampler2D t; uniform vec2 cell; uniform float n; void main(){ vec2 u=gl_FragCoord.xy/n; gl_FragColor=texture2D(t,vec2(cell.x+u.x,cell.y+1.-u.y)/${GRID}.); }` });
export const shrinkMaterial = () => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { t: { value: null } }, vertexShader: 'varying vec2 q; void main(){ q=position.xy*.5+.5; gl_Position=vec4(position,1.); }', fragmentShader: 'uniform sampler2D t; varying vec2 q; void main(){ gl_FragColor=texture2D(t,q); }' });
/** The small programs that prepare the pictures; asked for before the big ones, or they would wait behind them. */
export function orderSmall(r: THREE.WebGLRenderer, more: THREE.Material[]): Promise<void> {
  const rt = new THREE.WebGLRenderTarget(1, 1), blits = [cellMaterial(null, 1), shrinkMaterial()].map((m) => new Blit(m)), g = new THREE.BufferGeometry(); for (const n of ['position', 'normal']) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(9), 3));
  const scene = new THREE.Scene(), cam = new THREE.Camera(); for (const m of more) { const q = new THREE.Mesh(g, m); q.frustumCulled = false; scene.add(q); }
  return programsOf(r).order(() => aside(r, () => { r.setRenderTarget(rt); for (const b of blits) b.draw(r); r.render(scene, cam); }));
}

async function sheet(r: THREE.WebGLRenderer, file: string, srgb: boolean, size: number) {
  const res = await take(URL_ + file); if (!res.ok) throw new Error(`Bitki dokusu okunamadı: ${file} (${res.status})`);
  const bmp = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), src = new THREE.Texture(bmp); src.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; src.flipY = false; src.generateMipmaps = size < 512; src.minFilter = size < 512 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; src.needsUpdate = true;
  const rt = new THREE.WebGLArrayRenderTarget(size, size, COUNT, { depthBuffer: false }), t = rt.texture; t.colorSpace = src.colorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = Math.min(4, r.capabilities.getMaxAnisotropy()); t.generateMipmaps = false;
  const b = new Blit(cellMaterial(src, size)); // v grows upwards inside a layer: 0 is the foot of the twig
  await programsOf(r).order(() => aside(r, () => { r.setRenderTarget(rt, 0); b.draw(r); }));
  aside(r, () => { for (let i = 0; i < COUNT; i++) { (b.material.uniforms.cell!.value as THREE.Vector2).set(i % GRID, Math.floor(i / GRID)); if (i === COUNT - 1) t.generateMipmaps = true; r.setRenderTarget(rt, i); b.draw(r); } }); b.dispose(); src.dispose(); bmp.close(); return rt;
}

export async function openSheets(r: THREE.WebGLRenderer, q: Quality): Promise<Sheets & { close(): void }> {
  let o = open.get(r); if (!o) { const size = TEL.on ? TEL.bitki : q === 'dusuk' ? 256 : 512, name = (n: string) => (TEL.on ? `${n}-kucuk.webp` : `${n}.webp`); o = { users: 0, p: Promise.all([sheet(r, name('yaprak'), true, size), sheet(r, name('egim'), false, size)]).then((rt) => ({ leaf: rt[0].texture, slope: rt[1].texture, rt })) }; open.set(r, o); }
  o.users++; const mine = o, s = await o.p; return { leaf: s.leaf, slope: s.slope, close() { if (--mine.users > 0) return; for (const t of s.rt) t.dispose(); open.delete(r); } };
}
