/**
 * Kara kutu ve merdiven. Safari belleği dolan ya da çöken sayfayı haber vermeden kapatır; ne olduğunu yalnız telefonun kendisi bilir.
 * Bu yüzden yüklemenin her adımı, olmadan önce ve olduktan sonra, hemen `localStorage`a yazılır. Sayfa düzgün kapanmadan yeniden
 * açıldıysa son satır nerede kaldığını söyler. Safari bir kez kendisi yeniler, hemen ardından yine çökerse kendi hata sayfasını
 * gösterir: bu yüzden ikinci açılış en hafifidir, ondan sonra oyun kendiliğinden hiç açılmaz.
 */
const ANAHTAR = 'biga-kutu';
const GUN = 86_400_000;
/** Son yazıdan bu kadar kısa süre sonra açılan sayfayı tarayıcı kendisi yenilemiştir. */
const HEMEN = 20_000;
/** İki ölüm bu kadar yakınsa telefon gerçekten kaldırmıyordur. */
const ARA = 600_000;
/** 0 en hafif, 1 hafif, 2 orta, 3 iyi. */
export type Seviye = 0 | 1 | 2 | 3;
export type Hal = 'yukleniyor' | 'oynuyor' | 'gizli';
export interface Kayit { t: number; son: number; seviye: Seviye; hal: Hal; /** Oynanan süre, saniye. */ oyun: number; cihaz: string; iz: string[] }
export interface Depo {
  simdi: Kayit | null;
  /** Yarıda kalan son açılış. */
  yarim: Kayit | null;
  olum: number;
  olumT: number;
  /** O ölümden önceki son yazının zamanı. */
  olumS?: number;
  seviye: Seviye | null;
  /** Bu seviyede üst üste kaç oyun sorunsuz geçti. */
  saglam: number;
  /** Bir üst seviyede ölündüyse oraya bir hafta çıkılmaz. */
  tavan: Seviye;
  tavanT: number;
  /** Oyuncu "yine de dene" dedi; client/public/kapi.js yazar. */
  zorla: boolean;
  /** Kendiliğinden başlamaz; elle yenilemek de bunu değiştirmez, yalnız düğme. */
  durdu: boolean;
  /** Bu kayıt hangi derlemeyle yazıldı. */
  surum?: string;
}
const SURUM = typeof __BUILD__ === 'undefined' ? 'dev' : __BUILD__;
/** Yeni sürüm yeni başlangıçtır: eski sürümde yarıda kalan telefon, düzeltilmişini hiç denemeden kapıda kalmasın. Son kayıt okunur kalır. */
function yenile(d: Depo, surum: string): Depo {
  if (d.surum === surum) return d;
  const p = d.simdi, yarim = p && p.hal !== 'gizli' ? p : d.yarim;
  return { ...bos(), zorla: d.zorla, yarim, surum };
}
export const bos = (): Depo => ({ simdi: null, yarim: null, olum: 0, olumT: 0, seviye: null, saglam: 0, tavan: 3, tavanT: 0, zorla: false, durdu: false });
export interface Karar { seviye: Seviye; /** Kendiliğinden başlama; düz sayfa. */ dur: boolean; /** Az önce yarıda kaldı. */ yeni: boolean; /** Oyuncu en hafifini istedi: adresteki seçenekten önce gelir. */ zorla: boolean; depo: Depo }

/** `ilk`: bu cihazın başlayacağı seviye, `enCok`: çıkabileceği. */
export function karar(d: Depo, simdi: number, ilk: Seviye, enCok: Seviye, surum = SURUM): Karar {
  d = { ...yenile(d, surum) };
  const p = d.simdi;
  d.simdi = null;
  if (simdi - d.tavanT > 7 * GUN) d.tavan = 3;
  if (simdi - d.olumT > GUN) (d.olum = 0), (d.durdu = false);
  const oldu = !!p && p.hal !== 'gizli' && simdi - p.son < GUN;
  // Çöken sayfayı Safari birkaç saniyede kendisi yeniler. Geç dönüş ise haber vermeden kapatılmış bir pencere de olabilir (Instagram): en hafifinde tek başına engel olmaz, yalnız on dakika içindeki ikincisi olur.
  const gec = oldu && p.seviye === 0 && simdi - p.son >= HEMEN;
  if (oldu) {
    const once = p.seviye === 0 ? (p.son - (d.olumS ?? d.olumT) < ARA ? d.olum : 0) : p.oyun >= 60 ? 0 : d.olum;
    d.olum = once + 1;
    d.olumT = simdi;
    d.olumS = p.son;
    // Hemen ölen bir yeniden deneme bir şey anlatmaz: asıl kayıt kalır.
    if (!d.yarim || p.iz.length > 3) d.yarim = p;
    if (!gec) (d.saglam = 0), (d.tavan = Math.max(0, p.seviye - 1) as Seviye), (d.tavanT = simdi);
    d.seviye = 0;
  } else if (p) {
    if (p.oyun >= 60) (d.olum = 0), (d.durdu = false);
    if (p.oyun >= 120 && ++d.saglam >= 2) (d.saglam = 0), (d.seviye = Math.min(3, p.seviye + 1) as Seviye);
  }
  const zorla = d.zorla;
  d.zorla = false;
  const seviye = Math.min(d.seviye ?? ilk, enCok, d.tavan) as Seviye;
  d.seviye = seviye;
  // En hafifi de öldüyse yeniden denemenin anlamı yoktur. Yalnız yeni bir ölüm durdurur; oyuncunun kendi isteği engeli kaldırır, yoksa zararsız bir yenileme onu yine kapıda bırakırdı.
  if (oldu && (d.olum >= 2 || (p.seviye === 0 && !gec))) d.durdu = true;
  if (zorla) d.durdu = false;
  return { seviye: zorla ? 0 : seviye, dur: !zorla && d.durdu, yeni: oldu && !gec, zorla, depo: d };
}

let depo = bos();
function oku(): Depo {
  try {
    return { ...bos(), ...(JSON.parse(localStorage.getItem(ANAHTAR) ?? '{}') as Partial<Depo>) };
  } catch {
    return bos();
  }
}
function yaz(): void {
  try {
    localStorage.setItem(ANAHTAR, JSON.stringify(depo));
  } catch {
    // Gizli pencere izin vermeyebilir: o zaman kayıt da merdiven de yoktur.
  }
}

/** Sayfa açılınca bir kez. */
export function ac(ilk: Seviye, enCok: Seviye): Karar {
  const k = karar(oku(), Date.now(), ilk, enCok);
  depo = k.depo;
  yaz();
  return k;
}
let bellek: () => number = () => 0;
let t0 = 0;
/** Yükleme başlıyor. `kart`: ekran kartına verilen bellek, bayt. */
export function basla(seviye: Seviye, cihaz: string, kart: () => number): void {
  bellek = kart;
  t0 = performance.now();
  depo.simdi = { t: Date.now(), son: Date.now(), seviye, hal: 'yukleniyor', oyun: 0, cihaz, iz: [] };
  yaz();
  const gizle = () => hal('gizli');
  const don = () => hal(depo.simdi && depo.simdi.oyun > 0 ? 'oynuyor' : 'yukleniyor');
  addEventListener('pagehide', gizle);
  addEventListener('pageshow', don);
  document.addEventListener('visibilitychange', () => (document.hidden ? gizle() : don()));
}
function hal(h: Hal): void {
  const s = depo.simdi;
  if (!s || s.hal === h) return;
  s.hal = h;
  s.son = Date.now();
  yaz();
}
/** Sayfayı kendimiz yeniliyoruz: bu bir ölüm değildir. */
export const kapaniyor = (): void => hal('gizli');
/** Bir adım: `+` başladı, `-` bitti, işaretsiz oldu. Ağır işten ÖNCE çağrılır ki kapanırsa adı burada kalsın. */
export function adim(ad: string): void {
  const s = depo.simdi;
  if (!s) return;
  s.iz.push(`${((performance.now() - t0) / 1000).toFixed(1)} ${ad} ${Math.round(bellek() / 1048576)}`);
  if (s.iz.length > 170) {
    // Yükleme satırları kalır, oyunun eski satırları gider; son anlar hep durur.
    const eski = s.iz.findIndex((x) => / oyun \d+ sn/.test(x));
    s.iz.splice(eski < 0 ? 20 : eski, 1);
  }
  s.son = Date.now();
  yaz();
}
/** Oynanan süre; ilk on saniyeden sonra ve arada bir. */
export function oynuyor(saniye: number): void {
  const s = depo.simdi;
  if (!s) return;
  s.oyun = Math.round(saniye);
  s.son = Date.now();
  if (s.hal === 'yukleniyor') s.hal = 'oynuyor';
  yaz();
}
const yazi = (k: Kayit) => `seviye ${k.seviye}, ${k.hal}, oyun ${k.oyun} sn, son yazı ${((k.son - k.t) / 1000).toFixed(0)}. sn\n${k.cihaz}\n(saniye, adım, ekran kartı MB; + başladı, - bitti)\n${k.iz.join('\n')}`;
/** Kopyalanacak metin. Ad, yer ve anahtar yoktur. */
export function dokum(hepsi = true): string {
  return [`Biga kara kutu: ${depo.olum} kez yarıda kaldı`, ...(depo.yarim ? ['\nYARIDA KALAN', yazi(depo.yarim)] : []), ...(hepsi && depo.simdi ? ['\nBU AÇILIŞ', yazi(depo.simdi)] : [])].join('\n');
}
export const olumler = (): number => depo.olum;
