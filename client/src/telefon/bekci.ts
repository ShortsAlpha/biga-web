/**
 * Çökme nöbeti. Safari belleği dolan sayfayı haber vermeden kapatıp yeniden açar; oyun bunu ancak sonradan anlayabilir: yüklenirken
 * ya da oynanırken bırakılan not silinmeden sayfa yeniden açıldıysa bir önceki yarıda kalmıştır. O zaman bir kademe hafif başlanır.
 */
const NOT = 'biga-nobet', SAYI = 'biga-cokme', KAYIP = 'biga-kayip', DON = 'biga-don';
/** Bu kadar eski not sayılmaz; eski çökmeler de bir gün sonra unutulur. */
const TAZE = 90_000, UNUT = 86_400_000;
export interface Not { t: number; /** Arkada kapanan sekme bizim suçumuz değildir. */ arka: boolean }
export interface Cokme { n: number; t: number }

/** Bırakılan nota bakıp çökme sayısını söyler. */
export function say(eski: Not | null, c: Cokme | null, simdi: number): Cokme {
  const n = c && simdi - c.t < UNUT ? c.n : 0;
  return eski && !eski.arka && simdi - eski.t < TAZE && simdi >= eski.t ? { n: n + 1, t: simdi } : { n, t: c?.t ?? simdi };
}
/** Kaç çökmeden sonra oyun kendiliğinden açılmaz. */
export const COK = 4;

function al<T>(d: () => Storage, k: string): T | null {
  try {
    return JSON.parse(d().getItem(k) ?? 'null') as T | null;
  } catch {
    return null;
  }
}
function koy(d: () => Storage, k: string, v: unknown): void {
  try {
    if (v === null) d().removeItem(k);
    else d().setItem(k, JSON.stringify(v));
  } catch {
    // Gizli pencere izin vermeyebilir; o zaman nöbet tutulmaz.
  }
}
const oturum = () => sessionStorage;
const kalici = () => localStorage;

let sayi = 0;
/** Açılışta bir kez: şimdiye kadarki çökmeler. */
export function acilis(): number {
  const c = say(al<Not>(oturum, NOT), al<Cokme>(kalici, SAYI), Date.now());
  koy(oturum, NOT, null);
  koy(kalici, SAYI, c.n ? c : null);
  return (sayi = c.n);
}
export const cokmeler = (): number => sayi;
export function unut(): void {
  koy(kalici, SAYI, null);
  koy(oturum, KAYIP, null);
}
/** Yükleme başlarken; sayfa düzgün kapanana kadar her birkaç saniyede bir not tazelenir. */
export function nobet(): void {
  const yaz = () => koy(oturum, NOT, { t: Date.now(), arka: document.hidden } satisfies Not);
  yaz();
  setInterval(yaz, 4000);
  document.addEventListener('visibilitychange', yaz);
  addEventListener('pagehide', () => koy(oturum, NOT, null));
  addEventListener('pageshow', yaz);
}

/** Ekran kartı bağlantısı koptu: kaçıncı kez? Birkaç dakikada üçten çoksa yeniden denemenin anlamı yoktur. */
export function kayip(): number {
  const e = al<Cokme>(oturum, KAYIP), n = e && Date.now() - e.t < 300_000 ? e.n + 1 : 1;
  koy(oturum, KAYIP, { n, t: Date.now() } satisfies Cokme);
  return n;
}
/** Kendi yaptığımız yenilemeden sonra oyuncu kapıda kalmasın: aynı yerden sürer. */
export const donecek = (): void => koy(oturum, DON, Date.now());
export function donus(): boolean {
  const t = al<number>(oturum, DON);
  koy(oturum, DON, null);
  return !!t && Date.now() - t < 60_000;
}
