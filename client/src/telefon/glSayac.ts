/**
 * Ekran kartına verilen belleğin hesabı: her doku, tampon ve çizim yüzeyi ayrılırken boyu yazılır, silinince düşülür. Tarayıcı
 * bunu söylemez; Safari sayfayı bellekten kapatınca neyin ne kadar tuttuğunu bilmek için. Çizimleri yavaşlatmaz, yalnız ayırma
 * anlarında çalışır.
 */
type Tur = 'doku' | 'tampon' | 'yuzey';
const top: Record<Tur, number> = { doku: 0, tampon: 0, yuzey: 0 };
let enCok = 0;
/** Yaşayan her parça, dökümü için: ne olduğu ve boyu. */
const canli = new Map<number, { ad: string; n: number }>();
let sira = 0;
/** En büyükler; aynı türden olanlar toplanır. */
export function enBuyukler(kac = 14): string[] {
  const t = new Map<string, { n: number; adet: number }>();
  for (const { ad, n } of canli.values()) {
    const k = t.get(ad) ?? { n: 0, adet: 0 };
    t.set(ad, { n: k.n + n, adet: k.adet + 1 });
  }
  return [...t].sort((a, b) => b[1].n - a[1].n).slice(0, kac).map(([ad, k]) => `${(k.n / 1048576).toFixed(1)} MB ${ad}${k.adet > 1 ? ` (${k.adet})` : ''}`);
}
export const kartBellegi = () => ({ ...top, toplam: top.doku + top.tampon + top.yuzey, enCok });

/** Bir pikselin bayt sayısı, iç biçime göre; sıkıştırılmışlarda kesirli. */
export function bayt(f: number): number {
  switch (f) {
    case 0x8229: case 0x8231: case 0x1903: case 0x1909: case 0x8d48: return 1; // R8, R8I, RED, LUMINANCE, STENCIL8
    case 0x822b: case 0x822d: case 0x8d62: case 0x8056: case 0x8057: case 0x81a5: case 0x8227: return 2; // RG8, R16F, RGB565, RGBA4, RGB5_A1, DEPTH16, RG
    case 0x8814: return 16; // RGBA32F
    case 0x881a: case 0x8230: case 0x8cad: return 8; // RGBA16F, RG32F, DEPTH32F_STENCIL8
    case 0x8e8c: case 0x8e8d: case 0x8dbd: case 0x9278: case 0x93b0: case 0x93d0: return 1; // BC7, BC5, ETC2 RGBA, ASTC 4x4
    case 0x9274: case 0x9275: case 0x83f0: return 0.5; // ETC2 RGB, DXT1
    default: return 4;
  }
}
/** Bütün boylarıyla bir doku. */
export function dokuBoyu(en: number, boy: number, derin: number, seviye: number, piksel: number, katmanlar: boolean): number {
  let n = 0;
  for (let i = 0; i < seviye; i++) n += Math.max(1, en >> i) * Math.max(1, boy >> i) * (katmanlar ? derin : Math.max(1, derin >> i)) * piksel;
  return n;
}

let kurulu = false;
export function saymayaBasla(): void {
  if (kurulu || typeof WebGL2RenderingContext === 'undefined') return;
  kurulu = true;
  const P = WebGL2RenderingContext.prototype as unknown as Record<string, (...a: never[]) => unknown>;
  const boy = new WeakMap<object, { n: number; tur: Tur; seviye: Map<string, number>; no: number }>();
  const yaz = (o: object | null, tur: Tur, n: number, parca = '', ad = '') => {
    if (!o) return;
    let k = boy.get(o);
    if (!k) boy.set(o, (k = { n: 0, tur, seviye: new Map(), no: ++sira }));
    if (!parca) k.seviye.clear();
    const fark = n - (parca ? (k.seviye.get(parca) ?? 0) : k.n);
    if (parca) k.seviye.set(parca, n);
    k.n += fark;
    canli.set(k.no, { ad: ad || tur, n: k.n });
    top[tur] += fark;
    enCok = Math.max(enCok, top.doku + top.tampon + top.yuzey);
  };
  const sil = (o: object | null) => {
    const k = o && boy.get(o);
    if (!k) return;
    top[k.tur] -= k.n;
    boy.delete(o);
    canli.delete(k.no);
  };
  const sar = (ad: string, once: (gl: WebGL2RenderingContext, a: number[]) => void) => {
    const asil = P[ad];
    if (!asil) return;
    P[ad] = function (this: WebGL2RenderingContext, ...a: never[]) {
      const r = asil.apply(this, a);
      try {
        once(this, a as unknown as number[]);
      } catch {
        // Sayım oyunu durdurmaz.
      }
      return r;
    };
  };
  const bagli = (gl: WebGL2RenderingContext, t: number): object | null => {
    if (t >= 0x8515 && t <= 0x851a) t = gl.TEXTURE_CUBE_MAP;
    return gl.getParameter(t === gl.TEXTURE_2D ? gl.TEXTURE_BINDING_2D : t === gl.TEXTURE_2D_ARRAY ? gl.TEXTURE_BINDING_2D_ARRAY : t === gl.TEXTURE_3D ? gl.TEXTURE_BINDING_3D : gl.TEXTURE_BINDING_CUBE_MAP) as object | null;
  };
  const tampon: Record<number, number> = { 0x8892: 0x8894, 0x8893: 0x8895, 0x8a11: 0x8a28, 0x88eb: 0x88ed, 0x88ec: 0x88ef, 0x8f36: 0x8f36, 0x8f37: 0x8f37 };
  sar('texStorage2D', (gl, [t, s, f, w, h]) => yaz(bagli(gl, t!), 'doku', dokuBoyu(w!, h!, 1, s!, bayt(f!), true) * (t === gl.TEXTURE_CUBE_MAP ? 6 : 1), '', `doku ${w}x${h}`));
  sar('texStorage3D', (gl, [t, s, f, w, h, d]) => yaz(bagli(gl, t!), 'doku', dokuBoyu(w!, h!, d!, s!, bayt(f!), t === gl.TEXTURE_2D_ARRAY), '', `doku ${w}x${h}x${d}`));
  sar('texImage2D', (gl, a) => a.length >= 9 && yaz(bagli(gl, a[0]!), 'doku', a[3]! * a[4]! * bayt(a[2]!), `${a[0]}/${a[1]}`, `doku ${a[1] ? '' : `${a[3]}x${a[4]}`}`));
  sar('texImage3D', (gl, a) => yaz(bagli(gl, a[0]!), 'doku', a[3]! * a[4]! * a[5]! * bayt(a[2]!), `${a[1]}`));
  sar('bufferData', (gl, a) => {
    const v = a[1] as unknown, n = typeof v === 'number' ? v : a[4] ? a[4] * ((v as Uint8Array).BYTES_PER_ELEMENT ?? 1) : ((v as ArrayBuffer | null)?.byteLength ?? 0);
    yaz(gl.getParameter(tampon[a[0]!] ?? 0x8894) as object | null, 'tampon', n, '', n > 4e6 ? 'tampon > 4 MB' : n > 1e6 ? 'tampon 1-4 MB' : 'tampon < 1 MB');
  });
  sar('renderbufferStorage', (gl, [, f, w, h]) => yaz(gl.getParameter(gl.RENDERBUFFER_BINDING) as object, 'yuzey', w! * h! * bayt(f!)));
  sar('renderbufferStorageMultisample', (gl, [, s, f, w, h]) => yaz(gl.getParameter(gl.RENDERBUFFER_BINDING) as object, 'yuzey', w! * h! * bayt(f!) * Math.max(1, s!)));
  for (const n of ['deleteTexture', 'deleteBuffer', 'deleteRenderbuffer']) sar(n, (_gl, a) => sil(a[0] as unknown as object | null));
}
