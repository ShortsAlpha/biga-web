import { roadGap } from './roadGap';
import type { Area, Building, Place, Road } from '@shared/world';
import { building } from './facade';
import { newOut, type Out } from './geo';
import type { Ready } from './hazir';
import type { Ctx } from './landmarks';
import { prepare, type Prep } from './prep';
import { makeLook } from './look';
import { stairRing } from './outer';
import { landmarkFor } from './registry';
import { insideRing } from './roof';
import { ringArea } from './skeleton';

/** Çarpışmaya giren parça: çevre ve yükseklik aralığı (dünya metresi; yoksa yerden 1 m aşağıdan 30 m yukarıya). `zemin`: bu yapının haritadaki çevresi `y1`in altında katı değildir, yerini bu halka tutar. */
export interface Kati { p: number[]; y0?: number; y1?: number; zemin?: string }
export interface HeightMap { minX: number; minZ: number; step: number; cols: number; rows: number; h: Float32Array }
export interface BuilderInit { buildings: Building[]; places: Place[]; roads: Road[]; areas: Area[]; ground: Float32Array; hm: HeightMap; photos: Record<string, number[]>; cell: number }

/** Üç yapı grubu (yakın 0, orta 1, uzak 2) aynı karardan çizilir; bu sınıf işçide de testte de çalışır. */
export class Builder {
  readonly prep: Prep[];
  /** Kapalı duvarlar (duvar.ts), hazırlık dosyadan geldiyse. */
  get walls(): Int16Array | null { return this.ready?.walls ?? null; }
  private readonly road = new Set<number>();
  private asked: { h: Set<number>; road: Set<[number, number]> } | null = null;
  /** `ready`: hazırlık dosyadan geldi (hazir.ts), hesaplanmaz. */
  constructor(private readonly i: BuilderInit, private readonly ready?: Ready) {
    if (ready) { this.prep = ready.prep; for (let k = 0; k < ready.road.length; k += 2) this.road.add(this.cell(ready.road[k]!, ready.road[k + 1]!)); return; }
    const ind = i.areas.filter((a) => a.kind === 'industrial').map((a) => a.p);
    for (const r of i.roads) if (r.car || !/^(footway|steps|path|cycleway|track)$/.test(r.cls)) for (let k = 0; k + 3 < r.p.length; k += 2) { // 1,5 m ızgarada yol yüzeyi
      const ax = r.p[k]!, az = r.p[k + 1]!, dx = r.p[k + 2]! - ax, dz = r.p[k + 3]! - az, L = Math.hypot(dx, dz) || 1, w = r.w / 2 + 0.6;
      for (let s = 0; s <= L; s += 1.2) for (let q = -w; q <= w; q += 1.2) this.road.add(this.rk(ax + (dx * s - dz * q) / L, az + (dz * s + dx * q) / L));
    }
    this.prep = prepare(i.buildings, i.ground, this.onRoad, (x, z) => ind.some((p) => insideRing(p, x, z)), roadGap(i.roads));
  }
  private cell(i: number, j: number): number { return (i + 50000) * 100000 + j + 50000; }
  private rk(x: number, z: number): number { return this.cell(Math.floor(x / 1.5), Math.floor(z / 1.5)); }
  /** Bundan sonra sorulan yükseklik düğümlerini ve yol çıkan gözleri toplar (hazir.ts bunları dosyaya yazar). */
  record(): { h: Set<number>; road: Set<[number, number]> } { return (this.asked = { h: new Set(), road: new Set() }); }
  private readonly hAt = (x: number, z: number): number => {
    const m = this.i.hm, u = Math.max(0, Math.min(m.cols - 1.001, (x - m.minX) / m.step)), v = Math.max(0, Math.min(m.rows - 1.001, (z - m.minZ) / m.step)), a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b; if (this.asked) for (const k of [b * m.cols + a, b * m.cols + a + 1, (b + 1) * m.cols + a, (b + 1) * m.cols + a + 1]) this.asked.h.add(k); const h = (i: number, j: number) => m.h[j * m.cols + i]!;
    return (h(a, b) * (1 - p) + h(a + 1, b) * p) * (1 - q) + (h(a, b + 1) * (1 - p) + h(a + 1, b + 1) * p) * q;
  };
  private readonly onRoad = (x: number, z: number): boolean => { const yes = this.road.has(this.rk(x, z)); if (yes) this.asked?.road.add([Math.floor(x / 1.5), Math.floor(z / 1.5)]); return yes; };
  one(o: Out, k: number, lod: number, sink?: Kati[]): void {
    const P = this.prep[k]!, L = landmarkFor(P);
    if (L) { const c: Ctx = { o, P, lod, places: this.i.places, hAt: this.hAt, solidRing: (p, y0, y1) => { sink?.push(y0 === undefined && y1 === undefined ? { p } : { p, ...(y0 !== undefined && { y0 }), ...(y1 !== undefined && { y1 }) }); }, zeminKat: (p, y1) => { sink?.push({ p, y0: Math.min(...P.ground) - 4, y1: y1 ?? Math.max(...P.ground) + P.b.h + 0.6, zemin: P.b.id }); }, onRoad: this.onRoad }; L(c); return; }
    const ph = this.i.photos[P.b.id]; building(o, P, lod, this.i.places, ph ? new Set(ph) : undefined);
  }
  /** Tek bir bozuk bina bütün hücreyi (ve yüklemeyi) durdurmaz. */
  private safe(o: Out, k: number, lod: number, sink?: Kati[]): void { try { this.one(o, k, lod, sink); } catch (e) { console.warn('bina çizilemedi', this.prep[k]?.b.id, lod, e); } }
  /** Dönen satırlar bina başınadır (`Geo.arrange`). */
  near(o: Out, list: number[], lod: number): number[] { const rows: number[] = []; for (const k of list) { const from = o.solid.ni; this.safe(o, k, lod); if (o.solid.ni > from) rows.push(...o.solid.arrange(from)); } return rows; }
  /** Uzak düzey; satırlar yakın hücre başınadır, sonlarında hücrenin sıra ve sütunu durur: yakını çizilen hücre uzaktan çizilmez. */
  far(o: Out, list: number[]): number[] {
    const S = this.i.cell, m = this.i.hm, by = new Map<number, number[]>(), rows: number[] = [];
    for (const k of list) { const P = this.prep[k]!, c = Math.max(0, Math.floor((P.cz - m.minZ) / S)) * 65536 + Math.max(0, Math.floor((P.cx - m.minX) / S)), a = by.get(c); if (a) a.push(k); else by.set(c, [k]); }
    for (const [c, ks] of by) { const from = o.solid.ni; for (const k of ks) this.safe(o, k, 2); if (o.solid.ni > from) rows.push(...o.solid.arrange(from), c % 65536, Math.floor(c / 65536)); }
    return rows;
  }
  colliders(): Kati[] {
    if (this.ready) return this.ready.colliders;
    const s: Kati[] = []; for (const P of this.prep) if (P.type === 'merdivenli') { const q = stairRing(P, makeLook(P.b, Math.abs(ringArea(P.p)), P.busy, P.type, P.site)); if (q) s.push({ p: q }); }
    this.prep.forEach((P, k) => { if (landmarkFor(P)) this.safe(newOut(), k, 1, s); }); return s; }
}
