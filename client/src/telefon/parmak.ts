/**
 * Parmaklar: hangisi çubukta, hangisi bakıyor, hangisi pedalda. Yalnız hesap; olayları Dokunmatik.tsx verir, sonuç klavyenin
 * tuşları gibi Input'a yazılır. Oyunun hızı ve fiziği bu yüzden aynıdır.
 */
export type Yer = 'cubuk' | 'bak' | 'gaz' | 'fren' | 'sol' | 'sag' | 'tut';
export interface Tuslar {
  /** Klavye tuşu yerine geçen güçler, 0..1; `Input.sanal` böyle okur. */
  guc: Map<string, number>;
  /** Bu karede bakış ne kadar döndü (piksel), iki parmak ne kadar açıldı (logaritma). */
  dx: number;
  dy: number;
  yakin: number;
  /** Bakan bir parmak ekranda duruyor. */
  bakiyor: boolean;
}
export interface Cubuk { /** Dokunulan yer. */ x: number; y: number; /** Topuzun kayması, -1..1. */ dx: number; dy: number; kos: boolean }

/** Çubuğun yarıçapı, piksel. */
export const YARICAP = 56;
const OLU = 0.16, KOS = 0.86, KOSMA = 0.72;

interface Parmak { yer: Yer; x: number; y: number }

/** Çubuk → yön ve koşma. Klavyede olduğu gibi yürüme hızı tektir: çubuk yalnız yönü ve koşup koşmamayı söyler. */
export function yuru(dx: number, dy: number, kosuyordu: boolean): { ileri: number; yana: number; kos: boolean } {
  const l = Math.hypot(dx, dy);
  if (l < OLU) return { ileri: 0, yana: 0, kos: false };
  return { ileri: -dy / l, yana: dx / l, kos: l > (kosuyordu ? KOSMA : KOS) };
}
/** Çubuk → direksiyon, sola artı. Ortada ince, uçta tam. */
export function direksiyon(dx: number): number {
  const a = Math.abs(dx);
  if (a < 0.09) return 0;
  const t = Math.min(1, (a - 0.09) / 0.86);
  return -Math.sign(dx) * (0.45 * t + 0.55 * t * t);
}

export class Parmaklar {
  private readonly acik = new Map<number, Parmak>();
  cubuk: Cubuk | null = null;
  private topla = { dx: 0, dy: 0, yakin: 0 };
  /** Araçta mı, direksiyonda mı? Çubuk o zaman direksiyondur. */
  arac = false;

  bas(id: number, yer: Yer, x: number, y: number): void {
    // Çubuk tek parmaklıktır; ikincisi oraya düşerse bakar.
    if (yer === 'cubuk' && [...this.acik.values()].some((p) => p.yer === 'cubuk')) yer = 'bak';
    this.acik.set(id, { yer, x, y });
    if (yer === 'cubuk') this.cubuk = { x, y, dx: 0, dy: 0, kos: false };
  }
  git(id: number, x: number, y: number): void {
    const p = this.acik.get(id);
    if (!p) return;
    if (p.yer === 'cubuk' && this.cubuk) {
      const c = this.cubuk;
      let [dx, dy] = [(x - c.x) / YARICAP, (y - c.y) / YARICAP];
      const l = Math.hypot(dx, dy);
      if (l > 1) {
        // Uzağa kayan parmak çubuğu peşinden götürür: geri dönünce hemen cevap verir.
        if (l > 1.5) (c.x += (dx - (dx / l) * 1.5) * YARICAP), (c.y += (dy - (dy / l) * 1.5) * YARICAP);
        (dx /= l), (dy /= l);
      }
      Object.assign(c, { dx, dy, kos: yuru(dx, dy, c.kos).kos });
    } else if (p.yer === 'bak') {
      const oteki = [...this.acik].find(([i, q]) => i !== id && q.yer === 'bak')?.[1];
      if (oteki) {
        const once = Math.hypot(p.x - oteki.x, p.y - oteki.y);
        this.topla.yakin += Math.log(Math.max(20, once) / Math.max(20, Math.hypot(x - oteki.x, y - oteki.y)));
      } else (this.topla.dx += x - p.x), (this.topla.dy += y - p.y);
    }
    (p.x = x), (p.y = y);
  }
  /** Gazdan frene kaymak için: parmağın altındaki düğme değişti. */
  tasi(id: number, yer: Yer): void {
    const p = this.acik.get(id);
    if (p && p.yer !== 'cubuk' && p.yer !== 'bak') p.yer = yer;
  }
  kalk(id: number): void {
    const p = this.acik.get(id);
    this.acik.delete(id);
    if (p?.yer === 'cubuk') this.cubuk = null;
  }
  birak(): void {
    this.acik.clear();
    this.cubuk = null;
    this.topla = { dx: 0, dy: 0, yakin: 0 };
  }
  get sayi(): number {
    return this.acik.size;
  }
  yeri(id: number): Yer | undefined {
    return this.acik.get(id)?.yer;
  }
  basili(yer: Yer): boolean {
    return [...this.acik.values()].some((p) => p.yer === yer);
  }

  /** Karede bir kez; toplanan bakışı sıfırlar. */
  al(): Tuslar {
    const guc = new Map<string, number>();
    const c = this.cubuk;
    if (this.arac) {
      const d = c ? direksiyon(c.dx) : (this.basili('sol') ? 1 : 0) - (this.basili('sag') ? 1 : 0);
      if (d > 0) guc.set('KeyA', d);
      if (d < 0) guc.set('KeyD', -d);
      if (this.basili('gaz')) guc.set('KeyW', 1);
      if (this.basili('fren')) guc.set('KeyS', 1);
    } else if (c) {
      const y = yuru(c.dx, c.dy, c.kos);
      if (y.ileri > 0) guc.set('KeyW', y.ileri);
      if (y.ileri < 0) guc.set('KeyS', -y.ileri);
      if (y.yana > 0) guc.set('KeyD', y.yana);
      if (y.yana < 0) guc.set('KeyA', -y.yana);
      if (c.kos) guc.set('ShiftLeft', 1);
    }
    const t = this.topla;
    this.topla = { dx: 0, dy: 0, yakin: 0 };
    return { guc, ...t, bakiyor: this.basili('bak') };
  }
}
