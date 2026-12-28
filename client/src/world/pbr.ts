import * as THREE from 'three';
import { files } from '../files';
import { TEL } from '../telefon/butce';

/**
 * Photo-based materials (tools/textures, sources in client/public/tex/KAYNAK.md): colour, normal and ORH (R = AO, G = roughness, B = height)
 * in three texture arrays, one layer per material. Use `pbrGlsl` in shaders: the normal array holds only x and y.
 */
export interface PbrInfo {
  /** Metres covered by one tile, and mean colour (linear). */
  m: number; avg: [number, number, number];
  /** Mean roughness. */
  rough: number;
  /** Meant to be coloured by the game: `pbrTint` replaces the mean colour and keeps the pattern. */
  tint?: boolean;
  /** No joints or courses: `pbrFree` can hide the repetition. */
  free?: boolean;
}
export type PbrName = string;
export const PBR: Record<PbrName, PbrInfo> = {
  // <tablo> tools/textures/yap.mjs yazar
  asfalt: { m: 3.2, avg: [0.1779, 0.1714, 0.159], rough: 0.931, free: true },
  asfalt_catlak: { m: 3, avg: [0.15, 0.147, 0.1356], rough: 0.77, free: true },
  asfalt_yama: { m: 2.4, avg: [0.0685, 0.0685, 0.0704], rough: 0.524, free: true },
  parke: { m: 2.4, avg: [0.2232, 0.2122, 0.1946], rough: 0.938 },
  parke_duz: { m: 1.8, avg: [0.2346, 0.2232, 0.2051], rough: 0.819 },
  plaka_gri: { m: 2.4, avg: [0.3092, 0.2959, 0.2705], rough: 0.784 },
  plaka_koyu: { m: 2.8, avg: [0.0915, 0.0915, 0.0871], rough: 0.928 },
  plaka_kirmizi: { m: 2.8, avg: [0.2996, 0.0982, 0.0673], rough: 0.928 },
  siva_serpme: { m: 1.6, avg: [0.552, 0.5395, 0.5089], rough: 0.888, tint: true, free: true },
  siva: { m: 2.4, avg: [0.552, 0.5395, 0.5089], rough: 0.919, tint: true, free: true },
  siva_eski: { m: 2.4, avg: [0.491, 0.4735, 0.4342], rough: 0.907, tint: true, free: true },
  siva_dokuk: { m: 2.6, avg: [0.4678, 0.4508, 0.4125], rough: 0.648, tint: true, free: true },
  tugla: { m: 1.8, avg: [0.3372, 0.1195, 0.0762], rough: 0.627 },
  kesme_tas: { m: 1.8, avg: [0.5124, 0.375, 0.2017], rough: 0.626 },
  kiremit: { m: 2, avg: [0.3583, 0.1005, 0.0543], rough: 0.701 },
  kiremit_eski: { m: 2.75, avg: [0.2747, 0.1529, 0.1046], rough: 0.818 },
  beton: { m: 2.6, avg: [0.2831, 0.2705, 0.2423], rough: 0.517, free: true },
  bordur: { m: 2, avg: [0.3496, 0.3353, 0.3078], rough: 0.754 },
  cakil: { m: 1.6, avg: [0.3185, 0.2961, 0.2582], rough: 0.473, free: true },
  toprak: { m: 2.4, avg: [0.2423, 0.1779, 0.1119], rough: 0.808, free: true },
  cim: { m: 1.4, avg: [0.1144, 0.162, 0.0395], rough: 0.263, free: true },
  kuru_ot: { m: 2.5, avg: [0.2346, 0.1946, 0.0802], rough: 0.937, free: true },
  dere_beton: { m: 3, avg: [0.147, 0.1529, 0.0844], rough: 0.935, free: true },
  cakil_dere: { m: 2.2, avg: [0.2346, 0.2051, 0.1683], rough: 0.808, free: true },
  plaka_sari: { m: 1.6, avg: [0.4946, 0.2993, 0.0382], rough: 0.754 },
  tugla_delikli: { m: 1.8, avg: [0.4209, 0.1704, 0.1015], rough: 0.808 },
  moloz: { m: 2.2, avg: [0.2346, 0.1981, 0.1413], rough: 0.546 },
  beton_ham: { m: 2.2, avg: [0.314, 0.3005, 0.2623], rough: 0.774, tint: true, free: true },
  mozaik: { m: 0.8, avg: [0.4309, 0.4151, 0.3747], rough: 0.404, tint: true },
  siding: { m: 1.6, avg: [0.5252, 0.5133, 0.4842], rough: 0.558, tint: true },
  ahsap: { m: 1.8, avg: [0.1144, 0.0742, 0.0513], rough: 0.654 },
  oluklu: { m: 2.6, avg: [0.3968, 0.402, 0.3916], rough: 0.521, tint: true },
  kepenk: { m: 2, avg: [0.4179, 0.4342, 0.4342], rough: 0.633, tint: true },
  panel: { m: 2.4, avg: [0.4923, 0.4923, 0.4807], rough: 0.41, tint: true },
  mermer: { m: 2, avg: [0.5841, 0.5776, 0.552], rough: 0.066, tint: true },
  membran: { m: 3, avg: [0.1559, 0.1619, 0.15], rough: 0.524 },
  sac: { m: 2, avg: [0.402, 0.402, 0.3916], rough: 0.446, tint: true },
  kursun: { m: 2.4, avg: [0.2606, 0.2941, 0.3162], rough: 0.631 },
  tente: { m: 0.5, avg: [0.527, 0.5149, 0.4793], rough: 0.818, tint: true },
  pas: { m: 2.2, avg: [0.1981, 0.0685, 0.0273], rough: 0.777, free: true },
  // </tablo>
};

export interface PbrSet {
  color: THREE.Texture; normal: THREE.Texture; orh: THREE.Texture;
  layer: Record<PbrName, number>;
  /** Every layer has arrived (or failed and kept its plain colour). */
  ready: Promise<void>;
  /** Video memory of the three arrays, bytes. */
  bytes: number;
  dispose(): void;
}

type Maps = Record<'color' | 'normal' | 'orh', Uint8Array[]>;
interface Job { base: string; res: number; bc: boolean; /** Phones: colour only, made this small. */ thin?: number; done(m: Maps | null): void }
const jobs: Job[] = [], busy = new Map<number, Job>();
let pool: { w: Worker; free: boolean }[] = [], count = 0, most = 2, held: Promise<unknown> | null = null;
/** How many pictures are unpacked at a time: more behind the loading screen, few while somebody plays. */
export function pbrWorkers(n: number): void { most = n; pump(); }
/** The pictures wait for `p`. They are many and large, and would keep what the town cannot open without from arriving; until then every surface shows its mean colour. */
export function pbrAfter(p: Promise<unknown>): void { held = p; const go = () => { if (held === p) { held = null; pump(); } }; p.then(go, go); }
/** At most `most` workers for all callers; they stop when the queue is empty. */
function pump() {
  if (held) return;
  if (jobs.length && pool.length < most) {
    const p = { w: new Worker(`${files('tex')}pbr/isci.js`), free: true };
    const end = (id: number, m: Maps | null) => { const j = busy.get(id); busy.delete(id); p.free = true; j?.done(m); if (pool.length > most) { p.w.terminate(); pool = pool.filter((q) => q !== p); } pump(); };
    let now = 0;
    p.w.onmessage = ({ data }) => { if (data.error) console.warn('Doku yüklenemedi:', data.error); end(data.id, data.error ? null : data); };
    p.w.onerror = () => end(now, null);
    const post = p.w.postMessage.bind(p.w); p.w.postMessage = ((d: { id: number }) => { now = d.id; post(d); }) as Worker['postMessage'];
    pool.push(p); if (pool.length < most && jobs.length > 1) pump();
  }
  for (const p of pool) {
    if (!p.free) continue;
    const j = jobs.shift(); if (!j) break;
    p.free = false; busy.set(++count, j); p.w.postMessage({ id: count, base: j.base, res: j.res, bc: j.bc, thin: j.thin });
  }
  if (!jobs.length && !busy.size) { for (const p of pool) p.w.terminate(); pool = []; }
}
const pause = () => new Promise<void>((r) => { setTimeout(r, 0); });
const srgb = (c: number) => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));

/** One plain colour as a BC7 (mode 6) block. */
function block7(r: number, g: number, b: number): number[] {
  const R = r >> 1, G = g >> 1, B = b >> 1, p = g & 1;
  return [0x40 | (R << 7) | (R << 14) | (G << 21) | (G << 28), (G >> 4) | (B << 3) | (B << 10) | (127 << 17) | (127 << 24) | (p << 31), p, 0];
}

/**
 * Resolves as soon as every layer can be drawn in its plain mean colour; the pictures follow in the order of `names`, one upload at a
 * time. Compressed in the video memory (BC7 / BC5) where the graphics card can, which is every desktop card.
 */
export async function loadPbr(names: PbrName[], o: { res: 512 | 1024; renderer: THREE.WebGLRenderer }): Promise<PbrSet> {
  // Phones read the colour only (PBR_LITE); without BC7 a full set would take four times the memory. The other two stay plain and tiny.
  const thin = TEL.on ? TEL.doku : 0, res = thin || o.res, side = (k: keyof Maps) => (thin && k !== 'color' ? 4 : res), { renderer } = o, gl = renderer.getContext() as WebGL2RenderingContext, state = renderer.state;
  names = [...new Set(names)].filter((n) => PBR[n] || (console.warn('Bilinmeyen malzeme:', n), false));
  const bptc = gl.getExtension('EXT_texture_compression_bptc'), rgtc = gl.getExtension('EXT_texture_compression_rgtc'), bc = !!bptc && !!rgtc;
  const depth = names.length, levels = Math.log2(res) + 1, layer = Object.fromEntries(names.map((n, i) => [n, i]));
  const mips = (n: number) => Array.from({ length: Math.log2(n) + 1 }, (_, i) => ({ data: null as unknown as Uint8Array<ArrayBuffer>, width: n >> i, height: n >> i }));
  const make = (kind: keyof Maps) => {
    const n = side(kind), t = bc ? new THREE.CompressedArrayTexture(mips(n), n, n, depth, kind === 'normal' ? THREE.RED_GREEN_RGTC2_Format : THREE.RGBA_BPTC_Format) : new THREE.DataArrayTexture(null, n, n, depth);
    if (!bc) { t.mipmaps = mips(n); t.format = THREE.RGBAFormat; }
    t.colorSpace = kind === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.anisotropy = Math.min(thin ? 4 : 16, renderer.capabilities.getMaxAnisotropy());
    t.name = `pbr-${kind}`; t.source.dataReady = false; t.needsUpdate = true; // three only reserves the memory, the layers are filled below
    renderer.initTexture(t); return t;
  };
  const tex = { color: make('color'), normal: make('normal'), orh: make('orh') };
  let gone = false;
  const put = (kind: keyof Maps, l: number, data: Uint8Array[]) => {
    const id = (renderer.properties.get(tex[kind]) as { __webglTexture?: WebGLTexture }).__webglTexture; if (!id || gone) return;
    state.activeTexture(gl.TEXTURE0); state.bindTexture(gl.TEXTURE_2D_ARRAY, id);
    state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); state.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    data.forEach((d, i) => {
      const n = side(kind) >> i;
      if (!bptc || !rgtc) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, i, 0, 0, l, n, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, d);
      else gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY, i, 0, 0, l, n, n, 1, kind === 'normal' ? rgtc.COMPRESSED_RED_GREEN_RGTC2_EXT : kind === 'orh' ? bptc.COMPRESSED_RGBA_BPTC_UNORM_EXT : bptc.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT, d);
    });
  };
  // Plain layers: one buffer for the largest level, smaller levels are views of it.
  const size = (i: number) => (bc ? Math.max(1, res >> (i + 2)) ** 2 * 16 : (res >> i) ** 2 * 4), buf = new Uint32Array(size(0) / 4);
  const views = Array.from({ length: levels }, (_, i) => new Uint8Array(buf.buffer, 0, size(i))), plain = (k: keyof Maps) => views.slice(Math.log2(res / side(k)));
  const fill = (rgb: number[]) => { if (bc) { const b = block7(rgb[0]!, rgb[1]!, rgb[2]!); for (let i = 0; i < buf.length; i++) buf[i] = b[i & 3]!; } else buf.fill((255 << 24) | (rgb[2]! << 16) | (rgb[1]! << 8) | rgb[0]!); };
  let t0 = performance.now();
  const breathe = async () => { if (performance.now() - t0 > 6) { await pause(); t0 = performance.now(); } };
  if (bc) { new Uint8Array(buf.buffer).fill(0); const b = new Uint8Array(buf.buffer); for (let i = 0; i < b.length; i += 8) { b[i] = 128; b[i + 1] = 127; } } else fill([128, 128, 255]);
  for (let l = 0; l < depth; l++) { put('normal', l, plain('normal')); await breathe(); }
  for (let l = 0; l < depth; l++) {
    const p = PBR[names[l]!]!;
    fill(p.avg.map(srgb)); put('color', l, views); await breathe();
    fill([255, Math.round(p.rough * 255), 128]); put('orh', l, plain('orh')); await breathe();
  }

  const base = `${files('tex')}pbr/${thin ? 512 : res}/`;
  let turn = Promise.resolve();
  const ready = Promise.all(names.map((n, l) => new Promise<void>((ok) => {
    jobs.push({ base: base.startsWith('http') ? base + n : new URL(base + n, location.href).href, res: thin ? 512 : res, bc, ...(thin ? { thin } : {}), done(m) {
      if (!m) { ok(); return; }
      turn = turn.then(async () => { for (const k of thin ? (['color'] as const) : (['color', 'normal', 'orh'] as const)) { put(k, l, m[k]); await pause(); } ok(); });
    } });
  }))).then(() => undefined);
  pump();
  const bytes = (thin ? 1 : 3) * depth * Array.from({ length: levels }, (_, i) => size(i)).reduce((a, b) => a + b, 0);
  return { ...tex, layer, ready, bytes, dispose() { gone = true; for (const t of Object.values(tex)) t.dispose(); } };
}

/** Uniforms wanted by `pbrGlsl`. */
export const pbrUniforms = (s: PbrSet) => ({ pbrColor: { value: s.color }, pbrNormal: { value: s.normal }, pbrOrh: { value: s.orh } });

/**
 * GLSL for a fragment shader, put before `main`. Gives `PBR_<name>` layer numbers and the functions below.
 * All positions `p` are metres on the surface with y up on walls and roofs (towards the ridge); on the ground use world xz.
 * Define PBR_LITE to read colour only (flat normal, mean roughness), for low quality.
 *
 *  Pbr pbrAt(int l, vec2 p, vec2 dx, vec2 dy)      plain tiling; dx, dy = dFdx(p), dFdy(p), taken outside branches
 *  Pbr pbrFree(int l, vec2 p, vec2 dx, vec2 dy)    hides repetition; for materials with `free` (asphalt, plaster, grass...)
 *  vec3 pbrTint(Pbr s, int l, vec3 c)              the pattern in the colour c (linear)
 *  Pbr pbrMix(Pbr a, Pbr b, float t)               b covers a by height: first the joints and hollows of a
 *  void pbrMacro(inout Pbr s, vec2 world, float k) large-scale brightness and hue, k = 0..1
 *  void pbrWallDirt(inout Pbr s, vec2 p, float above, float sill, float k)   above = metres over the ground, sill = metres below the nearest sill (negative: none)
 *  void pbrWet(inout Pbr s, float wet, float up)   wet = 0..1, up = world normal y; puddles gather in low places on the ground
 *  vec3 pbrView(Pbr s, vec3 N, vec3 pos, vec2 p, float k)   view-space normal; N and pos (= -vViewPosition) in view space, k = strength
 */
export function pbrGlsl(layer: Record<PbrName, number>): string {
  const names = Object.keys(layer).sort((a, b) => layer[a]! - layer[b]!), n = names.length, f = (v: number) => v.toFixed(5);
  return /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray pbrColor, pbrNormal, pbrOrh;
${names.map((k) => `#define PBR_${k} ${layer[k]}`).join('\n')}
const float PBR_M[${n}] = float[${n}](${names.map((k) => f(PBR[k]!.m)).join(', ')});
const float PBR_R[${n}] = float[${n}](${names.map((k) => f(PBR[k]!.rough)).join(', ')});
const vec3 PBR_AVG[${n}] = vec3[${n}](${names.map((k) => `vec3(${PBR[k]!.avg.map(f).join(', ')})`).join(', ')});
struct Pbr { vec3 color; vec3 n; float ao; float rough; float h; };
float pbrHash(ivec2 c) { uint h = uint(c.x) * 374761393u + uint(c.y) * 668265263u; h = (h ^ (h >> 13)) * 1274126177u; return float((h ^ (h >> 16)) & 0xffffu) / 65535.0; }
float pbrNoise(vec2 p) {
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pbrHash(i), pbrHash(i + ivec2(1, 0)), f.x), mix(pbrHash(i + ivec2(0, 1)), pbrHash(i + ivec2(1, 1)), f.x), f.y);
}
Pbr pbrTap(int l, vec2 uv, vec2 dx, vec2 dy) {
  Pbr s; vec3 q = vec3(uv, float(l)); s.color = textureGrad(pbrColor, q, dx, dy).rgb;
#ifdef PBR_LITE
  s.n = vec3(0.0, 0.0, 1.0); s.ao = 1.0; s.rough = PBR_R[l]; s.h = 0.5;
#else
  vec2 n = textureGrad(pbrNormal, q, dx, dy).rg * 2.0 - 1.0; vec3 o = textureGrad(pbrOrh, q, dx, dy).rgb;
  s.n = vec3(n, sqrt(max(0.04, 1.0 - dot(n, n)))); s.ao = o.r; s.rough = o.g; s.h = o.b;
#endif
  return s;
}
Pbr pbrAt(int l, vec2 p, vec2 dx, vec2 dy) { float k = 1.0 / PBR_M[l]; return pbrTap(l, p * k, dx * k, dy * k); }
Pbr pbrLerp(Pbr a, Pbr b, float t) { return Pbr(mix(a.color, b.color, t), mix(a.n, b.n, t), mix(a.ao, b.ao, t), mix(a.rough, b.rough, t), mix(a.h, b.h, t)); }
Pbr pbrMix(Pbr a, Pbr b, float t) {
#ifdef PBR_LITE
  return pbrLerp(a, b, t);
#else
  return pbrLerp(a, b, smoothstep(0.32, 0.68, t + (0.5 - a.h + (b.h - 0.5) * 0.5) * 3.2 * t * (1.0 - t)));
#endif
}
Pbr pbrFree(int l, vec2 p, vec2 dx, vec2 dy) {
  float k = 1.0 / PBR_M[l], v = (pbrNoise(p * k * 0.83 + float(l) * 7.7) * 0.7 + pbrNoise(p * k * 2.1) * 0.3) * 8.0, i = floor(v), f = v - i; vec2 uv = p * k;
  vec2 oa = fract(sin(vec2(3.0, 7.0) * (i + 1.0)) * 43.7), ob = fract(sin(vec2(3.0, 7.0) * (i + 2.0)) * 43.7);
  Pbr a = pbrTap(l, uv + oa, dx * k, dy * k); if (f < 0.25) return a;
  Pbr b = pbrTap(l, uv + ob, dx * k, dy * k); return pbrLerp(a, b, smoothstep(0.3, 0.95, f + 0.25 * (b.h - a.h) * step(0.3, f) * (1.0 - f) * 2.0));
}
vec3 pbrTint(Pbr s, int l, vec3 c) { return c * s.color / PBR_AVG[l]; }
void pbrMacro(inout Pbr s, vec2 w, float k) {
  float a = pbrNoise(w * 0.031) - 0.5, b = pbrNoise(w * 0.13 + 31.0) - 0.5, c = pbrNoise(w * 0.57 + 7.0) - 0.5, h = pbrNoise(w * 0.047 + 90.0) - 0.5;
  s.color *= (1.0 + k * (a * 0.34 + b * 0.24 + c * 0.12)) * (1.0 + k * h * vec3(0.10, 0.0, -0.12)); s.rough = clamp(s.rough + k * b * 0.16, 0.05, 1.0);
}
void pbrWallDirt(inout Pbr s, vec2 p, float above, float sill, float k) {
  float n = pbrNoise(p * vec2(1.7, 0.9)), m = pbrNoise(p * vec2(7.0, 3.0) + 11.0), hollow = mix(1.35, 0.65, s.h);
  float splash = (1.0 - smoothstep(0.02, 0.35 + 0.55 * n, above + (m - 0.5) * 0.18)) * hollow;               // rain splash and rising damp
  float drip = pbrNoise(vec2(p.x * 6.0, p.y * 0.35)) * 0.42 + pbrNoise(vec2(p.x * 19.0, p.y * 0.6)) * 0.33 + pbrNoise(vec2(p.x * 53.0, p.y * 1.1)) * 0.25;   // streaks run down
  float run = mix(0.7, 3.8, pbrNoise(vec2(p.x * 13.0, 3.0))), streak = sill < 0.0 ? 0.0 : smoothstep(0.4, 0.8, drip) * exp(-sill * run) * smoothstep(0.0, 0.04, sill);
  float d = clamp(k * (splash * 0.72 + streak * 0.6 + smoothstep(0.55, 0.9, drip * 0.6 + n * 0.4) * 0.12), 0.0, 0.85);
  s.color = mix(s.color, s.color * vec3(0.44, 0.41, 0.36), d); s.rough = mix(s.rough, 0.95, d);
}
void pbrWet(inout Pbr s, float wet, float up) {
  if (wet <= 0.0) return;
  float flat_ = smoothstep(0.75, 0.97, up), pool = flat_ * smoothstep(0.62 - 0.5 * wet, 0.5 - 0.5 * wet, s.h), porous = smoothstep(0.35, 0.8, s.rough), damp = wet * mix(0.55, 1.0, flat_);
  s.color *= mix(1.0, 0.52, damp * porous); s.rough = mix(s.rough, mix(0.38, 0.06, pool), damp); s.n = normalize(mix(s.n, vec3(0.0, 0.0, 1.0), pool * damp * 0.9)); s.ao = mix(s.ao, 1.0, pool * damp);
}
vec3 pbrView(Pbr s, vec3 N, vec3 pos, vec2 p, float k) {
#ifdef PBR_LITE
  return N;
#else
  vec3 a = dFdx(pos), b = dFdy(pos); vec2 u = dFdx(p), v = dFdy(p); vec3 q = cross(b, N), r = cross(N, a);
  vec3 T = q * u.x + r * v.x, B = q * u.y + r * v.y; float g = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); vec3 n = s.n; n.xy *= k;
  return normalize(T * (g * n.x) + B * (g * n.y) + N * n.z);
#endif
}
`;
}
