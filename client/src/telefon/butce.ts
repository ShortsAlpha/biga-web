import { eksik, ios, kademeSec, oku, telefonMu, uygulama, type Yetenek } from './cihaz';
import { ac, type Seviye } from './kutu';
import { BASAMAK, ILK, type Basamak } from './yonetici';

/**
 * Telefonun bütçesi. Oyun telefonda `dusuk` ayarıyla çalışır, üstüne bunlar gelir; bilgisayarda hepsi etkisizdir (paylar 1,
 * `on` false). Bu dosya yüklenir yüklenmez karar verir, çünkü dünya dosyaları sabitlerini açılırken okur. İşçilerde ve
 * sınamalarda belge yoktur, orada her zaman kapalıdır.
 */
export interface Butce {
  on: boolean;
  kademe: Seviye;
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
  /** Zemin karoları bu uzaklığa kadar, metre. */
  karo: number;
  /** Girilen dükkânlar, bahçe duvarları, yerinde duran insanlar, hayvanlar. */
  ic: boolean;
  bahce: boolean;
  insan: boolean;
  hayvan: boolean;
  /** Araçların en ayrıntılı modeli, 0..3. */
  arac: 0 | 1 | 2 | 3;
  /** Aynı işi bölüşen işçiler. */
  isci: number;
  /** Programlar arasında soluk, ms; 0 beklemez. */
  nefes: number;
  /** İlk karelerde bir seferde ekran kartına giden parça sayısı. */
  parca: number;
  /** Yöneticinin ilk ve en iyi basamağı. */
  ilk: number;
  enIyi: number;
  /**
   * Az önce yarıda kaldı: ağır iş bu kadar bekler, ms. Safari art arda gelen çöküşleri birlikte sayar ve ikincide kendi hata sayfasını
   * gösterir; araya süre girerse yine bizim sayfamız gelir.
   */
  bekle: number;
  /** Sesler arkadan toptan inmez, gerektikçe iner. */
  sesAz: boolean;
  /** Çalışmıyorsa nedeni: webgl, eski, kart, agir. */
  olmaz: string;
  /** Uygulama içi tarayıcının adı. */
  icinde: string;
  kart: string;
  /** Kısa ölçüm: ne kadar büyükse o kadar hızlı; 0 ölçülmedi. */
  hiz: number;
}
const KAPALI: Butce = {
  on: false, kademe: 3, pay: { piksel: 1, uzak: 1, bina: 1, yaya: 1, trafik: 1 }, piksel: 0, aa: false, doku: 512, uydu: 2048, bitki: 256, bina: 256, agac: 104, atlas: 1, hucre: 72, uzakBina: Infinity, karo: 0, ic: true, bahce: true, insan: true, hayvan: true, arac: 3, isci: 4, nefes: 0, parca: 0, ilk: ILK, enIyi: 0, bekle: 0,
  sesAz: false, olmaz: '', icinde: '', kart: '', hiz: 0,
};
type Ayar = Omit<Butce, 'on' | 'kademe' | 'pay' | 'sesAz' | 'olmaz' | 'icinde' | 'kart' | 'hiz' | 'bekle'>;
// Kenar yumuşatma hiçbirinde yok: dört kat yüzey, yüklemenin tam sonunda bir anda istenen bellektir.
export const KADEME: Record<Seviye, Ayar> = {
  // En hafif: yalnız yürünecek bir şehir. Oyun buraya ancak bir kez yarıda kaldıysa ya da oyuncu isterse iner.
  0: { piksel: 0.66, aa: false, doku: 256, uydu: 1024, bitki: 128, bina: 128, agac: 48, atlas: 0.5, hucre: 10, uzakBina: 420, karo: 100, ic: false, bahce: false, insan: false, hayvan: false, arac: 0, isci: 1, nefes: 20, parca: 5, ilk: 4, enIyi: 3 },
  1: { piksel: 0.62, aa: false, doku: 256, uydu: 1024, bitki: 128, bina: 128, agac: 64, atlas: 0.5, hucre: 16, uzakBina: 700, karo: 150, ic: false, bahce: true, insan: true, hayvan: true, arac: 1, isci: 1, nefes: 25, parca: 8, ilk: 2, enIyi: 1 },
  2: { piksel: 0.8, aa: false, doku: 256, uydu: 2048, bitki: 256, bina: 256, agac: 88, atlas: 0.5, hucre: 34, uzakBina: 1200, karo: 200, ic: true, bahce: true, insan: true, hayvan: true, arac: 3, isci: 2, nefes: 8, parca: 16, ilk: 1, enIyi: 0 },
  3: { piksel: 1.15, aa: false, doku: 512, uydu: 2048, bitki: 256, bina: 256, agac: 104, atlas: 0.5, hucre: 44, uzakBina: 1500, karo: 200, ic: true, bahce: true, insan: true, hayvan: true, arac: 3, isci: 2, nefes: 4, parca: 24, ilk: 1, enIyi: 0 },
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
  // iPhone modelini ve belleğini söylemez; yanlış tahmin sayfayı öldürür. Bu yüzden en hafifinden başlar, iki sağlam oyundan sonra bir basamak çıkar (kutu.ts).
  const enCok = hiz && hiz < YAVAS_KART ? 1 : kademeSec({ ...c, kart }), k = ac(ios(c) ? 0 : (Math.min(2, enCok) as Seviye), enCok);
  // `?telefon=h`: en hafif; 1..3 o kademe. Yarıda kaldıysa merdiven bundan önce gelir.
  const elle = istek === 'h' ? 0 : /^[123]$/.test(istek ?? '') ? (Number(istek) as Seviye) : null;
  const kademe = k.yeni || k.zorla || elle === null ? k.seviye : elle;
  return { ...KAPALI, on, kademe, ...KADEME[kademe], pay: { ...BASAMAK[KADEME[kademe].ilk]! }, sesAz: true, olmaz: eksik(y) || (k.dur ? 'agir' : ''), icinde: uygulama(c.ua), kart, hiz, bekle: k.yeni || k.zorla ? Math.max(5000, 35_000 - (Date.now() - k.depo.olumT)) : 0 };
}
export const TEL: Butce = kur();
