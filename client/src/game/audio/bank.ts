import { TEL } from '../../telefon/butce';

/** One line of client/public/ses/liste.json, written by tools/audio/isle.mjs. */
export interface Entry {
  g: string;
  /** Loaded before the game starts. */
  once?: 1;
  /** Seconds. */
  sure: number;
  /** Beginning and end of the loop inside the file, s. */
  dongu?: [number, number];
  konu?: string;
  ses?: string;
  metin?: string;
  tur?: string;
  /** Hours at which a line makes sense. */
  saat?: [number, number];
}
/** Seconds an unused recording stays unpacked; the packed file stays, so it is back within a moment. */
const KEEP = 90;
/** Phones: unpacked one after the other, in mono and at this rate, and given back this soon. All at once they were 66 MB. */
const SMALL_RATE = 24_000, SMALL_KEEP = 12;

/**
 * The recordings. Files are fetched once and kept packed (about 5 MB for all of them); they are unpacked when they are needed
 * and thrown away again when nobody has asked for a while, because unpacked they would take over 100 MB.
 */
/** Files on their way at the same time: the ground and the houses of the town come over the same line, and they matter more. */
const LINES = 3;
/** Heard in the first seconds, in this order: own steps, the market, a car somebody gets into. */
const FIRST = ['adim-tas', 'carsi', 'adim-cim', 'kapi', 'mars', 'benzin', 'yol'];
const rank = (name: string) => (FIRST.findIndex((f) => name.startsWith(f)) + FIRST.length + 1) % (FIRST.length + 1);

/** Kinds of recordings that wait until their place is near. */
const FAR = new Set(['ortam', 'hayvan']);

export class Bank {
  private busy = 0;
  private readonly queue: (() => void)[] = [];
  list: Record<string, Entry> = {};
  private readonly packed = new Map<string, Promise<ArrayBuffer>>();
  private readonly open = new Map<string, { buffer: AudioBuffer; used: number }>();
  private readonly opening = new Map<string, Promise<AudioBuffer | null>>();
  private readonly versions = new Map<string, string[]>();
  private readonly failed = new Set<string>();
  /** The recording that is being unpacked on a phone; the next one waits for it. */
  private turn: Promise<unknown> = Promise.resolve();
  constructor(private readonly ctx: BaseAudioContext, private readonly from: string, private readonly small = TEL.sesAz) {}

  /** Resolves when everything needed at the start is there; the rest follows in the background. */
  async load(): Promise<void> {
    const r = await fetch(this.from + 'liste.json');
    if (!r.ok) throw new Error(`ses listesi: ${r.status}`);
    this.list = (await r.json()) as Record<string, Entry>;
    for (const name of Object.keys(this.list)) {
      const family = /^(.+)-\d+$/.exec(name)?.[1];
      if (family) (this.versions.get(family) ?? this.versions.set(family, []).get(family)!).push(name);
    }
    const names = Object.keys(this.list);
    const once = names.filter((n) => this.list[n]!.once).sort((a, b) => rank(a) - rank(b));
    if (!this.small) return void (await Promise.all(once.map((n) => this.need(n, false))));
    // The packed files are 1 MB together and wait here; only the own steps are unpacked before somebody needs them.
    for (const n of once) await (n.startsWith(FIRST[0]!) ? this.need(n, false) : this.fetch(n, false).catch(() => this.packed.delete(n)));
  }
  /** Fetches what is left, two files at a time. Long ambiences, animals and what the people of a trade say only come when one is near. */
  async rest(): Promise<void> {
    const left = Object.keys(this.list).filter((n) => !this.packed.has(n) && !FAR.has(this.list[n]!.g) && !(this.list[n]!.konu === 'selam' && this.list[n]!.tur));
    const work = async () => {
      for (let n = left.shift(); n; n = left.shift()) await this.fetch(n, false).catch(() => undefined);
    };
    await Promise.all([work(), work()]);
  }
  /** Waits for a free line. `now`: something is to be heard at this moment and goes to the front. */
  private line(now: boolean): Promise<void> {
    if (this.busy < LINES) {
      this.busy++;
      return Promise.resolve();
    }
    return new Promise((go) => (now ? this.queue.unshift(go) : this.queue.push(go)));
  }
  /** Hands the line on to the next one who waits. */
  private hangUp(): void {
    const next = this.queue.shift();
    if (next) next();
    else this.busy--;
  }
  private fetch(name: string, now = true): Promise<ArrayBuffer> {
    let p = this.packed.get(name);
    if (!p) {
      p = this.line(now)
        .then(() => fetch(`${this.from}${name}.mp3`, { priority: 'low' }))
        .then((r) => {
          if (!r.ok) throw new Error(`${name}: ${r.status}`);
          return r.arrayBuffer();
        })
        .finally(() => this.hangUp());
      this.packed.set(name, p);
    }
    return p;
  }
  /** Unpacks a recording; null when it cannot be had. */
  need(name: string, now = true): Promise<AudioBuffer | null> {
    const have = this.open.get(name);
    if (have) return Promise.resolve(have.buffer);
    let p = this.opening.get(name);
    if (!p) {
      p = this.fetch(name, now)
        // Unpacking empties the array it is given.
        .then((b) => (this.small ? this.unpackSmall(b) : this.ctx.decodeAudioData(b.slice(0))))
        .then((buffer) => (this.open.set(name, { buffer, used: this.ctx.currentTime }), buffer))
        .catch(() => {
          // Quiet beats broken: a missing sound is simply not played. Another try after half a minute.
          this.packed.delete(name);
          this.failed.add(name);
          setTimeout(() => this.failed.delete(name), 30_000);
          return null;
        })
        .finally(() => this.opening.delete(name));
      this.opening.set(name, p);
    }
    return p;
  }
  private unpackSmall(b: ArrayBuffer): Promise<AudioBuffer> {
    const p = this.turn.then(async () => {
      const a = await new OfflineAudioContext(1, 1, SMALL_RATE).decodeAudioData(b.slice(0));
      if (a.numberOfChannels < 2) return a;
      const one = this.ctx.createBuffer(1, a.length, a.sampleRate), to = one.getChannelData(0), l = a.getChannelData(0), r = a.getChannelData(1);
      for (let i = 0; i < to.length; i++) to[i] = (l[i]! + r[i]!) / 2;
      return one;
    });
    this.turn = p.catch(() => undefined);
    return p;
  }
  /** The recording if it is ready; otherwise null, and it will be ready soon. */
  get(name: string): AudioBuffer | null {
    const o = this.open.get(name);
    if (o) {
      o.used = this.ctx.currentTime;
      return o.buffer;
    }
    if (this.list[name] && !this.failed.has(name)) void this.need(name);
    return null;
  }
  /** Any version of a sound that exists as name-1, name-2 and so on. */
  any(name: string): string {
    const v = this.versions.get(name);
    return v ? v[Math.floor(Math.random() * v.length)]! : name;
  }
  sweep(busy: (name: string) => boolean): void {
    const now = this.ctx.currentTime;
    for (const [name, o] of this.open) if ((this.small || !this.list[name]?.once) && now - o.used > (this.small ? SMALL_KEEP : KEEP) && !busy(name)) this.open.delete(name);
  }
  get unpacked(): number {
    let n = 0;
    for (const { buffer } of this.open.values()) n += buffer.length * buffer.numberOfChannels * 4;
    return n;
  }
}
