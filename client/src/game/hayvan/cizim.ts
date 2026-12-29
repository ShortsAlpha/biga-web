import * as THREE from 'three';
import { lampLit } from '../../world/shared';
import type { Body, Cins } from './govde';
import { birdOf } from './kuslar';
import { PART } from './sekil';
import { turOf } from './turler';

/** Texels across the picture that holds the matrices of all animals, and rows of it. */
const WIDTH = 1024;
const ROWS = 20;

/** One picture for the bones of every animal one can see. */
export class BoneSheet {
  readonly texture: THREE.DataTexture;
  readonly data = new Float32Array(WIDTH * ROWS * 4);
  private used = 0;
  constructor() {
    this.texture = new THREE.DataTexture(this.data, WIDTH, ROWS, THREE.RGBAFormat, THREE.FloatType);
    this.texture.needsUpdate = true;
  }
  begin(): void {
    this.used = 0;
  }
  /** Room for so many texels in a row; -1 when the sheet is full. Returns the texel. */
  take(texels: number): number {
    if ((this.used % WIDTH) + texels > WIDTH) this.used = Math.ceil(this.used / WIDTH) * WIDTH;
    if (this.used + texels > WIDTH * ROWS) return -1;
    const at = this.used;
    this.used += texels;
    return at;
  }
  end(): void {
    if (!this.used) return;
    // three takes one row at a time.
    this.texture.clearUpdateRanges();
    for (let at = 0; at < this.used; at += WIDTH) this.texture.addUpdateRange(at * 4, Math.min(WIDTH, this.used - at) * 4);
    this.texture.needsUpdate = true;
  }
}

const HEAD = /* glsl */ `
attribute vec4 aHang; attribute vec4 aInfo; attribute vec4 iAt; attribute vec4 iCol; attribute vec4 iMore;
uniform highp sampler2D uBones; uniform float uUnit;
varying vec3 vRest; varying vec3 vRestN; varying vec2 vInfo; flat varying float vPart; varying vec4 vCoat; varying vec3 vC1; varying vec3 vC2; varying vec3 vC3; varying vec3 vC4;
vec3 rgbOf(float c) { float r = floor(c / 65536.0), g = floor((c - r * 65536.0) / 256.0); return pow(vec3(r, g, c - r * 65536.0 - g * 256.0) / 255.0, vec3(2.2)); }
mat4 hBone(float b) {
  int at = int(iAt.x + 0.5) + int(b + 0.5) * 3; ivec2 q = ivec2(at % ${WIDTH}, at / ${WIDTH});
  return transpose(mat4(texelFetch(uBones, q, 0), texelFetch(uBones, q + ivec2(1, 0), 0), texelFetch(uBones, q + ivec2(2, 0), 0), vec4(0.0, 0.0, 0.0, 1.0)));
}
mat4 hPose() { float w = aHang.z / 255.0; mat4 a = hBone(aHang.x); return w < 0.004 ? a : a * (1.0 - w) + hBone(aHang.y) * w; }
`;
/** Paint. The skin has no picture: everything follows from where a point lies on the standing animal. */
const PAINT = /* glsl */ `
varying vec3 vRest; varying vec3 vRestN; varying vec2 vInfo; flat varying float vPart; varying vec4 vCoat; varying vec3 vC1; varying vec3 vC2; varying vec3 vC3; varying vec3 vC4;
uniform vec4 uNose; uniform vec4 uSkull; uniform vec4 uMouth; uniform float uHairs;
float hHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float hNoise(vec3 p) {
  vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hHash(i), hHash(i + vec3(1, 0, 0)), f.x), mix(hHash(i + vec3(0, 1, 0)), hHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hHash(i + vec3(0, 0, 1)), hHash(i + vec3(1, 0, 1)), f.x), mix(hHash(i + vec3(0, 1, 1)), hHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
int hPart; float hStrand; float hRough; float hFuzz;
bool isPart(int p) { return hPart == p; }
vec3 furOf(vec3 r, vec3 n, vec2 uv, float seed) {
  int kind = int(vCoat.z + 0.5); vec3 q = r / uNose.w, w = q + (vec3(hNoise(q * 5.0 + seed * 31.0), hNoise(q * 5.0 + seed * 57.0 + 9.0), hNoise(q * 5.0 + 71.0)) - 0.5) * 0.22;
  // How much of a leg, a head and a tail this is; the skin goes over from one into the other.
  bool pinna = isPart(${PART.kulakIci}); float leg = pinna ? 0.0 : clamp(uv.x, 0.0, 1.0), head = pinna ? 1.0 : clamp(uv.y, 0.0, 1.0), tail = pinna ? 0.0 : clamp(-uv.y, 0.0, 1.0), body;
  leg *= 1.0 - smoothstep(0.5, 0.84, q.y + (n.y - 0.2) * 0.12); body = clamp(1.0 - leg - head - tail, 0.0, 1.0);
  float foot = leg * smoothstep(0.13, 0.09, q.y), belly = smoothstep(-0.2, -0.85, n.y) * body, ax = abs(r.x);
  float muzzle = head * (1.0 - smoothstep(uSkull.w * (uSkull.w < 0.06 ? 0.32 : 0.55), uSkull.w * (uSkull.w < 0.06 ? 0.86 : 1.05), length((r - uNose.xyz) * vec3(1.0, 1.15, 0.72))));
  float patchy = hNoise(q * 2.1 + seed * 53.0) * 0.7 + hNoise(q * 4.7 + seed * 19.0) * 0.3;
  vec3 c = vC1;
  if (kind <= 1) { // stripes: strong ones of a tabby, or only a breath of them in a plain coat
    vec3 d = r - uSkull.xyz; float k = uSkull.w;
    float s = body * (sin(w.z * 44.0 + sin(w.y * 9.0) * 1.2 + (hNoise(q * 3.0 + seed * 11.0) - 0.5) * 5.0) * 0.8 + (hNoise(vec3(w.z * 30.0, w.y * 7.0, seed * 9.0)) - 0.5) * 0.9) + tail * sin(w.z * 42.0 + 1.0) + leg * sin(w.y * 44.0 + w.z * 6.0)
      + head * (d.y > k * 0.1 ? cos(d.x / k * 9.5) - 0.15 : sin((d.y * 1.3 + ax * 0.9) / k * 7.0 + d.z / k * 2.0) * smoothstep(0.35, 0.8, ax / k));
    float spine = body * smoothstep(0.86, 0.985, n.y), strong = kind == 1 ? 0.78 : 0.14; if (pinna) s = -1.0; s += (hStrand - 0.5) * 0.9;
    c = mix(c, vC2, max(smoothstep(-0.05, 0.75, s) * (1.0 - belly * 0.7), spine * 0.8) * strong);
    c = mix(c, vC2, tail * smoothstep(1.62, 1.72, q.z) * strong);
    c = mix(c, vC3, max(belly * 0.5, muzzle * 0.8) * (kind == 1 ? 1.0 : 0.35));
    if (vCoat.w > 0.62) c = mix(c, vec3(0.78, 0.76, 0.72), max(max(foot, muzzle), belly * step(q.z, 0.1))); // white socks and bib
  } else if (kind == 2 || kind == 3) { // white with patches; three colours
    float up = body * (n.y * 0.16 + 0.05) - leg * 0.16 + head * (0.1 - muzzle * 0.45 - smoothstep(0.22, 0.0, ax / uSkull.w) * 0.22) + tail * 0.34;
    float dark = smoothstep(0.47, 0.53, patchy + up + (hStrand - 0.5) * 0.06);
    vec3 spot = kind == 3 ? mix(vC1, vC2, smoothstep(0.48, 0.52, hNoise(q * 3.1 + seed * 83.0))) : vC1;
    c = mix(vC3, spot, dark);
  } else if (kind == 4) { // black with a white bib and socks
    float bib = body * smoothstep(0.02, 0.1, -q.z - 0.42 - n.y * 0.25) * smoothstep(0.35, -0.1, n.y) + belly * 0.8;
    c = mix(vC1, vC3, clamp(max(bib, max(muzzle * step(r.y, uNose.y + uSkull.w * 0.25), leg * smoothstep(0.24, 0.16, q.y + (patchy - 0.5) * 0.2))), 0.0, 1.0));
  } else if (kind == 5) { // one colour, dark muzzle, lighter below
    c = mix(c, vC3, max(belly, leg * 0.35) * 0.85); c = mix(c, vC2, max(smoothstep(0.1, 0.75, muzzle), pinna ? 0.7 : 0.0) * 0.92);
    c *= 0.86 + 0.28 * patchy;
  } else if (kind == 6) { // dark saddle over tan
    float saddle = body * smoothstep(-0.25, 0.2, n.y + (patchy - 0.5) * 0.7) + tail * 0.85 + leg * smoothstep(0.72, 0.95, q.y) * 0.8 + head * smoothstep(0.1, 0.55, (r.y - uSkull.y) / uSkull.w) * 0.85;
    c = mix(mix(c, vC3, muzzle * 0.35 + belly * 0.4), vC2, clamp(saddle, 0.0, 1.0));
  } else if (kind == 7) { // donkey: dark line along the back, cross on the shoulders, pale nose and belly
    c = mix(c, vC3, max(belly, smoothstep(0.35, 0.7, 1.0 - length((r - uNose.xyz) / vec3(0.3, 0.34, 0.34)))) * 0.9);
    float line = body * (smoothstep(0.03, 0.012, ax) * step(0.2, n.y) + smoothstep(0.035, 0.012, abs(r.z + 0.3)) * smoothstep(0.68, 0.8, r.y) * step(ax, 0.3));
    c = mix(c, vC2, clamp(line, 0.0, 1.0) * 0.85); c = mix(c, vC2, tail * smoothstep(0.75, 0.6, r.y));
    c = mix(c, vC3, leg * 0.35) * (1.0 - leg * (0.1 - 0.1 * sin(q.y * 46.0) * step(0.25, q.y)));
  }
  return c;
}
/** Feathers: rows of them that overlap, with a soft dark edge. */
float plume(vec2 p) { p.x += mod(floor(p.y), 2.0) * 0.5; vec2 f = fract(p) - vec2(0.5, 0.0); return smoothstep(0.55, 0.3, length(f * vec2(1.0, 0.8))); }
vec3 featherOf(vec3 r, vec3 n, vec2 uv, float seed) {
  int kind = int(vCoat.z + 0.5); vec3 q = r / uNose.w, c = vC1; float k = uSkull.w;
  // A spread wing is a sheet of its own; a folded one belongs to the skin, as the head does.
  bool sheet = isPart(${PART.kanat}), skin = isPart(${PART.post}), spread = sheet || (skin && uv.x > 0.5), head = skin && uv.y > 0.5, body = skin && !spread && !head, tail = isPart(${PART.kuyruk}); if (!sheet && !tail) uv.y = -1.0;
  float near = smoothstep(0.0, -0.09, q.z - uSkull.z / uNose.w - 0.16);
  if (kind == 20) { // town pigeon
    c = mix(vC1, vC2, head ? 1.0 : near * 0.9);
    if (body && near > 0.02) { float s = dot(normalize(vNormal), normalize(vViewPosition)); vec3 shine = mix(vec3(0.05, 0.2, 0.12), vec3(0.2, 0.07, 0.19), smoothstep(0.25, 0.8, s + (q.y - 0.5) * 0.6)); c = mix(c, shine, 0.55 * smoothstep(0.05, 0.6, near) * smoothstep(1.0, 0.7, q.y / (uSkull.y / uNose.w))); }
    if (spread && vCoat.w < 0.72) { float bar = uv.y > -0.99 ? max(smoothstep(0.03, 0.0, abs(uv.x - 0.55) - 0.045), smoothstep(0.03, 0.0, abs(uv.x - 0.83) - 0.05)) * step(uv.y, 0.62) : max(smoothstep(0.012, 0.0, abs(q.z - 0.1 + q.y * 0.2) - 0.02), smoothstep(0.012, 0.0, abs(q.z - 0.215 + q.y * 0.2) - 0.022)) * smoothstep(0.52, 0.42, q.y); c = mix(c, vC2 * 0.55, bar); if (uv.y > 0.4) c = mix(c, vC2, smoothstep(0.55, 1.0, uv.y) * 0.6); }
    else if (spread) c = mix(c, vC2 * 0.7, 0.75 * step(0.5, hNoise(q * 26.0)));
    if (tail) c = mix(c, vC2 * 0.5, smoothstep(0.7, 0.78, uv.y)); if (body) c = mix(c, vec3(0.62), smoothstep(0.28, 0.4, q.z) * step(0.2, n.y) * 0.7);
  } else if (kind == 21) { // gull: white, grey back, black tips
    c = vC3; if (spread) { c = vC1; if (uv.y > -0.99) { c = mix(c, vC2, smoothstep(0.76, 0.82, uv.y)); c = mix(c, vC3, smoothstep(0.86, 0.93, uv.x) * step(uv.y, 0.72)); if (n.y < 0.0) c = mix(vC3, c, 0.35); } else c = mix(c, vC2, smoothstep(0.3, 0.36, q.z)); }
    else if (body) c = mix(vC3, vC1, smoothstep(0.35, 0.7, n.y) * smoothstep(-0.2, -0.1, q.z)); if (head) c = mix(c, vC1 * 0.8, 0.3 * step(0.55, hNoise(q * 40.0)));
  } else if (kind == 22) { // sparrow: brown, streaked back, grey crown, black bib
    c = vC1; if (body) c = mix(vC3, vC1, smoothstep(-0.1, 0.4, n.y)); if (spread) c = mix(vC1, vC2, 0.65 * smoothstep(-0.1, 0.5, sin((uv.y > -0.99 ? uv.x : q.y * 3.0) * 34.0))); if (tail) c = vC2 * 1.3;
    if (head) { vec3 d = (r - uSkull.xyz) / k; c = mix(vC3 * 1.05, mix(vC1, vec3(0.23, 0.22, 0.21), smoothstep(0.35, 0.2, abs(d.x))), smoothstep(0.35, 0.5, d.y)); if (vCoat.w < 0.5) c = mix(c, vC2 * 0.35, smoothstep(0.05, -0.1, d.y) * smoothstep(-0.3, -0.5, d.z) * smoothstep(0.75, 0.5, abs(d.x))); }
    if (body && vCoat.w < 0.5) c = mix(c, vC2 * 0.35, smoothstep(-0.25, -0.33, q.z) * step(n.z, -0.2) * 0.8);
  } else if (kind == 23) { // hooded crow: grey body, black head, wings and tail
    c = body ? mix(vC1, vC2, smoothstep(0.02, -0.05, q.z - uSkull.z / uNose.w - 0.07)) : vC2; if (body && n.z < -0.5) c = mix(c, vC2, 0.7 * smoothstep(-0.5, -0.8, n.z));
  } else { // hens and the cockerel
    float t = hNoise(q * 14.0 + seed * 9.0); c = mix(vC1, vC2, smoothstep(0.35, 0.75, t) * (spread ? 0.7 : 0.35)); if (kind == 25) { c = mix(c, vC3, smoothstep(0.0, 0.5, near + (head ? 1.0 : 0.0))); if (body && near < 0.3) c = mix(c, vC2, smoothstep(0.3, -0.3, n.y)); if (tail) c = mix(vC2, vec3(0.01, 0.06, 0.05), 0.6); if (body) c = mix(c, vC3, smoothstep(0.1, 0.25, q.z) * smoothstep(0.1, 0.5, n.y) * 0.8); }
  }
  // What lies on what: rows on breast and wings, quills across a spread wing and a tail.
  if (sheet && n.y < 0.0) c *= 1.5; // light comes through
  if (spread && uv.y > -0.99) c *= 0.8 + 0.26 * smoothstep(0.0, 0.35, abs(fract(uv.y * 17.0 + uv.x * 0.6) - 0.5) + (1.0 - uv.x) * 0.4);
  else if (tail && uv.y > -0.99) c *= 0.82 + 0.25 * smoothstep(0.0, 0.3, abs(fract(uv.x * 5.0) - 0.5));
  else if (spread) c *= 0.8 + 0.28 * plume(vec2(q.y * 26.0, q.z * 13.0));
  else c *= 0.86 + 0.2 * plume(vec2(atan(q.x, n.y + 0.001) * 5.0, q.z * 30.0));
  return c;
}
vec4 hPaint() {
  hPart = int(vPart + 0.5); vec2 uv = vInfo; vec3 r = vRest, n = normalize(vRestN); float seed = vCoat.w; bool bird = vCoat.z > 19.5;
  bool fur = !bird && (isPart(${PART.post}) || isPart(${PART.yele}) || isPart(${PART.kulakIci})), legs = fur && uv.x > 0.5 && r.y < uNose.w * 0.62 && !isPart(${PART.kulakIci});
  hRough = 0.82; hStrand = 0.5; hFuzz = 0.0; vec3 c;
  if (fur || (bird && isPart(${PART.post}))) {
    vec3 lie = legs ? vec3(0.0, 1.0, 0.12) : isPart(${PART.kulakIci}) ? vec3(0.1, 0.99, 0.0) : isPart(${PART.yele}) ? vec3(0.0, 0.85, 0.5) : vec3(0.0, -0.16, 0.985);
    vec3 p = (r - lie * dot(r, lie) * 0.86) * uHairs; float px = length(fwidth(r)) * uHairs;
    hStrand = 0.5 + (hNoise(p) - 0.5) * 0.55 * smoothstep(0.95, 0.3, px) + (hNoise(p * 0.41 + 5.0) - 0.5) * 0.7 * smoothstep(0.95, 0.3, px * 0.41) + (hNoise(p * 0.15 + 9.0) - 0.5) * 0.5 * smoothstep(0.95, 0.3, px * 0.15); hFuzz = fur ? 1.0 : 0.35;
  }
  if (fur) {
    c = furOf(r, n, uv, seed); if (isPart(${PART.yele})) c = mix(c, vC2, 0.85); uv = vInfo;
    if (isPart(${PART.kulakIci})) { c = mix(mix(vec3(0.42, 0.2, 0.17), c, 0.35), c, smoothstep(0.45, 0.95, abs(uv.x) + uv.y * 0.35 + (hStrand - 0.5) * 0.7)) * mix(0.55, 1.0, smoothstep(0.0, 0.7, uv.y)); hFuzz = 0.5; }
    c *= clamp(0.45 + 1.1 * hStrand, 0.6, 1.4);
    if (isPart(${PART.post}) && uv.y > 0.5) { // mouth, dark rims of the eyes
      vec3 d = r - uNose.xyz; float ax = abs(d.x), y = d.y - uMouth.x - uMouth.y * max(0.0, d.z) + uMouth.w * ax, th = uMouth.z;
      float line = smoothstep(th * 1.6, th * 0.5, abs(y)) * smoothstep(uSkull.w * 1.05, uSkull.w * 0.9, d.z) * step(n.y, 0.35); if (uSkull.w < 0.06) line *= smoothstep(uSkull.w * 0.3, uSkull.w * 0.14, ax);
      float split = smoothstep(th * 1.3, th * 0.4, ax) * step(y, 0.0 + th) * 0.0 + smoothstep(th * 1.2, th * 0.3, ax) * step(d.y, 0.0) * step(0.0, y) * step(d.z, uSkull.w * 0.4);
      c = mix(c, vec3(0.012, 0.008, 0.007), max(line, split) * 0.85);
    }
  } else if (isPart(${PART.goz})) {
    float open = clamp(vCoat.y, 0.0, 1.0), rim = length(uv), a = abs(uv.y + 0.05) / max(0.02, open * (1.02 - 0.42 * uv.x * uv.x)); hRough = 0.08; hStrand = 0.5;
    float slit = uSkull.w < 0.06 && !bird ? mix(0.16, 0.5, uNight) : 9.0, wide = mix(0.42, 0.62, uNight);
    float pupil = slit < 5.0 ? length(vec2(uv.x / slit, uv.y / 0.66)) : length(uv) / (bird ? 0.5 : wide);
    c = mix(vec3(0.004), vC4 * (0.35 + 0.6 * smoothstep(0.2, 0.75, rim)) * (0.85 + 0.3 * hHash(floor(vec3(atan(uv.y, uv.x) * 9.0, 1.0, seed * 50.0)))), smoothstep(0.92, 1.08, pupil));
    c = mix(c, vec3(0.006), smoothstep(0.7, 0.84, rim));
    if (a > 0.92) { hRough = 0.8; c = mix(vec3(0.01), bird ? (int(vCoat.z + 0.5) == 20 ? vec3(0.35, 0.33, 0.33) : vC2 * 0.5) : mix(vC1, vec3(0.02), 0.35) * 0.8, smoothstep(0.96, 1.25, a)); }
  }
  else if (isPart(${PART.burun})) { float dark = step(0.5, vCoat.x); c = mix(vec3(0.38, 0.13, 0.11), vec3(0.016, 0.013, 0.013), dark); c *= 1.0 - 0.85 * smoothstep(0.32, 0.18, length((vec2(abs(uv.x), uv.y) - vec2(0.42, -0.12)) * vec2(1.0, 1.35))); hRough = 0.32; }
  else if (isPart(${PART.dil})) { c = vec3(0.55, 0.16, 0.16) * (0.75 + 0.25 * smoothstep(0.02, 0.12, abs(uv.x))); hRough = 0.35; }
  else if (isPart(${PART.kupe})) { c = vC4 * vec3(0.0); c = seed < 0.4 ? vec3(0.75, 0.32, 0.02) : seed < 0.75 ? vec3(0.62, 0.5, 0.03) : vec3(0.03, 0.18, 0.5); c *= 1.0 - 0.6 * smoothstep(0.16, 0.1, length(uv)); hRough = 0.4; }
  else if (isPart(${PART.tirnak})) { c = vec3(0.035, 0.028, 0.024); hRough = 0.6; }
  else if (isPart(${PART.gaga})) { int k = int(vCoat.z + 0.5); c = k == 20 ? mix(vec3(0.5, 0.48, 0.46), vec3(0.05, 0.045, 0.045), smoothstep(-0.55, -0.35, uv.y)) : k == 21 ? mix(vec3(0.72, 0.42, 0.03), vec3(0.55, 0.04, 0.02), smoothstep(0.45, 0.6, uv.y) * smoothstep(0.95, 0.8, uv.y)) : k == 23 || k == 22 ? vec3(0.02, 0.019, 0.02) : vec3(0.5, 0.3, 0.09); hRough = 0.45; }
  else if (isPart(${PART.ibik})) { c = vec3(0.5, 0.02, 0.015); hRough = 0.55; }
  else if (isPart(${PART.ayak})) { int k = int(vCoat.z + 0.5); c = k == 20 ? vec3(0.42, 0.06, 0.05) : k == 21 ? vec3(0.62, 0.36, 0.05) : k == 23 ? vec3(0.02) : k == 22 ? vec3(0.28, 0.15, 0.1) : vec3(0.52, 0.34, 0.08); c *= 0.85 + 0.15 * sin(r.y / uNose.w * 160.0); hRough = 0.6; }
  else c = featherOf(r, n, uv, seed) * (0.86 + 0.28 * hStrand);
  if (bird && isPart(${PART.post})) hRough = 0.7;
  return vec4(c, 1.0);
}`;

const uniforms = (k: Cins, unit: number, bones: THREE.Texture) => {
  const four = k === 'kedi' || k === 'kopek' || k === 'esek';
  const t = four ? turOf(k) : birdOf(k);
  return {
    uBones: { value: bones }, uUnit: { value: unit }, uNose: { value: new THREE.Vector4(...t.nose, t.high) }, uSkull: { value: new THREE.Vector4(...t.skull) },
    // Mouth: height under the nose, rise to the back, thickness of the line, droop to the sides.
    uMouth: { value: k === 'kedi' ? new THREE.Vector4(-0.0142, 0.02, 0.0011, -0.22) : k === 'kopek' ? new THREE.Vector4(-0.0285, 0.03, 0.0034, 0.1) : new THREE.Vector4(-0.012, 0.75, 0.0045, 0) },
    uHairs: { value: k === 'kedi' ? 560 : k === 'kopek' ? 300 : k === 'esek' ? 260 : 300 },
  };
};

export function animalMaterials(k: Cins, unit: number, bones: THREE.Texture): { skin: THREE.MeshStandardMaterial; shade: THREE.MeshDepthMaterial } {
  const own = uniforms(k, unit, bones);
  const skin = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  skin.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`)
      .replace('#include <beginnormal_vertex>', 'mat4 hM = hPose(); vec3 objectNormal = mat3(hM) * normal;')
      .replace('#include <begin_vertex>', `vec3 hP = position * uUnit; vec3 transformed = (hM * vec4(hP, 1.0)).xyz;
        vRest = hP; vRestN = normal; vPart = aInfo.x; vInfo = aInfo.yz * 2.0 / 255.0 - 1.0; vCoat = vec4(iMore.x, iAt.y, iAt.z, iAt.w); vC1 = rgbOf(iCol.x); vC2 = rgbOf(iCol.y); vC3 = rgbOf(iCol.z); vC4 = rgbOf(iCol.w);`);
    lampLit(s, 0.9);
    s.fragmentShader = s.fragmentShader.replace('*lampLight(vWp,', '*vec3(0.94, 1.0, 1.3)*lampLight(vWp,')
      // After the lamps, whose piece declares the night.
      .replace('void main() {', `${PAINT}\nvoid main() {`)
      .replace('#include <map_fragment>', `vec4 hC = hPaint(); diffuseColor.rgb = hC.rgb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = hRough;')
      .replace('#include <normal_fragment_maps>', `
        { float ndv = abs(dot(normal, normalize(vViewPosition)));
          // Hair stands off the edge of the body; between the hairs one looks past it.
          if (hFuzz > 0.0 && ndv < 0.3 * hFuzz * (hStrand - 0.3)) discard;
          diffuseColor.rgb *= 1.0 + hFuzz * 0.55 * pow(1.0 - ndv, 3.0); diffuseColor.rgb *= 0.7 + 0.3 * smoothstep(-0.9, 0.2, vRestN.y); }`);
  };
  skin.customProgramCacheKey = () => 'hayvan';
  const shade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  shade.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', 'vec3 transformed = (hPose() * vec4(position * uUnit, 1.0)).xyz;');
  };
  shade.customProgramCacheKey = () => 'hayvan-golge';
  return { skin, shade };
}

export interface Coat { /** Pattern, see furOf and featherOf. */ kind: number; colours: readonly [number, number, number, number]; seed: number; /** Nose without colour. */ dark: boolean }

/** Up to `max` animals of one kind and one net in one draw call. */
export class AnimalMesh {
  readonly mesh: THREE.InstancedMesh;
  readonly triangles: number;
  private readonly at: THREE.InstancedBufferAttribute;
  private readonly col: THREE.InstancedBufferAttribute;
  private readonly more: THREE.InstancedBufferAttribute;
  private readonly shade: THREE.MeshDepthMaterial;
  private n = 0;
  constructor(kind: Cins, body: Body, readonly max: number, bones: THREE.Texture) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(body.p, 4));
    g.setAttribute('normal', new THREE.BufferAttribute(body.n, 4, true));
    g.setAttribute('aHang', new THREE.BufferAttribute(body.h, 4));
    g.setAttribute('aInfo', new THREE.BufferAttribute(body.i, 4));
    g.setIndex(new THREE.BufferAttribute(body.x, 1));
    const make = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    g.setAttribute('iAt', (this.at = make()));
    g.setAttribute('iCol', (this.col = make()));
    g.setAttribute('iMore', (this.more = make()));
    this.triangles = body.x.length / 3;
    const { skin, shade } = animalMaterials(kind, body.s, bones);
    this.shade = shade;
    this.mesh = new THREE.InstancedMesh(g, skin, max);
    this.mesh.name = `hayvan-${kind}`;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.customDepthMaterial = shade;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = this.mesh.matrixAutoUpdate = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }
  get full(): boolean {
    return this.n >= this.max;
  }
  get count(): number {
    return this.mesh.count;
  }
  begin(): void {
    this.n = 0;
  }
  /** `texel`: where its matrices begin; `up`: slope of the ground along and across the animal. */
  add(m: THREE.Matrix4, texel: number, eye: number, coat: Coat): void {
    if (this.full) return;
    const i = this.n++;
    m.toArray(this.mesh.instanceMatrix.array, i * 16);
    this.at.setXYZW(i, texel, eye, coat.kind, coat.seed);
    this.col.setXYZW(i, ...coat.colours);
    this.more.setXYZW(i, coat.dark ? 1 : 0, 0, 0, 0);
  }
  end(): number {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) for (const a of [this.mesh.instanceMatrix, this.at, this.col, this.more]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
    return this.n;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.shade.dispose();
    this.mesh.dispose();
  }
}
/** A body of three corners, for the shaders alone (actors.ts). */
export const dot = (): Body => ({ s: 1, p: new Int16Array(12), n: new Int8Array(12), h: new Uint8Array(12), i: new Uint8Array(12), x: new Uint16Array([0, 1, 2]) });
