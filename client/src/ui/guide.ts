/**
 * What the game tells somebody by itself, and when: three things in the first seconds, a donkey to look for, and once a request.
 * Each of them comes once per device and never again. Without any drawing, so that it can be tested.
 */
export type TipId = 'yuru' | 'arac' | 'harita' | 'esek' | 'iz' | 'davet';
/** What is remembered on the device. */
export interface Seen { /** The first steps have been shown. */ ilk?: boolean; /** The donkey: 1 announced, 2 the hint too. */ esek?: number; /** The card with the two requests. */ davet?: boolean; /** Seconds played, over all visits; no longer counted once there is nothing left to say. */ sn?: number }
export interface Situation { /** Metres walked since the start. */ walked: number; drove: boolean; mapped: boolean; /** A window, the map or the photo mode is open. */ busy: boolean; /** Has stroked the donkey already. */ found: boolean }

const FIRST: readonly TipId[] = ['yuru', 'arac', 'harita'];
/** Three things in twenty seconds. */
export const STEP_S = 5.5;
/** So long a thing stays that has just been done, so that one sees the tick. */
const DONE_S = 1.3;
/** Until the name of the place has gone from the middle of the picture. */
const WAIT_S = 3.5;
export const AT = { esek: 150, davet: 300, iz: 600 } as const;
const STAY = { esek: 9, iz: 9, davet: 16 } as const;

export class Guide {
  private step = -1;
  private age = 0;
  private ticked = -1;
  private now: TipId | null = null;
  constructor(readonly seen: Seen, private readonly save: (s: Seen) => void) {
    if (!seen.ilk) this.step = 0;
  }
  /** The tip of the moment has been done or read. */
  get done(): boolean {
    return this.ticked >= 0;
  }
  dismiss(): void {
    this.now = null;
    this.step = -1;
    this.ticked = -1;
  }
  tick(dt: number, s: Situation): TipId | null {
    // Behind an open window nobody reads, and the time does not count.
    if (s.busy && !(this.now === 'harita' && s.mapped)) return null;
    if (this.step >= 0) return this.first(dt, s);
    if (this.seen.davet && (this.seen.esek === 2 || s.found)) return (this.now = this.now && this.stay(dt) ? this.now : null);
    const before = this.seen.sn ?? 0;
    this.seen.sn = before + dt;
    // Now and then, not sixty times a second.
    if (Math.floor(before / 15) !== Math.floor(this.seen.sn / 15)) this.save(this.seen);
    if (this.now) return (this.now = this.stay(dt) && !(s.found && this.now !== 'davet') ? this.now : null);
    const { sn } = this.seen;
    const found = s.found;
    if (sn >= AT.esek && !this.seen.esek && !found) return this.open('esek', { esek: 1 });
    if (sn >= AT.davet && !this.seen.davet) return this.open('davet', { davet: true });
    if (sn >= AT.iz && this.seen.esek === 1 && !found) return this.open('iz', { esek: 2 });
    return null;
  }
  private open(id: TipId, seen: Seen): TipId {
    this.save(Object.assign(this.seen, seen));
    this.age = 0;
    return (this.now = id);
  }
  private stay(dt: number): boolean {
    this.age += dt;
    return this.age < STAY[this.now as keyof typeof STAY];
  }
  private first(dt: number, s: Situation): TipId | null {
    this.age += dt;
    if (this.now === null) {
      if (this.age < WAIT_S) return null;
      // Noted at the beginning: whoever leaves in between has seen it.
      this.save(Object.assign(this.seen, { ilk: true }));
      this.now = FIRST[0]!;
      this.age = 0;
    }
    const did = this.now === 'yuru' ? s.walked > 3 : this.now === 'arac' ? s.drove : s.mapped;
    if (did && this.ticked < 0) this.ticked = this.age;
    if (this.age < STEP_S && !(this.ticked >= 0 && this.age - this.ticked > DONE_S)) return this.now;
    this.age = 0;
    this.ticked = -1;
    // What somebody has found out alone meanwhile need not be told.
    do this.step++;
    while ((FIRST[this.step] === 'arac' && s.drove) || (FIRST[this.step] === 'harita' && s.mapped));
    if (this.step >= FIRST.length) this.step = -1;
    return (this.now = this.step < 0 ? null : FIRST[this.step]!);
  }
}

/** The words, for fingers and for keys: a key to press is written between brackets. */
export const WORDS: Record<TipId, { touch: string; keys: string }> = {
  yuru: { touch: 'Soldaki çubukla yürü, sağda parmağını kaydırıp etrafa bak', keys: '[W] [A] [S] [D] ile yürü, fareyle etrafa bak' },
  arac: { touch: 'Bir arabanın yanında Bin düğmesine bas, sür', keys: 'Bir arabanın yanında [F]: bin, sür' },
  harita: { touch: 'Harita düğmesi: sokağını ara, oraya in', keys: '[M] harita: sokağını ara, oraya in' },
  esek: { touch: 'Bu arada, Biga’nın tek bir eşeği var. Bulursan sev, sevinir.', keys: 'Bu arada, Biga’nın tek bir eşeği var. Bulursan sev, sevinir.' },
  iz: { touch: 'Eşek kalabalık sevmez, çarşıda boşuna arama.', keys: 'Eşek kalabalık sevmez, çarşıda boşuna arama.' },
  davet: { touch: 'Durduğun yeri arkadaşına gönder, bağlantı onu tam buraya indirir. Yanlış bir yer gördüysen söyle.', keys: 'Durduğun yeri arkadaşına gönder, bağlantı onu tam buraya indirir. Yanlış bir yer gördüysen söyle.' },
};
