/** Ekran kartı bağlantısının kopması ve ondan sonraki dönüş. Çöken sayfanın hesabını kutu.ts tutar. */
const KAYIP = 'biga-kayip', DON = 'biga-don';
interface Kopma { n: number; t: number }
/** Gizli pencere saklamaya izin vermeyebilir. */
function dene<T>(f: () => T): T | null {
  try {
    return f();
  } catch {
    return null;
  }
}

/** Ekran kartı bağlantısı koptu: kaçıncı kez? Birkaç dakikada üçten çoksa yeniden denemenin anlamı yoktur. */
export function kayip(): number {
  const e = dene(() => JSON.parse(sessionStorage.getItem(KAYIP) ?? 'null') as Kopma | null), n = e && Date.now() - e.t < 300_000 ? e.n + 1 : 1;
  dene(() => sessionStorage.setItem(KAYIP, JSON.stringify({ n, t: Date.now() } satisfies Kopma)));
  return n;
}
/** Kendi yaptığımız yenilemeden sonra oyuncu kapıda kalmasın: aynı yerden sürer. */
export const donecek = (): void => void dene(() => sessionStorage.setItem(DON, String(Date.now())));
export function donus(): boolean {
  const t = Number(dene(() => sessionStorage.getItem(DON)) ?? 0);
  dene(() => sessionStorage.removeItem(DON));
  return !!t && Date.now() - t < 60_000;
}
