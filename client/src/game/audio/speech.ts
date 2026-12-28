import type { Bank, Entry } from './bank';
import type { Point } from './nodes';

export type Konu = 'selam' | 'kacis' | 'korna' | 'kaza' | 'drift' | 'cay' | 'esnaf' | 'muavin' | 'binis' | 'viraj' | 'fren'
  | 'hiz' | 'tumsek' | 'durak' | 'carpma' | 'taksi' | 'surucu' | 'kahve' | 'minibus';
/** `id` is whatever the game knows the person by; without it, whoever stands on nearly the same spot is the same person. */
export interface Kim { kadin?: boolean; yasli?: boolean | undefined; tur?: string; id?: unknown }
export interface Said { name: string; text: string; sure: number }

/** Voices of women and of old people, as the voice list of ElevenLabs describes them. */
const WOMEN = new Set(['bakkal', 'terzi', 'ogretmen', 'garson']);
const OLD = new Set(['bakkal', 'emekli', 'hakim', 'simitci', 'balikci', 'kahveci', 'dayi']);
/** Said by passengers in the bus. */
export const ABOARD: ReadonlySet<Konu> = new Set<Konu>(['binis', 'viraj', 'fren', 'hiz', 'tumsek', 'durak', 'carpma']);
/** The same for everybody who stands there: chosen by the number the game gives, not by chance. */
const SHARED: ReadonlySet<Konu> = new Set<Konu>(['esnaf', 'muavin', 'taksi', 'kahve', 'minibus']);
/** Seconds between any two people, between two lines of the same person, and between two of the same kind. */
const ANYONE = 6;
const SAME = 40;
const PAUSE: Record<Konu, number> = {
  selam: 28, kacis: 6, korna: 14, kaza: 8, drift: 14, cay: 6, esnaf: 14, muavin: 9, binis: 6, viraj: 8, fren: 8, hiz: 20, tumsek: 9, durak: 12, carpma: 6, taksi: 25, surucu: 12, kahve: 10, minibus: 12,
};

/** Decides who may speak now and what is said. */
export class Speech {
  private lastAt = -1e9;
  private readonly kinds = new Map<Konu, number>();
  private people: { id: unknown; x: number; z: number; at: number }[] = [];
  /** Turn in which a line was last said; the one that has waited longest is next. */
  private readonly said = new Map<string, number>();
  private turn = 0;
  constructor(private readonly bank: Bank) {}

  /** The line, or null when nobody speaks now. Nothing is remembered until `done`. */
  pick(now: number, konu: Konu, at: Point, kim: Kim, seed: number | undefined, hour: number): Said | null {
    if (now - this.lastAt < ANYONE || now - (this.kinds.get(konu) ?? -1e9) < PAUSE[konu]) return null;
    if (!ABOARD.has(konu) && this.people.some((p) => now - p.at < SAME && (kim.id !== undefined ? p.id === kim.id : Math.hypot(p.x - at.x, p.z - at.z) < 4))) return null;
    const all = Object.entries(this.bank.list).filter(([, e]) => e.konu === konu && (!e.tur || !kim.tur || e.tur === kim.tur) && (!e.saat || (hour >= e.saat[0] && hour < e.saat[1])));
    if (kim.tur && konu === 'esnaf' && !all.some(([, e]) => e.tur === kim.tur)) return null;
    const own = konu === 'selam' ? this.greeting(all, kim) : null;
    let list = own ?? all.filter(([, e]) => this.fits(e, kim));
    // A shopkeeper may sound older than he looks, but a man never like a woman; on the street the age has to fit too.
    if (!list.length && SHARED.has(konu)) list = all.filter(([, e]) => this.fits(e, { ...kim, yasli: undefined }));
    if (!list.length) return null;
    let pick: (typeof list)[number];
    if (SHARED.has(konu)) {
      // Everybody counts the same quarter minutes, so friends side by side hear the same line, and the lines take turns.
      const slot = Math.floor(this.clock() / 15_000) + Math.abs(Math.round(seed ?? 0));
      pick = list[slot % list.length]!;
    } else {
      const oldest = Math.min(...list.map(([n]) => this.said.get(n) ?? 0));
      const next = list.filter(([n]) => (this.said.get(n) ?? 0) === oldest);
      // The game gives friends who see the same thing the same number.
      pick = next[seed === undefined ? Math.floor(Math.random() * next.length) : Math.abs(Math.round(seed)) % next.length]!;
    }
    const [name, e] = pick;
    return { name, text: e.metin!, sure: e.sure };
  }
  /** Server time in ms; the game may set a better one. */
  clock: () => number = Date.now;
  done(now: number, konu: Konu, at: Point, kim: Kim, name: string): void {
    this.lastAt = now;
    this.kinds.set(konu, now);
    this.people = this.people.filter((p) => now - p.at < SAME);
    this.people.push({ id: kim.id, x: at.x, z: at.z, at: now });
    this.said.set(name, ++this.turn);
  }
  /** What somebody of a kind says is said by that kind only; whoever has nothing of his own greets like everybody else, but children and pupils do not. */
  private greeting(all: [string, Entry][], kim: Kim): [string, Entry][] {
    const own = kim.tur ? all.filter(([, e]) => e.tur === kim.tur && (kim.tur === 'cocuk' || this.fits(e, kim))) : [];
    return own.length || kim.tur === 'cocuk' || kim.tur === 'okul' ? own : all.filter(([, e]) => !e.tur && this.fits(e, kim));
  }
  private fits(e: Entry, kim: Kim): boolean {
    const v = e.ses ?? '';
    return (kim.kadin === undefined || WOMEN.has(v) === kim.kadin) && (kim.yasli === undefined || OLD.has(v) === kim.yasli);
  }
}
