import * as THREE from 'three';
import { HASTANE, JUNCTIONS, measure } from './kavsak';
import { TOPIARY } from './dogankent';
import { Kit, made, rgb, type Rgb, type V3 } from './kit';
import { signalsOf } from '../game/signals';
import { LIT } from './isiklar';
import { Counters } from './sayac';
import { kitGeometry } from './models';
import { lampLit, U } from './shared';
import { resimBirak } from '../telefon/bellek';
import type { Surface } from './surface';

export type Lamp = 'kirmizi' | 'kirmizi-sari' | 'yesil' | 'sari' | 'kapali';
export interface SignalArm {
  /** 'hastane/kuzey'; arms of one junction share the part before the slash. */
  id: string; junction: string;
  /** Arms of a junction with the same number are green together. */
  phase: 0 | 1;
  /** Stop line of those who go round an island, in front of the next arm. */
  inner: boolean;
  /** Middle of the stop line, direction of travel, width of the line. */
  x: number; z: number; dx: number; dz: number; w: number;
}
export interface Signals { arms: readonly SignalArm[]; set(id: string, lamp: Lamp, walk?: 'yesil' | 'kirmizi', count?: { cars: number; people: number }): void }

const STEEL = made(0x8f9a98, 'steel'), DARK = made(0x16181a, 'plastic'), GOLD = made(0xb3a02c, 'leaf'), WOOD = made(0x6b5a45, 'wood'), WHITE = rgb(0xeeeeea);
const RED: V3 = [1, 0.07, 0.04], AMBER: V3 = [1, 0.5, 0.05], GREEN: V3 = [0.08, 1, 0.42];

/** Traffic lights of the whole town, and everything that stands on the traced junction. */
export class Junctions implements Signals {
  readonly group = new THREE.Group(); readonly arms: SignalArm[] = [];
  /** Trunks and posts nobody can walk or drive through: x, z, radius. */
  readonly posts: [number, number, number][] = [];
  private readonly counters: Counters;
  private readonly on: Float32Array; private readonly uOn: { value: Float32Array }; private readonly trash: { dispose(): void }[] = []; private driven = false; private readonly index = new Map<string, number>(); private last = -1;

  /** Phones: the rest of the work in pieces, while somebody walks already. */
  readonly grow: (tick: () => Promise<void> | undefined) => Promise<void>;
  constructor(private readonly s: Surface, props: THREE.Material, slowly = false) {
    const k = new Kit(), lens: number[] = [], tint: number[] = [], no: number[] = [], halo: number[] = [], hTint: number[] = [], hNo: number[] = [];
    for (const j of JUNCTIONS) for (const a of j.arms) this.arms.push({ id: a.id, junction: j.id, phase: a.phase, inner: a.inner, x: a.x, z: a.z, dx: a.dx, dz: a.dz, w: a.w });
    for (const j of signalsOf(s.data)) if (!JUNCTIONS.some((q) => q.id === j.id)) j.lines.forEach((l, i) => this.arms.push({ id: `${j.id}/${i + 1}`, junction: j.id, phase: l.group, inner: l.inner, x: l.x, z: l.z, dx: l.dx, dz: l.dz, w: l.w })); // the other junctions with lights, worked out from the streets
    this.arms.forEach((a, i) => this.index.set(a.id, i)); this.counters = new Counters(this.arms.length);
    this.on = new Float32Array(this.arms.length * 5).fill(0.05); this.uOn = { value: this.on };

    const light = (p: V3, dx: number, dz: number, r: number, c: V3, n: number) => { // disc that looks back at the driver
      const N = 14, at = (q: number): V3 => { const a = (q / N) * 6.2832, u = Math.cos(a) * r, v = Math.sin(a) * r; return [p[0] - dz * u, p[1] + v, p[2] + dx * u]; };
      for (let q = 0; q < N; q++) for (const v of [p, at(q), at(q + 1)]) { lens.push(...v); tint.push(...c); no.push(n); } halo.push(p[0] - dx * 0.12, p[1], p[2] - dz * 0.12); hTint.push(...c); hNo.push(n);
    };
    this.head = (x, y, z, dx, dz, arm, walk = false) => {
      const yaw = Math.atan2(-dx, -dz) + Math.PI, F = (u: number, v: number, f: number): V3 => [x - dz * u + dx * f, y + v, z + dx * u + dz * f], H = walk ? 0.64 : 1; k.box(x, y, z, 0.34, H, 0.2, DARK, yaw, true);
      const rows: [number, V3, number][] = walk ? [[0.15, RED, 3], [-0.15, GREEN, 4]] : [[0.32, RED, 0], [0, AMBER, 1], [-0.32, GREEN, 2]];
      for (const [v, c, q] of rows) { light(F(0, v, -0.108), dx, dz, 0.118, c, arm * 5 + q); for (let i = 0; i < 7; i++) { const a = 0.35 + (i / 7) * 2.44, b = 0.35 + ((i + 1) / 7) * 2.44, R = 0.138, P = (t: number, f: number): V3 => F(Math.cos(t) * R, v + Math.sin(t) * R, f); k.quad(P(a, -0.1), P(b, -0.1), P(b, -0.34), P(a, -0.34), DARK); k.quad(P(b, -0.1), P(a, -0.1), P(a, -0.34), P(b, -0.34), DARK); } } // hood
    };
    const work = this.build(k), end = () => {
    const t = this.trash, mesh = new THREE.Mesh(kitGeometry(k.done()), props); mesh.castShadow = mesh.receiveShadow = true; this.group.add(mesh); t.push(mesh.geometry);

    const n = this.on.length, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lens, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)); g.setAttribute('no', new THREE.Float32BufferAttribute(no, 1));
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); m.onBeforeCompile = (q) => { q.uniforms.uOn = this.uOn; q.vertexShader = q.vertexShader.replace('#include <common>', `#include <common>\nattribute float no; uniform float uOn[${n}];`).replace('#include <color_vertex>', '#include <color_vertex>\n { float on=uOn[int(no+.5)]; vColor.rgb=mix(vColor.rgb*.05+.008,vColor.rgb*3.4,on); }'); }; m.customProgramCacheKey = () => 'isik' + n;
    this.group.add(new THREE.Mesh(g, m)); t.push(g, m);
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(halo, 3)); hg.setAttribute('tint', new THREE.Float32BufferAttribute(hTint, 3)); hg.setAttribute('no', new THREE.Float32BufferAttribute(hNo, 1));
    const hm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uOn: this.uOn, uNight: U.uNight, uH: { value: 720 } },
      vertexShader: `attribute float no; attribute vec3 tint; uniform float uOn[${n}]; uniform float uNight; uniform float uH; varying vec3 c; void main(){ float on=uOn[int(no+.5)]; vec4 p=modelViewMatrix*vec4(position,1.); float d=max(-p.z,.1),s=projectionMatrix[1][1]*uH*.5*mix(.5,.85,uNight)/d; c=tint*mix(.45,1.,uNight)*min(1.,s/3.)*smoothstep(1.5,6.,d); gl_PointSize=clamp(s,3.,72.); gl_Position=on>.5&&d<700.?projectionMatrix*p:vec4(0.,0.,9.,1.); }`,
      fragmentShader: 'varying vec3 c; void main(){ float r=length(gl_PointCoord-.5)*2.,q=max(0.,1.-r); gl_FragColor=vec4(c*(q*q*.7+pow(q,8.)*2.),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    const hp = new THREE.Points(hg, hm), size = new THREE.Vector2(); hp.renderOrder = 6; hp.onBeforeRender = (r) => { const q = r.getRenderTarget(); hm.uniforms.uH!.value = q ? q.height : r.getDrawingBufferSize(size).y; }; this.group.add(hp); t.push(hg, hm); this.group.add(this.counters.done()); t.push(this.counters);
    };
    this.grow = async (tick) => { while (!work.next().done) await tick(); end(); };
    if (!slowly) { while (!work.next().done); end(); }
  }

  private head: (x: number, y: number, z: number, dx: number, dz: number, arm: number, walk?: boolean) => void = () => {};
  set(id: string, lamp: Lamp, walk?: 'yesil' | 'kirmizi', count?: { cars: number; people: number }) { this.driven = true; this.show(id, lamp, walk); const i = this.index.get(id); if (count && i !== undefined) this.counters.set(i, lamp === 'sari' ? -1 : count.cars, lamp !== 'yesil'); }
  private show(id: string, lamp: Lamp, walk: 'yesil' | 'kirmizi' = lamp === 'kirmizi' ? 'yesil' : 'kirmizi') { const i = this.index.get(id); if (i === undefined) return; const o = i * 5, v = this.on; v[o] = lamp.startsWith('kirmizi') ? 1 : 0; v[o + 1] = lamp.endsWith('sari') ? 1 : 0; v[o + 2] = lamp === 'yesil' ? 1 : 0; v[o + 3] = lamp !== 'kapali' && walk === 'kirmizi' ? 1 : 0; v[o + 4] = lamp !== 'kapali' && walk === 'yesil' ? 1 : 0; }
  /** Until the game takes over, the lamps follow the clock: 27 s green, 3 s amber, 2 s all red. */
  update() { if (this.driven) return; const t = Math.floor((Date.now() / 1000) % 64); if (t === this.last) return; this.last = t; for (const a of this.arms) { const q = (t + (a.phase ? 32 : 0)) % 64; this.show(a.id, q < 27 ? 'yesil' : q < 30 ? 'sari' : q >= 63 ? 'kirmizi-sari' : 'kirmizi'); } }
  dispose() { this.trash.forEach((q) => q.dispose()); }

  // ------------------------------------------------------------ what stands on the junction by the hospital
  private *build(k: Kit): Generator<void, void> {
    const s = this.s, J = HASTANE, Y = (x: number, z: number) => s.groundAt(x, z), boards = new Boards(k);
    const post = (x: number, z: number, h: number, r = 0.055, c: Rgb = STEEL) => { const y = Y(x, z); k.tube([x, y - 0.3, z], [x, y + h, z], r, r * 0.92, c, 8, true); k.tube([x, y, z], [x, y + 0.05, z], r * 2.4, r * 2.4, c, 8, true); this.posts.push([x, z, r + 0.05]); return y; };
    /** Mast on the edge of a carriageway, its arm bent over the lanes: one signal above, one at eye level. */
    const mast = (a: SignalArm, i: number, side: number, reach: number) => {
      let o = side * (a.w / 2 + 0.5); while (Math.abs(o) < a.w && s.near(a.x + a.dx * 0.9 - a.dz * o, a.z + a.dz * 0.9 + a.dx * o).c < 0.4) o += side * 0.15; // just behind the kerb
      const x = a.x + a.dx * 0.9 - a.dz * o, z = a.z + a.dz * 0.9 + a.dx * o, y = Y(x, z), P = (u: number, v: number): V3 => [x + a.dz * side * u, y + v, z - a.dx * side * u]; let p = P(0, -0.3), r = 0.1;
      for (const [u, v] of [[0, 1.4], [0, 4.1], [0.12, 4.9], [0.45, 5.6], [1.05, 6.05], [1.9, 6.25], [reach, 6.4]] as const) { const q = P(u, v), r2 = r * 0.9; k.tube(p, q, r, r2, STEEL, 9); p = q; r = r2; }
      k.tube(P(0, 0), P(0, 0.05), 0.24, 0.24, STEEL, 8, true); this.head(p[0], p[1] - 0.42, p[2], a.dx, a.dz, i); this.head(x - a.dx * 0.26, y + 2.75, z - a.dz * 0.26, a.dx, a.dz, i); this.head(x + a.dz * side * 0.32, y + 2.5, z - a.dx * side * 0.32, -a.dz * side, a.dx * side, i, true); this.posts.push([x, z, 0.16]);
      let v = 0; while (v < 4 && s.near(x - a.dx * 2.2 - a.dz * side * v, z - a.dz * 2.2 + a.dx * side * v).c < 0.35) v += 0.15; const wx = x - a.dx * 2.2 - a.dz * side * v, wz = z - a.dz * 2.2 + a.dx * side * v, wy = post(wx, wz, 2.3, 0.04); boards.add(wx - a.dx * 0.07, wy + 1.95, wz - a.dz * 0.07, a.dx, a.dz, 0.74, 0.74, 'yaya'); // zebra sign before the crossing
    };
    const white = rgb(0xd6d5cd), bar = (a: SignalArm) => { const n = Math.ceil(a.w / 1.5), h = a.w / 2 - 0.4, P = (u: number, f: number): V3 => { const x = a.x - a.dz * u + a.dx * f, z = a.z + a.dx * u + a.dz * f; return [x, Y(x, z) + 0.016, z]; }; for (let i = 0; i < n; i++) { const u = -h + (2 * h * i) / n, v = -h + (2 * h * (i + 1)) / n; k.quad(P(u, -0.2), P(v, -0.2), P(v, 0.2), P(u, 0.2), white); } }; // stop line
    // The shopping district: plain posts exactly where the pictures have them, an eye with the seconds on top, those for people at the side.
    const read = new Set<string>(); for (const q of LIT) { yield; if (!this.index.has(`${q.id}/1`)) continue; read.add(q.id); const arm = (g: number) => this.index.get(`${q.id}/${Math.max(0, q.lines.findIndex((l) => l.group === g)) + 1}`)!;
      for (const p of q.poles) { const cars = p.heads.some((h) => h.line !== undefined), y = post(p.x, p.z, cars ? 3.6 : 2.7, 0.05); let level = 2.05;
        for (const h of p.heads) { const { dx, dz } = h, yaw = Math.atan2(-dx, -dz) + Math.PI, bx = p.x - dx * 0.17, bz = p.z - dz * 0.17; if (h.line !== undefined) { const i = this.index.get(`${q.id}/${h.line + 1}`)!; this.head(bx, y + 2.76, bz, dx, dz, i);
            if (h.count) { k.box(bx, y + 3.43, bz, 0.34, 0.32, 0.2, DARK, yaw, true); this.counters.add(i, (u, v) => [bx - dz * u - dx * 0.106, y + 3.43 + v, bz + dx * u - dz * 0.106]); } }
          else { this.head(bx, y + level, bz, dx, dz, arm(q.walks[h.walk!]!.group), true); level -= 0.02; } }
        if (cars) k.box(p.x + 0.1, y + 1.35, p.z, 0.16, 0.24, 0.12, DARK, 0, true); } }
    for (const [i, a] of this.arms.entries()) { yield; if (read.has(a.junction)) continue; if (a.junction !== J.id) { bar(a); mast(a, i, 1, Math.min(4.4, a.w * 0.5)); if (a.w > 6.4) mast(a, i, -1, 3.2); continue; }
      if (!a.inner) { mast(a, i, 1, a.w > 11 ? 4.6 : 4); mast(a, i, -1, 3.6); continue; }
      // low posts for those who go round: one on the island, one on the outer edge if an island or a kerb is there
      const ix = J.x + (a.x - J.x) * (8.9 / 15.4), iz = J.z + (a.z - J.z) * (8.9 / 15.4), y = post(ix, iz, 3.3, 0.06); this.head(ix - a.dx * 0.2, y + 2.7, iz - a.dz * 0.2, a.dx, a.dz, i);
      for (let R = 19.5; R < 30; R += 0.5) { const x = J.x + ((a.x - J.x) * R) / 15.4, z = J.z + ((a.z - J.z) * R) / 15.4, m = measure(J, x, z); if (m.isle > -0.5 && m.out < 0.5) continue; const yy = post(x, z, 3.3, 0.06); this.head(x - a.dx * 0.2, yy + 2.7, z - a.dz * 0.2, a.dx, a.dz, i); break; }
    }

    // --- direction boards on the medians, facing whoever crosses towards them
    const portal = (x: number, z: number, dx: number, dz: number, list: [string, number, number, number][]) => { const y = Y(x, z), l = Math.hypot(dx, dz); dx /= l; dz /= l; k.tube([x, y - 0.3, z], [x, y + 6.9, z], 0.15, 0.12, STEEL, 10, true); this.posts.push([x, z, 0.2]); const far = Math.max(...list.map((q) => Math.abs(q[1]) + q[2] / 2)); for (const v of [5.1, 6.1]) k.tube([x + dz * far, y + v, z - dx * far], [x - dz * far, y + v, z + dx * far], 0.055, 0.055, STEEL, 6, true); for (const [t, u, w, h] of list) boards.add(x - dz * u - dx * 0.16, y + 5.6, z + dx * u - dz * 0.16, dx, dz, w, h, t); };
    portal(1358.2, -771, 0.72, -0.69, [['otogar', -1.85, 2.9, 2.1], ['adliye', 1.65, 2.1, 1.7]]);
    portal(1331.5, -776, 0, -1, [['sanayi-sol', -1.3, 2.4, 2.1]]);
    portal(1337.5, -728.6, 0, 1, [['can', -1.6, 2.2, 1.7], ['sanayi-sag', 1.6, 2.4, 2.1]]);
    portal(1311, -731.6, -0.72, 0.69, [['can-sol', -1.6, 2.2, 1.7], ['merkez', 1.6, 2.4, 1.7]]);
    portal(1316.5, -713.5, -0.55, -0.83, [['eds', 0, 2.7, 2.5]]);
    { const x = 1364, z = -694, y = post(x, z, 2.6, 0.06); boards.add(x, y + 2.4, z + 0.09, 0, -1, 1.7, 1.75, 'kamyon'); }
    // keep right and chevrons on the tips
    for (const [x, z, dx, dz] of [[1326.4, -773.5, 0, -1], [1344.6, -730.6, 0, 1], [1354.4, -766.4, 0.72, -0.69], [1318.6, -737.8, -0.72, 0.69], [1337.5, -744.2, 0, -1], [1334.5, -760.8, 0, 1]] as const) { const y = post(x, z, 2.1, 0.035); boards.add(x - dx * 0.06, y + 1.75, z - dz * 0.06, dx, dz, 0.6, 0.6, 'sagdan'); boards.add(x - dx * 0.06, y + 0.95, z - dz * 0.06, dx, dz, 0.55, 0.9, 'ok'); }

    yield;
    // --- the island: golden thujas cut into spirals and tiers, beds of flowers
    const twist = (x: number, z: number, h: number) => { const y = Y(x, z), turns = 3.4, n = 52; k.tube([x, y, z], [x, y + h * 0.95, z], 0.05, 0.03, WOOD, 6); let p: V3 | null = null, r0 = 0; for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * 6.2832, R = 0.3 * (1 - t) ** 0.8 + 0.02, q: V3 = [x + Math.cos(a) * R, y + 0.2 + t * h * 0.9, z + Math.sin(a) * R], r = 0.25 * (1 - t * 0.72); if (p) k.tube(p, q, r0, r, GOLD, 8, i === n || i === 1); p = q; r0 = r; } this.posts.push([x, z, 0.4]); };
    const tiers = (x: number, z: number, h: number) => { const y = Y(x, z); k.tube([x, y, z], [x, y + h * 0.8, z], 0.045, 0.03, WOOD, 6); k.tube([x + 0.13, y, z], [x + 0.13, y + h * 0.7, z], 0.025, 0.025, WOOD, 5); k.ball(x, y + 0.24, z, 0.52, GOLD, 10, 0.55); k.ball(x, y + h * 0.45, z, 0.44, GOLD, 10, 0.6); k.lathe(x, z, [[0, y + h * 0.66], [0.34, y + h * 0.68], [0.38, y + h * 0.74], [0.2, y + h * 0.88], [0.05, y + h], [0, y + h + 0.03]], GOLD, 12); this.posts.push([x, z, 0.4]); };
    const at = (deg: number, R: number): [number, number] => [J.x + Math.cos((deg * Math.PI) / 180) * R, J.z + Math.sin((deg * Math.PI) / 180) * R];
    for (const [a, R, h] of [[100, 6.8, 2.5], [128, 7.4, 2.2], [20, 7.2, 2.4], [-52, 7.2, 2.3], [-100, 6.9, 2.4], [-160, 7.3, 2.5]] as const) twist(...at(a, R), h);
    for (const [a, R, h] of [[62, 7.2, 2], [150, 6.4, 1.9], [-15, 7, 2], [-78, 7.6, 1.9], [-130, 7.2, 2]] as const) tiers(...at(a, R), h);
    for (const [t, x, z, h] of TOPIARY) if ((yield, t === 'sarmal')) twist(x, z, h * 1.9); else if (t === 'katmer') tiers(x, z, h * 1.8); // the corner park beside the junction
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const YELLOW = made(0xf0c01e, 'leaf'), ORANGE = made(0xe8691a, 'leaf'), CRIMSON = made(0xc8211d, 'leaf'), PALE = made(0xf3efe4, 'leaf'), HERB = made(0x4c6b2c, 'leaf');
    const flower = (x: number, z: number, c: Rgb) => { const y = Y(x, z), h = 0.13 + rnd() * 0.13, r = 0.06 + rnd() * 0.045, a = rnd() * 6.28, tx = (rnd() - 0.5) * 0.08, tz = (rnd() - 0.5) * 0.08, q = (i: number): V3 => [x + Math.cos(a + i * 1.571) * r, y + h + (i % 2 ? tx : tz), z + Math.sin(a + i * 1.571) * r]; k.quad(q(3), q(2), q(1), q(0), c); const b = 0.09, u = Math.cos(a) * b, v = Math.sin(a) * b; k.quad([x - u, y, z - v], [x + u, y, z + v], [x + u * 0.8, y + h, z + v * 0.8], [x - u * 0.8, y + h, z - v * 0.8], HERB); k.quad([x + u, y, z + v], [x - u, y, z - v], [x - u * 0.8, y + h, z - v * 0.8], [x + u * 0.8, y + h, z + v * 0.8], HERB); };
    for (let i = 0; i < 620; i++) { if (i % 40 === 0) yield; const R = 4.2 * Math.sqrt(rnd()), a = rnd() * 360; flower(...at(a, R), R < 2.1 ? CRIMSON : YELLOW); }
    for (let i = 0; i < 560; i++) { if (i % 40 === 0) yield; const a = 84 + rnd() * 72; flower(...at(a, 7.9 + (rnd() - 0.5) * 1.5), rnd() < 0.86 ? ORANGE : PALE); } // towards the town
    for (let i = 0; i < 460; i++) { if (i % 40 === 0) yield; const a = -68 + rnd() * 74; flower(...at(a, 7.9 + (rnd() - 0.5) * 1.3), rnd() < 0.9 ? YELLOW : PALE); }
    for (let i = 0; i < 260; i++) { if (i % 40 === 0) yield; const a = 165 + rnd() * 46; flower(...at(a, 7.9 + (rnd() - 0.5)), rnd() < 0.7 ? CRIMSON : PALE); }

    yield;
    // --- wall of the crane yard and the row of hoardings
    const wall = (ax: number, az: number, bx: number, bz: number, h: number, c: Rgb) => { const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 3); for (let i = 0; i < n; i++) { const x = ax + ((bx - ax) * (i + 0.5)) / n, z = az + ((bz - az) * (i + 0.5)) / n; k.box(x, Y(x, z) + h / 2 - 0.2, z, l / n + 0.02, h + 0.4, 0.18, c, Math.atan2(-(bz - az), bx - ax)); this.posts.push([x, z, 0.3]); } };
    wall(1364.6, -726.5, 1366.6, -703.5, 2.3, made(0xdedfda, 'stone')); boards.add(1364.95, Y(1365.4, -716) + 1.5, -716.6, 0.996, -0.087, 11, 1, 'vinc');
    for (let i = 0; i < 4; i++) { const x = 1300.5 - i * 4.7, z = -757.4 + i * 4.4, y = Y(x, z), dx = -0.69, dz = -0.73; for (const u of [-1.5, 1.5]) k.tube([x - dz * u, y - 0.3, z + dx * u], [x - dz * u, y + 1.4, z + dx * u], 0.06, 0.06, STEEL, 6); boards.add(x - dx * 0.1, y + 2.5, z - dz * 0.1, dx, dz, 4, 2.2, 'pano' + (i % 3)); this.posts.push([x, z, 0.3]); }
    const plates = boards.done(); this.group.add(plates.mesh); this.trash.push(plates.mesh.geometry, plates.material, plates.map);
  }
}

/** Signs: every kind is painted once into one picture; a grey back closes each plate. */
class Boards {
  private readonly pos: number[] = []; private readonly uv: number[] = []; private readonly cells = new Map<string, [number, number, number, number]>();
  private readonly c = document.createElement('canvas');
  constructor(private readonly k: Kit) {
    this.c.width = 1024; this.c.height = 1024; const g = this.c.getContext('2d')!; g.textBaseline = 'middle'; const BLUE = '#1553a8', font = (px: number) => `600 ${px}px "Segoe UI", Arial, sans-serif`;
    const cell = (n: string, x: number, y: number, w: number, h: number, f: () => void) => { this.cells.set(n, [x, y, w, h]); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(); g.restore(); };
    const blue = (w: number, h: number) => { g.fillStyle = BLUE; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(7, 7, w - 14, h - 14); g.fillStyle = '#fff'; };
    const arrow = (x: number, y: number, a: number, s: number) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.62, -s * 0.25); g.lineTo(s * 0.2, -s * 0.3); g.lineTo(s * 0.2, s); g.lineTo(-s * 0.2, s); g.lineTo(-s * 0.2, -s * 0.3); g.lineTo(-s * 0.62, -s * 0.25); g.fill(); g.restore(); };
    const lines = (t: string[], x: number, y: number, px: number, step: number) => { g.font = font(px); g.textAlign = 'left'; t.forEach((q, i) => g.fillText(q, x, y + i * step)); };
    const white = (x: number, y: number, w: number, h: number, t: string[], px: number) => { g.fillStyle = '#f3f3ee'; g.fillRect(x, y, w, h); g.fillStyle = '#15181b'; g.font = font(px); g.textAlign = 'center'; t.forEach((q, i) => g.fillText(q, x + w / 2, y + (h * (i + 0.5)) / t.length + 2, w - 12)); };
    cell('otogar', 0, 0, 290, 210, () => { blue(290, 210); lines(['Otogar', 'Çanakkale', 'Bursa'], 24, 38, 40, 44); arrow(145, 176, Math.PI, 22); });
    cell('adliye', 290, 0, 210, 170, () => { blue(210, 170); white(30, 28, 150, 48, ['Adliye'], 36); arrow(105, 124, Math.PI / 2, 26); });
    for (const [n, x, a] of [['sanayi-sol', 500, -Math.PI / 2], ['sanayi-sag', 740, Math.PI / 2]] as const) cell(n, x, 0, 240, 210, () => { blue(240, 210); white(30, 20, 180, 132, ['Şehir Merkezi', 'Küçük', 'Sanayi'], 30); arrow(120, 180, a, 22); });
    cell('can', 0, 210, 220, 170, () => { blue(220, 170); g.font = font(52); g.textAlign = 'center'; g.fillText('Çan', 110, 58); arrow(110, 126, Math.PI, 24); });
    cell('can-sol', 220, 210, 220, 170, () => { blue(220, 170); g.font = font(52); g.textAlign = 'center'; g.fillText('Çan', 110, 58); arrow(110, 126, -Math.PI / 2, 24); });
    cell('merkez', 440, 210, 240, 170, () => { blue(240, 170); white(24, 26, 192, 56, ['Şehir Merkezi'], 30); arrow(120, 126, Math.PI, 24); });
    cell('eds', 680, 210, 270, 250, () => { g.fillStyle = '#f3f3ee'; g.fillRect(0, 0, 270, 250); g.strokeStyle = '#8a8d90'; g.lineWidth = 4; g.strokeRect(4, 4, 262, 242); g.fillStyle = '#23272b'; g.font = font(26); g.textAlign = 'center'; g.fillText('Ortalama Hız', 135, 34); g.fillText('Denetimi', 135, 64); g.fillStyle = BLUE; g.fillRect(14, 86, 242, 62); g.fillStyle = '#fff'; g.font = font(48); g.fillText('EDS', 135, 119); for (const [i, v] of ['70', '50', '50'].entries()) { g.fillStyle = '#c4161c'; g.beginPath(); g.arc(52 + i * 83, 198, 35, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(52 + i * 83, 198, 27, 0, 7); g.fill(); g.fillStyle = '#15181b'; g.font = font(30); g.fillText(v, 52 + i * 83, 200); } });
    cell('kamyon', 0, 380, 250, 258, () => { blue(250, 258); const ring = (x: number, y: number, bg: string, bar: boolean) => { g.fillStyle = bg === 'red' ? '#c4161c' : '#fff'; g.beginPath(); g.arc(x, y, 40, 0, 7); g.fill(); g.fillStyle = bg === 'red' ? '#fff' : BLUE; g.beginPath(); g.arc(x, y, 32, 0, 7); g.fill(); if (bar) { g.strokeStyle = '#c4161c'; g.lineWidth = 7; g.beginPath(); g.moveTo(x - 24, y - 24); g.lineTo(x + 24, y + 24); g.stroke(); } }; for (const x of [70, 180]) { ring(x, 52, 'red', false); g.fillStyle = '#15181b'; g.fillRect(x - 22, 42, 28, 16); g.fillRect(x + 8, 47, 12, 11); g.beginPath(); g.arc(x - 13, 61, 5, 0, 7); g.arc(x + 12, 61, 5, 0, 7); g.fill(); } ring(70, 138, 'blue', false); arrow(70, 138, 0, 22); ring(180, 138, 'red', true); g.fillStyle = '#fff'; g.font = font(19); g.textAlign = 'center'; ['KAMYON VE TIR', 'İÇİN MECBURİ YÖN', 'SAĞA DÖNÜLMEZ!'].forEach((t, i) => g.fillText(t, 125, 196 + i * 21, 226)); });
    cell('yaya', 250, 380, 128, 128, () => { blue(128, 128); g.beginPath(); g.moveTo(64, 16); g.lineTo(114, 108); g.lineTo(14, 108); g.fill(); g.strokeStyle = g.fillStyle = '#111'; g.beginPath(); g.arc(65, 46, 6, 0, 7); g.fill(); g.lineWidth = 6; g.lineCap = 'round'; for (const l of [[65, 54, 63, 74], [63, 74, 53, 92], [63, 74, 75, 91], [65, 58, 54, 68], [65, 58, 76, 67]]) { g.beginPath(); g.moveTo(l[0]!, l[1]!); g.lineTo(l[2]!, l[3]!); g.stroke(); } for (let i = 0; i < 5; i++) g.fillRect(31 + i * 15, 96, 8, 9); });
    cell('sagdan', 378, 380, 128, 128, () => { g.fillStyle = '#e9e9e4'; g.fillRect(0, 0, 128, 128); g.fillStyle = BLUE; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill(); arrow(64, 64, Math.PI * 0.75, 36); });
    cell('ok', 506, 380, 100, 164, () => { g.fillStyle = '#f2c21a'; g.fillRect(0, 0, 100, 164); g.strokeStyle = '#131313'; g.lineWidth = 20; for (let i = -1; i < 4; i++) { g.beginPath(); g.moveTo(-6, i * 52 + 58); g.lineTo(50, i * 52 + 14); g.lineTo(106, i * 52 + 58); g.stroke(); } });
    cell('vinc', 0, 640, 1024, 94, () => { g.fillStyle = '#dcddd8'; g.fillRect(0, 0, 1024, 94); g.fillStyle = '#2358a6'; g.font = '800 78px "Segoe UI", Arial, sans-serif'; g.textAlign = 'center'; g.fillText('PARK  VİNÇ  HAFRİYAT', 512, 50, 1000); });
    for (const [i, a, b] of [[0, '#1c5fb4', '#8fc0ea'], [1, '#a3221f', '#e9b06a'], [2, '#4a5a34', '#d9d2a8']] as const) cell('pano' + i, i * 300, 740, 300, 166, () => { const q = g.createLinearGradient(0, 0, 300, 166); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, 300, 166); g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(20, 112, 180, 12); g.fillRect(20, 132, 120, 9); g.beginPath(); g.arc(226, 66, 38, 0, 7); g.fill(); });
  }
  /** Plate whose middle is at (x, y, z), read by somebody driving along (dx, dz). */
  add(x: number, y: number, z: number, dx: number, dz: number, w: number, h: number, name: string) {
    const [cx, cy, cw, ch] = this.cells.get(name)!, P = (u: number, v: number, f: number): V3 => [x - dz * u * w * 0.5 + dx * f, y + v * h * 0.5, z + dx * u * w * 0.5 + dz * f], S = 1024, u0 = (cx + 1) / S, u1 = (cx + cw - 1) / S, v0 = 1 - (cy + ch - 1) / S, v1 = 1 - (cy + 1) / S;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) { this.pos.push(...P(a, b, -0.03)); this.uv.push(a < 0 ? u0 : u1, b < 0 ? v0 : v1); }
    this.k.box(x + dx * 0.01, y, z + dz * 0.01, w + 0.03, h + 0.03, 0.05, STEEL, Math.atan2(dx, dz), true); void WHITE;
  }
  done() {
    const map = resimBirak(new THREE.CanvasTexture(this.c)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({ map, roughness: 0.55, side: THREE.DoubleSide }); material.onBeforeCompile = (s) => { lampLit(s, 1.4); s.fragmentShader = s.fragmentShader.replace('totalEmissiveRadiance +=', 'totalEmissiveRadiance += diffuseColor.rgb*uNight*.2; totalEmissiveRadiance +='); };
    const mesh = new THREE.Mesh(g, material); mesh.receiveShadow = true; return { mesh, material, map };
  }
}
