// Cephe fotoğrafları: client/public/facades/index.json → { binaId: { kenar: { file, floors } } }
import * as THREE from 'three';
import type { Building } from '@shared/world';

type PhotoIndex = Record<string, Record<string, { file: string; floors: number }>>;
type H = (x: number, z: number) => number;
interface Item { m: THREE.Mesh; mat: THREE.MeshLambertMaterial; file: string; x: number; z: number; on: boolean }

export class Photos {
  readonly edges: Record<string, number[]> = {};
  readonly group = new THREE.Group();
  private readonly items: Item[] = [];
  private readonly loader = new THREE.TextureLoader();
  private constructor(private readonly base: string, private readonly idx: PhotoIndex) { for (const [id, e] of Object.entries(idx)) this.edges[id] = Object.keys(e).map(Number); }
  get any(): boolean { return Object.keys(this.idx).length > 0; }
  static async load(base: string): Promise<Photos> {
    let idx: PhotoIndex = {};
    try { const r = await fetch(`${base}facades/index.json`); if (r.ok) idx = (await r.json()) as PhotoIndex; } catch { /* dosya yoksa fotoğraf yok */ }
    return new Photos(base, idx);
  }
  /** Kat sayısı fotoğraftan alınır; yükseklik kat başına aynı kalır. */
  apply(list: Building[]): Building[] {
    if (!Object.keys(this.idx).length) return list;
    return list.map((b) => { const e = this.idx[b.id]; if (!e) return b; const f = Math.max(0, ...Object.values(e).map((v) => v.floors || 0)); return f && f !== b.f ? { ...b, f, h: Math.round((b.h / Math.max(1, b.f)) * f * 10) / 10 } : b; });
  }
  build(list: Building[], hAt: H, uNight: { value: number }): void {
    for (const b of list) for (const [k, v] of Object.entries(this.idx[b.id] ?? {})) {
      const e = Number(k), n = b.p.length / 2; if (!(e >= 0 && e < n)) continue;
      const pt = (i: number) => [b.p[(i % n) * 2]!, b.p[(i % n) * 2 + 1]!] as const, [ax, az] = pt(e), [bx, bz] = pt(e + 1), l = Math.hypot(bx - ax, bz - az) || 1, ox = (-(bz - az) / l) * 0.04, oz = ((bx - ax) / l) * 0.04;
      const f = b.front[0] ?? e, top = (hAt(...pt(f)) + hAt(...pt(f + 1))) / 2 + b.h;
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([ax + ox, hAt(ax, az), az + oz, bx + ox, hAt(bx, bz), bz + oz, bx + ox, top, bz + oz, ax + ox, top, az + oz], 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); q.setIndex([0, 1, 2, 0, 2, 3]); q.computeVertexNormals();
      const mat = new THREE.MeshLambertMaterial({ color: new THREE.Color(b.wc) });
      mat.onBeforeCompile = (s) => { s.uniforms.uNight = uNight; s.fragmentShader = `uniform float uNight;\n${s.fragmentShader}`.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * 0.22 * uNight;'); };
      const m = new THREE.Mesh(q, mat); m.receiveShadow = true; m.visible = false; this.group.add(m); this.items.push({ m, mat, file: `${this.base}facades/${v.file}`, x: (ax + bx) / 2, z: (az + bz) / 2, on: false });
    }
  }
  update(p: THREE.Vector3): void {
    for (const i of this.items) {
      const d = Math.hypot(p.x - i.x, p.z - i.z); i.m.visible = d < 600; if (d > 220 || i.on) continue;
      i.on = true; this.loader.load(i.file, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; i.mat.map = t; i.mat.color.set(0xffffff); i.mat.needsUpdate = true; });
    }
  }
  dispose(): void { for (const i of this.items) { i.m.geometry.dispose(); i.mat.map?.dispose(); i.mat.dispose(); } }
}
