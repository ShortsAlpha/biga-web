import type * as THREE from 'three';
import { TEL } from './butce';

/**
 * Telefonda her şey bir kez durur. Safari belleği dolan sayfayı kapatır; ekran kartına giden ağların ve resimlerin sayfada kalan
 * kopyası ise bir daha okunmaz. Bilgisayarda hiçbir şey yapmaz.
 */
const BOS = new Uint8Array(0);
/** Dizinin belleği hemen geri verilir; çöp toplayıcıyı beklemek Safari'de geç kalıyor. Yalnız kimsenin okumayacağı bellekte. */
export function bosalt(b: ArrayBufferLike | undefined): void {
  const t = b as { transfer?: (n: number) => unknown; byteLength: number } | undefined;
  if (TEL.on && t?.byteLength) try { t.transfer?.(0); } catch { /* başkasında: o zaman çöpçü alır */ }
}
/** Bu ağların bütün dizileri ekran kartına gidince `kimden`deki dizilerin belleği bırakılır; onları başka kimse okumaz. */
export function gidince(g: THREE.BufferGeometry[], kimden: object[]): void {
  if (!TEL.on) return;
  const son = () => { for (const b of new Set(kimden.flatMap((o) => Object.values(o)).filter((a): a is Uint8Array => ArrayBuffer.isView(a)).map((a) => a.buffer))) bosalt(b); };
  const l = new Set(g.flatMap((q) => [...Object.values(q.attributes), q.index]).map((a) => (a as { data?: unknown } | null)?.data ?? a).filter((a): a is THREE.BufferAttribute => !!a));
  let n = l.size;
  for (const a of l) { const once = a.onUploadCallback; a.onUpload(function (this: THREE.BufferAttribute) { once.call(this); this.array = BOS as never; if (--n === 0) son(); }); }
}
function birak(this: THREE.BufferAttribute): void {
  this.array = BOS as never;
}
/** Kurulduktan sonra değişmeyen ağ. Çizilmeden önce çağrılır; sınır küreleri sonradan hesaplanamayacağı için şimdi alınır. */
export function agBirak(g: THREE.BufferGeometry): void {
  if (!TEL.on) return;
  if (!g.boundingSphere) g.computeBoundingSphere();
  for (const a of [...Object.values(g.attributes), g.index]) {
    const q = a as (THREE.BufferAttribute & { isInterleavedBufferAttribute?: boolean; data?: THREE.InterleavedBuffer }) | null, b = (q?.isInterleavedBufferAttribute ? q.data : q) as THREE.BufferAttribute | null;
    if (b && b.usage === 35044 /* sabit çizim */ && b.array.byteLength > 4096) b.onUpload(birak);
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
