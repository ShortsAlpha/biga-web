import * as THREE from 'three';
import { TEL } from '../telefon/butce';
import { adim } from '../telefon/kutu';

/**
 * Shader programs without stalls. Asking the driver for a program that it is still translating stops the page, for seconds
 * on a first visit. So everything is ordered early and side by side (`warm`), and while `gate` is on, a thing whose
 * program is not finished yet is left out of the picture until it is. That lasts `patience` at most: then three draws it the
 * usual way and waits, so nothing can stay invisible because of a driver that never answers.
 */
interface Program { isReady(): boolean; getUniforms(): unknown; getAttributes(): unknown; program: WebGLProgram; vertexShader: WebGLShader; fragmentShader: WebGLShader; type: string; name: string; cacheKey: string }
type Drawable = THREE.Mesh & { isInstancedMesh?: boolean; isSkinnedMesh?: boolean; isBatchedMesh?: boolean; isPoints?: boolean; isLine?: boolean; isSprite?: boolean; instanceColor?: unknown; _colorsTexture?: unknown };

/**
 * Programs in the driver's hands at a time. It has only so many threads, and the graphics process also needs one for every small
 * job: with ninety programs in the queue each picture that is uploaded waits behind them, for seconds.
 */
const LINES = TEL.nefes ? 1 : Math.min(8, Math.max(3, (globalThis.navigator?.hardwareConcurrency || 4) - 2));
/** Thrown through three's drawing code, caught a few lines further up; not an error. */
const WAIT = { wait: true };
const known = new WeakMap<THREE.WebGLRenderer, Programs>();
const pause = (ms = 0) => new Promise<void>((r) => { setTimeout(r, ms); });
const BACK: Record<number, THREE.Side> = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };

/** Nothing in it: no copies, no pieces, no corners. three would set up its whole program and then draw nothing. */
const empty = (g: THREE.BufferGeometry, o: Drawable & { count?: number; _multiDrawCount?: number }, group: { count: number } | null): boolean =>
  g.drawRange.count === 0 || group?.count === 0 || (o.isBatchedMesh ? o._multiDrawCount === 0 : o.isInstancedMesh ? o.count === 0 : (g as THREE.InstancedBufferGeometry).isInstancedBufferGeometry && (g as THREE.InstancedBufferGeometry).instanceCount === 0);
let twinId = -2;
/** The same material seen from one side, with a place of its own in three's books. */
function twin(m: THREE.Material, side: THREE.Side): THREE.Material {
  const own = <T>(value: T) => ({ value, writable: true, enumerable: true }), q = Object.create(m, {
    id: own(twinId--), side: own(side), version: own(0), _listeners: own(undefined), uniformsNeedUpdate: { get: () => (m as THREE.ShaderMaterial).uniformsNeedUpdate, set: (v: boolean) => { (m as THREE.ShaderMaterial).uniformsNeedUpdate = v; } },
  }) as THREE.Material; m.addEventListener('dispose', () => q.dispose()); return q;
}

/** The one keeper of a renderer's programs. */
export function programsOf(renderer: THREE.WebGLRenderer): Programs {
  let p = known.get(renderer); if (!p) known.set(renderer, (p = new Programs(renderer))); return p;
}

export class Programs {
  /** On while a picture of the town is drawn; passes that must not be skipped (surroundings, final picture) leave it off. */
  gate = false;
  /** Draws left out of the last pictures since this was last set to 0. */
  missing = 0;
  /** Longest time something may be left out, ms. Endless only while nobody sees the town (loading, or a held picture). */
  patience = 4000;
  /** Set when loading is over; from then on `late` names every program that was not ordered ahead. For tests. */
  sealed = false;
  readonly late: string[] = [];
  private list: Program[] = [];
  private readonly since = new WeakMap<Program, number>();
  /** What the driver is busy with. */
  private running: Program[] = [];
  /** How many warm-ups with the largest programs are still handing them over. */
  private large = 0;
  /** Phones: programs are made one at a time, with a breath in between; which ones have had theirs. */
  private told = 0;
  private readonly seen = new WeakSet<Program>();
  private readonly over = new WeakSet<Program>();
  private readonly askAt = new WeakMap<Program, number>();
  private readonly checked = new WeakSet<Program>();
  private asked: Set<Program> | null = null;
  /** What was drawn at least once, and with which material. */
  private readonly drawn = new WeakMap<THREE.Object3D, WeakSet<THREE.Material>>();
  private readonly twins = new WeakMap<THREE.Material, { version: number; both: boolean; far: THREE.Material | null; near: THREE.Material | null }>();
  private readonly shadowTarget = new THREE.WebGLRenderTarget(1, 1);
  private readonly depth = new Map<string, THREE.MeshDepthMaterial>();

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    const draw = renderer.renderBufferDirect;
    renderer.renderBufferDirect = (...a: Parameters<typeof draw>) => {
      const m = (a[3] = this.oneSided(a[3])), o = a[4]; let had = this.drawn.get(o);
      // The first time it goes through all the same: that is when its pictures and its program are made ready, behind the entry screen
      if (had?.has(m) && empty(a[2], o as Drawable, a[5])) return;
      try { draw.apply(renderer, a); if (!had) this.drawn.set(o, (had = new WeakSet())); had.add(m); } catch (e) { if (e !== WAIT) throw e; this.missing++; }
    };
    this.watch();
  }
  /**
   * See-through things with two sides are drawn twice by three, the far side first, and each time it declares the material changed: the
   * program is then looked up anew, twice for every such thing in every picture. Here each side has a twin of the material that
   * stays as it is; everything else is read from the material itself.
   */
  private oneSided(m: THREE.Material): THREE.Material {
    if (!m.transparent || m.side === THREE.DoubleSide || m.forceSinglePass) return m;
    let t = this.twins.get(m); if (!t) this.twins.set(m, (t = { version: -9, both: false, far: null, near: null }));
    const next = m.version === t.version + 1, far = m.side === THREE.BackSide, changed = t.both && !next; t.version = m.version;
    if (!far && !next) t.both = false; // a material with one side only
    if (!t.both) { t.both = !far && next; return m; }
    if (changed) for (const q of [t.far, t.near]) if (q) q.needsUpdate = true;
    return far ? (t.far ??= twin(m, m.side)) : (t.near ??= twin(m, m.side));
  }
  /** Every new program passes the gate; the list is a new one after the graphics card was lost, and then unguarded until the next call. */
  private watch(): Program[] {
    const list = this.renderer.info.programs as unknown as Program[]; if (list === this.list) return list; this.list = list;
    const push = list.push; list.push = (...p: Program[]) => { p.forEach((q) => this.guard(q)); return push.apply(list, p); }; list.forEach((q) => this.guard(q)); return list;
  }
  /** Is it finished? The question itself waits for the graphics process, so nobody asks about the same program twice within a tenth of a second. */
  private finished(p: Program, every = 100): boolean {
    if (this.over.has(p)) return true; const now = performance.now(); if (now < (this.askAt.get(p) ?? 0)) return false;
    if (p.isReady()) { this.over.add(p); return true; } this.askAt.set(p, performance.now() + every); return false;
  }
  /** Waits until the driver can take another one. `first`: may use the lines that are kept free for the largest. */
  private async room(first: boolean): Promise<void> {
    const end = performance.now() + 60_000;
    for (;;) {
      this.running = this.running.filter((p) => this.list.includes(p) && !this.finished(p, 25)); if (this.running.length < (first || !this.large ? LINES : LINES - 2) || performance.now() > end) return; await pause(10);
    }
  }
  /**
   * three asks for the inputs of a program right before its first use, and before it has touched anything of the graphics card: a
   * draw that ends here leaves only the note which program the material wants, which is what the next draw needs.
   */
  private guard(p: Program): void {
    this.running.push(p);
    if (this.sealed) this.late.push(`${p.type} ${p.name} ${p.cacheKey.slice(0, 60)}`);
    const inputs = p.getUniforms;
    p.getUniforms = () => {
      if (this.gate && !this.finished(p)) { const now = performance.now(), first = this.since.get(p) ?? now; this.since.set(p, first); if (this.asked || now - first < this.patience) { this.asked?.add(p); throw WAIT; } }
      p.getUniforms = inputs; this.check(p); return inputs.call(p);
    };
  }
  /** With three's own check switched off (it would wait for every program) a refused shader is still reported, once it is finished. */
  private check(p: Program): void {
    if (this.renderer.debug.checkShaderErrors || this.checked.has(p)) return; this.checked.add(p); const gl = this.renderer.getContext();
    if (!gl.isContextLost() && !gl.getProgramParameter(p.program, gl.LINK_STATUS)) { console.error('Gölgelendirici derlenemedi:', p.type, p.name, gl.getProgramInfoLog(p.program)); this.renderer.debug.onShaderError?.(gl as WebGLRenderingContext, p.program as never, p.vertexShader, p.fragmentShader); }
  }

  /**
   * A rehearsal: runs `f` without drawing anything whose program is new, and is kept when those programs are finished. Run `f`
   * again then for the real picture. For work that goes into a texture, such as surroundings or baked sheets.
   */
  order(f: () => void): Promise<void> {
    const gate = this.gate, before = this.asked, mine = new Set<Program>(); this.watch(); this.gate = true; this.asked = mine; try { f(); } finally { this.gate = gate; this.asked = before; } return this.done([...mine]);
  }

  /**
   * Whatever is part of a program has to be there already when this is called: colours of copies, normals, the final material.
   * `userData.mayCast` marks a thing that throws a shadow only at some levels of quality.
   *
   * Orders all programs that `root` (or the whole scene) needs in its present light: also of what is hidden, and those of the
   * shadows. Done in small slices. The promise is kept when every program can be used at once.
   */
  async warm(scene: THREE.Scene, camera: THREE.Camera, root: THREE.Object3D = scene, say?: (share: number) => void, first = false): Promise<void> {
    this.watch(); const one = new Map<string, Drawable>(), cast = new Map<string, Drawable>();
    root.traverse((q) => {
      const o = q as Drawable; if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material || !o.geometry) return; const g = o.geometry, at = g.attributes as Record<string, THREE.BufferAttribute | undefined>;
      const kind = [o.isInstancedMesh ? (o.instanceColor ? 2 : 1) : 0, o.isSkinnedMesh ? 1 : 0, o.isBatchedMesh ? (o._colorsTexture ? 2 : 1) : 0, o.isPoints ? 1 : 0, at.normal ? 1 : 0, at.tangent ? 1 : 0, at.color?.itemSize ?? 0, Object.keys(g.morphAttributes).length].join('');
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) { one.set(`${m.id}/${kind}`, o); if (o.castShadow || o.userData.mayCast) cast.set(`${m.id}/${o.customDepthMaterial?.id ?? ''}/${kind}`, o); }
    });
    // Nothing else about the scene matters to a shadow's program than its lamps
    const bare = { isScene: true, fog: null, environment: null, traverseVisible: (f: (o: THREE.Object3D) => void) => { scene.traverseVisible(f); } } as unknown as THREE.Scene;
    const shadows = this.renderer.shadowMap.enabled ? [...cast.values()].flatMap((o) => this.shadowOf(o)) : [];
    if (first) this.large++;
    let t = performance.now();
    try { for (const [list, into, target] of [[[...one.values()], scene, null], [shadows, bare, this.shadowTarget]] as const) for (const o of list) {
      await this.room(first); const old = this.renderer.getRenderTarget(); this.renderer.setRenderTarget(target); // colours are written differently into a shadow map
      this.renderer.compile({ traverse: (f: (q: THREE.Object3D) => void) => { f(o); }, traverseVisible() {} } as unknown as THREE.Object3D, camera, into); this.renderer.setRenderTarget(old);
      if (TEL.nefes) { await pause(TEL.nefes); if (++this.told % 6 === 1) adim(`program ${this.list.length}`); }
      else if (performance.now() - t > 14) { await pause(); t = performance.now(); }
    } } finally { if (first) this.large--; }
    await this.done([...this.watch()], say);
  }
  /** What three puts in place of a material when it draws the shadow map (WebGLShadowMap.getDepthMaterial). */
  private shadowOf(o: Drawable): Drawable[] {
    return (Array.isArray(o.material) ? o.material : [o.material]).map((s) => {
      const m = s as THREE.MeshStandardMaterial, own = o.customDepthMaterial as THREE.MeshDepthMaterial | undefined, cut = m.alphaToCoverage || m.alphaTest > 0, side = m.shadowSide ?? BACK[m.side]!;
      const key = [side, cut, m.map ? m.map.channel : '', m.alphaMap ? m.alphaMap.channel : ''].join('/'); let d = own ?? this.depth.get(key); if (!d) this.depth.set(key, (d = new THREE.MeshDepthMaterial()));
      d.side = side; d.map = m.map ?? null; d.alphaMap = m.alphaMap ?? null; d.alphaTest = m.alphaToCoverage ? 0.5 : m.alphaTest; return Object.create(o, { material: { value: d } }) as Drawable;
    });
  }
  /** Waits without stopping the page; then reads the inputs of the programs, a few at a time. Gives up after a minute and a half. */
  private async done(mine: Program[], say?: (share: number) => void): Promise<void> {
    const left = [...mine], end = performance.now() + 90_000;
    for (;;) {
      // In the order in which they were asked for: while the first is not finished, the others need no question
      while (left[0] && (!this.list.includes(left[0]) || this.finished(left[0]))) left.shift(); if (!left.length) break;
      if (performance.now() > end) { console.warn('Gölgelendiriciler zamanında bitmedi:', left.length); return; } say?.(1 - left.length / mine.length); await pause(30);
    }
    let t = performance.now(); for (const p of mine) if (this.list.includes(p)) { p.getUniforms(); p.getAttributes(); if (TEL.nefes && !this.seen.has(p)) { this.seen.add(p); await pause(TEL.nefes / 4); t = performance.now(); } else if (performance.now() - t > 10) { await pause(); t = performance.now(); } }
  }
}
