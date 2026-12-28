/** Bu cihaz ne, ne kadarını kaldırır? Yalnız hesap; tarayıcıya dokunan kısım `oku` içinde, böylece hepsi sınanabilir. */

export interface Cihaz {
  ua: string;
  /** Ekranın kısa ve uzun kenarı (CSS pikseli) ve piksel oranı. */
  kisa: number;
  uzun: number;
  oran: number;
  /** Asıl işaretçi parmak mı, kaç parmak algılıyor? */
  parmak: boolean;
  dokunma: number;
  /** GB; Safari söylemez. */
  bellek: number | undefined;
  cekirdek: number;
  /** Ekran kartının adı; iPhone'da hep "Apple GPU". */
  kart: string;
}
/** 1 zayıf, 2 orta, 3 iyi. */
export type Kademe = 1 | 2 | 3;

export const ios = (c: Pick<Cihaz, 'ua' | 'dokunma'>): boolean => /iPhone|iPad|iPod/.test(c.ua) || (/Macintosh/.test(c.ua) && c.dokunma > 1);
/** Uygulama içi tarayıcı: tam ekran ve yeni sekme orada başkadır. */
export function uygulama(ua: string): string {
  return /Instagram/.test(ua) ? 'Instagram' : /FBAN|FBAV|FB_IAB/.test(ua) ? 'Facebook' : /musical_ly|TikTok|BytedanceWebview/.test(ua) ? 'TikTok' : /WhatsApp/.test(ua) ? 'WhatsApp' : /; wv\)/.test(ua) ? 'uygulama içi' : '';
}
/** iOS sürümü; masaüstü gibi görünen iPad'de Safari'nin sürümü. Bilinmiyorsa 0. */
export function iosSurum(c: Pick<Cihaz, 'ua' | 'dokunma'>): number {
  if (!ios(c)) return 0;
  const m = /OS (\d+)[_.](\d+)/.exec(c.ua) ?? /Version\/(\d+)\.(\d+)/.exec(c.ua);
  return m ? Number(m[1]) + Number(m[2]) / 100 : 0;
}

/** Telefon ya da tablet mi? Dokunmatik ekranlı dizüstünün asıl işaretçisi faredir, o bilgisayar sayılır. */
export function telefonMu(c: Cihaz): boolean {
  return c.dokunma > 0 && (ios(c) || (c.parmak && (/Android|Mobile/.test(c.ua) || c.kisa < 900)));
}

/** iPhone'lar adını söylemez; ekran boyu kuşağı ele verir. Büyütülmüş ekran ayarı bir alt kuşak gibi görünür, bu da zararsızdır. */
function iphone(kisa: number, uzun: number): Kademe {
  if (kisa >= 390 && kisa !== 414) return 3; // 12 ve sonrası
  if (uzun >= 812) return 2; // X, XS, XR, 11, 12 mini, 13 mini
  return kisa === 375 ? 2 : 1; // 8, SE 2 ve 3; Plus modelleri ve daha eskiler
}
function kartKademesi(kart: string): Kademe | null {
  let m = /Adreno[^\d]*(\d{3})/i.exec(kart);
  if (m) return Number(m[1]) >= 725 || (Number(m[1]) >= 650 && Number(m[1]) < 700 && Number(m[1]) !== 710) ? 3 : Number(m[1]) >= 612 ? 2 : 1;
  if (/Immortalis|Xclipse/i.test(kart)) return 3;
  m = /Mali-G(\d+)(?:\s*MC(\d+)|\s*MP(\d+))?/i.exec(kart);
  if (m) {
    const n = Number(m[1]);
    if (n >= 710 || n === 78 || n === 77) return 3;
    return n >= 76 || n === 68 || n === 57 || n === 610 || n === 615 || n === 72 ? 2 : 1;
  }
  if (/Mali-T|PowerVR|Vivante|VideoCore/i.test(kart)) return 1;
  return null;
}
/** İlk kademe. Yanlışsa oyun sürerken `yonetici.ts` düzeltir; burada önemli olan belleği aşmamak. */
export function kademeSec(c: Cihaz): Kademe {
  if (ios(c)) return /iPad|Macintosh/.test(c.ua) ? (iosSurum(c) >= 17 && c.kisa >= 810 ? 3 : 2) : iphone(c.kisa, c.uzun);
  const k = kartKademesi(c.kart) ?? 2;
  const b = c.bellek ?? 4;
  // Chrome belleği aşağı yuvarlar; 8 en çok söylediği sayıdır.
  return Math.min(k, b <= 2 ? 1 : b < 6 ? 2 : 3) as Kademe;
}

/** Oyunun olmazsa olmazları. Boş dize: tamam. */
export interface Yetenek { webgl2: boolean; doku: number; katman: number; birim: number; acma: boolean; tuval: boolean }
export function eksik(y: Yetenek): string {
  if (!y.webgl2) return 'webgl';
  if (!y.acma || !y.tuval) return 'eski';
  if (y.doku < 4096 || y.katman < 256 || y.birim < 16) return 'kart';
  return '';
}

export function oku(kart = ''): Cihaz {
  const n = navigator as Navigator & { deviceMemory?: number };
  return {
    ua: n.userAgent, kisa: Math.min(screen.width, screen.height), uzun: Math.max(screen.width, screen.height), oran: devicePixelRatio || 1,
    parmak: matchMedia('(pointer: coarse)').matches, dokunma: n.maxTouchPoints || 0, bellek: n.deviceMemory, cekirdek: n.hardwareConcurrency || 0, kart,
  };
}
