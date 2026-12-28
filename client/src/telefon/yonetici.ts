/**
 * Oyun sürerken görüntüyü telefonun gücüne uydurur. Kare süresine bakar, basamak basamak iner ve çıkar; hiçbir basamak yeni
 * gölgelendirici ya da büyük doku istemez, yalnız çözünürlük ve uzaklıklar değişir, bu yüzden geçiş takılmaz.
 */
export interface Basamak {
  /** Kademenin piksel sayısının payı. */
  piksel: number;
  /** Eşya, park arabası, ağaç ve ot uzaklıklarının payı. */
  uzak: number;
  /** Yakın binalar. */
  bina: number;
  /** Yaya, masa ve hayvan. */
  yaya: number;
  /** Çizilen trafik. */
  trafik: number;
}
/** En iyiden en hafife. */
export const BASAMAK: readonly Basamak[] = [
  { piksel: 1.3, uzak: 1.15, bina: 1.25, yaya: 1.2, trafik: 1.15 },
  { piksel: 1, uzak: 1, bina: 1, yaya: 1, trafik: 1 },
  { piksel: 0.8, uzak: 0.85, bina: 0.9, yaya: 0.85, trafik: 0.9 },
  { piksel: 0.64, uzak: 0.7, bina: 0.75, yaya: 0.7, trafik: 0.75 },
  { piksel: 0.5, uzak: 0.55, bina: 0.6, yaya: 0.55, trafik: 0.6 },
  { piksel: 0.4, uzak: 0.42, bina: 0.5, yaya: 0.4, trafik: 0.45 },
];
export const ILK = 1;
const PENCERE = 45;
/** Hedef 30 kare. Düşük güç kipinde Safari zaten 30'a sabitler; tam 33 ms yavaşlık sayılmaz. */
const YAVAS = 0.038, COK_YAVAS = 0.056, BOL = 0.0235;

export class Yonetici {
  basamak: number;
  private kare: number[] = [];
  private yavas = 0;
  private bol = 0;
  private saat = 0;
  private sustu = 3;
  private indi = -1e9;
  private cikti = -1e9;
  /** Bir üst basamak denenip tutmadıysa bir süre yeniden denenmez; ısınan telefon iki basamak arasında gidip gelmesin. */
  private readonly yasak = new Map<number, number>();
  private readonly deneme = new Map<number, number>();
  constructor(ilk = ILK, private readonly enIyi = 0, private readonly enHafif = BASAMAK.length - 1) {
    this.basamak = Math.min(enHafif, Math.max(enIyi, ilk));
  }
  /** Işınlanma, harita, sekmeye dönüş: gelen kareler telefonun gücünü göstermez. */
  bekle(saniye = 2.5): void {
    this.sustu = Math.max(this.sustu, saniye);
    this.kare = [];
  }
  /** Her karede; basamak değiştiyse true. */
  gecen(saniye: number): boolean {
    this.saat += Math.min(saniye, 0.5);
    if (this.sustu > 0) {
      this.sustu -= Math.min(saniye, 0.25);
      return false;
    }
    this.kare.push(saniye);
    if (this.kare.length < PENCERE) return false;
    const orta = [...this.kare].sort((a, b) => a - b)[PENCERE >> 1]!;
    this.kare = [];
    if (orta > YAVAS) {
      this.bol = 0;
      if (++this.yavas < (orta > COK_YAVAS ? 1 : 2) || this.basamak >= this.enHafif) return false;
      this.yavas = 0;
      if (this.saat - this.cikti < 25) {
        const kez = (this.deneme.get(this.basamak) ?? 0) + 1;
        this.deneme.set(this.basamak, kez);
        this.yasak.set(this.basamak, this.saat + 90 * 2 ** Math.min(kez, 4));
      }
      this.basamak = Math.min(this.enHafif, this.basamak + (orta > COK_YAVAS ? 2 : 1));
      this.indi = this.saat;
      this.bekle(1.2);
      return true;
    }
    this.yavas = 0;
    this.bol = orta < BOL ? this.bol + 1 : 0;
    const ust = this.basamak - 1;
    if (this.bol < 8 || ust < this.enIyi || this.saat - this.indi < 40 || this.saat < (this.yasak.get(ust) ?? 0)) return false;
    this.bol = 0;
    this.basamak = ust;
    this.cikti = this.saat;
    this.bekle(1.2);
    return true;
  }
}
