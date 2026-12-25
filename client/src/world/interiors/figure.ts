import * as THREE from 'three';
import { AREA, HIGH, WIDE } from '../../game/models/body/paint';
import { BONES, buildPerson, type Look } from '../../game/models/human';
import { litInside } from './light';

/** Things a figure may show or hide at any moment. */
export const PART = { telefon: 2, galos: 3, gozkapak: 4, agiz: 5, kulaklik: 6, /** Right hand as usual, or a fist with the index finger out. */ el: 7, isaret: 8 } as const;
export type Part = keyof typeof PART;
/** How somebody looks: the shared body of the game plus what makes him himself. Drawn from photographs, never with them. */
export interface Looks {
  body: Look;
  /** Width of chest and strength of the arms, 1 = as the shared body. */
  chest: number; arms: number;
  /** The head is modelled for this person alone (heads.ts); `neck`: half its width, m. */
  own?: { neck: number };
  /** How the top hangs: a loose T-shirt, or a wide sweatshirt with dropped shoulders (needs TOP.kazak). */
  hang?: 'bol' | 'genis'; moustache?: string;
  chain?: boolean; print?: string; apron?: string;
}
const B = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<(typeof BONES)[number], number>;
type V3 = [number, number, number];

/** Pieces in the resting body, each fixed to one bone. */
class Extras {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; bone: number[] = []; rough: number[] = []; part: number[] = []; /** Share of the head bone. */ head: number[] = [];
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, color: string, bone: number, rough = 0.6, part = 0, area: { x: number; y: number; w: number; h: number } = AREA.plain): this {
    const q = g.index ? g.toNonIndexed() : g; q.applyMatrix4(m); const p = q.getAttribute('position'), n = q.getAttribute('normal'), t = q.getAttribute('uv'), c = new THREE.Color(color), plain = area === AREA.plain;
    for (let i = 0; i < p.count; i++) { this.pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.nor.push(n.getX(i), n.getY(i), n.getZ(i)); this.uv.push((area.x + area.w * (plain ? 0.5 : 0.1 + 0.8 * t.getX(i))) / WIDE, (area.y + area.h * (plain ? 0.5 : 0.1 + 0.8 * t.getY(i))) / HIGH); this.col.push(c.r, c.g, c.b); this.bone.push(bone); this.rough.push(rough); this.part.push(part); this.head.push(0); }
    return this;
  }
  /** From under the collar up into the head; bends with it. */
  neck(w: number, color: string): this {
    const c = new THREE.Color(color), n = 18, rings: [number, number, number, number, number][] = [[1.425, w * 1.12, w * 0.98, 0.012, 0], [1.47, w * 1.0, w * 0.96, 0.012, 0.1], [1.505, w * 0.98, w * 0.98, 0.008, 0.4], [1.53, w, w * 1.02, 0.006, 0.7], [1.565, w * 0.99, w * 0.98, 0.004, 0.95], [1.61, w * 0.9, w * 0.84, -0.002, 1]], at = (j: number, i: number) => { const [y, rx, rz, z] = rings[j]!, a = (i / n) * Math.PI * 2; return [Math.cos(a) * rx, y, z + Math.sin(a) * rz] as V3; };
    for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < n; i++) for (const [q, k] of [[j, i], [j + 1, i], [j + 1, i + 1], [j, i], [j + 1, i + 1], [j, i + 1]] as const) { const p = at(q, k), a = (k / n) * Math.PI * 2; this.pos.push(...p); this.nor.push(Math.cos(a), 0.05, Math.sin(a)); this.uv.push((AREA.skin.x + 40) / WIDE, (AREA.skin.y + 40) / HIGH); this.col.push(c.r, c.g, c.b); this.bone.push(B.torso); this.head.push(rings[q]![4]); this.rough.push(0.55); this.part.push(0); }
    return this;
  }
  ball(c: V3, r: V3, color: string, bone: number, rough = 0.6, part = 0, turn: V3 = [0, 0, 0], n = 8): this { return this.add(new THREE.SphereGeometry(1, n, Math.max(4, n - 2)), new THREE.Matrix4().compose(new THREE.Vector3(...c), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...r)), color, bone, rough, part); }
  tube(pts: V3[], r0: number, r1: number, color: string, bone: number, rough = 0.6, part = 0, area: { x: number; y: number; w: number; h: number } = AREA.plain, sides = 4, seg = 5): this {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(curve, seg, 1, sides), p = g.getAttribute('position'), n = g.getAttribute('normal'), mid = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i <= seg; i++) { curve.getPointAt(i / seg, mid); const r = r0 + (r1 - r0) * (i / seg) ** 1.6; for (let j = 0; j <= sides; j++) { const k = i * (sides + 1) + j; v.fromBufferAttribute(n, k).multiplyScalar(r).add(mid); p.setXYZ(k, v.x, v.y, v.z); } } return this.add(g, new THREE.Matrix4(), color, bone, rough, part, area);
  }
}
function extras(l: Looks): Extras {
  const e = new Extras(), h = B.head, side = l.own ? 0.0835 : 0.0785;
  if (l.moustache) for (const m of [-1, 1]) e.ball([m * 0.011, 1.6098, -0.0895], [0.0125, 0.0027, 0.0032], l.moustache, h, 0.95, 0, [0, m * -0.25, m * -0.16]);
  for (const m of [-1, 1]) { if (!l.own) e.ball([m * 0.0312, 1.6655, -0.0715], [0.0146, 0.0146, 0.0146], l.body.skin, h, 0.55, PART.gozkapak).tube([[m * 0.019, 1.6625, -0.0815], [m * 0.031, 1.6598, -0.0862], [m * 0.043, 1.6625, -0.0808]], 0.0011, 0.0009, '#1a100c', h, 0.9, PART.gozkapak); if (m > 0) e.ball([m * side, l.own ? 1.615 : 1.638, -0.013], [0.0045, 0.006, 0.0055], '#f6f6f4', h, 0.25, PART.kulaklik).tube([[m * (side + 0.002), l.own ? 1.613 : 1.636, -0.015], [m * (side + 0.002), l.own ? 1.596 : 1.619, -0.02]], 0.0023, 0.0023, '#f6f6f4', h, 0.25, PART.kulaklik); }
  if (!l.own) e.ball([0, 1.5955, -0.0862], [0.0135, 0.0105, 0.0085], '#3a0f10', h, 0.5, PART.agiz).ball([0, 1.5895, -0.0885], [0.008, 0.004, 0.0065], '#a8504e', h, 0.4, PART.agiz).tube([[-0.0145, 1.5965, -0.0885], [0, 1.5835, -0.0945], [0.0145, 1.5965, -0.0885]], 0.0028, 0.0028, '#9a5a52', h, 0.5, PART.agiz);
  else e.neck(l.own.neck, l.body.skin);
  if (l.chain) { const ring: V3[] = []; for (let i = 0; i <= 14; i++) { const t = (i / 14) * 2 - 1; ring.push([t * 0.082 * Math.sqrt(Math.max(0.05, 1 - (1 - Math.abs(t)) ** 2 * 0.55)), 1.478 - (1 - t * t) * 0.112, -0.03 - Math.sqrt(1 - t * t) * 0.092]); } e.tube(ring, 0.0024, 0.0024, '#c9ccd2', B.torso, 0.22, 0, AREA.plain, 4, 34); const tri = new THREE.CylinderGeometry(0.0155, 0.0155, 0.004, 3).rotateX(Math.PI / 2).rotateZ(Math.PI); e.add(tri, new THREE.Matrix4().makeTranslation(0, 1.352, -0.131), '#d4d7dc', B.torso, 0.2); }
  if (l.print) { for (let i = 0; i < 6; i++) e.add(new THREE.BoxGeometry(0.0055, 0.0085, 0.0014), new THREE.Matrix4().makeRotationZ((i - 2.5) * -0.09).setPosition(0.07 + i * 0.0085, 1.352 + Math.sin((i / 5) * 3.14) * 0.008, -0.1335 + i * 0.0014), l.print, B.torso, 0.8); for (let i = 0; i < 4; i++) e.add(new THREE.BoxGeometry(0.008, 0.0025, 0.0014), new THREE.Matrix4().makeRotationZ(0.16).setPosition(-0.1 + i * 0.0095, 1.362 + (i % 2) * 0.004, -0.1255 - i * 0.0016), l.print, B.torso, 0.8); }
  if (l.apron) { e.add(new THREE.CylinderGeometry(0.2, 0.225, 0.42, 14, 1, true, Math.PI * 0.62, Math.PI * 0.76), new THREE.Matrix4().makeScale(1, 1, 0.86).setPosition(0, 0.86, 0), l.apron, B.hips, 0.9); e.add(new THREE.CylinderGeometry(0.205, 0.202, 0.3, 10, 1, true, Math.PI * 0.76, Math.PI * 0.48), new THREE.Matrix4().makeScale(1, 1, 0.86).setPosition(0, 1.2, 0), l.apron, B.torso, 0.9); }
  const f = B.foreR; // telephone in the right hand
  e.add(new THREE.BoxGeometry(0.072, 0.15, 0.009), new THREE.Matrix4().makeRotationX(-0.5).setPosition(0.235, 0.775, -0.045), '#17181b', f, 0.2, PART.telefon).add(new THREE.PlaneGeometry(0.064, 0.138), new THREE.Matrix4().makeRotationX(-0.5).setPosition(0.235, 0.777, -0.0398), '#9fc4e8', f, 0.15, PART.telefon);
  if (l.own) { e.ball([0.2545, 0.791, -0.002], [0.0175, 0.0215, 0.034], l.body.skin, f, 0.58, PART.isaret, [0, 0, 0.1], 12).tube([[0.2575, 0.812, -0.029], [0.2565, 0.785, -0.0325], [0.2555, 0.755, -0.0335], [0.2545, 0.722, -0.0325]], 0.0098, 0.0072, l.body.skin, f, 0.58, PART.isaret, AREA.skin, 8, 6).ball([0.2545, 0.7215, -0.0325], [0.0072, 0.0075, 0.0072], l.body.skin, f, 0.58, PART.isaret); for (let i = 0; i < 3; i++) e.ball([0.247, 0.776, -0.012 + i * 0.0165], [0.0125, 0.012, 0.0085], l.body.skin, f, 0.58, PART.isaret); }
  for (const m of [-1, 1]) e.add(new THREE.SphereGeometry(1, 12, 8), new THREE.Matrix4().makeScale(0.066, 0.062, 0.152).setPosition(m * 0.097, 0.052, -0.045), '#3f7fe0', m < 0 ? B.footL : B.footR, 0.35, PART.galos).add(new THREE.TorusGeometry(0.052, 0.008, 5, 12).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(m * 0.096, 0.112, 0.012), '#2f66c0', m < 0 ? B.footL : B.footR, 0.5, PART.galos);
  return e;
}

/** Cup for a hand: stands upright whatever the arm does (see `holdCup`). */
export function cupMesh(): THREE.Mesh { const c = new THREE.Mesh(new THREE.LatheGeometry([[0, 0.05], [0.031, 0.05], [0.034, 0.058], [0.031, 0.03], [0.018, 0], [0, 0]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 14), new THREE.MeshStandardMaterial({ color: '#e9e5da', roughness: 0.25, side: THREE.DoubleSide })); litInside(c.material as THREE.Material); c.castShadow = false; return c; }
const palm = new THREE.Vector3();
/** Puts the cup into the right hand; `up` 0..1 is how far it is on its way to the mouth. */
export function holdCup(c: THREE.Object3D, bones: THREE.Bone[], body: THREE.Object3D, up: number): void { palm.set(0.012, -0.36, -0.055); bones[B.foreR]!.localToWorld(palm); body.worldToLocal(palm); c.position.copy(palm).y -= 0.02; c.rotation.set(up * 0.75, 0, 0); }

/** Normals after the clothes were pulled out of shape: corners at the same place share theirs. */
function smoothCloth(g: THREE.BufferGeometry, n: number): void {
  const p = g.getAttribute('position'), q = g.getAttribute('normal') as THREE.BufferAttribute, sum = new Map<string, THREE.Vector3>(), key = (i: number) => `${Math.round(p.getX(i) * 4000)},${Math.round(p.getY(i) * 4000)},${Math.round(p.getZ(i) * 4000)}`, [a, b, c, o] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i + 2 < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c); for (let k = i; k < i + 3; k++) { const s = key(k), v = sum.get(s); if (v) v.add(b); else sum.set(s, b.clone()); } }
  for (let i = 0; i < n; i++) { const v = sum.get(key(i))!; o.fromBufferAttribute(q, i); if (v.lengthSq() > 1e-16) { a.copy(v).normalize(); if (a.dot(o) > 0.2) q.setXYZ(i, a.x, a.y, a.z); } }
}
/** Takes head, hair and neck off the shared body. */
function headless(g: THREE.BufferGeometry, top: string): void {
  const pos = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight'), col = g.getAttribute('color'), cloth = new THREE.Color(top), keep: number[] = [];
  for (let i = 0; i < pos.count; i += 3) { let off = true; for (let k = i; k < i + 3; k++) { const head = (si.getX(k) === B.head ? sw.getX(k) : 0) + (si.getY(k) === B.head ? sw.getY(k) : 0); if (pos.getY(k) < 1.45 || (head < 0.02 && pos.getY(k) < 1.5) || Math.abs(col.getX(k) - cloth.r) + Math.abs(col.getY(k) - cloth.g) + Math.abs(col.getZ(k) - cloth.b) < 0.004) off = false; } if (!off) keep.push(i, i + 1, i + 2); }
  for (const [n, a] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) { const o = new (a.array.constructor as Float32ArrayConstructor)(keep.length * a.itemSize); keep.forEach((v, i) => { for (let k = 0; k < a.itemSize; k++) o[i * a.itemSize + k] = a.array[v * a.itemSize + k]!; }); g.setAttribute(n, new THREE.BufferAttribute(o, a.itemSize)); }
}
export interface Figure { mesh: THREE.SkinnedMesh; bones: THREE.Bone[]; show: { value: number }; triangles: number; dispose(): void }
export function makeFigure(l: Looks, level: 0 | 1 | 2): Figure {
  const p = buildPerson(l.body, level), g = p.mesh.geometry, x = extras(l); if (l.own) headless(g, l.body.top);
  const at = (n: string) => g.getAttribute(n) as THREE.BufferAttribute, pos = at('position'), si = at('skinIndex'), sw = at('skinWeight');
  const col = at('color'), uv = at('uv'), top = new THREE.Color(l.body.top), wide = l.hang === 'genis', loose = l.hang === 'bol', up = (lo: number, hi: number, v: number) => { const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < pos.count; i++) { // broader chest, stronger arms, clothes that hang
    let [a, b, c] = [pos.getX(i), pos.getY(i), pos.getZ(i)]; const bone = sw.getX(i) >= 0.5 ? si.getX(i) : si.getY(i), arm = bone === B.armL || bone === B.armR || bone === B.foreL || bone === B.foreR, cloth = Math.abs(col.getX(i) - top.r) + Math.abs(col.getY(i) - top.g) + Math.abs(col.getZ(i) - top.b) < 0.004;
    if (bone === B.torso) { const k = Math.exp(-(((b - 1.32) / 0.13) ** 2)) * (l.chest - 1); a *= 1 + k * 0.8; c *= 1 + k; }
    else if (arm) { const m = Math.sign(a), t = (1.415 - b) / 0.28, cx = m * (t < 1 ? 0.185 + 0.05 * Math.max(0, t) : 0.235 + 0.027 * (t - 1)), sleeve = !cloth ? 1 : wide ? 1 + 0.42 * up(1.44, 1.3, b) * (0.72 + 0.28 * up(1.15, 0.99, b)) * up(0.925, 0.975, b) : loose ? 1 + 0.2 * up(1.4, 1.24, b) : 1, k = (1 + (l.arms - 1) * (Math.exp(-(((t - 0.5) / 0.42) ** 2)) + 0.55 * Math.exp(-(((t - 1.3) / 0.35) ** 2)))) * sleeve; a = cx + (a - cx) * k; c = 0.012 + (c - 0.012) * k; if (cloth && wide) { a += m * 0.012 * up(1.44, 1.36, b); b -= 0.012 * up(1.44, 1.36, b) * up(1.2, 1.3, b); } }
    if (cloth && !arm && (wide || loose)) { // falls straight from the chest instead of following the waist; a sweatshirt gathers at its hem
      const p = up(1.45, 1.33, b) * (wide ? 1 - 0.8 * up(0.985, 0.945, b) : 1), g = Math.atan2(c, a), waist = Math.exp(-(((b - 1.1) / 0.11) ** 2)), fold = (Math.sin(g * 5 + b * 9) + 0.6 * Math.sin(g * 11 - b * 14)) * 0.0045 * p; a *= 1 + (wide ? 0.13 + 0.13 * waist : 0.03 + 0.1 * waist) * p; c *= 1 + (wide ? 0.2 + 0.2 * waist : 0.06 + 0.16 * waist) * p; a += Math.cos(g) * fold; c += Math.sin(g) * fold; if (wide) b -= 0.018 * up(1.05, 0.97, b);
    }
    if (l.own && cloth && !arm && b > 1.474 && Math.hypot(a, c - 0.012) < 0.085) { const k = Math.max(1, (l.own.neck * 1.09) / 0.0595); a *= k; c = 0.012 + (c - 0.012) * k; b = 1.47 + (b - 1.474) * (wide ? 0.75 : 0.42) - 0.012 * up(0, -0.06, c); } // the collar fits the neck
    if (wide && cloth) { const v = uv.getY(i) * HIGH; if (v < 512) uv.setX(i, uv.getX(i) - 640 / WIDE); else if (v < 1024 && uv.getX(i) * WIDE < 640) uv.setX(i, uv.getX(i) - 160 / WIDE); } // plain cloth instead of knitting
    pos.setXYZ(i, a, b, c);
  }
  const n = pos.count, more = x.pos.length / 3, join = (name: string, size: number, extra: number[]) => { const a = new Float32Array((n + more) * size); a.set(at(name).array as Float32Array); a.set(extra, n * size); g.setAttribute(name, new THREE.BufferAttribute(a, size)); };
  const bi = x.bone.flatMap((b, i) => [b, x.head[i]! > 0 ? B.head : b, 0, 0]), index = new Uint16Array((n + more) * 4); index.set(si.array as Uint16Array); index.set(bi, n * 4); const part = new Float32Array(n + more); part.set(x.part, n);
  if (l.own) for (let i = 0; i < n; i += 3) { let hand = true; for (let k = i; k < i + 3; k++) if (pos.getX(k) < 0.2 || pos.getY(k) > 0.8065 || (sw.getX(k) >= 0.5 ? si.getX(k) : si.getY(k)) !== B.foreR) hand = false; if (hand) part.fill(PART.el, i, i + 3); } // fingers can give way to the pointing hand
  join('position', 3, x.pos); join('normal', 3, x.nor); join('uv', 2, x.uv); join('color', 3, x.col); join('aRough', 1, x.rough); join('skinWeight', 4, x.head.flatMap((w) => [1 - w, w, 0, 0])); g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); g.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
  if (l.hang) smoothCloth(g, n);
  const show = { value: 0 }, m = p.mesh.material as THREE.MeshStandardMaterial, before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { before.call(m, s, r); s.uniforms.uShow = show; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; uniform int uShow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nif(aPart>.5&&((uShow>>int(aPart+.5))&1)==0) transformed=vec3(0.);'); };
  m.customProgramCacheKey = () => `${key}|ek`; if (l.hang) m.normalScale.set(0.5, 0.5); m.side = l.apron ? THREE.DoubleSide : THREE.FrontSide; litInside(m);
  return { mesh: p.mesh, bones: p.bones, show, triangles: (n + more) / 3, dispose() { g.dispose(); m.dispose(); p.mesh.skeleton.dispose(); } };
}

/** Text over a head: name tag, or what somebody says. */
export function label(text: string, o: { size: number; back: string; color: string; wrap?: number }): THREE.Sprite {
  const c = document.createElement('canvas'), font = `700 ${o.size}px "Overpass Variable", "Segoe UI", sans-serif`; let g = c.getContext('2d')!; g.font = font;
  const lines: string[] = ['']; for (const w of text.split(' ')) { const t = `${lines.at(-1)} ${w}`.trim(); if (g.measureText(t).width > (o.wrap ?? 1e9) && lines.at(-1)) lines.push(w); else lines[lines.length - 1] = t; }
  const w = Math.ceil(Math.max(...lines.map((t) => g.measureText(t).width))) + o.size, h = Math.ceil(lines.length * o.size * 1.2 + o.size * 0.55); c.width = w; c.height = h; g = c.getContext('2d')!; g.font = font; g.fillStyle = o.back; g.beginPath(); g.roundRect(0, 0, w, h, o.size * 0.35); g.fill(); g.fillStyle = o.color; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((t, i) => g.fillText(t, w / 2, o.size * (0.92 + i * 1.2)));
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false, toneMapped: false })); s.center.set(0.5, 0); s.renderOrder = 10; s.userData = { ratio: w / h, lines: lines.length }; return s;
}
export function dropLabel(s: THREE.Sprite): void { s.material.map?.dispose(); s.material.dispose(); s.removeFromParent(); }
