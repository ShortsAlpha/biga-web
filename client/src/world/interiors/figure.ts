import * as THREE from 'three';
import { AREA, HIGH, WIDE } from '../../game/models/body/paint';
import { BONES, buildPerson, type Look } from '../../game/models/human';
import { litInside } from './light';

/** Things a figure may show or hide at any moment. */
export const PART = { telefon: 2, galos: 3, gozkapak: 4, agiz: 5, kulaklik: 6 } as const;
export type Part = keyof typeof PART;
/** How somebody looks: the shared body of the game plus what makes him himself. Drawn from photographs, never with them. */
export interface Looks {
  body: Look;
  /** Width of chest and strength of the arms, 1 = as the shared body. */
  chest: number; arms: number;
  /** The head is modelled for this person alone (heads.ts); `neck`: half its width, m. */
  own?: { neck: number }; moustache?: string;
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
    const c = new THREE.Color(color), n = 18, rings: [number, number, number, number, number][] = [[1.425, w * 1.5, w * 1.12, 0.008, 0], [1.47, w * 1.1, w * 1.04, 0.01, 0.05], [1.505, w * 1.01, w * 1.02, 0.006, 0.35], [1.53, w, w * 1.02, 0.006, 0.7], [1.565, w * 0.99, w * 0.98, 0.004, 0.95], [1.61, w * 0.9, w * 0.84, -0.002, 1]], at = (j: number, i: number) => { const [y, rx, rz, z] = rings[j]!, a = (i / n) * Math.PI * 2; return [Math.cos(a) * rx, y, z + Math.sin(a) * rz] as V3; };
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
  for (const m of [-1, 1]) { if (!l.own) e.ball([m * 0.0312, 1.6655, -0.0715], [0.0146, 0.0146, 0.0146], l.body.skin, h, 0.55, PART.gozkapak).tube([[m * 0.019, 1.6625, -0.0815], [m * 0.031, 1.6598, -0.0862], [m * 0.043, 1.6625, -0.0808]], 0.0011, 0.0009, '#1a100c', h, 0.9, PART.gozkapak); e.ball([m * side, l.own ? 1.615 : 1.638, -0.013], [0.0045, 0.006, 0.0055], '#f6f6f4', h, 0.25, PART.kulaklik).tube([[m * (side + 0.002), l.own ? 1.613 : 1.636, -0.015], [m * (side + 0.002), l.own ? 1.596 : 1.619, -0.02]], 0.0023, 0.0023, '#f6f6f4', h, 0.25, PART.kulaklik); }
  if (!l.own) e.ball([0, 1.5955, -0.0862], [0.0135, 0.0105, 0.0085], '#3a0f10', h, 0.5, PART.agiz).ball([0, 1.5895, -0.0885], [0.008, 0.004, 0.0065], '#a8504e', h, 0.4, PART.agiz).tube([[-0.0145, 1.5965, -0.0885], [0, 1.5835, -0.0945], [0.0145, 1.5965, -0.0885]], 0.0028, 0.0028, '#9a5a52', h, 0.5, PART.agiz);
  else e.neck(l.own.neck, l.body.skin);
  if (l.chain) { const ring: V3[] = []; for (let i = 0; i <= 14; i++) { const t = (i / 14) * 2 - 1; ring.push([t * 0.082 * Math.sqrt(Math.max(0.05, 1 - (1 - Math.abs(t)) ** 2 * 0.55)), 1.478 - (1 - t * t) * 0.112, -0.03 - Math.sqrt(1 - t * t) * 0.092]); } e.tube(ring, 0.0024, 0.0024, '#c9ccd2', B.torso, 0.22, 0, AREA.plain, 4, 34); const tri = new THREE.CylinderGeometry(0.0155, 0.0155, 0.004, 3).rotateX(Math.PI / 2).rotateZ(Math.PI); e.add(tri, new THREE.Matrix4().makeTranslation(0, 1.352, -0.131), '#d4d7dc', B.torso, 0.2); }
  if (l.print) { for (let i = 0; i < 6; i++) e.add(new THREE.BoxGeometry(0.0055, 0.0085, 0.0014), new THREE.Matrix4().makeRotationZ((i - 2.5) * -0.09).setPosition(0.07 + i * 0.0085, 1.352 + Math.sin((i / 5) * 3.14) * 0.008, -0.1335 + i * 0.0014), l.print, B.torso, 0.8); for (let i = 0; i < 4; i++) e.add(new THREE.BoxGeometry(0.008, 0.0025, 0.0014), new THREE.Matrix4().makeRotationZ(0.16).setPosition(-0.1 + i * 0.0095, 1.362 + (i % 2) * 0.004, -0.1255 - i * 0.0016), l.print, B.torso, 0.8); }
  if (l.apron) { e.add(new THREE.CylinderGeometry(0.2, 0.225, 0.42, 14, 1, true, Math.PI * 0.62, Math.PI * 0.76), new THREE.Matrix4().makeScale(1, 1, 0.86).setPosition(0, 0.86, 0), l.apron, B.hips, 0.9); e.add(new THREE.CylinderGeometry(0.205, 0.202, 0.3, 10, 1, true, Math.PI * 0.76, Math.PI * 0.48), new THREE.Matrix4().makeScale(1, 1, 0.86).setPosition(0, 1.2, 0), l.apron, B.torso, 0.9); }
  const f = B.foreR; // telephone in the right hand
  e.add(new THREE.BoxGeometry(0.072, 0.15, 0.009), new THREE.Matrix4().makeRotationX(-0.5).setPosition(0.235, 0.775, -0.045), '#17181b', f, 0.2, PART.telefon).add(new THREE.PlaneGeometry(0.064, 0.138), new THREE.Matrix4().makeRotationX(-0.5).setPosition(0.235, 0.777, -0.0398), '#9fc4e8', f, 0.15, PART.telefon);
  for (const m of [-1, 1]) e.add(new THREE.SphereGeometry(1, 12, 8), new THREE.Matrix4().makeScale(0.066, 0.062, 0.152).setPosition(m * 0.097, 0.052, -0.045), '#3f7fe0', m < 0 ? B.footL : B.footR, 0.35, PART.galos).add(new THREE.TorusGeometry(0.052, 0.008, 5, 12).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(m * 0.096, 0.112, 0.012), '#2f66c0', m < 0 ? B.footL : B.footR, 0.5, PART.galos);
  return e;
}

/** Cup for a hand: stands upright whatever the arm does (see `holdCup`). */
export function cupMesh(): THREE.Mesh { const c = new THREE.Mesh(new THREE.LatheGeometry([[0, 0.05], [0.031, 0.05], [0.034, 0.058], [0.031, 0.03], [0.018, 0], [0, 0]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 14), new THREE.MeshStandardMaterial({ color: '#e9e5da', roughness: 0.25, side: THREE.DoubleSide })); litInside(c.material as THREE.Material); c.castShadow = false; return c; }
const palm = new THREE.Vector3();
/** Puts the cup into the right hand; `up` 0..1 is how far it is on its way to the mouth. */
export function holdCup(c: THREE.Object3D, bones: THREE.Bone[], body: THREE.Object3D, up: number): void { palm.set(0.012, -0.36, -0.055); bones[B.foreR]!.localToWorld(palm); body.worldToLocal(palm); c.position.copy(palm).y -= 0.02; c.rotation.set(up * 0.75, 0, 0); }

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
  for (let i = 0; i < pos.count; i++) { // broader chest, stronger arms, a longer nose
    let [a, b, c] = [pos.getX(i), pos.getY(i), pos.getZ(i)]; const bone = sw.getX(i) >= 0.5 ? si.getX(i) : si.getY(i), arm = bone === B.armL || bone === B.armR || bone === B.foreL || bone === B.foreR;
    if (bone === B.torso) { const k = Math.exp(-(((b - 1.32) / 0.13) ** 2)) * (l.chest - 1); a *= 1 + k * 0.8; c *= 1 + k; }
    else if (arm) { const m = Math.sign(a), t = (1.415 - b) / 0.28, cx = m * (t < 1 ? 0.185 + 0.05 * Math.max(0, t) : 0.235 + 0.027 * (t - 1)), k = 1 + (l.arms - 1) * (Math.exp(-(((t - 0.5) / 0.42) ** 2)) + 0.55 * Math.exp(-(((t - 1.3) / 0.35) ** 2))); a = cx + (a - cx) * k; c = 0.012 + (c - 0.012) * k; } pos.setXYZ(i, a, b, c);
  }
  const n = pos.count, more = x.pos.length / 3, join = (name: string, size: number, extra: number[]) => { const a = new Float32Array((n + more) * size); a.set(at(name).array as Float32Array); a.set(extra, n * size); g.setAttribute(name, new THREE.BufferAttribute(a, size)); };
  const bi = x.bone.flatMap((b, i) => [b, x.head[i]! > 0 ? B.head : b, 0, 0]), index = new Uint16Array((n + more) * 4); index.set(si.array as Uint16Array); index.set(bi, n * 4); const part = new Float32Array(n + more); part.set(x.part, n);
  join('position', 3, x.pos); join('normal', 3, x.nor); join('uv', 2, x.uv); join('color', 3, x.col); join('aRough', 1, x.rough); join('skinWeight', 4, x.head.flatMap((w) => [1 - w, w, 0, 0])); g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); g.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
  const show = { value: 0 }, m = p.mesh.material as THREE.MeshStandardMaterial, before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { before.call(m, s, r); s.uniforms.uShow = show; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; uniform int uShow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nif(aPart>.5&&((uShow>>int(aPart+.5))&1)==0) transformed=vec3(0.);'); };
  m.customProgramCacheKey = () => `${key}|ek`; m.side = l.apron ? THREE.DoubleSide : THREE.FrontSide; litInside(m);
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
