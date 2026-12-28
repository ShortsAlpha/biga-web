import { acilis, COK } from './bekci';
import { eksik, kademeSec, oku, telefonMu, uygulama, type Kademe, type Yetenek } from './cihaz';
import { BASAMAK, ILK, type Basamak } from './yonetici';

/**
 * Telefonun bütçesi. Oyun telefonda `dusuk` ayarıyla çalışır, üstüne bunlar gelir; bilgisayarda hepsi etkisizdir (paylar 1,
 * `on` false). Bu dosya yüklenir yüklenmez karar verir, çünkü dünya dosyaları sabitlerini açılırken okur. İşçilerde ve
 * sınamalarda belge yoktur, orada her zaman kapalıdır.
 */
export interface Butce {
  on: boolean;
  kademe: Kademe;
  /** Oyun sürerken değişen paylar. */
  pay: Basamak;
  /** Ekrana çizilen piksel, milyon; pay.piksel ile çarpılır. */
  piksel: number;
  /** 4 kat kenar yumuşatma. Bu ekran kartlarında ucuzdur ama bellek ister. */
  aa: boolean;
  /** Fotoğraf dokularının, uydu resminin, yaprakların ve bina dokularının kenarı. */
  doku: 256 | 512;
  uydu: 1024 | 2048;
  bitki: 128 | 256;
  bina: 128 | 256;
  /** Uzak ağaç resminin kenarı. */
  agac: number;
  /** Dükkân içi resimlerin boyunun payı. */
  atlas: number;
  /** Yakın bina hücrelerinden kaçı bellekte kalır. */
  hucre: number;
  /** Uzak bina parçaları bu uzaklıkta kurulur, metre; haritaya çıkınca hepsi. */
  uzakBina: number;
  /** Sesler arkadan toptan inmez, gerektikçe iner. */
  sesAz: boolean;
  /** Çalışmıyorsa nedeni: webgl, eski, kart, cokme. */
  olmaz: string;
  /** Uygulama içi tarayıcının adı. */
  icinde: string;
  kart: string;
  /** Kısa ölçüm: ne kadar büyükse o kadar hızlı; 0 ölçülmedi. */
  hiz: number;
}
const KAPALI: Butce = {
  on: false, kademe: 3, pay: { piksel: 1, uzak: 1, bina: 1, yaya: 1, trafik: 1 }, piksel: 0, aa: false, doku: 512, uydu: 2048, bitki: 256, bina: 256, agac: 104, atlas: 1, hucre: 72, uzakBina: Infinity,
  sesAz: false, olmaz: '', icinde: '', kart: '', hiz: 0,
};
const KADEME: Record<Kademe, Pick<Butce, 'piksel' | 'aa' | 'doku' | 'uydu' | 'bitki' | 'bina' | 'agac' | 'atlas' | 'hucre' | 'uzakBina'>> = {
  1: { piksel: 0.55, aa: false, doku: 256, uydu: 1024, bitki: 128, bina: 128, agac: 72, atlas: 0.5, hucre: 24, uzakBina: 900 },
  2: { piksel: 0.8, aa: false, doku: 256, uydu: 2048, bitki: 256, bina: 256, agac: 88, atlas: 0.5, hucre: 34, uzakBina: 1200 },
  3: { piksel: 1.15, aa: true, doku: 512, uydu: 2048, bitki: 256, bina: 256, agac: 104, atlas: 0.5, hucre: 44, uzakBina: 1500 },
};

/** Ayrı ve küçük bir çizim yüzeyiyle: WebGL2 var mı, kartın adı ve sınırları, ne kadar hızlı. Sonra yüzey geri verilir. */
function yokla(olc: boolean): { y: Yetenek; kart: string; hiz: number } {
  const y: Yetenek = { webgl2: false, doku: 0, katman: 0, birim: 0, acma: typeof DecompressionStream !== 'undefined', tuval: typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap !== 'undefined' };
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const gl = c.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return { y, kart: '', hiz: 0 };
  const ad = gl.getExtension('WEBGL_debug_renderer_info');
  const kart = String(gl.getParameter(ad ? ad.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  Object.assign(y, { webgl2: true, doku: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number, katman: gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) as number, birim: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) as number });
  let hiz = 0;
  if (olc) try {
    hiz = hizi(gl);
  } catch {
    // Ölçülemezse kartın adıyla yetinilir.
  }
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return { y, kart, hiz };
}
/** Milyon piksel x 100 adım / ms. En çok yaklaşık 60 ms sürer. */
function hizi(gl: WebGL2RenderingContext): number {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(p,0.,1.); }'], [gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; uniform float k; out vec4 o; void main(){ vec4 v=gl_FragCoord*.01+k; for(int i=0;i<100;i++) v=fract(v*1.37+v.yzwx*.71+.13); o=v; }']] as const) {
    const h = gl.createShader(t)!;
    gl.shaderSource(h, s);
    gl.compileShader(h);
    gl.attachShader(p, h);
  }
  gl.linkProgram(p);
  gl.useProgram(p);
  const u = gl.getUniformLocation(p, 'k'), px = new Uint8Array(4);
  const tur = (n: number) => {
    const t = performance.now();
    for (let i = 0; i < n; i++) (gl.uniform1f(u, i), gl.drawArrays(gl.TRIANGLES, 0, 3));
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return performance.now() - t;
  };
  tur(1); // çevirme bunun içinde
  let n = 4, ms = tur(n);
  while (ms < 12 && n < 256) ms = tur((n *= 2));
  return Math.round(((n * 65536 * 100) / 1e8 / Math.max(ms, 0.5)) * 1000) / 10;
}
/** Bunun altında kalan kart, adı ne olursa olsun zayıftır. Gerçek telefonlarda ayarlanacak (`?olcum=1` yazar). */
const YAVAS_KART = 0.5;

function kur(): Butce {
  if (typeof document === 'undefined' || typeof matchMedia === 'undefined') return KAPALI;
  const istek = new URLSearchParams(location.search).get('telefon');
  const c = oku();
  const on = istek === '0' ? false : !!istek || telefonMu(c);
  if (!on) return KAPALI;
  const { y, kart, hiz } = yokla(true);
  const cokme = acilis();
  let kademe = istek === '1' || istek === '2' || istek === '3' ? (Number(istek) as Kademe) : kademeSec({ ...c, kart });
  if (!/^[123]$/.test(istek ?? '')) kademe = Math.max(1, (hiz && hiz < YAVAS_KART ? 1 : kademe) - cokme) as Kademe;
  return { ...KAPALI, on, kademe, pay: { ...BASAMAK[ILK]! }, ...KADEME[kademe], sesAz: true, olmaz: eksik(y) || (cokme >= COK ? 'cokme' : ''), icinde: uygulama(c.ua), kart, hiz };
}
export const TEL: Butce = kur();
