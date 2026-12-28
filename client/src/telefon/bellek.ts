import type * as THREE from 'three';
import { TEL } from './butce';

/**
 * Telefonda her şey bir kez durur. Safari belleği dolan sayfayı kapatır; ekran kartına giden ağların ve resimlerin sayfada kalan
 * kopyası ise bir daha okunmaz. Bilgisayarda hiçbir şey yapmaz.
 */
const BOS = new Uint8Array(0);
function birak(this: THREE.BufferAttribute): void {
  this.array = BOS as never;
}
/** Kurulduktan sonra değişmeyen ağ. Çizilmeden önce çağrılır; sınır küreleri sonradan hesaplanamayacağı için şimdi alınır. */
export function agBirak(g: THREE.BufferGeometry): void {
  if (!TEL.on) return;
  if (!g.boundingSphere) g.computeBoundingSphere();
  for (const a of [...Object.values(g.attributes), g.index]) {
    const b = a as THREE.BufferAttribute & { isInterleavedBufferAttribute?: boolean };
    if (b && !b.isInterleavedBufferAttribute && b.usage === 35044 /* sabit çizim */ && b.array.byteLength > 4096) b.onUpload(birak);
  }
}
/** Bir ağacın altındaki bütün ağlar. */
export function hepsiniBirak(o: THREE.Object3D): void {
  if (TEL.on) o.traverse((q) => { const g = (q as THREE.Mesh).geometry; if (g) agBirak(g); });
}
/** Bir daha çizilmeyecek resim: tuval ya da dizi, ekran kartına gidince boşalır. */
export function resimBirak<T extends THREE.Texture>(t: T): T {
  if (!TEL.on) return t;
  t.onUpdate = () => {
    t.onUpdate = null;
    const i = t.image as { width: number; height: number; depth?: number; data?: unknown; getContext?: unknown } | null;
    if (!i) return;
    if (i.getContext) i.width = i.height = 1;
    else if (i.data) t.image = { ...i, width: i.width, height: i.height, data: null } as never;
  };
  return t;
}
/** Renk ya da yön resminin yarısı, dörder dörder ortalanarak. */
export function yarisi(d: Uint8Array | Uint8ClampedArray, en: number, boy: number): Uint8Array<ArrayBuffer> {
  const [w, h] = [en >> 1, boy >> 1], o = new Uint8Array(w * h * 4);
  for (let y = 0, q = 0; y < h; y++) for (let x = 0; x < w; x++, q += 4) {
    const p = (y * 2 * en + x * 2) * 4, r = p + en * 4;
    for (let k = 0; k < 4; k++) o[q + k] = (d[p + k]! + d[p + 4 + k]! + d[r + k]! + d[r + 4 + k]! + 2) >> 2;
  }
  return o;
}
